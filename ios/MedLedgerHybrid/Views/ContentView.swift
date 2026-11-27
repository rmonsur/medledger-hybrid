import SwiftUI

// MARK: - MedLedger Hybrid Clinical Design System Tokens

public enum MedTheme {
    public static let clinicalSlate = Color(red: 15 / 255, green: 23 / 255, blue: 42 / 255)      // #0F172A
    public static let deepTeal = Color(red: 15 / 255, green: 118 / 255, blue: 110 / 255)         // #0F766E
    public static let vibrantTeal = Color(red: 20 / 255, green: 184 / 255, blue: 166 / 255)      // #14B8A6
    public static let clinicalSurface = Color(red: 248 / 255, green: 250 / 255, blue: 252 / 255) // #F8FAFC
    public static let cardBackground = Color(uiColor: .secondarySystemGroupedBackground)
    public static let criticalCoral = Color(red: 220 / 255, green: 38 / 255, blue: 38 / 255)     // #DC2626
    public static let warningAmber = Color(red: 217 / 255, green: 119 / 255, blue: 6 / 255)      // #D97706
    public static let verifiedEmerald = Color(red: 5 / 255, green: 150 / 255, blue: 105 / 255)   // #059669
    public static let cloudIndigo = Color(red: 79 / 255, green: 70 / 255, blue: 229 / 255)       // #4F46E5
    public static let borderSubtle = Color.primary.opacity(0.08)
}

// MARK: - Root Adaptive Clinical Workspace (Zero Chat Bubbles)

public struct ContentView: View {
    @Bindable var viewModel: LedgerViewModel
    @Environment(\.horizontalSizeClass) private var sizeClass

    public init(viewModel: LedgerViewModel) {
        self.viewModel = viewModel
    }

    public var body: some View {
        Group {
            if sizeClass == .regular {
                iPadWorkspace
            } else {
                iPhoneWorkspace
            }
        }
        .sheet(isPresented: $viewModel.showDisclaimerSheet) {
            ClinicalDisclaimerSheet(viewModel: viewModel)
        }
        .sheet(isPresented: $viewModel.showSyncRoomSheet) {
            CaregiverSyncRoomSheet(viewModel: viewModel)
        }
    }

    // MARK: - iPhone Adaptive TabView Workspace

    private var iPhoneWorkspace: some View {
        VStack(spacing: 0) {
            ClinicalTelemetryBar(viewModel: viewModel)
            Divider()

            TabView(selection: $viewModel.selectedTab) {
                NavigationStack {
                    ScannerView(viewModel: viewModel)
                }
                .tabItem {
                    Label(AppTab.scanner.rawValue, systemImage: AppTab.scanner.systemImage)
                }
                .tag(AppTab.scanner)

                NavigationStack {
                    ReconciliationLedgerView(viewModel: viewModel)
                }
                .tabItem {
                    Label(AppTab.ledger.rawValue, systemImage: AppTab.ledger.systemImage)
                }
                .badge(viewModel.criticalAlertCount)
                .tag(AppTab.ledger)

                NavigationStack {
                    EgressAuditDrawer(viewModel: viewModel)
                }
                .tabItem {
                    Label(AppTab.egressAudit.rawValue, systemImage: AppTab.egressAudit.systemImage)
                }
                .tag(AppTab.egressAudit)

                NavigationStack {
                    BenchmarkModalView(viewModel: viewModel)
                }
                .tabItem {
                    Label(AppTab.benchmark.rawValue, systemImage: AppTab.benchmark.systemImage)
                }
                .tag(AppTab.benchmark)
            }
        }
    }

    // MARK: - iPad / Wide Split-Navigation Clinical Workspace

