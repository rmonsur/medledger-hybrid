import SwiftUI

/// Screen 2: Serene "Dose" Medication Ledger + SwiftPieces
/// Leads with ONE calm Daily Safety Card (`Odometer` rolling `5,300 → 1,300` / `5,290 → 1,300` + `ElasticButton` Hold CTA),
/// embeds the 24-hour Swift Charts `ToxicityTimelineView`, uses `GlassSegments` 5-language picker (`EN / ES / 中文 / বাংলা / VI`)
/// and `ElasticButton` inside alert cards, wraps medication rows in `SwipeActionRow` (plus visible `Active`/`Held` toggle),
/// and renders a quiet inline international Equivalence Pill (`BD · Paracetamol ≡ US Tylenol · SG Panadol`).
public struct ReconciliationLedgerView: View {
    @Bindable var viewModel: LedgerViewModel
    @Environment(\.horizontalSizeClass) private var sizeClass
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    public init(viewModel: LedgerViewModel) {
        self.viewModel = viewModel
    }

    public var body: some View {
        ScrollView {
            VStack(spacing: 20) {
                if viewModel.activeUseCase == .disaster {
                    disasterBlackoutBanner
                    DualPrescriptionCompareCard(viewModel: viewModel, mode: .disaster)
                } else if viewModel.slot1Preview != nil || viewModel.slot2Preview != nil {
                    DualPrescriptionCompareCard(viewModel: viewModel, mode: .discharge)
                }

                dailySafetyCard

                if viewModel.medications.isEmpty {
                    emptyLedgerState
                } else {
                    if viewModel.hasUnverifiedActiveItems {
                        unverifiedLabelReviewCard
                    }

                    if viewModel.cumulativeAcetaminophenMg > 0 || viewModel.cumulativeIbuprofenMg > 0 || viewModel.medications.contains(where: { $0.held }) {
                        ToxicityTimelineView(viewModel: viewModel)
                    }

                    if !viewModel.alerts.isEmpty {
                        alertsSection
                    }

                    splitPaneMedicationColumns
                }
            }
            .padding(DoseTheme.spaceMD)
        }
        .background(DoseTheme.paper.ignoresSafeArea())
        .navigationTitle("Ledger")
        .navigationBarTitleDisplayMode(.large)
        .toolbar {
            ToolbarItemGroup(placement: .topBarTrailing) {
                if viewModel.canUndoMedicationAction {
                    Button {
                        withAnimation(reduceMotion ? nil : .spring(response: 0.35, dampingFraction: 0.82)) {
                            viewModel.undoLastMedicationAction()
                        }
                    } label: {
                        Image(systemName: "arrow.uturn.backward.circle")
                    }
                    .keyboardShortcut("z", modifiers: .command)
                    .accessibilityLabel("Undo last medication change")
                }
                if !viewModel.medications.isEmpty {
                    Button(role: .destructive) {
                        withAnimation(reduceMotion ? nil : .default) { viewModel.clearLedger() }
                    } label: {
                        Image(systemName: "trash")
                    }
                    .accessibilityLabel("Clear ledger")
                }
                Button {
                    Task { await viewModel.runFlagshipNorcoTylenolScenario() }
                } label: {
                    Text("Demo")
                        .font(.subheadline.weight(.semibold))
                }
                .disabled(viewModel.isScanning)
            }
        }
    }

    // MARK: - Disaster & Blackout Aid Context Banner

    private var disasterBlackoutBanner: some View {
        let isOffline = viewModel.airplaneMode || viewModel.isDeviceNetworkOffline
        let statusHeadline: String
        if viewModel.isDeviceNetworkOffline {
            statusHeadline = "Wi-Fi Disconnected · 0 B Network"
        } else if viewModel.airplaneMode {
            statusHeadline = "Blackout Mode · 0 B Network"
        } else {
            statusHeadline = "Signal Restored · Sync Active"
        }
        return VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 8) {
                Image(systemName: isOffline ? "wifi.slash" : "wifi")
                    .font(.subheadline.weight(.bold))
                    .foregroundStyle(isOffline ? DoseTheme.warningAmber : DoseTheme.accent)
                Text(statusHeadline)
                    .font(.subheadline.weight(.bold))
                    .foregroundStyle(isOffline ? DoseTheme.warningAmber : DoseTheme.accent)
                Spacer()
            }

