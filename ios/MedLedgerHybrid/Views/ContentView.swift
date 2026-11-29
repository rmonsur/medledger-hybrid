import SwiftUI
import UIKit

// MARK: - MedLedger Hybrid "Dose" Adaptive Design Tokens (Light + Dark >= 4.5:1 Contrast)

public typealias DoseTheme = MedTheme

public enum MedTheme {
    private static func adaptive(light: UIColor, dark: UIColor) -> Color {
        Color(uiColor: UIColor { @Sendable traits in
            traits.userInterfaceStyle == .dark ? dark : light
        })
    }

    // Surfaces (Warm morning paper in light mode, deep calm pine in dark mode)
    public static let paper = adaptive(
        light: UIColor(red: 250 / 255, green: 248 / 255, blue: 244 / 255, alpha: 1), // #FAF8F4
        dark: UIColor(red: 15 / 255, green: 22 / 255, blue: 20 / 255, alpha: 1)     // #0F1614
    )
    public static let cardBackground = adaptive(
        light: UIColor(red: 255 / 255, green: 255 / 255, blue: 255 / 255, alpha: 1), // #FFFFFF
        dark: UIColor(red: 24 / 255, green: 35 / 255, blue: 32 / 255, alpha: 1)      // #182320
    )
    public static let surface = cardBackground
    public static let subtleSurface = adaptive(
        light: UIColor(red: 242 / 255, green: 239 / 255, blue: 233 / 255, alpha: 1), // #F2EFE9
        dark: UIColor(red: 32 / 255, green: 47 / 255, blue: 43 / 255, alpha: 1)      // #202F2B
    )
    public static let clinicalSurface = paper

    // Typography Ink (Green-black ink in light, soft daylight ink in dark)
    public static let ink = adaptive(
        light: UIColor(red: 21 / 255, green: 34 / 255, blue: 30 / 255, alpha: 1),  // #15221E
        dark: UIColor(red: 242 / 255, green: 247 / 255, blue: 245 / 255, alpha: 1) // #F2F7F5
    )
    public static let secondaryInk = adaptive(
        light: UIColor(red: 75 / 255, green: 94 / 255, blue: 87 / 255, alpha: 1),   // #4B5E57
        dark: UIColor(red: 165 / 255, green: 186 / 255, blue: 179 / 255, alpha: 1)  // #A5BAB3
    )
    public static let clinicalSlate = Color(red: 21 / 255, green: 34 / 255, blue: 30 / 255) // #15221E

    // One Pharmacy Emerald accent (light #0E7A5F, dark #2AC299 for crisp readability)
    public static let pharmacyGreen = adaptive(
        light: UIColor(red: 14 / 255, green: 122 / 255, blue: 95 / 255, alpha: 1),  // #0E7A5F
        dark: UIColor(red: 42 / 255, green: 194 / 255, blue: 153 / 255, alpha: 1)   // #2AC299
    )
    public static let accent = pharmacyGreen
    public static let pharmacyGreenSolid = Color(red: 14 / 255, green: 122 / 255, blue: 95 / 255) // #0E7A5F
    public static let accentSolid = pharmacyGreenSolid
    public static let pharmacyGreenDeep = Color(red: 10 / 255, green: 95 / 255, blue: 73 / 255)   // #0A5F49
    public static let softMint = adaptive(
        light: UIColor(red: 230 / 255, green: 244 / 255, blue: 239 / 255, alpha: 1), // #E6F4EF
        dark: UIColor(red: 22 / 255, green: 58 / 255, blue: 48 / 255, alpha: 1)      // #163A30
    )

    // Backwards-compatible semantic aliases
    public static let deepTeal = pharmacyGreen
    public static let verifiedEmerald = pharmacyGreen
    public static let vibrantTeal = Color(red: 36 / 255, green: 184 / 255, blue: 146 / 255)

