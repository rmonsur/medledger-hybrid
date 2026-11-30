import FirebaseAppCheck
import FirebaseAuth
import FirebaseCore
import FirebaseFirestore
import FirebaseRemoteConfig
import Foundation

/// Production App Attest provider factory (with automatic simulator fallback).
private final class MedLedgerAppAttestProviderFactory: NSObject, AppCheckProviderFactory {
    func createProvider(with app: FirebaseApp) -> AppCheckProvider? {
        #if targetEnvironment(simulator)
        return AppCheckDebugProvider(app: app)
        #else
        return AppAttestProvider(app: app)
        #endif
    }
}

@MainActor
@Observable
public final class FirebaseManager {
    public static let shared = FirebaseManager()

    public private(set) var isConfigured: Bool = false
    public private(set) var appCheckStatus: String = "Local Simulator Mode (No GoogleService-Info.plist)"
    public private(set) var currentUserId: String = "local-caregiver-demo"
    public private(set) var remoteConfig: RemoteClinicalConfig = .defaults
    public private(set) var syncState: FirestoreSyncState = .localOnly
    public private(set) var pendingSyncCount: Int = 0
    public private(set) var lastSyncDate: Date?
    /// Shared Caregiver Sync Room Code pairing iPhone SwiftUI <-> Chrome Web in real time.
    public var syncRoomCode: String = "MED-2026"
    public private(set) var activeRoomListenersConnected: Bool = false

    private var pendingItemsQueue: [MedicationItem] = []
    private var pendingAlertsQueue: [ReconciliationAlert] = []
    private var pendingAuditLogsQueue: [EgressAuditLog] = []
    private var itemsListener: ListenerRegistration?
    private var alertsListener: ListenerRegistration?
    private var auditLogsListener: ListenerRegistration?
    private var remoteConfigUpdateListener: ConfigUpdateListenerRegistration?

    private init() {}

    // MARK: - Safe App Check + FirebaseApp Initialization

    /// Configures Firebase App Check BEFORE FirebaseApp.configure(), strictly when
    /// GoogleService-Info.plist is bundled. Never hardcodes any debug token UUID.
    public func configureIfPlistPresent() {
        guard !isConfigured else { return }

        guard Bundle.main.path(forResource: "GoogleService-Info", ofType: "plist") != nil else {
            isConfigured = false
            syncState = .localOnly
            appCheckStatus = "Local Simulator Mode (Add GoogleService-Info.plist for Cloud)"
            return
        }

        // CRITICAL: Configure App Check provider factory BEFORE FirebaseApp.configure().
        #if DEBUG
        if let envToken = ProcessInfo.processInfo.environment["AppCheckDebugToken"],
           !envToken.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            setenv("AppCheckDebugToken", envToken, 0)
            appCheckStatus = "App Check Debug Provider (Env Token)"
        } else {
            appCheckStatus = "App Check Debug Provider (Auto-Generated)"
        }
        AppCheck.setAppCheckProviderFactory(AppCheckDebugProviderFactory())
        #else
        AppCheck.setAppCheckProviderFactory(MedLedgerAppAttestProviderFactory())
        appCheckStatus = "App Check App Attest (Production)"
        #endif

        // Avoid calling `FirebaseApp.app()` before configure(), which logs [I-COR000003].
        if FirebaseApp.allApps?["__FIRAPP_DEFAULT"] == nil && (FirebaseApp.allApps?.isEmpty ?? true) {
            FirebaseApp.configure()
        }

        // Explicitly enable Cloud Firestore disk offline persistence.
        let db = Firestore.firestore()
        let settings = db.settings
        settings.cacheSettings = PersistentCacheSettings()
        db.settings = settings

        // Register Remote Config in-app clinical safety defaults (plist-first per `firebase-remote-config-basics`).
        let rc = RemoteConfig.remoteConfig()
        let rcSettings = RemoteConfigSettings()
        #if DEBUG
        rcSettings.minimumFetchInterval = 0
        #else
        rcSettings.minimumFetchInterval = 3600
        #endif
        rc.configSettings = rcSettings
        if let plistPath = Bundle.main.path(forResource: "RemoteConfigDefaults", ofType: "plist", inDirectory: "ClinicalData"),
           let plistDefaults = NSDictionary(contentsOfFile: plistPath) as? [String: NSObject] {
            rc.setDefaults(plistDefaults)
        } else {
            rc.setDefaults([
                "cloud_model_name": RemoteClinicalConfig.defaults.cloudModelName as NSObject,
                "tts_model_name": RemoteClinicalConfig.defaults.ttsModelName as NSObject,
                "acetaminophen_ceiling_mg": RemoteClinicalConfig.defaults.acetaminophenCeilingMg as NSObject,
                "ibuprofen_ceiling_mg": RemoteClinicalConfig.defaults.ibuprofenCeilingMg as NSObject,
                "strict_pii_redaction": RemoteClinicalConfig.defaults.strictPiiRedaction as NSObject,
                "allow_cloud_fallback": RemoteClinicalConfig.defaults.allowCloudFallback as NSObject,
                "min_extraction_confidence": RemoteClinicalConfig.defaults.minExtractionConfidence as NSObject
            ])
        }