            Text("Checking chronic Coumadin 5 mg against donated relief packs from France (Doliprane), India (Combiflam), and Singapore/UK (Cardiprin) with zero Wi-Fi.")
                .font(.subheadline)
                .lineSpacing(3)
                .foregroundStyle(DoseTheme.ink)
                .fixedSize(horizontal: false, vertical: true)

            HStack(spacing: 10) {
                Button {
                    viewModel.setAirplaneMode(!viewModel.airplaneMode)
                } label: {
                    Label(
                        isOffline ? "Simulate signal restored" : "Re-enter blackout",
                        systemImage: isOffline ? "wifi" : "wifi.slash"
                    )
                    .font(.footnote.weight(.semibold))
                }
                .buttonStyle(.elastic(DosePiecesStyle.neutralButton))

                Button {
                    Task { await viewModel.runDisasterBlackoutScenario() }
                } label: {
                    Label("Re-run kit", systemImage: "arrow.clockwise")
                        .font(.footnote.weight(.semibold))
                }
                .buttonStyle(.elastic(DosePiecesStyle.neutralButton))
                .disabled(viewModel.isScanning)
            }
        }
        .padding(16)
        .background(
            (isOffline ? DoseTheme.softAmber : DoseTheme.softMint),
            in: RoundedRectangle(cornerRadius: DoseTheme.outerRadius, style: .continuous)
        )
        .doseCardBorder(
            cornerRadius: DoseTheme.outerRadius,
            accentColor: (isOffline ? DoseTheme.warningAmber : DoseTheme.accent).opacity(0.4),
            isEmphasized: false
        )
    }

    // MARK: - ONE Serene Daily Safety Card (SwiftPieces Odometer + ElasticButton)

    private var dailySafetyCard: some View {
        let current = viewModel.cumulativeAcetaminophenMg
        let ceiling = max(1, viewModel.acetaminophenCeilingMg)
        let progress = min(1.0, current / ceiling)
        let isExceeded = current > ceiling
        let isWarning = current >= ceiling * 0.75 && !isExceeded
        let needsReview = viewModel.hasUnverifiedActiveItems

        let barColor: Color = isExceeded
            ? DoseTheme.danger
            : ((isWarning || needsReview) ? DoseTheme.warningAmber : DoseTheme.accent)

        let overage = Int(max(0, current - ceiling))

        return VStack(alignment: .leading, spacing: 14) {
            AdaptableStack(horizontalAlignment: .leading, verticalAlignment: .center, spacing: 8) {
                Text("Daily acetaminophen")
                    .font(.headline)
                    .foregroundStyle(DoseTheme.ink)
                Spacer()
                if isExceeded {
                    DoseStatusPill("Over limit", systemImage: "exclamationmark.octagon.fill", tone: .danger)
                } else if needsReview {
                    DoseStatusPill("Needs review", systemImage: "exclamationmark.triangle.fill", tone: .warning)
                } else if current > 0 {
                    DoseStatusPill(
                        isWarning ? "Near limit" : "Safe",
                        systemImage: isWarning ? "exclamationmark.triangle.fill" : "checkmark.circle.fill",
                        tone: isWarning ? .warning : .safe
                    )
                }
            }

            // Rolling SwiftPieces Odometer for cumulative daily mg total (e.g., 5,300 -> 1,300 or 5,290 -> 1,300)
            AdaptableStack(horizontalAlignment: .leading, verticalAlignment: .firstTextBaseline, spacing: 6) {
                Odometer(
                    value: current,
                    showsDelta: true,
                    ticksOnSettle: true,
                    style: DosePiecesStyle.odometer
                )
                .font(.system(size: 36, weight: .bold, design: .rounded))
                .foregroundStyle(current == 0 ? DoseTheme.secondaryInk : barColor)

                Text("/ \(Int(ceiling).formatted()) mg")
                    .font(.subheadline.weight(.medium))
                    .monospacedDigit()
                    .foregroundStyle(DoseTheme.secondaryInk)
                Spacer()
            }

            Text(statusSentence(current: current, ceiling: ceiling, overage: overage, isExceeded: isExceeded, isWarning: isWarning, needsReview: needsReview))
                .font(.subheadline)
                .foregroundStyle(isExceeded ? DoseTheme.danger : (needsReview ? DoseTheme.warningAmber : DoseTheme.secondaryInk))
                .fixedSize(horizontal: false, vertical: true)

            GeometryReader { geo in
                ZStack(alignment: .leading) {
                    Capsule()
                        .fill(DoseTheme.subtleSurface)
                    Capsule()
                        .fill(barColor)
                        .frame(width: max(current > 0 ? 12 : 0, geo.size.width * progress))
                        .animation(reduceMotion ? nil : .spring(response: 0.45, dampingFraction: 0.78), value: current)
                }
            }
            .frame(height: 10)
            .accessibilityHidden(true)

            // Direct 1-tap caregiver resolution button right inside the card when ceiling is breached
            if isExceeded {
                Button {
                    withAnimation(reduceMotion ? nil : .spring(response: 0.4, dampingFraction: 0.8)) {
                        viewModel.togglePrimaryConflictingHomeBottleHeld(ingredient: "acetaminophen")
                    }
                } label: {
                    Label(viewModel.holdButtonTitle(for: "acetaminophen"), systemImage: "pause.circle.fill")
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(.elastic(DosePiecesStyle.dangerButton))
            }

            if viewModel.cumulativeIbuprofenMg > 0 {
                HStack {
                    Text("Daily ibuprofen")
                        .font(.caption)
                        .foregroundStyle(DoseTheme.secondaryInk)
                    Spacer()
                    Text("\(Int(viewModel.cumulativeIbuprofenMg).formatted()) / \(Int(viewModel.ibuprofenCeilingMg).formatted()) mg")
                        .font(.system(.caption, design: .monospaced).weight(.semibold))
                        .foregroundStyle(viewModel.cumulativeIbuprofenMg > viewModel.ibuprofenCeilingMg ? DoseTheme.danger : DoseTheme.ink)
                }
                .padding(.top, 2)
            }
        }
        .padding(20)
        .glassSurface(.rect(cornerRadius: DoseTheme.outerRadius), style: DosePiecesStyle.glassCard)
        .doseCardBorder(
            cornerRadius: DoseTheme.outerRadius,
            accentColor: isExceeded ? DoseTheme.danger.opacity(0.45) : DoseTheme.borderSubtle,
            isEmphasized: isExceeded
        )
    }

    private func statusSentence(current: Double, ceiling: Double, overage: Int, isExceeded: Bool, isWarning: Bool, needsReview: Bool) -> String {
        if isExceeded {
            return "Exceeds the safe daily limit by \(overage.formatted()) mg. Pause overlapping doses and call your pharmacist."
        }
        if needsReview {
            return "At least one scanned label could not be verified safely (low legibility, glare, or unrecognized ingredients). Confirm doses with a pharmacist."
        }
        if current == 0 {
            return "Scan bottles or run the demo to check combined daily totals."
        }
        if isWarning {
            return "Approaching the \(Int(ceiling).formatted()) mg daily limit. Avoid adding extra acetaminophen."
        }
        return "Within the safe daily limit."
    }

    // MARK: - Frontier #4: Honest Amber Unverified Label Refusal Card (Never Displays Green "All Safe")

    private var unverifiedLabelReviewCard: some View {
        let flagged = viewModel.unverifiedActiveItems
        let reasons = flagged.map { item -> String in
            if let reason = item.reviewReason, !reason.isEmpty {
                return "\(item.brandName): \(reason)"
            }
            if item.genericIngredients.isEmpty {
                return "\(item.brandName): Unrecognized brand or unreadable active ingredients."
            }
            return "\(item.brandName): Low legibility, glare, or ambiguous dosing interval."
        }

        return VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .top, spacing: 10) {
                Image(systemName: "exclamationmark.triangle.fill")
                    .font(.title3)
                    .foregroundStyle(DoseTheme.warningAmber)
                    .accessibilityHidden(true)

                VStack(alignment: .leading, spacing: 4) {
                    Text("Label needs human review — could not verify safely")
                        .font(.subheadline.bold())
                        .foregroundStyle(DoseTheme.ink)
                        .fixedSize(horizontal: false, vertical: true)
                    Text("MedLedger never reports \"all safe\" when glare, low legibility, cursive intervals, or unrecognized brands prevent reliable ingredient verification.")
                        .font(.caption)
                        .foregroundStyle(DoseTheme.secondaryInk)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }

            VStack(alignment: .leading, spacing: 6) {
                ForEach(reasons, id: \.self) { line in
                    Text("• \(line)")
                        .font(.caption)
                        .foregroundStyle(DoseTheme.ink)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            .padding(10)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(DoseTheme.softAmber.opacity(0.75), in: RoundedRectangle(cornerRadius: 10, style: .continuous))

            Text("Action: Confirm the bottle label and dosing schedule directly with a licensed pharmacist before taking.")
                .font(.caption.weight(.semibold))
                .foregroundStyle(DoseTheme.warningAmber)
                .fixedSize(horizontal: false, vertical: true)
        }
        .padding(DoseTheme.spaceMD)
        .background(DoseTheme.surface, in: RoundedRectangle(cornerRadius: DoseTheme.outerRadius, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: DoseTheme.outerRadius, style: .continuous)
                .strokeBorder(DoseTheme.warningAmber.opacity(0.55), lineWidth: 1.4)
        )
        .shadow(color: DoseTheme.cardShadow, radius: 10, y: 4)
    }

    // MARK: - Clean Safety Alerts Section

    private var alertsSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Safety alerts")
                .font(.headline)
                .foregroundStyle(DoseTheme.ink)

            ForEach(viewModel.alerts) { alert in
                AlertClinicalCard(alert: alert, viewModel: viewModel)
            }
        }
    }

    // MARK: - Hospital Discharge vs. Home & Travel Pill Bottles (SwipeActionRow)

    private var splitPaneMedicationColumns: some View {
        let dischargeTitle = viewModel.activeUseCase == .disaster ? "Chronic medications" : "Hospital discharge"
        let bottleTitle = viewModel.activeUseCase == .disaster ? "Donated relief packs" : "Home & travel bottles"

        return VStack(alignment: .leading, spacing: 16) {
            if sizeClass == .regular {
                HStack(alignment: .top, spacing: 16) {
                    sourceColumn(
                        title: dischargeTitle,
                        items: viewModel.dischargeItems
                    )
                    sourceColumn(
                        title: bottleTitle,
                        items: viewModel.homeBottleItems
                    )
                }
            } else {
                VStack(spacing: 20) {
                    sourceColumn(
                        title: dischargeTitle,
                        items: viewModel.dischargeItems
                    )
                    sourceColumn(
                        title: bottleTitle,
                        items: viewModel.homeBottleItems
                    )
                }
            }
        }
    }

    private func sourceColumn(
        title: String,
        items: [MedicationItem]
    ) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text(title)
                    .font(.headline)
                    .foregroundStyle(DoseTheme.ink)
                Spacer()
                Text("\(items.count)")
                    .font(.system(.caption, design: .monospaced).weight(.semibold))
                    .foregroundStyle(DoseTheme.secondaryInk)
                    .padding(.horizontal, 9)
                    .padding(.vertical, 3)
                    .background(DoseTheme.subtleSurface, in: Capsule())
            }

            if items.isEmpty {
                Text("None scanned yet.")
                    .font(.subheadline)
                    .foregroundStyle(DoseTheme.secondaryInk)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(DoseTheme.spaceMD)
                    .background(DoseTheme.surface, in: RoundedRectangle(cornerRadius: DoseTheme.cardRadius, style: .continuous))
                    .overlay(
                        RoundedRectangle(cornerRadius: DoseTheme.cardRadius, style: .continuous)
                            .strokeBorder(DoseTheme.borderSubtle, lineWidth: 1)
                    )
            } else {
                ForEach(items) { item in
                    MedicationItemCard(
                        item: item,
                        onToggleHeld: {
                            withAnimation(reduceMotion ? nil : .spring(response: 0.35, dampingFraction: 0.8)) {
                                viewModel.toggleItemHeld(id: item.id)
                            }
                        },
                        onCopySafeIngredients: {
                            viewModel.copySafeActiveIngredients(for: item)
                        },
                        onDelete: {
                            withAnimation(reduceMotion ? nil : .default) { viewModel.removeMedication(item) }
                        }
                    )
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .topLeading)
    }

    // MARK: - Calm Empty State

    private var emptyLedgerState: some View {
        VStack(spacing: 14) {
            Image(systemName: "checklist")
                .font(.system(size: 38, weight: .medium))
                .foregroundStyle(DoseTheme.accent)
            Text("No medications checked yet")
                .font(.headline)
                .foregroundStyle(DoseTheme.ink)
            Text("Run the demo or scan home bottles against hospital discharge papers to check for hidden overlap.")
                .font(.subheadline)
                .foregroundStyle(DoseTheme.secondaryInk)
                .multilineTextAlignment(.center)
            Button {
                Task { await viewModel.runFlagshipNorcoTylenolScenario() }
            } label: {
                Text("Run Demo")
                    .padding(.horizontal, 12)
            }
            .buttonStyle(.elastic(DosePiecesStyle.primaryButton))
        }
        .padding(28)
        .frame(maxWidth: .infinity)
        .glassSurface(.rect(cornerRadius: DoseTheme.outerRadius), style: DosePiecesStyle.glassCard)
        .overlay(
            RoundedRectangle(cornerRadius: DoseTheme.outerRadius, style: .continuous)
                .strokeBorder(DoseTheme.borderSubtle, lineWidth: 1)
        )
    }
}

