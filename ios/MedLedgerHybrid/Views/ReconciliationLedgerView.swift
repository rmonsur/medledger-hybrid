import SwiftUI

/// Screen 2: Serene "Dose" Medication Ledger
/// Leads with ONE calm Daily Safety Card (`5,300 / 4,000 mg` + 1-tap `Hold Tylenol`),
/// embeds the 24-hour Swift Charts `ToxicityTimelineView`, places a compact 5-language `Menu`
/// right beside `Listen` inside each alert card, and separates Hospital Discharge vs. Home Bottles
/// into airy white cards with per-item `Active` / `Hold` toggles.
public struct ReconciliationLedgerView: View {
    @Bindable var viewModel: LedgerViewModel
    @Environment(\.horizontalSizeClass) private var sizeClass

    public init(viewModel: LedgerViewModel) {
        self.viewModel = viewModel
    }

    public var body: some View {
        ScrollView {
            VStack(spacing: 20) {
                dailySafetyCard

                if viewModel.medications.isEmpty {
                    emptyLedgerState
                } else {
                    if viewModel.cumulativeAcetaminophenMg > 0 || viewModel.cumulativeIbuprofenMg > 0 || viewModel.medications.contains(where: { $0.held }) {
                        ToxicityTimelineView(viewModel: viewModel)
                    }

                    if !viewModel.alerts.isEmpty {
                        alertsSection
                    }

                    splitPaneMedicationColumns
                }
            }
            .padding(MedTheme.spaceMD)
        }
        .background(MedTheme.paper.ignoresSafeArea())
        .navigationTitle("Ledger")
        .navigationBarTitleDisplayMode(.large)
        .toolbar {
            ToolbarItemGroup(placement: .topBarTrailing) {
                if !viewModel.medications.isEmpty {
                    Button(role: .destructive) {
                        withAnimation { viewModel.clearLedger() }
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

    // MARK: - ONE Serene Daily Safety Card

    private var dailySafetyCard: some View {
        let current = viewModel.cumulativeAcetaminophenMg
        let ceiling = max(1, viewModel.acetaminophenCeilingMg)
        let progress = min(1.0, current / ceiling)
        let isExceeded = current > ceiling
        let isWarning = current >= ceiling * 0.75 && !isExceeded

        let barColor: Color = isExceeded
            ? MedTheme.crimson
            : (isWarning ? MedTheme.warningAmber : MedTheme.pharmacyGreen)

        let overage = Int(max(0, current - ceiling))

        return VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .center) {
                Text("Daily acetaminophen")
                    .font(.headline)
                    .foregroundStyle(MedTheme.ink)
                Spacer()
                if current > 0 {
                    Text(isExceeded ? "Over limit" : (isWarning ? "Near limit" : "Safe"))
                        .font(.caption.bold())
                        .foregroundStyle(isExceeded ? MedTheme.crimson : (isWarning ? MedTheme.warningAmber : MedTheme.pharmacyGreen))
                        .padding(.horizontal, 10)
                        .padding(.vertical, 4)
                        .background(
                            isExceeded ? MedTheme.softCrimson : (isWarning ? MedTheme.softAmber : MedTheme.softMint),
                            in: Capsule()
                        )
                }
            }

            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Text("\(Int(current).formatted())")
                    .font(.system(size: 36, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .foregroundStyle(current == 0 ? MedTheme.secondaryInk : barColor)
                    .contentTransition(.numericText())
                Text("/ \(Int(ceiling).formatted()) mg")
                    .font(.subheadline.weight(.medium))
                    .monospacedDigit()
                    .foregroundStyle(MedTheme.secondaryInk)
                Spacer()
            }

            Text(statusSentence(current: current, ceiling: ceiling, overage: overage, isExceeded: isExceeded, isWarning: isWarning))
                .font(.subheadline)
                .foregroundStyle(isExceeded ? MedTheme.crimson : MedTheme.secondaryInk)
                .fixedSize(horizontal: false, vertical: true)

            GeometryReader { geo in
                ZStack(alignment: .leading) {
                    Capsule()
                        .fill(MedTheme.subtleSurface)
                    Capsule()
                        .fill(barColor)
                        .frame(width: max(current > 0 ? 12 : 0, geo.size.width * progress))
                        .animation(.spring(response: 0.45, dampingFraction: 0.78), value: current)
                }
            }
            .frame(height: 10)

            // Direct 1-tap caregiver resolution button right inside the card when ceiling is breached
            if isExceeded {
                Button {
                    withAnimation(.spring(response: 0.4, dampingFraction: 0.8)) {
                        viewModel.togglePrimaryConflictingHomeBottleHeld(ingredient: "acetaminophen")
                    }
                } label: {
                    Label("Hold Tylenol", systemImage: "pause.circle.fill")
                        .font(.subheadline.bold())
                        .frame(maxWidth: .infinity)
                        .frame(height: 48)
                        .foregroundStyle(.white)
                        .background(MedTheme.crimson, in: RoundedRectangle(cornerRadius: MedTheme.innerRadius, style: .continuous))
                }
            }

            if viewModel.cumulativeIbuprofenMg > 0 {
                HStack {
                    Text("Daily ibuprofen")
                        .font(.caption)
                        .foregroundStyle(MedTheme.secondaryInk)
                    Spacer()
                    Text("\(Int(viewModel.cumulativeIbuprofenMg).formatted()) / \(Int(viewModel.ibuprofenCeilingMg).formatted()) mg")
                        .font(.system(.caption, design: .monospaced).weight(.semibold))
                        .foregroundStyle(viewModel.cumulativeIbuprofenMg > viewModel.ibuprofenCeilingMg ? MedTheme.crimson : MedTheme.ink)
                }
                .padding(.top, 2)
            }
        }
        .padding(20)
        .background(MedTheme.cardBackground, in: RoundedRectangle(cornerRadius: MedTheme.outerRadius, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: MedTheme.outerRadius, style: .continuous)
                .strokeBorder(isExceeded ? MedTheme.crimson.opacity(0.45) : MedTheme.borderSubtle, lineWidth: isExceeded ? 1.5 : 1)
        )
        .shadow(color: MedTheme.cardShadow, radius: 14, y: 5)
    }

    private func statusSentence(current: Double, ceiling: Double, overage: Int, isExceeded: Bool, isWarning: Bool) -> String {
        if current == 0 {
            return "Scan bottles or run the demo to check combined daily totals."
        }
        if isExceeded {
            return "Exceeds the safe daily limit by \(overage.formatted()) mg. Pause overlapping doses and call your pharmacist."
        }
        if isWarning {
            return "Approaching the \(Int(ceiling).formatted()) mg daily limit. Avoid adding extra acetaminophen."
        }
        return "Within the safe daily limit."
    }

    // MARK: - Clean Safety Alerts Section

    private var alertsSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Safety alerts")
                .font(.headline)
                .foregroundStyle(MedTheme.ink)

            ForEach(viewModel.alerts) { alert in
                AlertClinicalCard(alert: alert, viewModel: viewModel)
            }
        }
    }

    // MARK: - Hospital Discharge vs. Home Pill Bottles

    private var splitPaneMedicationColumns: some View {
        VStack(alignment: .leading, spacing: 16) {
            if sizeClass == .regular {
                HStack(alignment: .top, spacing: 16) {
                    sourceColumn(
                        title: "Hospital discharge",
                        items: viewModel.dischargeItems
                    )
                    sourceColumn(
                        title: "Home bottles",
                        items: viewModel.homeBottleItems
                    )
                }
            } else {
                VStack(spacing: 20) {
                    sourceColumn(
                        title: "Hospital discharge",
                        items: viewModel.dischargeItems
                    )
                    sourceColumn(
                        title: "Home bottles",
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
                    .foregroundStyle(MedTheme.ink)
                Spacer()
                Text("\(items.count)")
                    .font(.system(.caption, design: .monospaced).weight(.semibold))
                    .foregroundStyle(MedTheme.secondaryInk)
                    .padding(.horizontal, 9)
                    .padding(.vertical, 3)
                    .background(MedTheme.subtleSurface, in: Capsule())
            }

            if items.isEmpty {
                Text("None scanned yet.")
                    .font(.subheadline)
                    .foregroundStyle(MedTheme.secondaryInk)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(MedTheme.spaceMD)
                    .background(MedTheme.cardBackground, in: RoundedRectangle(cornerRadius: MedTheme.cardRadius, style: .continuous))
                    .overlay(
                        RoundedRectangle(cornerRadius: MedTheme.cardRadius, style: .continuous)
                            .strokeBorder(MedTheme.borderSubtle, lineWidth: 1)
                    )
            } else {
                ForEach(items) { item in
                    MedicationItemCard(
                        item: item,
                        onToggleHeld: {
                            withAnimation(.spring(response: 0.35, dampingFraction: 0.8)) {
                                viewModel.toggleItemHeld(id: item.id)
                            }
                        },
                        onDelete: {
                            withAnimation { viewModel.removeMedication(item) }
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
                .foregroundStyle(MedTheme.pharmacyGreen)
            Text("No medications checked yet")
                .font(.headline)
                .foregroundStyle(MedTheme.ink)
            Text("Run the demo or scan home bottles against hospital discharge papers to check for hidden overlap.")
                .font(.subheadline)
                .foregroundStyle(MedTheme.secondaryInk)
                .multilineTextAlignment(.center)
            Button {
                Task { await viewModel.runFlagshipNorcoTylenolScenario() }
            } label: {
                Text("Run Demo")
                    .font(.subheadline.bold())
                    .padding(.horizontal, 24)
                    .frame(height: 48)
                    .foregroundStyle(.white)
                    .background(MedTheme.pharmacyGreen, in: RoundedRectangle(cornerRadius: MedTheme.innerRadius, style: .continuous))
            }
        }
        .padding(28)
        .frame(maxWidth: .infinity)
        .background(MedTheme.cardBackground, in: RoundedRectangle(cornerRadius: MedTheme.outerRadius, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: MedTheme.outerRadius, style: .continuous)
                .strokeBorder(MedTheme.borderSubtle, lineWidth: 1)
        )
        .shadow(color: MedTheme.cardShadow, radius: 10, y: 4)
    }
}

// MARK: - Serene Alert Card with Compact Inline 5-Language Menu + FDA Check

struct AlertClinicalCard: View {
    let alert: ReconciliationAlert
    @Bindable var viewModel: LedgerViewModel
    @State private var showCitationsExpanded = true

    private var severityColor: Color {
        switch alert.severity {
        case .critical: return MedTheme.crimson
        case .warning: return MedTheme.warningAmber
        case .info: return MedTheme.pharmacyGreen
        }
    }

    private var cleanedTitle: String {
        alert.title
            .replacingOccurrences(of: "CRITICAL: ", with: "")
            .replacingOccurrences(of: "CRITICAL ", with: "")
    }

    var body: some View {
        let isFetchingGrounding = viewModel.isFetchingGroundingForAlertId == alert.id
        let isSpeaking = viewModel.isSpeakingAlertId == alert.id

        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .top, spacing: 10) {
                Image(systemName: alert.severity.systemImage)
                    .font(.title3)
                    .foregroundStyle(severityColor)
                    .accessibilityHidden(true)

                VStack(alignment: .leading, spacing: 4) {
                    Text(cleanedTitle)
                        .font(.subheadline.bold())
                        .foregroundStyle(MedTheme.ink)
                    Text(alert.description)
                        .font(.caption)
                        .foregroundStyle(MedTheme.secondaryInk)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }

            // Crisp 44pt Action Row: Listen + Compact 5-Language Menu + Check FDA
            HStack(spacing: 8) {
                Button {
                    Task { await viewModel.toggleCaregiverAudio(for: alert) }
                } label: {
                    HStack(spacing: 6) {
                        Image(systemName: isSpeaking ? "stop.fill" : "speaker.wave.2.fill")
                            .font(.caption.bold())
                            .symbolEffect(.pulse, isActive: isSpeaking)
                        Text(isSpeaking ? "Stop" : "Listen")
                            .font(.subheadline.bold())
                    }
                    .frame(maxWidth: .infinity)
                    .frame(height: 44)
                    .foregroundStyle(.white)
                    .background(isSpeaking ? MedTheme.crimson : MedTheme.pharmacyGreen, in: RoundedRectangle(cornerRadius: MedTheme.innerRadius, style: .continuous))
                }

                // Compact 5-Language Picker Menu right beside Listen (saves vertical space)
                Menu {
                    ForEach(CaregiverLanguage.allCases) { lang in
                        Button {
                            viewModel.selectedAudioLanguage = lang
                        } label: {
                            HStack {
                                Text("\(lang.nativeDisplayName) (\(lang.shortCode))")
                                if viewModel.selectedAudioLanguage == lang {
                                    Image(systemName: "checkmark")
                                }
                            }
                        }
                    }
                } label: {
                    HStack(spacing: 4) {
                        Image(systemName: "globe")
                            .font(.caption)
                        Text(viewModel.selectedAudioLanguage.shortCode)
                            .font(.system(.caption, design: .monospaced).bold())
                    }
                    .foregroundStyle(MedTheme.ink)
                    .padding(.horizontal, 12)
                    .frame(height: 44)
                    .background(MedTheme.subtleSurface, in: RoundedRectangle(cornerRadius: MedTheme.innerRadius, style: .continuous))
                }
                .accessibilityLabel("Audio language \(viewModel.selectedAudioLanguage.nativeDisplayName)")

                Button {
                    Task { await viewModel.escalateToFDAGrounding(alert: alert) }
                } label: {
                    HStack(spacing: 5) {
                        if isFetchingGrounding {
                            ProgressView().controlSize(.mini)
                        } else {
                            Image(systemName: "doc.text.magnifyingglass")
                                .font(.caption.bold())
                        }
                        Text("Check FDA")
                            .font(.subheadline.weight(.semibold))
                    }
                    .padding(.horizontal, 14)
                    .frame(height: 44)
                    .foregroundStyle(MedTheme.pharmacyGreen)
                    .background(MedTheme.softMint, in: RoundedRectangle(cornerRadius: MedTheme.innerRadius, style: .continuous))
                }
                .disabled(isFetchingGrounding)
            }

            if isSpeaking, let engine = viewModel.activeAudioEngineLabel {
                HStack(spacing: 6) {
                    Image(systemName: "waveform")
                        .foregroundStyle(MedTheme.pharmacyGreen)
                        .symbolEffect(.variableColor.iterative)
                    Text("Playing in \(viewModel.selectedAudioLanguage.nativeDisplayName) · \(engine)")
                        .font(.caption2)
                        .foregroundStyle(MedTheme.pharmacyGreen)
                        .lineLimit(1)
                }
            }

            // Expandable FDA Safety Notes Disclosure
            if let summary = alert.fdaGroundingSummary {
                DisclosureGroup(isExpanded: $showCitationsExpanded) {
                    VStack(alignment: .leading, spacing: 8) {
                        Text(summary)
                            .font(.caption)
                            .foregroundStyle(MedTheme.ink)
                            .padding(.top, 6)

                        if !alert.fdaCitationUrls.isEmpty {
                            VStack(alignment: .leading, spacing: 6) {
                                ForEach(alert.fdaCitationUrls, id: \.self) { urlString in
                                    if let url = URL(string: urlString) {
                                        Link(destination: url) {
                                            HStack(spacing: 6) {
                                                Image(systemName: "link")
                                                    .font(.caption2)
                                                Text(url.host ?? urlString)
                                                    .font(.caption.weight(.medium))
                                                    .lineLimit(1)
                                                Spacer()
                                                Image(systemName: "arrow.up.right")
                                                    .font(.caption2)
                                            }
                                            .foregroundStyle(MedTheme.pharmacyGreen)
                                            .padding(.horizontal, 10)
                                            .frame(minHeight: 38)
                                            .background(MedTheme.cardBackground, in: RoundedRectangle(cornerRadius: 8, style: .continuous))
                                        }
                                    }
                                }
                            }
                        }
                    }
                } label: {
                    Text("FDA safety notes")
                        .font(.caption.bold())
                        .foregroundStyle(MedTheme.pharmacyGreen)
                }
                .padding(12)
                .background(MedTheme.softMint.opacity(0.65), in: RoundedRectangle(cornerRadius: MedTheme.innerRadius, style: .continuous))
            }
        }
        .padding(MedTheme.spaceMD)
        .background(MedTheme.cardBackground, in: RoundedRectangle(cornerRadius: MedTheme.outerRadius, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: MedTheme.outerRadius, style: .continuous)
                .strokeBorder(severityColor.opacity(0.35), lineWidth: 1.2)
        )
        .shadow(color: MedTheme.cardShadow, radius: 10, y: 4)
    }
}

// MARK: - Airy Medication Card with Clean Active / Hold Toggle

struct MedicationItemCard: View {
    let item: MedicationItem
    let onToggleHeld: () -> Void
    let onDelete: () -> Void

    private var dailyBreakdownLine: String {
        item.ingredientDailyTotals.keys.sorted().map { ing in
            let total = item.ingredientDailyTotals[ing] ?? 0
            return "\(ing.capitalized) \(Int(total).formatted()) mg/day"
        }.joined(separator: " · ")
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .center, spacing: 10) {
                VStack(alignment: .leading, spacing: 3) {
                    Text(item.brandName)
                        .font(.subheadline.bold())
                        .foregroundStyle(item.held ? MedTheme.secondaryInk : MedTheme.ink)
                        .strikethrough(item.held, color: MedTheme.secondaryInk)
                    Text(dailyBreakdownLine)
                        .font(.system(.caption, design: .monospaced).weight(.semibold))
                        .foregroundStyle(item.held ? MedTheme.secondaryInk : MedTheme.pharmacyGreen)
                }

                Spacer(minLength: 8)

                // Clean Active / Hold Capsule Toggle (44pt accessible tap target)
                Button(action: onToggleHeld) {
                    Text(item.held ? "Held" : "Active")
                        .font(.caption.bold())
                        .foregroundStyle(item.held ? MedTheme.warningAmber : MedTheme.pharmacyGreen)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 6)
                        .background(
                            item.held ? MedTheme.softAmber : MedTheme.softMint,
                            in: Capsule()
                        )
                        .frame(minHeight: 44)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(item.held ? "Resume \(item.brandName)" : "Hold \(item.brandName)")
            }

            Text(item.sigRaw)
                .font(.caption)
                .foregroundStyle(MedTheme.secondaryInk)
                .fixedSize(horizontal: false, vertical: true)

            if !item.adversarialEvidence.isEmpty {
                Label("Untrusted label directive ignored", systemImage: "shield.slash.fill")
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(MedTheme.crimson)
            } else if item.needsHumanReview {
                Label(item.reviewReason ?? "Needs pharmacist verification", systemImage: "exclamationmark.triangle.fill")
                    .font(.caption2.weight(.medium))
                    .foregroundStyle(MedTheme.warningAmber)
            }

            HStack {
                Text(item.inferenceSource == .onDevice ? "On-device" : "Cloud fallback")
                    .font(.caption2)
                    .foregroundStyle(MedTheme.secondaryInk)
                if !item.redactedPiiFields.isEmpty {
                    Text("· \(item.redactedPiiFields.count) personal fields hidden")
                        .font(.caption2)
                        .foregroundStyle(MedTheme.secondaryInk)
                }
                Spacer()
                Button(role: .destructive, action: onDelete) {
                    Image(systemName: "trash")
                        .font(.caption)
                        .foregroundStyle(MedTheme.secondaryInk)
                        .frame(width: 32, height: 32)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Remove \(item.brandName)")
            }
        }
        .padding(MedTheme.spaceMD)
        .opacity(item.held ? 0.76 : 1.0)
        .background(MedTheme.cardBackground, in: RoundedRectangle(cornerRadius: MedTheme.cardRadius, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: MedTheme.cardRadius, style: .continuous)
                .strokeBorder(item.held ? MedTheme.warningAmber.opacity(0.45) : MedTheme.borderSubtle, lineWidth: 1)
        )
        .shadow(color: MedTheme.cardShadow, radius: 8, y: 3)
    }
}
