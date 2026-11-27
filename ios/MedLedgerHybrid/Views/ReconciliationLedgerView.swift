import SwiftUI

/// Screen 2: Split-Pane Clinical Reconciliation Ledger
/// Displays Hospital Discharge Sheet vs Home Pill Bottles side-by-side (or stacked on narrow
/// viewports), Acetaminophen 5,300 / 4,000 mg toxicity ceiling meter, deterministic rule ID chips,
/// ON_DEVICE / IN_CLOUD receipt pills, FDA Google Search grounding disclosure cards, and
/// Caregiver Audio synthesis via Gemini TTS (with offline AVSpeechSynthesizer fallback).
public struct ReconciliationLedgerView: View {
    @Bindable var viewModel: LedgerViewModel
    @Environment(\.horizontalSizeClass) private var sizeClass

    public init(viewModel: LedgerViewModel) {
        self.viewModel = viewModel
    }

    public var body: some View {
        ScrollView {
            VStack(spacing: 16) {
                acetaminophenCeilingCard

                if viewModel.medications.isEmpty {
                    emptyLedgerState
                } else {
                    if !viewModel.alerts.isEmpty {
                        alertsSection
                    }
                    splitPaneMedicationColumns
                }
            }
            .padding(16)
        }
        .background(Color(uiColor: .systemGroupedBackground))
        .navigationTitle("Reconciliation Ledger")
        .navigationBarTitleDisplayMode(.large)
        .toolbar {
            ToolbarItemGroup(placement: .topBarTrailing) {
                if !viewModel.medications.isEmpty {
                    Button(role: .destructive) {
                        withAnimation { viewModel.clearLedger() }
                    } label: {
                        Label("Clear", systemImage: "trash")
                    }
                }
                Button {
                    Task { await viewModel.runFlagshipNorcoTylenolScenario() }
                } label: {
                    Label("Flagship Demo", systemImage: "bolt.shield.fill")
                }
                .disabled(viewModel.isScanning)
            }
        }
    }

    // MARK: - Acetaminophen Hepatotoxicity Ceiling Gauge (5,300 / 4,000 mg)