    // Calm Clinical Semantic Signals (Danger Crimson strictly for clinical hazards)
    public static let crimson = adaptive(
        light: UIColor(red: 192 / 255, green: 41 / 255, blue: 43 / 255, alpha: 1),  // #C0292B
        dark: UIColor(red: 242 / 255, green: 95 / 255, blue: 97 / 255, alpha: 1)    // #F25F61
    )
    public static let danger = crimson
    public static let dangerSolid = Color(red: 192 / 255, green: 41 / 255, blue: 43 / 255) // #C0292B
    public static let softCrimson = adaptive(
        light: UIColor(red: 253 / 255, green: 236 / 255, blue: 236 / 255, alpha: 1), // #FDECEC
        dark: UIColor(red: 59 / 255, green: 26 / 255, blue: 27 / 255, alpha: 1)      // #3B1A1B
    )
    public static let criticalCoral = crimson

    public static let warningAmber = adaptive(
        light: UIColor(red: 180 / 255, green: 83 / 255, blue: 9 / 255, alpha: 1),   // #B45309
        dark: UIColor(red: 245 / 255, green: 158 / 255, blue: 11 / 255, alpha: 1)   // #F59E0B
    )
    public static let warningAmberSolid = Color(red: 180 / 255, green: 83 / 255, blue: 9 / 255)
    public static let softAmber = adaptive(
        light: UIColor(red: 254 / 255, green: 243 / 255, blue: 199 / 255, alpha: 1), // #FEF3C7
        dark: UIColor(red: 58 / 255, green: 43 / 255, blue: 18 / 255, alpha: 1)      // #3A2B12
    )
    public static let cloudIndigo = adaptive(
        light: UIColor(red: 67 / 255, green: 56 / 255, blue: 202 / 255, alpha: 1),  // #4338CA
        dark: UIColor(red: 129 / 255, green: 140 / 255, blue: 248 / 255, alpha: 1)  // #818CF8
    )

    // Hairline Borders & Soft Elevation
    public static let borderSubtle = adaptive(
        light: UIColor(red: 227 / 255, green: 223 / 255, blue: 214 / 255, alpha: 1), // #E3DFD6
        dark: UIColor(red: 42 / 255, green: 59 / 255, blue: 54 / 255, alpha: 1)      // #2A3B36
    )
    public static let cardShadow = Color.black.opacity(0.06)

    // Concentric Geometry & 8pt Spacing Rhythm
    public static let outerRadius: CGFloat = 20
    public static let cardRadius: CGFloat = 16
    public static let innerRadius: CGFloat = 12
    public static let spaceXS: CGFloat = 8
    public static let spaceSM: CGFloat = 12
    public static let spaceMD: CGFloat = 16
    public static let spaceLG: CGFloat = 24
}

// MARK: - Shared SwiftPieces "Dose" Style Presets (Overrides Default Signal Red -> Pharmacy Emerald)

public enum DosePiecesStyle {
    public static let segments = GlassSegmentsStyle(
        track: DoseTheme.subtleSurface,
        ink: DoseTheme.secondaryInk,
        selectedInk: .white,
        indicatorTint: DoseTheme.accentSolid,
        indicatorSurface: DoseTheme.accentSolid,
        font: .subheadline.weight(.semibold)
    )

    public static let segmentsCompact = GlassSegmentsStyle(
        track: DoseTheme.subtleSurface,
        ink: DoseTheme.secondaryInk,
        selectedInk: .white,
        indicatorTint: DoseTheme.accentSolid,
        indicatorSurface: DoseTheme.accentSolid,
        font: .caption.weight(.semibold)
    )

    public static let primaryButton = ElasticButton.Style(
        fill: DoseTheme.accentSolid,
        ink: .white,
        radius: 14,
        height: 46,
        padding: 18,
        depth: true
    )

    public static let dangerButton = ElasticButton.Style(
        fill: DoseTheme.dangerSolid,
        ink: .white,
        radius: 14,
        height: 48,
        padding: 18,
        depth: true
    )

    public static let softEmeraldButton = ElasticButton.Style(
        fill: DoseTheme.softMint,
        ink: DoseTheme.accent,
        radius: 12,
        height: 44,
        padding: 14,
        depth: false
    )

