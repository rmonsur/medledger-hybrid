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

    private var pendingItemsQueue: [MedicationItem] = []
    private var pendingAlertsQueue: [ReconciliationAlert] = []
    private var itemsListener: ListenerRegistration?
    private var alertsListener: ListenerRegistration?

    private init() {}

    isolated deinit {
        itemsListener?.remove()
        alertsListener?.remove()
    }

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
        // Optional dynamic token injection via Xcode Scheme / CI environment variable.
        // NEVER hardcode a debug token UUID in source code.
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

        if FirebaseApp.app() == nil {
            FirebaseApp.configure()
        }

        // Explicitly enable Cloud Firestore disk offline persistence.
        let db = Firestore.firestore()
        let settings = db.settings
        settings.cacheSettings = PersistentCacheSettings()
        db.settings = settings

        // Register Remote Config in-app clinical safety defaults.
        let rc = RemoteConfig.remoteConfig()
        let rcSettings = RemoteConfigSettings()
        #if DEBUG
        rcSettings.minimumFetchInterval = 0
        #else
        rcSettings.minimumFetchInterval = 3600
        #endif
        rc.configSettings = rcSettings
        rc.setDefaults([
            "cloud_model_name": RemoteClinicalConfig.defaults.cloudModelName as NSObject,
            "tts_model_name": RemoteClinicalConfig.defaults.ttsModelName as NSObject,
            "acetaminophen_ceiling_mg": RemoteClinicalConfig.defaults.acetaminophenCeilingMg as NSObject,
            "ibuprofen_ceiling_mg": RemoteClinicalConfig.defaults.ibuprofenCeilingMg as NSObject,
            "strict_pii_redaction": RemoteClinicalConfig.defaults.strictPiiRedaction as NSObject,
            "allow_cloud_fallback": RemoteClinicalConfig.defaults.allowCloudFallback as NSObject,
            "min_extraction_confidence": RemoteClinicalConfig.defaults.minExtractionConfidence as NSObject
        ])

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

        // Anonymous Firebase Auth for scoped Firestore rules: users/{uid}/ledgers/{ledgerId}/...
        do {
            if let existingUser = Auth.auth().currentUser {
                currentUserId = existingUser.uid
            } else {
                let authResult = try await Auth.auth().signInAnonymously()
                currentUserId = authResult.user.uid
            }
        } catch {
            // Retain deterministic local UID if offline or anonymous auth not yet enabled.
            currentUserId = Auth.auth().currentUser?.uid ?? "local-caregiver-demo"
        }

        await refreshRemoteConfig()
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
        } catch {
            remoteConfig.sourceLabel = "In-App Defaults (Offline Fallback)"
        }
    }

    // MARK: - Firestore Offline-First Ledger Sync

    /// Writes sanitized medication items (zero PII) to users/{uid}/ledgers/{ledgerId}/items/{itemId}.
    /// When Airplane Mode is active, queues mutations locally and performs 0 network writes.
    public func syncLedgerItem(
        _ item: MedicationItem,
        ledgerId: String,
        airplaneMode: Bool
    ) async {
        if airplaneMode || !isConfigured {
            enqueueItem(item)
            syncState = isConfigured ? .offlineQueued : .localOnly
            return
        }

        let db = Firestore.firestore()
        let docRef = db
            .collection("users")
            .document(currentUserId)
            .collection("ledgers")
            .document(ledgerId)
            .collection("items")
            .document(item.id)

        do {
            try docRef.setData(from: item, merge: true)
            lastSyncDate = Date()
            syncState = pendingSyncCount == 0 ? .synced : .offlineQueued
        } catch {
            enqueueItem(item)
            syncState = .offlineQueued
        }
    }

    public func syncAlert(
        _ alert: ReconciliationAlert,
        ledgerId: String,
        airplaneMode: Bool
    ) async {
        if airplaneMode || !isConfigured {
            enqueueAlert(alert)
            syncState = isConfigured ? .offlineQueued : .localOnly
            return
        }

        let db = Firestore.firestore()
        let docRef = db
            .collection("users")
            .document(currentUserId)
            .collection("ledgers")
            .document(ledgerId)
            .collection("alerts")
            .document(alert.id)

        do {
            try docRef.setData(from: alert, merge: true)
            lastSyncDate = Date()
            syncState = pendingSyncCount == 0 ? .synced : .offlineQueued
        } catch {
            enqueueAlert(alert)
            syncState = .offlineQueued
        }
    }

    /// Flushes queued offline mutations when Airplane Mode is disabled.
    public func flushOfflineQueue(ledgerId: String) async {
        guard !pendingItemsQueue.isEmpty || !pendingAlertsQueue.isEmpty else {
            syncState = isConfigured ? .synced : .localOnly
            return
        }

        guard isConfigured else {
            // In Local Simulator Mode without a plist, clear local simulation queue cleanly.
            pendingItemsQueue.removeAll()
            pendingAlertsQueue.removeAll()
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

        var remainingItems: [MedicationItem] = []
        for item in pendingItemsQueue {
            do {
                try ledgerRef.collection("items").document(item.id).setData(from: item, merge: true)
            } catch {
                remainingItems.append(item)
            }
        }

        var remainingAlerts: [ReconciliationAlert] = []
        for alert in pendingAlertsQueue {
            do {
                try ledgerRef.collection("alerts").document(alert.id).setData(from: alert, merge: true)
            } catch {
                remainingAlerts.append(alert)
            }
        }

        pendingItemsQueue = remainingItems
        pendingAlertsQueue = remainingAlerts
        pendingSyncCount = pendingItemsQueue.count + pendingAlertsQueue.count
        lastSyncDate = Date()
        syncState = pendingSyncCount == 0 ? .synced : .offlineQueued
    }

    // MARK: - Realtime Snapshot Listeners (Lifecycle-Safe per Firebase Skill)

    public func startRealtimeListeners(
        ledgerId: String,
        onItems: @escaping @MainActor ([MedicationItem]) -> Void,
        onAlerts: @escaping @MainActor ([ReconciliationAlert]) -> Void
    ) {
        stopRealtimeListeners()
        guard isConfigured else { return }

        let db = Firestore.firestore()
        let ledgerRef = db
            .collection("users")
            .document(currentUserId)
            .collection("ledgers")
            .document(ledgerId)

        itemsListener = ledgerRef.collection("items").addSnapshotListener { snapshot, _ in
            guard let docs = snapshot?.documents, !docs.isEmpty else { return }
            let decoded = docs.compactMap { try? $0.data(as: MedicationItem.self) }
            if !decoded.isEmpty {
                Task { @MainActor in onItems(decoded) }
            }
        }

        alertsListener = ledgerRef.collection("alerts").addSnapshotListener { snapshot, _ in
            guard let docs = snapshot?.documents, !docs.isEmpty else { return }
            let decoded = docs.compactMap { try? $0.data(as: ReconciliationAlert.self) }
            if !decoded.isEmpty {
                Task { @MainActor in onAlerts(decoded) }
            }
        }
    }

    public func stopRealtimeListeners() {
        itemsListener?.remove()
        itemsListener = nil
        alertsListener?.remove()
        alertsListener = nil
    }

    // MARK: - Private Queue Helpers

    private func enqueueItem(_ item: MedicationItem) {
        pendingItemsQueue.removeAll { $0.id == item.id }
        pendingItemsQueue.append(item)
        pendingSyncCount = pendingItemsQueue.count + pendingAlertsQueue.count
    }

    private func enqueueAlert(_ alert: ReconciliationAlert) {
        pendingAlertsQueue.removeAll { $0.id == alert.id }
        pendingAlertsQueue.append(alert)
        pendingSyncCount = pendingItemsQueue.count + pendingAlertsQueue.count
    }
}