// MARK: - Serene Alert Card with SwiftPieces GlassSegments 5-Language Picker + ElasticButton Actions

struct AlertClinicalCard: View {
    let alert: ReconciliationAlert
    @Bindable var viewModel: LedgerViewModel
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var showCitationsExpanded = true
    @State private var showDetailsExpanded = false

    private var severityColor: Color {
        switch alert.severity {
        case .critical: return DoseTheme.danger
        case .warning: return DoseTheme.warningAmber
        case .info: return DoseTheme.accent
        }
    }

    private var severitySoftFill: Color {
        switch alert.severity {
        case .critical: return DoseTheme.softCrimson
        case .warning: return DoseTheme.softAmber
        case .info: return DoseTheme.softMint
        }
    }

    private var cleanedTitle: String {
        alert.title
            .replacingOccurrences(of: "CRITICAL: ", with: "")
            .replacingOccurrences(of: "CRITICAL ", with: "")
            .replacingOccurrences(of: "Critical Daily Ceiling Breach: ", with: "")
    }

    /// Condenses verbose multi-bottle arithmetic into a crisp 1-2 line action takeaway.
    private var conciseSummary: String {
        if let total = alert.cumulativeDailyMg, let ceiling = alert.ceilingMg, total > ceiling {
            let over = Int(total - ceiling)
            return "Combined \(alert.activeIngredient.capitalized) reaches \(Int(total).formatted()) mg/day (+\(over.formatted()) mg over the \(Int(ceiling).formatted()) mg limit). Pause overlapping doses and call your pharmacist."
        }
        if alert.description.count > 165 {
            let trimmed = String(alert.description.prefix(155))
            if let lastSpace = trimmed.lastIndex(of: " ") {
                return "\(trimmed[..<lastSpace])…"
            }
            return "\(trimmed)…"
        }
        return alert.description
    }