    public static let neutralButton = ElasticButton.Style(
        fill: DoseTheme.subtleSurface,
        ink: DoseTheme.ink,
        radius: 12,
        height: 44,
        padding: 14,
        depth: false
    )

    public static let whiteHeroButton = ElasticButton.Style(
        fill: .white,
        ink: DoseTheme.pharmacyGreenDeep,
        radius: 12,
        height: 48,
        padding: 16,
        depth: false
    )

    public static let liquidSwitch = LiquidSwitchStyle(
        onTint: DoseTheme.accentSolid,
        thumb: .white,
        symbol: DoseTheme.accentSolid,
        label: DoseTheme.ink,
        font: .subheadline.weight(.semibold)
    )

    public static let statusMorph = StatusMorph.Style(
        success: DoseTheme.accentSolid,
        failure: DoseTheme.dangerSolid,
        ink: .white,
        stroke: DoseTheme.accent,
        track: DoseTheme.borderSubtle,
        muted: DoseTheme.secondaryInk,
        text: DoseTheme.ink
    )

    public static let odometer = OdometerStyle(
        up: DoseTheme.dangerSolid,
        down: DoseTheme.accentSolid,
        ink: .white,
        muted: DoseTheme.secondaryInk,
        dimsFraction: false,
        tintsWhileRolling: false
    )

    public static let liveStat = LiveStatStyle(
        background: .clear,
        text: DoseTheme.ink,
        muted: DoseTheme.secondaryInk,
        line: DoseTheme.accent,
        accent: DoseTheme.accentSolid,
        up: DoseTheme.accentSolid,
        down: DoseTheme.dangerSolid,
        chipInk: .white,
        numeralSize: 28
    )

    public static let glassCard = GlassSurface.Style(
        tintAmount: 0.72,
        specular: 0.45,
        shadow: 0.06,
        pressedScale: 0.985,
        solidFill: DoseTheme.surface
    )

    public static var swipeRow: SwipeActionRowStyle {
        var style = SwipeActionRowStyle()
        style.surface = DoseTheme.surface
        style.tileInk = .white
        style.cornerRadius = DoseTheme.cardRadius
        style.tileWidth = 74
        style.tileGap = 6
        return style
    }

    public static var timeline: StatusTimeline.Style {
        var style = StatusTimeline.Style()
        style.current = DoseTheme.accentSolid
        style.complete = DoseTheme.accentSolid
        style.failed = DoseTheme.dangerSolid
        style.ink = .white
        style.text = DoseTheme.ink
        style.muted = DoseTheme.secondaryInk
        style.surface = DoseTheme.surface
        return style
    }

    public static let motionCard = MotionCard<EmptyView>.Style(
        fill: DoseTheme.surface,
        foreground: DoseTheme.ink,
        sheen: 0.15,
        shadowOpacity: 0.08,
        pressScale: 0.98
    )
}

// MARK: - Root Adaptive Clinical Workspace (Calm Dose + SwiftPieces Architecture)

public struct ContentView: View {
    @Bindable var viewModel: LedgerViewModel
    @Environment(\.horizontalSizeClass) private var sizeClass
    @Environment(\.scenePhase) private var scenePhase
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    public init(viewModel: LedgerViewModel) {
        self.viewModel = viewModel
    }