    private var iPadWorkspace: some View {
        NavigationSplitView {
            List(AppTab.allCases, selection: Binding(
                get: { Optional(viewModel.selectedTab) },
                set: { if let next = $0 { viewModel.selectedTab = next } }
            )) { tab in
                HStack {
                    Label(tab.rawValue, systemImage: tab.systemImage)
                        .font(.headline)
                    Spacer()
                    if tab == .ledger && viewModel.criticalAlertCount > 0 {
                        Text("\(viewModel.criticalAlertCount)")
                            .font(.caption.bold())
                            .foregroundStyle(.white)
                            .padding(.horizontal, 8)
                            .padding(.vertical, 3)
                            .background(MedTheme.criticalCoral, in: Capsule())
                    }
                }
                .tag(tab)
            }
            .navigationTitle("MedLedger Hybrid")
            .safeAreaInset(edge: .bottom) {
                VStack(alignment: .leading, spacing: 6) {
                    Label(viewModel.firebaseManager.appCheckStatus, systemImage: "checkmark.shield.fill")
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                    Button {
                        viewModel.showDisclaimerSheet = true
                    } label: {
                        Label("Clinical Safety Notice (1.4.2)", systemImage: "info.circle")
                            .font(.caption.weight(.medium))
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding()
                .background(.ultraThinMaterial)
            }
        } detail: {
            VStack(spacing: 0) {
                ClinicalTelemetryBar(viewModel: viewModel)
                Divider()
                NavigationStack {
                    switch viewModel.selectedTab {
                    case .scanner:
                        ScannerView(viewModel: viewModel)
                    case .ledger:
                        ReconciliationLedgerView(viewModel: viewModel)
                    case .egressAudit:
                        EgressAuditDrawer(viewModel: viewModel)
                    case .benchmark:
                        BenchmarkModalView(viewModel: viewModel)
                    }
                }
            }
        }
    }
}

// MARK: - Persistent Top Clinical Privacy, Hybrid Status, Room Sync & Airplane Mode Bar

struct ClinicalTelemetryBar: View {
    @Bindable var viewModel: LedgerViewModel

    var body: some View {
        VStack(spacing: 6) {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    // Hardware / Hybrid Tier Pill
                    HStack(spacing: 5) {
                        Image(systemName: viewModel.deviceTierStatus.prefersOnDevice ? "cpu.fill" : "icloud.and.arrow.up.fill")
                            .font(.caption2.bold())
                        Text(viewModel.deviceTierStatus.shortBadge)
                            .font(.caption2.weight(.semibold))
                    }
                    .foregroundStyle(viewModel.deviceTierStatus.prefersOnDevice ? MedTheme.verifiedEmerald : MedTheme.cloudIndigo)
                    .padding(.horizontal, 9)
                    .padding(.vertical, 5)
                    .background(
                        (viewModel.deviceTierStatus.prefersOnDevice ? MedTheme.verifiedEmerald : MedTheme.cloudIndigo).opacity(0.12),
                        in: Capsule()
                    )

                    // Guaranteed Zero PII Egress Pill
                    HStack(spacing: 4) {
                        Image(systemName: "lock.shield.fill")
                            .font(.caption2.bold())
                        Text("PII Egress: \(viewModel.totalPiiBytesSent) B")
                            .font(.system(.caption2, design: .monospaced).bold())
                    }
                    .foregroundStyle(MedTheme.verifiedEmerald)
                    .padding(.horizontal, 9)
                    .padding(.vertical, 5)
                    .background(MedTheme.verifiedEmerald.opacity(0.12), in: Capsule())

                    // Caregiver Sync Room Code Pill (Tap to edit/pair with Chrome Web)
                    Button {
                        viewModel.showSyncRoomSheet = true
                    } label: {
                        HStack(spacing: 4) {
                            Image(systemName: "iphone.and.arrow.left.and.arrow.right")
                                .font(.caption2.bold())
                            Text("Room: \(viewModel.syncRoomCode)")
                                .font(.system(.caption2, design: .monospaced).bold())
                        }
                        .foregroundStyle(MedTheme.deepTeal)
                        .padding(.horizontal, 9)
                        .padding(.vertical, 5)
                        .background(MedTheme.deepTeal.opacity(0.12), in: Capsule())
                    }
                    .buttonStyle(.plain)

                    // Interactive Airplane Mode Toggle Pill
                    Button {
                        withAnimation(.snappy) {
                            viewModel.setAirplaneMode(!viewModel.airplaneMode)
                        }
                    } label: {
                        HStack(spacing: 4) {
                            Image(systemName: viewModel.airplaneMode ? "airplane" : "wifi")
                                .font(.caption2.bold())
                            Text(viewModel.airplaneMode ? "Airplane ON (0 B)" : "Hybrid Online")
                                .font(.caption2.weight(.semibold))
                        }
                        .foregroundStyle(viewModel.airplaneMode ? .white : MedTheme.clinicalSlate)
                        .padding(.horizontal, 10)
                        .padding(.vertical, 5)
                        .background(
                            viewModel.airplaneMode ? MedTheme.warningAmber : Color.primary.opacity(0.08),
                            in: Capsule()
                        )
                    }
                    .buttonStyle(.plain)

                    // Firestore Offline Persistence / Sync Queue Badge
                    HStack(spacing: 4) {
                        Image(systemName: viewModel.firebaseManager.isConfigured ? "externaldrive.badge.checkmark" : "iphone.gen3")
                            .font(.caption2)
                        if viewModel.firebaseManager.pendingSyncCount > 0 {
                            Text("Queued: \(viewModel.firebaseManager.pendingSyncCount)")
                                .font(.system(.caption2, design: .monospaced).bold())
                        } else {
                            Text(viewModel.firebaseManager.syncState.rawValue)
                                .font(.caption2)
                        }
                    }
                    .foregroundStyle(.secondary)
                    .padding(.horizontal, 9)
                    .padding(.vertical, 5)
                    .background(Color.primary.opacity(0.06), in: Capsule())

                    // Guideline 1.4.2 Info Button
                    Button {
                        viewModel.showDisclaimerSheet = true
                    } label: {
                        Image(systemName: "info.circle.fill")
                            .font(.subheadline)
                            .foregroundStyle(MedTheme.deepTeal)
                    }
                    .accessibilityLabel("Clinical safety notice")
                }
                .padding(.horizontal, 14)
            }
        }
        .padding(.vertical, 8)
        .background(.bar)
    }
}