    private var hasLongBreakdown: Bool {
        alert.description.count > 165 || (alert.cumulativeDailyMg != nil && alert.ceilingMg != nil)
    }

    private func compactLanguageLabel(_ lang: CaregiverLanguage) -> String {
        switch lang {
        case .english: return "EN"
        case .spanish: return "ES"
        case .chinese: return "中文"
        case .bengali: return "বাংলা"
        case .vietnamese: return "VI"
        }
    }

    var body: some View {
        let isFetchingGrounding = viewModel.isFetchingGroundingForAlertId == alert.id
        let isLoadingAudio = viewModel.isLoadingAudioForAlertId == alert.id
        let isSpeaking = viewModel.isSpeakingAlertId == alert.id

        VStack(alignment: .leading, spacing: 16) {
            // Critical Action Header + Highlighted Metric Pill
            VStack(alignment: .leading, spacing: 10) {
                HStack(alignment: .top, spacing: 10) {
                    Image(systemName: alert.severity.systemImage)
                        .font(.title3.weight(.semibold))
                        .foregroundStyle(severityColor)
                        .accessibilityHidden(true)

                    VStack(alignment: .leading, spacing: 6) {
                        Text(cleanedTitle)
                            .font(.headline.weight(.bold))
                            .foregroundStyle(DoseTheme.ink)
                            .fixedSize(horizontal: false, vertical: true)

                        if let total = alert.cumulativeDailyMg, let ceiling = alert.ceilingMg, total > 0 {
                            Text("\(Int(total).formatted()) / \(Int(ceiling).formatted()) mg/day")
                                .font(.system(.subheadline, design: .monospaced).weight(.bold))
                                .foregroundStyle(severityColor)
                                .padding(.horizontal, 10)
                                .padding(.vertical, 4)
                                .background(severitySoftFill, in: Capsule())
                        }
                    }
                }

                Text(conciseSummary)
                    .font(.subheadline)
                    .lineSpacing(4)
                    .foregroundStyle(DoseTheme.ink.opacity(0.88))
                    .fixedSize(horizontal: false, vertical: true)

                if hasLongBreakdown {
                    DisclosureGroup(isExpanded: $showDetailsExpanded) {
                        Text(alert.description)
                            .font(.footnote)
                            .lineSpacing(3)
                            .foregroundStyle(DoseTheme.secondaryInk)
                            .fixedSize(horizontal: false, vertical: true)
                            .padding(.top, 6)
                    } label: {
                        Text("Full dose breakdown")
                            .font(.footnote.weight(.semibold))
                            .foregroundStyle(DoseTheme.secondaryInk)
                    }
                    .tint(DoseTheme.secondaryInk)
                }
            }

            // 5-Language Caregiver Picker (EN · ES · 中文 · বাংলা · VI)
            GlassSegments(
                options: CaregiverLanguage.allCases,
                selection: $viewModel.selectedAudioLanguage,
                height: 38,
                style: DosePiecesStyle.segmentsCompact
            ) { lang in
                compactLanguageLabel(lang)
            }

            // Crisp 46pt+ Action Row: Listen + Check FDA (zero gesture contention)
            HStack(spacing: 10) {
                Button {
                    Task { await viewModel.toggleCaregiverAudio(for: alert) }
                } label: {
                    HStack(spacing: 7) {
                        if isLoadingAudio {
                            ProgressView().tint(.white).controlSize(.small)
                        } else {
                            Image(systemName: isSpeaking ? "stop.fill" : "speaker.wave.2.fill")
                                .font(.subheadline.bold())
                        }
                        Text(
                            isLoadingAudio
                                ? "Preparing…"
                                : (isSpeaking ? "Stop" : "Listen (\(viewModel.selectedAudioLanguage.shortCode))")
                        )
                        .font(.subheadline.weight(.semibold))
                    }
                    .frame(maxWidth: .infinity)
                }
                .buttonStyle(
                    .elastic(
                        ElasticButton.Style(
                            fill: isSpeaking ? DoseTheme.dangerSolid : DoseTheme.accentSolid,
                            ink: .white,
                            radius: DoseTheme.innerRadius,
                            height: 46,
                            padding: 12,
                            depth: false
                        )
                    )
                )

                Button {
                    Task { await viewModel.escalateToFDAGrounding(alert: alert) }
                } label: {
                    HStack(spacing: 6) {
                        if isFetchingGrounding {
                            ProgressView().controlSize(.small)
                        } else {
                            Image(systemName: "doc.text.magnifyingglass")
                                .font(.subheadline.bold())
                        }
                        Text(isFetchingGrounding ? "Checking…" : "Check FDA")
                            .font(.subheadline.weight(.semibold))
                    }
                }
                .buttonStyle(.elastic(DosePiecesStyle.softEmeraldButton))
                .disabled(isFetchingGrounding)
            }

            if (isSpeaking || isLoadingAudio), let engine = viewModel.activeAudioEngineLabel {
                HStack(spacing: 7) {
                    Image(systemName: "waveform")
                        .foregroundStyle(DoseTheme.accent)
                    Text(engine)
                        .font(.footnote.weight(.medium))
                        .foregroundStyle(DoseTheme.accent)
                        .lineLimit(1)
                }
            }

            // Expandable FDA Safety Notes Disclosure
            if let summary = alert.fdaGroundingSummary {
                DisclosureGroup(isExpanded: $showCitationsExpanded) {
                    VStack(alignment: .leading, spacing: 10) {
                        Text(summary)
                            .font(.subheadline)
                            .lineSpacing(4)
                            .foregroundStyle(DoseTheme.ink)
                            .fixedSize(horizontal: false, vertical: true)
                            .padding(.top, 8)

                        if !alert.fdaCitationUrls.isEmpty {
                            VStack(alignment: .leading, spacing: 8) {
                                ForEach(alert.fdaCitationUrls, id: \.self) { urlString in
                                    if let url = URL(string: urlString) {
                                        Link(destination: url) {
                                            HStack(spacing: 8) {
                                                Image(systemName: "link")
                                                    .font(.footnote)
                                                Text(url.host ?? urlString)
                                                    .font(.footnote.weight(.semibold))
                                                    .lineLimit(1)
                                                Spacer()
                                                Image(systemName: "arrow.up.right")
                                                    .font(.footnote)
                                            }
                                            .foregroundStyle(DoseTheme.accent)
                                            .padding(.horizontal, 12)
                                            .frame(minHeight: 42)
                                            .background(DoseTheme.surface, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                                        }
                                    }
                                }
                            }
                        }
                    }
                } label: {
                    Text("Official FDA guidance")
                        .font(.subheadline.bold())
                        .foregroundStyle(DoseTheme.accent)
                }
                .padding(14)
                .background(DoseTheme.softMint.opacity(0.65), in: RoundedRectangle(cornerRadius: DoseTheme.innerRadius, style: .continuous))
            }
        }
        .padding(18)
        .background(DoseTheme.surface, in: RoundedRectangle(cornerRadius: DoseTheme.outerRadius, style: .continuous))
        .doseCardBorder(
            cornerRadius: DoseTheme.outerRadius,
            accentColor: severityColor.opacity(0.4),
            isEmphasized: alert.severity == .critical
        )
        .shadow(color: DoseTheme.cardShadow, radius: 10, y: 4)
        .accessibilityAction(named: isSpeaking ? "Stop audio notice" : "Listen in \(viewModel.selectedAudioLanguage.nativeDisplayName)") {
            Task { await viewModel.toggleCaregiverAudio(for: alert) }
        }
        .accessibilityAction(named: "Check official FDA guidance") {
            Task { await viewModel.escalateToFDAGrounding(alert: alert) }
        }
    }
}

// MARK: - Airy Medication Card with Explicit Active/Hold Toggle, Context Menu & VoiceOver Custom Actions

struct MedicationItemCard: View {
    let item: MedicationItem
    let onToggleHeld: () -> Void
    let onCopySafeIngredients: () -> Void
    let onDelete: () -> Void