    public var body: some View {
        ZStack {
            Group {
                if viewModel.activeUseCase == nil {
                    OnboardingView(viewModel: viewModel)
                        .transition(.opacity)
                } else if sizeClass == .regular {
                    iPadWorkspace
                        .transition(.opacity)
                } else {
                    iPhoneWorkspace
                        .transition(.opacity)
                }
            }
            .animation(reduceMotion ? nil : .spring(duration: 0.32, bounce: 0.12), value: viewModel.activeUseCase == nil)

            // Non-destructive floating Undo banner (Book Two: Feedback & Reinforcement)
            if let undoBanner = viewModel.pendingUndoBanner {
                VStack {
                    Spacer()
                    DoseUndoToast(
                        banner: undoBanner,
                        onUndo: {
                            withAnimation(reduceMotion ? nil : .spring(response: 0.35, dampingFraction: 0.82)) {
                                viewModel.undoLastMedicationAction()
                            }
                        },
                        onDismiss: {
                            withAnimation(reduceMotion ? nil : .easeOut(duration: 0.2)) {
                                viewModel.dismissUndoBanner()
                            }
                        }
                    )
                    .padding(.bottom, viewModel.activeUseCase == nil ? 16 : 60)
                }
                .zIndex(20)
            }

            // App Switcher Privacy Shield (Book Four: Security & Privacy)
            if scenePhase != .active {
                DoseAppSwitcherPrivacyOverlay()
                    .transition(.opacity)
                    .zIndex(50)
            }
        }
        .animation(reduceMotion ? nil : .spring(duration: 0.28, bounce: 0.1), value: viewModel.pendingUndoBanner?.id)
        .animation(reduceMotion ? nil : .easeInOut(duration: 0.2), value: scenePhase == .active)
        .onChange(of: viewModel.selectedTab) { _, _ in
            DoseHaptics.selection()
        }
        // Tie Firestore realtime listener lifecycle to room identity via `.task(id:)` (never `.onDisappear`)
        // per `firebase-firestore/references/standard/ios_setup.md` Section 5.
        .task(id: viewModel.syncRoomCode) {
            viewModel.bindSyncRoomListener(roomCode: viewModel.syncRoomCode)
        }
        .tint(DoseTheme.accent)
        .sheet(isPresented: $viewModel.showDisclaimerSheet) {
            ClinicalDisclaimerSheet(viewModel: viewModel)
        }
        .sheet(isPresented: $viewModel.showSyncRoomSheet) {
            CaregiverSyncRoomSheet(viewModel: viewModel)
        }
    }

    // MARK: - iPhone Adaptive TabView Workspace (4 Clean Tabs: Scan · Ledger · Travel · Privacy)

    private var iPhoneWorkspace: some View {
        VStack(spacing: 0) {
            DoseStatusBar(viewModel: viewModel)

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
                    TravelModeView(viewModel: viewModel)
                }
                .tabItem {
                    Label(AppTab.travel.rawValue, systemImage: AppTab.travel.systemImage)
                }
                .tag(AppTab.travel)

                NavigationStack {
                    EgressAuditDrawer(viewModel: viewModel)
                }
                .tabItem {
                    Label(AppTab.egressAudit.rawValue, systemImage: AppTab.egressAudit.systemImage)
                }
                .tag(AppTab.egressAudit)
            }
        }
        .background(DoseTheme.paper.ignoresSafeArea())
    }

    // MARK: - iPad / Wide Split-Navigation Workspace

    private var iPadWorkspace: some View {
        NavigationSplitView {
            List(AppTab.allCases, selection: Binding(
                get: { Optional(viewModel.selectedTab) },
                set: { if let next = $0 { viewModel.selectedTab = next } }
            )) { tab in
                HStack {
                    Label(tab.rawValue, systemImage: tab.systemImage)
                        .font(.body.weight(.medium))
                    Spacer()
                    if tab == .ledger && viewModel.criticalAlertCount > 0 {
                        Text("\(viewModel.criticalAlertCount)")
                            .font(.caption.bold())
                            .foregroundStyle(.white)
                            .padding(.horizontal, 8)
                            .padding(.vertical, 3)
                            .background(DoseTheme.danger, in: Capsule())
                    }
                }
                .tag(tab)
            }
            .navigationTitle("MedLedger")
            .safeAreaInset(edge: .bottom) {
                VStack(spacing: 4) {
                    Button {
                        viewModel.returnToOnboarding()
                    } label: {
                        Label("All checks", systemImage: "chevron.left")
                            .font(.subheadline.weight(.medium))
                            .foregroundStyle(DoseTheme.ink)
                            .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                            .padding(.horizontal, 16)
                    }
                    Button {
                        viewModel.showDisclaimerSheet = true
                    } label: {
                        Label("Safety & config", systemImage: "info.circle")
                            .font(.subheadline.weight(.medium))
                            .foregroundStyle(DoseTheme.accent)
                            .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                            .padding(.horizontal, 16)
                    }
                }
                .background(DoseTheme.paper)
            }
        } detail: {
            VStack(spacing: 0) {
                DoseStatusBar(viewModel: viewModel)
                NavigationStack {
                    switch viewModel.selectedTab {
                    case .scanner:
                        ScannerView(viewModel: viewModel)
                    case .ledger:
                        ReconciliationLedgerView(viewModel: viewModel)
                    case .travel:
                        TravelModeView(viewModel: viewModel)
                    case .egressAudit:
                        EgressAuditDrawer(viewModel: viewModel)
                    }
                }
            }
            .background(DoseTheme.paper.ignoresSafeArea())
        }
    }
}