// MARK: - Caregiver Sync Room Pairing Sheet (iPhone <-> Chrome Web)

struct CaregiverSyncRoomSheet: View {
    @Bindable var viewModel: LedgerViewModel
    @Environment(\.dismiss) private var dismiss
    @State private var draftRoomCode: String = ""

    var body: some View {
        NavigationStack {
            Form {
                Section("Cross-Platform Caregiver Sync Room") {
                    VStack(alignment: .leading, spacing: 6) {
                        Label("iPhone SwiftUI ↔ Chrome Web Live Sync", systemImage: "arrow.triangle.2.circlepath.circle.fill")
                            .font(.subheadline.bold())
                            .foregroundStyle(MedTheme.deepTeal)
                        Text("Enter the same room code in the MedLedger Hybrid Chrome Web app to sync anonymized medication records, deterministic alerts, and SHA-256 wire receipts in real time over offline-persistent Firestore.")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }
                    .padding(.vertical, 4)

                    TextField("Room Code (e.g. MED-2026)", text: $draftRoomCode)
                        .font(.system(.body, design: .monospaced).bold())
                        .textInputAutocapitalization(.characters)
                        .autocorrectionDisabled()
                }

                Section("Live Firestore Room Status") {
                    LabeledContent("Active Sync Room") {
                        Text(viewModel.syncRoomCode)
                            .font(.system(.subheadline, design: .monospaced).bold())
                            .foregroundStyle(MedTheme.deepTeal)
                    }
                    LabeledContent("Firestore Path") {
                        Text("syncRooms/\(viewModel.syncRoomCode)")
                            .font(.system(.caption, design: .monospaced))
                            .foregroundStyle(.secondary)
                    }
                    LabeledContent("Realtime Listener") {
                        Text(viewModel.firebaseManager.activeRoomListenersConnected ? "Connected" : "Local Offline Mode")
                            .foregroundStyle(viewModel.firebaseManager.activeRoomListenersConnected ? MedTheme.verifiedEmerald : .secondary)
                    }
                    LabeledContent("PII Synced") {
                        Text("0 Bytes (Strictly Scrubbed)")
                            .font(.system(.caption, design: .monospaced).bold())
                            .foregroundStyle(MedTheme.verifiedEmerald)
                    }
                }
            }
            .navigationTitle("Caregiver Sync Room")
            .navigationBarTitleDisplayMode(.inline)
            .onAppear {
                draftRoomCode = viewModel.syncRoomCode
            }
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Pair Room") {
                        viewModel.updateSyncRoomCode(draftRoomCode)
                        dismiss()
                    }
                    .bold()
                }
            }
        }
    }
}