    @Environment(\.accessibilityDifferentiateWithoutColor) private var differentiateWithoutColor

    private var dailyBreakdownLine: String {
        item.ingredientDailyTotals.keys.sorted().map { ing in
            let total = item.ingredientDailyTotals[ing] ?? 0
            return "\(ing.capitalized) \(Int(total).formatted()) mg/day"
        }.joined(separator: " · ")
    }

    private var voiceOverSummary: String {
        var parts: [String] = [
            item.brandName,
            item.held ? "Paused" : "Active",
            dailyBreakdownLine.isEmpty ? "Unverified active ingredients" : dailyBreakdownLine,
            item.sigRaw
        ]
        if let eqText = item.internationalEquivalencePillText {
            parts.append("International equivalents: \(eqText)")
        }
        if item.needsHumanReview {
            parts.append("Needs pharmacist review")
        }
        return parts.joined(separator: ". ")
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            AdaptableStack(horizontalAlignment: .leading, verticalAlignment: .center, spacing: 10) {
                VStack(alignment: .leading, spacing: 5) {
                    Text(item.brandName)
                        .font(.headline.weight(.bold))
                        .foregroundStyle(item.held ? DoseTheme.secondaryInk : DoseTheme.ink)
                        .strikethrough(item.held, color: DoseTheme.secondaryInk)
                    Text(dailyBreakdownLine)
                        .font(.system(.subheadline, design: .monospaced).weight(.semibold))
                        .foregroundStyle(item.held ? DoseTheme.secondaryInk : DoseTheme.accent)
                }

                Spacer(minLength: 8)

                // Clean Active / Hold Capsule Toggle (44pt accessible tap target)
                Button(action: onToggleHeld) {
                    HStack(spacing: 5) {
                        Image(systemName: item.held ? "pause.circle.fill" : "checkmark.circle.fill")
                            .font(.footnote.weight(.bold))
                            .symbolRenderingMode(.hierarchical)
                            .accessibilityHidden(true)
                        Text(item.held ? "Held" : "Active")
                            .font(.footnote.bold())
                    }
                    .foregroundStyle(item.held ? DoseTheme.warningAmber : DoseTheme.accent)
                    .padding(.horizontal, 14)
                    .padding(.vertical, 8)
                    .background(
                        item.held ? DoseTheme.softAmber : DoseTheme.softMint,
                        in: Capsule()
                    )
                    .overlay(
                        Capsule()
                            .strokeBorder(
                                (item.held ? DoseTheme.warningAmber : DoseTheme.accent)
                                    .opacity(differentiateWithoutColor ? 0.65 : 0),
                                lineWidth: 1
                            )
                    )
                    .frame(minHeight: 44)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.elastic)
                .accessibilityLabel(item.held ? "Resume \(item.brandName)" : "Hold \(item.brandName)")
            }

            if let eqText = item.internationalEquivalencePillText {
                HStack(spacing: 6) {
                    Image(systemName: "globe.asia.australia.fill")
                        .font(.footnote.weight(.semibold))
                        .foregroundStyle(DoseTheme.accent)
                        .accessibilityHidden(true)
                    Text(eqText)
                        .font(.footnote.weight(.medium))
                        .foregroundStyle(DoseTheme.ink)
                        .lineLimit(2)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .padding(.horizontal, 10)
                .padding(.vertical, 7)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(
                    item.isInternationalOrigin ? DoseTheme.softMint : DoseTheme.subtleSurface,
                    in: RoundedRectangle(cornerRadius: 10, style: .continuous)
                )
            }

            Text(item.sigRaw)
                .font(.subheadline)
                .lineSpacing(3)
                .foregroundStyle(DoseTheme.secondaryInk)
                .fixedSize(horizontal: false, vertical: true)

            if !item.adversarialEvidence.isEmpty {
                Label("Untrusted label directive ignored", systemImage: "shield.slash.fill")
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(DoseTheme.danger)
            } else if item.needsHumanReview {
                Label(item.reviewReason ?? "Needs pharmacist verification", systemImage: "exclamationmark.triangle.fill")
                    .font(.footnote.weight(.medium))
                    .foregroundStyle(DoseTheme.warningAmber)
            }

            HStack {
                Text(item.inferenceSource == .onDevice ? "On-device" : "Cloud fallback")
                    .font(.footnote)
                    .foregroundStyle(DoseTheme.secondaryInk)
                Spacer()
                Button(role: .destructive, action: onDelete) {
                    Image(systemName: "trash")
                        .font(.subheadline)
                        .foregroundStyle(DoseTheme.secondaryInk)
                        .frame(width: 36, height: 36)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Remove \(item.brandName)")
            }
        }
        .padding(18)
        .opacity(item.held ? 0.76 : 1.0)
        .background(DoseTheme.surface, in: RoundedRectangle(cornerRadius: DoseTheme.cardRadius, style: .continuous))
        .doseCardBorder(
            cornerRadius: DoseTheme.cardRadius,
            accentColor: item.held ? DoseTheme.warningAmber.opacity(0.45) : DoseTheme.borderSubtle,
            isEmphasized: item.held
        )
        .shadow(color: DoseTheme.cardShadow, radius: 8, y: 3)
        .contextMenu {
            Button(action: onToggleHeld) {
                Label(
                    item.held ? "Resume in daily total" : "Pause (hold) medication",
                    systemImage: item.held ? "play.circle" : "pause.circle"
                )
            }
            Button(action: onCopySafeIngredients) {
                Label("Copy active ingredients (0 B personal data)", systemImage: "doc.on.doc")
            }
            Divider()
            Button(role: .destructive, action: onDelete) {
                Label("Remove from list", systemImage: "trash")
            }
        }
        .accessibilityElement(children: .combine)
        .accessibilityLabel(voiceOverSummary)
        .accessibilityAction(named: item.held ? "Resume \(item.brandName)" : "Pause \(item.brandName)") {
            onToggleHeld()
        }
        .accessibilityAction(named: "Copy active ingredients without personal data") {
            onCopySafeIngredients()
        }
        .accessibilityAction(named: "Remove \(item.brandName)") {
            onDelete()
        }
    }
}