// MARK: - Calm 44pt Top Status Bar (Checks Back Button + StatusMorph Privacy Indicator + Room Pill + Menu)

struct DoseStatusBar: View {
    @Bindable var viewModel: LedgerViewModel

    private var morphState: StatusMorph.State {
        if viewModel.isScanning { return .loading }
        if viewModel.isTamperSimulationActive { return .failure }
        return .success
    }

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 8) {
                // Leading subtle back button to switch use cases anytime
                Button {
                    withAnimation(.spring(duration: 0.3, bounce: 0.1)) {
                        viewModel.returnToOnboarding()
                    }
                } label: {
                    HStack(spacing: 3) {
                        Image(systemName: "chevron.left")
                            .font(.caption.weight(.bold))
                        Text("Checks")
                            .font(.caption.weight(.semibold))
                    }
                    .foregroundStyle(DoseTheme.secondaryInk)
                    .padding(.horizontal, 8)
                    .frame(minHeight: 44)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.elastic)
                .accessibilityLabel("Return to task selector")

                // Subtle StatusMorph privacy signal (never clips)
                HStack(spacing: 6) {
                    StatusMorph(
                        state: morphState,
                        size: 16,
                        lineWidth: 2,
                        tint: viewModel.airplaneMode ? DoseTheme.warningAmber : DoseTheme.accentSolid,
                        pops: false,
                        style: DosePiecesStyle.statusMorph
                    )
                    .accessibilityHidden(true)

                    Text(
                        viewModel.isScanning
                            ? "Checking…"
                            : (viewModel.airplaneMode
                               ? "Offline · 0 B"
                               : "\(viewModel.totalPiiBytesSent) B private · \(viewModel.deviceTierStatus.prefersOnDevice ? "Local" : "Hybrid")")
                    )
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(
                        viewModel.isTamperSimulationActive
                            ? DoseTheme.danger
                            : (viewModel.airplaneMode ? DoseTheme.warningAmber : DoseTheme.accent)
                    )
                    .lineLimit(1)
                    .minimumScaleFactor(0.75)
                }

                Spacer(minLength: 6)

                // Right controls: Compact Room Sync pill + Clean Overflow Menu (44pt accessible hits)
                HStack(spacing: 2) {
                    Button {
                        viewModel.showSyncRoomSheet = true
                    } label: {
                        HStack(spacing: 5) {
                            Circle()
                                .fill(viewModel.firebaseManager.pendingSyncCount > 0 ? DoseTheme.warningAmber : DoseTheme.accent)
                                .frame(width: 6, height: 6)
                                .accessibilityHidden(true)
                            Text(viewModel.syncRoomCode)
                                .font(.system(.caption, design: .monospaced).weight(.semibold))
                                .foregroundStyle(DoseTheme.ink)
                        }
                        .padding(.horizontal, 9)
                        .padding(.vertical, 6)
                        .background(DoseTheme.surface, in: Capsule())
                        .overlay(Capsule().strokeBorder(DoseTheme.borderSubtle, lineWidth: 1))
                        .frame(minHeight: 44)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.elastic)
                    .accessibilityLabel("Caregiver sync room \(viewModel.syncRoomCode)")

                    Menu {
                        Section("Switch task") {
                            Button {
                                viewModel.returnToOnboarding()
                            } label: {
                                Label("All checks (Home)", systemImage: "square.grid.2x2")
                            }
                        }

                        Section("Network & Sync") {
                            Button {
                                withAnimation(.snappy) {
                                    viewModel.setAirplaneMode(!viewModel.airplaneMode)
                                }
                            } label: {
                                Label(
                                    viewModel.airplaneMode ? "Turn Off Airplane Mode" : "Enable Airplane Mode (0 B)",
                                    systemImage: viewModel.airplaneMode ? "wifi" : "airplane"
                                )
                            }

                            Button {
                                viewModel.showSyncRoomSheet = true
                            } label: {
                                Label("Caregiver Sync Room (\(viewModel.syncRoomCode))", systemImage: "iphone.and.arrow.left.and.arrow.right")
                            }
                        }

                        Section("Status") {
                            Label(
                                viewModel.firebaseManager.pendingSyncCount > 0
                                    ? "Offline queue: \(viewModel.firebaseManager.pendingSyncCount) pending"
                                    : viewModel.firebaseManager.syncState.rawValue,
                                systemImage: "externaldrive.badge.checkmark"
                            )
                            Button {
                                viewModel.showDisclaimerSheet = true
                            } label: {
                                Label("Safety & Firebase Config", systemImage: "info.circle")
                            }
                        }
                    } label: {
                        Image(systemName: "ellipsis.circle")
                            .font(.title3)
                            .foregroundStyle(DoseTheme.ink)
                            .frame(width: 44, height: 44)
                            .contentShape(Rectangle())
                    }
                    .accessibilityLabel("Privacy, Airplane Mode, and settings menu")
                }
            }
            .padding(.horizontal, 10)
            .frame(height: 44)
            .background(DoseTheme.paper)

            Rectangle()
                .fill(DoseTheme.borderSubtle)
                .frame(height: 0.5)
        }
    }
}