        isConfigured = true
        syncState = .synced
    }

    // MARK: - Auth & Remote Config Bootstrap

    public func bootstrapSessionAndRemoteConfig(airplaneMode: Bool) async {
        guard isConfigured else {
            syncState = .localOnly
            return
        }
        guard !airplaneMode else {
            syncState = .offlineQueued
            return
        }

        // Anonymous Firebase Auth for scoped Firestore rules: users/{uid}/ledgers/{ledgerId}/... & syncRooms/{roomCode}/...
        do {
            if let existingUser = Auth.auth().currentUser {
                currentUserId = existingUser.uid
            } else {
                let authResult = try await Auth.auth().signInAnonymously()
                currentUserId = authResult.user.uid
            }
        } catch {
            currentUserId = Auth.auth().currentUser?.uid ?? "local-caregiver-demo"
        }

        await refreshRemoteConfig()
        startRemoteConfigRealtimeListener()
    }

    /// Real-time Remote Config update listener per `firebase-remote-config-basics` so clinical safety
    /// ceilings and Gemini model strings update live without requiring an app restart.
    public func startRemoteConfigRealtimeListener() {
        guard isConfigured, remoteConfigUpdateListener == nil else { return }
        remoteConfigUpdateListener = RemoteConfig.remoteConfig().addOnConfigUpdateListener { configUpdate, error in
            guard error == nil, configUpdate != nil else { return }
            Task { @MainActor in
                let manager = FirebaseManager.shared
                guard manager.isConfigured else { return }
                let rc = RemoteConfig.remoteConfig()
                if (try? await rc.activate()) != nil {
                    manager.applyRemoteConfigValues(rc: rc, sourceLabel: "Firebase Remote Config (Real-Time)")
                }
            }
        }
    }

    public func refreshRemoteConfig() async {
        guard isConfigured else { return }
        let rc = RemoteConfig.remoteConfig()

        do {
            let status = try await rc.fetchAndActivate()
            let sourceLabel: String = switch status {
            case .successFetchedFromRemote: "Firebase Remote Config (Live)"
            case .successUsingPreFetchedData: "Firebase Remote Config (Cached)"
            default: "In-App Defaults"
            }
            applyRemoteConfigValues(rc: rc, sourceLabel: sourceLabel)
        } catch {
            remoteConfig.sourceLabel = "In-App Defaults (Offline Fallback)"
        }
    }

    private func applyRemoteConfigValues(rc: RemoteConfig, sourceLabel: String) {
        let cloudModel = rc.configValue(forKey: "cloud_model_name").stringValue
        let ttsModel = rc.configValue(forKey: "tts_model_name").stringValue
        let apapCeiling = rc.configValue(forKey: "acetaminophen_ceiling_mg").numberValue.doubleValue
        let ibuCeiling = rc.configValue(forKey: "ibuprofen_ceiling_mg").numberValue.doubleValue
        let strictPii = rc.configValue(forKey: "strict_pii_redaction").boolValue
        let allowFallback = rc.configValue(forKey: "allow_cloud_fallback").boolValue
        let minConfidence = rc.configValue(forKey: "min_extraction_confidence").numberValue.doubleValue

        remoteConfig = RemoteClinicalConfig(
            cloudModelName: cloudModel.isEmpty ? RemoteClinicalConfig.defaults.cloudModelName : cloudModel,
            ttsModelName: ttsModel.isEmpty ? RemoteClinicalConfig.defaults.ttsModelName : ttsModel,
            acetaminophenCeilingMg: apapCeiling > 0 ? apapCeiling : RemoteClinicalConfig.defaults.acetaminophenCeilingMg,
            ibuprofenCeilingMg: ibuCeiling > 0 ? ibuCeiling : RemoteClinicalConfig.defaults.ibuprofenCeilingMg,
            strictPiiRedaction: strictPii,
            allowCloudFallback: allowFallback,
            minExtractionConfidence: minConfidence > 0 ? minConfidence : RemoteClinicalConfig.defaults.minExtractionConfidence,
            sourceLabel: sourceLabel
        )
    }

    // MARK: - Firestore Offline-First Ledger & Caregiver Sync Room Writes

    public static func sanitizedRoomCode(_ raw: String) -> String {
        let upper = raw.uppercased().filter { $0.isLetter || $0.isNumber || $0 == "-" }
        return upper.isEmpty ? "MED-2026" : String(upper.prefix(20))
    }

    /// Writes sanitized medication items (zero PII) to BOTH owner-scoped ledger
    /// `users/{uid}/ledgers/{ledgerId}/items/{itemId}` and paired `syncRooms/{roomCode}/items/{itemId}`.
    public func syncLedgerItem(
        _ item: MedicationItem,
        ledgerId: String = "post-discharge-2026",
        roomCode: String? = nil,
        airplaneMode: Bool
    ) async {
        let activeRoom = Self.sanitizedRoomCode(roomCode ?? syncRoomCode)
        if airplaneMode || !isConfigured {
            enqueueItem(item)
            syncState = isConfigured ? .offlineQueued : .localOnly
            return
        }

        let db = Firestore.firestore()
        let userDocRef = db
            .collection("users")
            .document(currentUserId)
            .collection("ledgers")
            .document(ledgerId)
            .collection("items")
            .document(item.id)
        let roomDocRef = db
            .collection("syncRooms")
            .document(activeRoom)
            .collection("items")
            .document(item.id)

        do {
            try userDocRef.setData(from: item, merge: true)
            try roomDocRef.setData(from: item, merge: true)
            lastSyncDate = Date()
            syncState = pendingSyncCount == 0 ? .synced : .offlineQueued
        } catch {
            enqueueItem(item)
            syncState = .offlineQueued
        }
    }

    public func syncAlert(
        _ alert: ReconciliationAlert,
        ledgerId: String = "post-discharge-2026",
        roomCode: String? = nil,
        airplaneMode: Bool
    ) async {
        let activeRoom = Self.sanitizedRoomCode(roomCode ?? syncRoomCode)
        if airplaneMode || !isConfigured {
            enqueueAlert(alert)
            syncState = isConfigured ? .offlineQueued : .localOnly
            return
        }

        let db = Firestore.firestore()
        let userDocRef = db
            .collection("users")
            .document(currentUserId)
            .collection("ledgers")
            .document(ledgerId)
            .collection("alerts")
            .document(alert.id)
        let roomDocRef = db
            .collection("syncRooms")
            .document(activeRoom)
            .collection("alerts")
            .document(alert.id)

        do {
            try userDocRef.setData(from: alert, merge: true)
            try roomDocRef.setData(from: alert, merge: true)
            lastSyncDate = Date()
            syncState = pendingSyncCount == 0 ? .synced : .offlineQueued
        } catch {
            enqueueAlert(alert)
            syncState = .offlineQueued
        }
    }

    public func syncAuditLog(
        _ log: EgressAuditLog,
        ledgerId: String = "post-discharge-2026",
        roomCode: String? = nil,
        airplaneMode: Bool
    ) async {
        let activeRoom = Self.sanitizedRoomCode(roomCode ?? syncRoomCode)
        if airplaneMode || !isConfigured {
            enqueueAuditLog(log)
            syncState = isConfigured ? .offlineQueued : .localOnly
            return
        }

        let db = Firestore.firestore()
        let userDocRef = db
            .collection("users")
            .document(currentUserId)
            .collection("ledgers")
            .document(ledgerId)
            .collection("auditLogs")
            .document(log.id)
        let roomDocRef = db
            .collection("syncRooms")
            .document(activeRoom)
            .collection("auditLogs")
            .document(log.id)

        do {
            try userDocRef.setData(from: log, merge: true)
            try roomDocRef.setData(from: log, merge: true)
            lastSyncDate = Date()
            syncState = pendingSyncCount == 0 ? .synced : .offlineQueued
        } catch {
            enqueueAuditLog(log)
            syncState = .offlineQueued
        }
    }

    /// Flushes queued offline mutations when Airplane Mode is disabled.
    public func flushOfflineQueue(
        ledgerId: String = "post-discharge-2026",
        roomCode: String? = nil
    ) async {
        let activeRoom = Self.sanitizedRoomCode(roomCode ?? syncRoomCode)
        guard !pendingItemsQueue.isEmpty || !pendingAlertsQueue.isEmpty || !pendingAuditLogsQueue.isEmpty else {
            syncState = isConfigured ? .synced : .localOnly
            return
        }

        guard isConfigured else {
            pendingItemsQueue.removeAll()
            pendingAlertsQueue.removeAll()
            pendingAuditLogsQueue.removeAll()
            pendingSyncCount = 0
            lastSyncDate = Date()
            syncState = .localOnly
            return
        }

        syncState = .syncing
        let db = Firestore.firestore()
        let ledgerRef = db
            .collection("users")
            .document(currentUserId)
            .collection("ledgers")
            .document(ledgerId)
        let roomRef = db.collection("syncRooms").document(activeRoom)

        var remainingItems: [MedicationItem] = []
        for item in pendingItemsQueue {
            do {
                try ledgerRef.collection("items").document(item.id).setData(from: item, merge: true)
                try roomRef.collection("items").document(item.id).setData(from: item, merge: true)
            } catch {
                remainingItems.append(item)
            }
        }

        var remainingAlerts: [ReconciliationAlert] = []
        for alert in pendingAlertsQueue {
            do {
                try ledgerRef.collection("alerts").document(alert.id).setData(from: alert, merge: true)
                try roomRef.collection("alerts").document(alert.id).setData(from: alert, merge: true)
            } catch {
                remainingAlerts.append(alert)
            }
        }

        var remainingLogs: [EgressAuditLog] = []
        for log in pendingAuditLogsQueue {
            do {
                try ledgerRef.collection("auditLogs").document(log.id).setData(from: log, merge: true)
                try roomRef.collection("auditLogs").document(log.id).setData(from: log, merge: true)
            } catch {
                remainingLogs.append(log)
            }
        }

        pendingItemsQueue = remainingItems
        pendingAlertsQueue = remainingAlerts
        pendingAuditLogsQueue = remainingLogs
        recomputePendingCount()
        lastSyncDate = Date()
        syncState = pendingSyncCount == 0 ? .synced : .offlineQueued
    }

    // MARK: - Live Caregiver Sync Room Snapshot Listeners (iPhone <-> Chrome Web)

    public func startRealtimeListeners(
        roomCode: String,
        onItems: @escaping @MainActor ([MedicationItem]) -> Void,
        onAlerts: @escaping @MainActor ([ReconciliationAlert]) -> Void,
        onAuditLogs: (@MainActor ([EgressAuditLog]) -> Void)? = nil
    ) {
        stopRealtimeListeners()
        let sanitizedRoom = Self.sanitizedRoomCode(roomCode)
        syncRoomCode = sanitizedRoom

        guard isConfigured else {
            activeRoomListenersConnected = false
            return
        }

        let db = Firestore.firestore()
        let roomRef = db.collection("syncRooms").document(sanitizedRoom)

        itemsListener = roomRef.collection("items").addSnapshotListener { snapshot, _ in
            guard let docs = snapshot?.documents, !docs.isEmpty else { return }
            let decoded = docs.compactMap { try? $0.data(as: MedicationItem.self) }
            if !decoded.isEmpty {
                Task { @MainActor in onItems(decoded) }
            }
        }

        alertsListener = roomRef.collection("alerts").addSnapshotListener { snapshot, _ in
            guard let docs = snapshot?.documents, !docs.isEmpty else { return }
            let decoded = docs.compactMap { try? $0.data(as: ReconciliationAlert.self) }
            if !decoded.isEmpty {
                Task { @MainActor in onAlerts(decoded) }
            }
        }

        if let onAuditLogs {
            auditLogsListener = roomRef.collection("auditLogs").addSnapshotListener { snapshot, _ in
                guard let docs = snapshot?.documents, !docs.isEmpty else { return }
                let decoded = docs.compactMap { try? $0.data(as: EgressAuditLog.self) }
                if !decoded.isEmpty {
                    Task { @MainActor in onAuditLogs(decoded) }
                }
            }
        }

        activeRoomListenersConnected = true
    }

    public func stopRealtimeListeners() {
        itemsListener?.remove()
        itemsListener = nil
        alertsListener?.remove()
        alertsListener = nil
        auditLogsListener?.remove()
        auditLogsListener = nil
        activeRoomListenersConnected = false
    }

    public func stopAllListeners() {
        stopRealtimeListeners()
        remoteConfigUpdateListener?.remove()
        remoteConfigUpdateListener = nil
    }

    // MARK: - Private Queue Helpers

    private func enqueueItem(_ item: MedicationItem) {
        pendingItemsQueue.removeAll { $0.id == item.id }
        pendingItemsQueue.append(item)
        recomputePendingCount()
    }

    private func enqueueAlert(_ alert: ReconciliationAlert) {
        pendingAlertsQueue.removeAll { $0.id == alert.id }
        pendingAlertsQueue.append(alert)
        recomputePendingCount()
    }

    private func enqueueAuditLog(_ log: EgressAuditLog) {
        pendingAuditLogsQueue.removeAll { $0.id == log.id }
        pendingAuditLogsQueue.append(log)
        recomputePendingCount()
    }

    private func recomputePendingCount() {
        pendingSyncCount = pendingItemsQueue.count + pendingAlertsQueue.count + pendingAuditLogsQueue.count
    }
}