    private var acetaminophenCeilingCard: some View {
        let current = viewModel.cumulativeAcetaminophenMg
        let ceiling = max(1, viewModel.acetaminophenCeilingMg)
        let progress = min(1.0, current / ceiling)
        let isExceeded = current > ceiling
        let isWarning = current >= ceiling * 0.75 && !isExceeded

        let barColor: Color = isExceeded
            ? MedTheme.criticalCoral
            : (isWarning ? MedTheme.warningAmber : MedTheme.verifiedEmerald)

        return VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .firstTextBaseline) {
                Label("Acetaminophen (APAP) 24h Ceiling", systemImage: isExceeded ? "exclamationmark.octagon.fill" : "gauge.with.dots.needle.67percent")
                    .font(.subheadline.bold())
                    .foregroundStyle(isExceeded ? MedTheme.criticalCoral : .primary)
                Spacer()
                Text(isExceeded ? "CEILING EXCEEDED" : (current == 0 ? "NO APAP LOADED" : "WITHIN CEILING"))
                    .font(.system(.caption2, design: .monospaced).bold())
                    .foregroundStyle(.white)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 3)
                    .background(current == 0 ? Color.secondary : barColor, in: Capsule())
            }

            HStack(alignment: .lastTextBaseline, spacing: 6) {
                Text("\(Int(current).formatted()) mg")
                    .font(.system(size: 30, weight: .bold, design: .rounded))
                    .foregroundStyle(current == 0 ? .secondary : barColor)
                    .contentTransition(.numericText())
                Text("/ \(Int(ceiling).formatted()) mg FDA Adult Max")
                    .font(.subheadline.weight(.medium))
                    .foregroundStyle(.secondary)
                Spacer()
                if isExceeded {
                    Text("+\(Int(current - ceiling).formatted()) mg OVER")
                        .font(.system(.caption, design: .monospaced).bold())
                        .foregroundStyle(MedTheme.criticalCoral)
                }
            }

            GeometryReader { geo in
                ZStack(alignment: .leading) {
                    Capsule()
                        .fill(Color.primary.opacity(0.08))
                    Capsule()
                        .fill(barColor)
                        .frame(width: max(current > 0 ? 12 : 0, geo.size.width * progress))
                        .animation(.spring(response: 0.45, dampingFraction: 0.75), value: current)
                }
            }
            .frame(height: 12)

            if viewModel.cumulativeIbuprofenMg > 0 {
                HStack {
                    Text("Secondary Monitor · Ibuprofen (NSAID):")
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                    Spacer()
                    Text("\(Int(viewModel.cumulativeIbuprofenMg).formatted()) / \(Int(viewModel.firebaseManager.remoteConfig.ibuprofenCeilingMg).formatted()) mg")
                        .font(.system(.caption2, design: .monospaced).bold())
                        .foregroundStyle(viewModel.cumulativeIbuprofenMg > viewModel.firebaseManager.remoteConfig.ibuprofenCeilingMg ? MedTheme.criticalCoral : .primary)
                }
            }
        }
        .padding(16)
        .background(MedTheme.cardBackground, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .strokeBorder(isExceeded ? MedTheme.criticalCoral.opacity(0.6) : MedTheme.borderSubtle, lineWidth: isExceeded ? 2 : 1)
        )
    }

    // MARK: - Deterministic Safety Alerts + FDA Grounding + Gemini TTS

    private var alertsSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Text("Layer 3 Deterministic Safety Alerts")
                    .font(.headline)
                Spacer()
                Text("NON-LLM VERIFIED")
                    .font(.system(.caption2, design: .monospaced).bold())
                    .foregroundStyle(MedTheme.deepTeal)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 3)
                    .background(MedTheme.deepTeal.opacity(0.12), in: Capsule())
            }

            ForEach(viewModel.alerts) { alert in
                AlertClinicalCard(alert: alert, viewModel: viewModel)
            }
        }
    }

    // MARK: - Split-Pane: Hospital Discharge Sheet vs Home Pill Bottles

    private var splitPaneMedicationColumns: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Reconciled Medication Sources")
                .font(.headline)

            if sizeClass == .regular {
                HStack(alignment: .top, spacing: 14) {
                    sourceColumn(
                        title: "Hospital Discharge Sheet",
                        systemImage: "doc.text.fill",
                        accent: MedTheme.cloudIndigo,
                        items: viewModel.dischargeItems
                    )
                    sourceColumn(
                        title: "Home Pill Bottles",
                        systemImage: "pills.fill",
                        accent: MedTheme.deepTeal,
                        items: viewModel.homeBottleItems
                    )
                }
            } else {
                VStack(spacing: 14) {
                    sourceColumn(
                        title: "Hospital Discharge Sheet",
                        systemImage: "doc.text.fill",
                        accent: MedTheme.cloudIndigo,
                        items: viewModel.dischargeItems
                    )
                    sourceColumn(
                        title: "Home Pill Bottles",
                        systemImage: "pills.fill",
                        accent: MedTheme.deepTeal,
                        items: viewModel.homeBottleItems
                    )
                }
            }
        }
    }

    private func sourceColumn(
        title: String,
        systemImage: String,
        accent: Color,
        items: [MedicationItem]
    ) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Label(title, systemImage: systemImage)
                    .font(.subheadline.bold())
                    .foregroundStyle(accent)
                Spacer()
                Text("\(items.count)")
                    .font(.system(.caption, design: .monospaced).bold())
                    .foregroundStyle(accent)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 2)
                    .background(accent.opacity(0.12), in: Capsule())
            }

            if items.isEmpty {
                Text("No items scanned in this column yet.")
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(14)
                    .background(MedTheme.cardBackground, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            } else {
                ForEach(items) { item in
                    MedicationItemCard(item: item) {
                        withAnimation { viewModel.removeMedication(item) }
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .topLeading)
    }

    // MARK: - Empty State CTA

    private var emptyLedgerState: some View {
        VStack(spacing: 14) {
            Image(systemName: "list.clipboard")
                .font(.system(size: 42))
                .foregroundStyle(MedTheme.deepTeal)
            Text("No Medications Reconciled Yet")
                .font(.headline)
            Text("Run the Flagship Norco + Tylenol Scenario or scan individual bottles in the Optical PII Scanner to compute deterministic daily active ingredient totals.")
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
            Button {
                Task { await viewModel.runFlagshipNorcoTylenolScenario() }
            } label: {
                Label("Run Flagship Scenario (Norco + Tylenol)", systemImage: "bolt.shield.fill")
                    .font(.subheadline.bold())
                    .padding(.horizontal, 18)
                    .padding(.vertical, 12)
                    .foregroundStyle(.white)
                    .background(MedTheme.deepTeal, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            }
        }
        .padding(28)
        .frame(maxWidth: .infinity)
        .background(MedTheme.cardBackground, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
    }
}

// MARK: - Clinical Alert Card (FDA Grounding + Gemini TTS Playback)

struct AlertClinicalCard: View {
    let alert: ReconciliationAlert
    @Bindable var viewModel: LedgerViewModel
    @State private var showCitationsExpanded = true

    private var severityColor: Color {
        switch alert.severity {
        case .critical: return MedTheme.criticalCoral
        case .warning: return MedTheme.warningAmber
        case .info: return MedTheme.deepTeal
        }
    }

    var body: some View {
        let isFetchingGrounding = viewModel.isFetchingGroundingForAlertId == alert.id
        let isSpeaking = viewModel.isSpeakingAlertId == alert.id

        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .top, spacing: 8) {
                Image(systemName: alert.severity.systemImage)
                    .font(.title3)
                    .foregroundStyle(severityColor)

                VStack(alignment: .leading, spacing: 3) {
                    Text(alert.title)
                        .font(.subheadline.bold())
                        .foregroundStyle(severityColor)
                    Text(alert.deterministicRuleId)
                        .font(.system(.caption2, design: .monospaced).bold())
                        .foregroundStyle(.secondary)
                        .padding(.horizontal, 6)
                        .padding(.vertical, 2)
                        .background(Color.primary.opacity(0.06), in: RoundedRectangle(cornerRadius: 5, style: .continuous))
                }
                Spacer()
            }

            Text(alert.description)
                .font(.caption)
                .foregroundStyle(.primary)
                .fixedSize(horizontal: false, vertical: true)

            // Action Row: FDA Search Grounding + Caregiver Audio (Gemini TTS)
            HStack(spacing: 8) {
                Button {
                    Task { await viewModel.escalateToFDAGrounding(alert: alert) }
                } label: {
                    HStack(spacing: 5) {
                        if isFetchingGrounding {
                            ProgressView().controlSize(.mini)
                        } else {
                            Image(systemName: "magnifyingglass.circle.fill")
                        }
                        Text(alert.fdaGroundingSummary == nil ? "FDA Grounding (Cloud)" : "Refresh FDA Citations")
                            .font(.caption2.bold())
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 9)
                    .foregroundStyle(MedTheme.cloudIndigo)
                    .background(MedTheme.cloudIndigo.opacity(0.12), in: RoundedRectangle(cornerRadius: 9, style: .continuous))
                }
                .disabled(isFetchingGrounding)

                Button {
                    Task { await viewModel.toggleCaregiverAudio(for: alert) }
                } label: {
                    HStack(spacing: 5) {
                        Image(systemName: isSpeaking ? "stop.circle.fill" : "waveform.circle.fill")
                            .symbolEffect(.pulse, isActive: isSpeaking)
                        Text(isSpeaking ? "Stop Audio" : "Caregiver Audio (TTS)")
                            .font(.caption2.bold())
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 9)
                    .foregroundStyle(.white)
                    .background(isSpeaking ? MedTheme.criticalCoral : MedTheme.deepTeal, in: RoundedRectangle(cornerRadius: 9, style: .continuous))
                }
            }

            if isSpeaking, let engine = viewModel.activeAudioEngineLabel {
                HStack(spacing: 6) {
                    Image(systemName: "speaker.wave.3.fill")
                        .foregroundStyle(MedTheme.deepTeal)
                        .symbolEffect(.variableColor.iterative)
                    Text("Speaking via \(engine) · Anonymized Script (0 B PII)")
                        .font(.system(.caption2, design: .monospaced))
                        .foregroundStyle(MedTheme.deepTeal)
                }
            }

            // Expandable FDA Search Grounding Citation Disclosure Card
            if let summary = alert.fdaGroundingSummary {
                DisclosureGroup(isExpanded: $showCitationsExpanded) {
                    VStack(alignment: .leading, spacing: 8) {
                        Text(summary)
                            .font(.caption)
                            .foregroundStyle(.primary)
                            .padding(.top, 4)

                        if !alert.fdaCitationUrls.isEmpty {
                            VStack(alignment: .leading, spacing: 4) {
                                Text("VERIFIED SOURCES")
                                    .font(.system(size: 9, weight: .bold, design: .monospaced))
                                    .foregroundStyle(.secondary)
                                ForEach(alert.fdaCitationUrls, id: \.self) { urlString in
                                    if let url = URL(string: urlString) {
                                        Link(destination: url) {
                                            HStack(spacing: 4) {
                                                Image(systemName: "link")
                                                    .font(.caption2)
                                                Text(url.host ?? urlString)
                                                    .font(.caption2.weight(.semibold))
                                                    .lineLimit(1)
                                                Spacer()
                                                Image(systemName: "arrow.up.right.square")
                                                    .font(.caption2)
                                            }
                                            .foregroundStyle(MedTheme.cloudIndigo)
                                            .padding(.horizontal, 8)
                                            .padding(.vertical, 5)
                                            .background(MedTheme.cloudIndigo.opacity(0.08), in: RoundedRectangle(cornerRadius: 6, style: .continuous))
                                        }
                                    }
                                }
                            }
                        }
                    }
                } label: {
                    HStack(spacing: 5) {
                        Image(systemName: "checkmark.shield.fill")
                            .foregroundStyle(MedTheme.cloudIndigo)
                        Text("FDA Search Grounding Disclosure (Generic Pairs Only)")
                            .font(.caption.bold())
                            .foregroundStyle(MedTheme.cloudIndigo)
                    }
                }
                .padding(10)
                .background(MedTheme.cloudIndigo.opacity(0.06), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
            }
        }
        .padding(14)
        .background(MedTheme.cardBackground, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 14, style: .continuous)
                .strokeBorder(severityColor.opacity(0.45), lineWidth: 1.5)
        )
    }
}

// MARK: - Reconciled Medication Row Card with ON_DEVICE / IN_CLOUD Receipt Pill

struct MedicationItemCard: View {
    let item: MedicationItem
    let onDelete: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(item.brandName)
                        .font(.subheadline.bold())
                    Text(item.primarySummaryStrength)
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(MedTheme.deepTeal)
                }
                Spacer()

                // ON_DEVICE vs IN_CLOUD Cryptographic Inference Receipt Pill
                HStack(spacing: 4) {
                    Image(systemName: item.inferenceSource == .onDevice ? "cpu.fill" : "icloud.fill")
                        .font(.system(size: 9))
                    Text(item.inferenceSource.displayLabel)
                        .font(.system(size: 10, weight: .bold, design: .monospaced))
                }
                .foregroundStyle(item.inferenceSource == .onDevice ? MedTheme.verifiedEmerald : MedTheme.cloudIndigo)
                .padding(.horizontal, 8)
                .padding(.vertical, 4)
                .background(
                    (item.inferenceSource == .onDevice ? MedTheme.verifiedEmerald : MedTheme.cloudIndigo).opacity(0.12),
                    in: Capsule()
                )
            }

            Text("Sig: \(item.sigRaw)")
                .font(.caption)
                .foregroundStyle(.secondary)

            // Calculated Deterministic Daily Totals
            HStack(spacing: 6) {
                ForEach(item.dailyTotalMg.keys.sorted(), id: \.self) { ing in
                    let total = item.dailyTotalMg[ing] ?? 0
                    Text("\(ing.capitalized): \(Int(total).formatted()) mg/day")
                        .font(.system(.caption2, design: .monospaced).bold())
                        .foregroundStyle(ing == "acetaminophen" && total >= 1300 ? MedTheme.warningAmber : .primary)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 4)
                        .background(Color.primary.opacity(0.06), in: RoundedRectangle(cornerRadius: 6, style: .continuous))
                }
                Spacer()
                Text("\(Int(item.confidence * 100))% conf")
                    .font(.system(.caption2, design: .monospaced))
                    .foregroundStyle(.secondary)
            }

            if item.needsHumanReview {
                HStack(spacing: 6) {
                    Image(systemName: "person.badge.shield.checkmark.fill")
                        .foregroundStyle(MedTheme.warningAmber)
                    Text(item.reviewReason ?? "Low confidence — pharmacist verification required.")
                        .font(.caption2.weight(.medium))
                        .foregroundStyle(MedTheme.warningAmber)
                }
                .padding(8)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(MedTheme.warningAmber.opacity(0.12), in: RoundedRectangle(cornerRadius: 8, style: .continuous))
            }

            HStack {
                if !item.redactedPiiFields.isEmpty {
                    Label("\(item.redactedPiiFields.count) PII fields scrubbed locally", systemImage: "eye.slash.fill")
                        .font(.caption2)
                        .foregroundStyle(MedTheme.verifiedEmerald)
                }
                Spacer()
                Button(role: .destructive, action: onDelete) {
                    Image(systemName: "xmark.circle.fill")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
                .buttonStyle(.plain)
            }
        }
        .padding(12)
        .background(MedTheme.cardBackground, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 14, style: .continuous)
                .strokeBorder(MedTheme.borderSubtle, lineWidth: 1)
        )
    }
}