// MARK: - Caregiver Sync Room Pairing Sheet (iPhone <-> Chrome Web + LiquidSwitch Offline Mode)

struct CaregiverSyncRoomSheet: View {
    @Bindable var viewModel: LedgerViewModel
    @Environment(\.dismiss) private var dismiss
    @State private var draftRoomCode: String = ""

    private var airplaneBinding: Binding<Bool> {
        Binding(
            get: { viewModel.airplaneMode },
            set: { viewModel.setAirplaneMode($0) }
        )
    }

    var body: some View {
        NavigationStack {
            Form {
                Section("Family sync room") {
                    VStack(alignment: .leading, spacing: 6) {
                        Label("iPhone ↔ Chrome Web live sync", systemImage: "arrow.triangle.2.circlepath.circle.fill")
                            .font(.subheadline.bold())
                            .foregroundStyle(DoseTheme.accent)
                        Text("Enter the same code in the Chrome web companion to share anonymized medications, safety alerts, and privacy receipts over offline-persistent Firestore.")
                            .font(.caption)
                            .foregroundStyle(DoseTheme.secondaryInk)
                    }
                    .padding(.vertical, 4)

                    TextField("Room code (e.g. MED-2026)", text: $draftRoomCode)
                        .font(.system(.body, design: .monospaced).bold())
                        .textInputAutocapitalization(.characters)
                        .autocorrectionDisabled()
                }

                Section("Offline isolation") {
                    LiquidSwitch(
                        "Airplane Mode (0 B network)",
                        isOn: airplaneBinding,
                        symbol: "airplane",
                        style: DosePiecesStyle.liquidSwitch
                    )
                }

                Section("Connection status") {
                    LabeledContent("Active room") {
                        Text(viewModel.syncRoomCode)
                            .font(.system(.subheadline, design: .monospaced).bold())
                            .foregroundStyle(DoseTheme.accent)
                    }
                    LabeledContent("Firestore path") {
                        Text("syncRooms/\(viewModel.syncRoomCode)")
                            .font(.system(.caption, design: .monospaced))
                            .foregroundStyle(DoseTheme.secondaryInk)
                    }
                    LabeledContent("Realtime listener") {
                        Text(viewModel.firebaseManager.activeRoomListenersConnected ? "Connected" : "Local offline mode")
                            .foregroundStyle(viewModel.firebaseManager.activeRoomListenersConnected ? DoseTheme.accent : DoseTheme.secondaryInk)
                    }
                    LabeledContent("Personal data synced") {
                        Text("0 bytes (scrubbed locally)")
                            .font(.system(.caption, design: .monospaced).bold())
                            .foregroundStyle(DoseTheme.accent)
                    }
                }
            }
            .navigationTitle("Caregiver sync room")
            .navigationBarTitleDisplayMode(.inline)
            .onAppear {
                draftRoomCode = viewModel.syncRoomCode
            }
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Pair") {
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

    private var airplaneBinding: Binding<Bool> {
        Binding(
            get: { viewModel.airplaneMode },
            set: { viewModel.setAirplaneMode($0) }
        )
    }

    var body: some View {
        NavigationStack {
            List {
                Section("Safety notice (App Store 1.4.2)") {
                    VStack(alignment: .leading, spacing: 8) {
                        Label("Medication organization only", systemImage: "cross.case.fill")
                            .font(.headline)
                            .foregroundStyle(DoseTheme.accent)
                        Text("MedLedger helps families compare hospital discharge papers, home pill bottles, and international packs across 7 jurisdictions (US · IN · UK · EU · CN · BD · SG) using on-device optical redaction and deterministic RxNorm dosage arithmetic.")
                            .font(.subheadline)
                            .foregroundStyle(DoseTheme.ink)
                        Text("This app does not diagnose medical conditions or prescribe treatment. Always confirm dosage changes, duplicate ingredients, or drug interactions with a pharmacist or doctor.")
                            .font(.subheadline.weight(.medium))
                            .foregroundStyle(DoseTheme.danger)
                    }
                    .padding(.vertical, 4)
                }

                Section("Privacy & offline controls") {
                    LiquidSwitch(
                        "Airplane Mode (0 B network)",
                        isOn: airplaneBinding,
                        symbol: "airplane",
                        style: DosePiecesStyle.liquidSwitch
                    )
                }

                Section("Firebase & model settings") {
                    LabeledContent("Firebase config") {
                        Text(viewModel.firebaseManager.isConfigured ? "GoogleService-Info.plist loaded" : "Local simulator mode")
                            .foregroundStyle(viewModel.firebaseManager.isConfigured ? DoseTheme.accent : DoseTheme.secondaryInk)
                    }
                    LabeledContent("App Check") {
                        Text(viewModel.firebaseManager.appCheckStatus)
                            .font(.caption)
                            .multilineTextAlignment(.trailing)
                    }
                    LabeledContent("Sync room") {
                        Text(viewModel.syncRoomCode)
                            .font(.system(.caption, design: .monospaced).bold())
                    }
                    LabeledContent("Remote Config") {
                        Text(viewModel.firebaseManager.remoteConfig.sourceLabel)
                            .font(.caption)
                    }
                    LabeledContent("Cloud Gemini model") {
                        Text(viewModel.firebaseManager.remoteConfig.cloudModelName)
                            .font(.system(.caption, design: .monospaced))
                    }
                    LabeledContent("Gemini TTS model") {
                        Text(viewModel.firebaseManager.remoteConfig.ttsModelName)
                            .font(.system(.caption, design: .monospaced))
                    }
                    LabeledContent("Acetaminophen ceiling") {
                        Text("\(Int(viewModel.firebaseManager.remoteConfig.acetaminophenCeilingMg)) mg / 24h")
                            .font(.system(.caption, design: .monospaced).bold())
                    }
                    LabeledContent("Ibuprofen ceiling") {
                        Text("\(Int(viewModel.firebaseManager.remoteConfig.ibuprofenCeilingMg)) mg / 24h")
                            .font(.system(.caption, design: .monospaced).bold())
                    }
                }
            }
            .navigationTitle("Safety & config")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { dismiss() }
                }
            }
        }
    }
}