// MARK: - Guideline 1.4.2 Non-Diagnostic Clinical Safety & Firebase Status Sheet

struct ClinicalDisclaimerSheet: View {
    @Bindable var viewModel: LedgerViewModel
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            List {
                Section("Non-Diagnostic Clinical Decision Support (App Store 1.4.2)") {
                    VStack(alignment: .leading, spacing: 8) {
                        Label("Medication Organization & Safety Verification Only", systemImage: "cross.case.fill")
                            .font(.headline)
                            .foregroundStyle(MedTheme.deepTeal)
                        Text("MedLedger Hybrid helps caregivers compare hospital discharge sheets against home pill bottles using local Apple Vision PII redaction, on-device Apple Foundation Models, and deterministic RxNorm dosage arithmetic.")
                            .font(.subheadline)
                        Text("This application does NOT diagnose medical conditions or prescribe treatment. Always verify any dosage changes, duplicate ingredients, or drug interactions with a licensed pharmacist or prescribing clinician before modifying therapy.")
                            .font(.subheadline.weight(.medium))
                            .foregroundStyle(MedTheme.criticalCoral)
                    }
                    .padding(.vertical, 4)
                }

                Section("Firebase & Security Telemetry") {
                    LabeledContent("Firebase Config") {
                        Text(viewModel.firebaseManager.isConfigured ? "GoogleService-Info.plist Loaded" : "Local Simulator Mode")
                            .foregroundStyle(viewModel.firebaseManager.isConfigured ? MedTheme.verifiedEmerald : .secondary)
                    }
                    LabeledContent("App Check") {
                        Text(viewModel.firebaseManager.appCheckStatus)
                            .font(.caption)
                            .multilineTextAlignment(.trailing)
                    }
                    LabeledContent("Sync Room") {
                        Text(viewModel.syncRoomCode)
                            .font(.system(.caption, design: .monospaced).bold())
                    }
                    LabeledContent("Remote Config") {
                        Text(viewModel.firebaseManager.remoteConfig.sourceLabel)
                            .font(.caption)
                    }
                    LabeledContent("Cloud Gemini Model") {
                        Text(viewModel.firebaseManager.remoteConfig.cloudModelName)
                            .font(.system(.caption, design: .monospaced))
                    }
                    LabeledContent("Gemini TTS Model") {
                        Text(viewModel.firebaseManager.remoteConfig.ttsModelName)
                            .font(.system(.caption, design: .monospaced))
                    }
                    LabeledContent("Acetaminophen Ceiling") {
                        Text("\(Int(viewModel.firebaseManager.remoteConfig.acetaminophenCeilingMg)) mg / 24h")
                            .font(.system(.caption, design: .monospaced).bold())
                    }
                    LabeledContent("Ibuprofen Ceiling") {
                        Text("\(Int(viewModel.firebaseManager.remoteConfig.ibuprofenCeilingMg)) mg / 24h")
                            .font(.system(.caption, design: .monospaced).bold())
                    }
                }
            }
            .navigationTitle("Clinical Safety & Config")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { dismiss() }
                }
            }
        }
    }
}
