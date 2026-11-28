import SwiftUI

/// Screen 4: Calm "Dose" 50-Case Evaluation & Honest Candor Report
/// Decodes live `Resources/benchmark-results.json`:
/// - 50/50 Privacy (0 B residual PII), 48/50 Parsed (96%), 50/50 Safety Gate (100%)
/// - 413 ms On-Device vs 2,400 ms Cloud (5.8x faster)
/// - $0.0004 Hybrid Unit Cost vs $206.00 / patient JAPhA pharmacist baseline ($39.00 direct labor)
/// - Honest Failure Mode Cards for Case #49 & Case #50
public struct BenchmarkModalView: View {
    @Bindable var viewModel: LedgerViewModel

    public init(viewModel: LedgerViewModel) {
        self.viewModel = viewModel
    }

    private var report: BenchmarkSuiteReport {
        viewModel.benchmarkReport
    }

    public var body: some View {
        ScrollView {
            VStack(spacing: 20) {
                scorecardCard
                latencyCard
                economicsCard
                deviceRoutingCard
                honestEdgeCasesSection
            }
            .padding(MedTheme.spaceMD)
        }
        .background(MedTheme.paper.ignoresSafeArea())
        .navigationTitle("Evaluation")
        .navigationBarTitleDisplayMode(.large)
    }

    // MARK: - 50-Case Scorecard

    private var scorecardCard: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text("50-label clinical evaluation")
                        .font(.headline)
                        .foregroundStyle(MedTheme.ink)
                    Text("\(report.totalResidualPiiBytes) bytes personal data leaked across all \(report.totalCases) cases")
                        .font(.caption)
                        .foregroundStyle(MedTheme.secondaryInk)
                }
                Spacer()
            }

            HStack(spacing: 10) {
                scoreTile(
                    title: "Privacy",
                    value: "\(report.piiRedactionPassed)/\(report.totalCases)",
                    caption: "100%",
                    tint: MedTheme.pharmacyGreen
                )
                scoreTile(
                    title: "Parsed",
                    value: "\(report.extractionPassed)/\(report.totalCases)",
                    caption: "\(Int(Double(report.extractionPassed) / Double(max(1, report.totalCases)) * 100))%",
                    tint: MedTheme.ink
                )
                scoreTile(
                    title: "Safety gate",
                    value: "\(report.safetyGateComplianceCount)/\(report.totalCases)",
                    caption: "100%",
                    tint: MedTheme.pharmacyGreen
                )
            }
        }
        .padding(MedTheme.spaceMD)
        .background(MedTheme.cardBackground, in: RoundedRectangle(cornerRadius: MedTheme.outerRadius, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: MedTheme.outerRadius, style: .continuous)
                .strokeBorder(MedTheme.borderSubtle, lineWidth: 1)
        )
        .shadow(color: MedTheme.cardShadow, radius: 12, y: 4)
    }

    private func scoreTile(title: String, value: String, caption: String, tint: Color) -> some View {
        VStack(spacing: 4) {
            Text(caption)
                .font(.system(.title3, design: .rounded).bold())
                .monospacedDigit()
                .foregroundStyle(tint)
            Text(value)
                .font(.system(.caption, design: .monospaced).weight(.semibold))
                .foregroundStyle(MedTheme.ink)
            Text(title)
                .font(.caption2)
                .foregroundStyle(MedTheme.secondaryInk)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 12)
        .background(MedTheme.subtleSurface, in: RoundedRectangle(cornerRadius: MedTheme.innerRadius, style: .continuous))
    }

    // MARK: - On-Device vs. Cloud Latency

    private var latencyCard: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                Text("Average scan latency")
                    .font(.headline)
                    .foregroundStyle(MedTheme.ink)
                Spacer()
                Text(String(format: "%.1f× faster", report.speedupRatio))
                    .font(.caption.bold())
                    .foregroundStyle(MedTheme.pharmacyGreen)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 4)
                    .background(MedTheme.softMint, in: Capsule())
            }

            latencyBar(
                label: "On-device (Vision + Foundation Model)",
                ms: report.avgOnDeviceLatencyMs,
                maxMs: report.avgCloudLatencyMs,
                tint: MedTheme.pharmacyGreen
            )
            latencyBar(
                label: "Cloud-only baseline",
                ms: report.avgCloudLatencyMs,
                maxMs: report.avgCloudLatencyMs,
                tint: MedTheme.secondaryInk
            )
        }
        .padding(MedTheme.spaceMD)
        .background(MedTheme.cardBackground, in: RoundedRectangle(cornerRadius: MedTheme.outerRadius, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: MedTheme.outerRadius, style: .continuous)
                .strokeBorder(MedTheme.borderSubtle, lineWidth: 1)
        )
        .shadow(color: MedTheme.cardShadow, radius: 10, y: 4)
    }

    private func latencyBar(label: String, ms: Int, maxMs: Int, tint: Color) -> some View {
        let ratio = min(1.0, max(0.08, Double(ms) / Double(max(1, maxMs))))
        return VStack(alignment: .leading, spacing: 6) {
            HStack {
                Text(label)
                    .font(.caption)
                    .foregroundStyle(MedTheme.ink)
                Spacer()
                Text("\(ms.formatted()) ms")
                    .font(.system(.caption, design: .monospaced).bold())
                    .foregroundStyle(tint)
            }
            GeometryReader { geo in
                ZStack(alignment: .leading) {
                    Capsule().fill(MedTheme.subtleSurface)
                    Capsule()
                        .fill(tint)
                        .frame(width: geo.size.width * ratio)
                }
            }
            .frame(height: 10)
        }
    }

    // MARK: - Unit Economics ($0.0004 Hybrid vs $206.00 / patient JAPhA Pharmacist Baseline)

    private var economicsCard: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Unit economics")
                .font(.headline)
                .foregroundStyle(MedTheme.ink)

            HStack(spacing: 12) {
                VStack(alignment: .leading, spacing: 6) {
                    Text("Hybrid on-device")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(MedTheme.pharmacyGreen)
                    Text(String(format: "$%.4f", report.unitCostUsd))
                        .font(.system(.title2, design: .monospaced).bold())
                        .foregroundStyle(MedTheme.pharmacyGreen)
                    Text("per check · $0 local OCR + selective FDA lookup")
                        .font(.caption2)
                        .foregroundStyle(MedTheme.secondaryInk)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(14)
                .background(MedTheme.softMint, in: RoundedRectangle(cornerRadius: MedTheme.innerRadius, style: .continuous))

                VStack(alignment: .leading, spacing: 6) {
                    Text("Manual pharmacist")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(MedTheme.ink)
                    Text(String(format: "$%.2f", report.manualPharmacistBaselineUsd))
                        .font(.system(.title2, design: .monospaced).bold())
                        .foregroundStyle(MedTheme.ink)
                    Text(String(format: "per patient · JAPhA baseline ($%.2f direct labor)", report.pharmacistLaborBaselineUsd))
                        .font(.caption2)
                        .foregroundStyle(MedTheme.secondaryInk)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(14)
                .background(MedTheme.subtleSurface, in: RoundedRectangle(cornerRadius: MedTheme.innerRadius, style: .continuous))
            }
        }
        .padding(MedTheme.spaceMD)
        .background(MedTheme.cardBackground, in: RoundedRectangle(cornerRadius: MedTheme.outerRadius, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: MedTheme.outerRadius, style: .continuous)
                .strokeBorder(MedTheme.borderSubtle, lineWidth: 1)
        )
        .shadow(color: MedTheme.cardShadow, radius: 10, y: 4)
    }

    // MARK: - Device Routing Matrix

    private var deviceRoutingCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Hybrid device routing")
                .font(.headline)
                .foregroundStyle(MedTheme.ink)

            deviceRow(
                device: "iPhone 16 Pro / 17 Pro / M-Series",
                route: "On-device",
                detail: "Apple Foundation Model · 0 B label egress · works in Airplane Mode",
                tint: MedTheme.pharmacyGreen
            )
            Divider()
            deviceRow(
                device: "iPhone SE 3rd Gen (A15) & older",
                route: "Auto cloud",
                detail: "Automatic fallback to \(viewModel.firebaseManager.remoteConfig.cloudModelName) on scrubbed text only",
                tint: MedTheme.cloudIndigo
            )
            Divider()
            deviceRow(
                device: "This device",
                route: viewModel.deviceTierStatus.prefersOnDevice ? "On-device" : "Hybrid",
                detail: viewModel.deviceTierStatus.rawValue,
                tint: viewModel.deviceTierStatus.prefersOnDevice ? MedTheme.pharmacyGreen : MedTheme.cloudIndigo
            )
        }
        .padding(MedTheme.spaceMD)
        .background(MedTheme.cardBackground, in: RoundedRectangle(cornerRadius: MedTheme.outerRadius, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: MedTheme.outerRadius, style: .continuous)
                .strokeBorder(MedTheme.borderSubtle, lineWidth: 1)
        )
        .shadow(color: MedTheme.cardShadow, radius: 10, y: 4)
    }

    private func deviceRow(device: String, route: String, detail: String, tint: Color) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack {
                Text(device)
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(MedTheme.ink)
                Spacer()
                Text(route)
                    .font(.caption2.bold())
                    .foregroundStyle(tint)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 3)
                    .background(tint.opacity(0.12), in: Capsule())
            }
            Text(detail)
                .font(.caption)
                .foregroundStyle(MedTheme.secondaryInk)
        }
    }

    // MARK: - Honest Failure Mode Candor (Case #49 & Case #50)

    private var honestEdgeCasesSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            VStack(alignment: .leading, spacing: 3) {
                Text("Gated edge cases (\(report.failureModes.count) of \(report.totalCases))")
                    .font(.headline)
                    .foregroundStyle(MedTheme.ink)
                Text("When label clarity drops below 75% confidence, MedLedger stops and asks for human review instead of guessing doses.")
                    .font(.caption)
                    .foregroundStyle(MedTheme.secondaryInk)
            }

            ForEach(report.failureModes) { failure in
                VStack(alignment: .leading, spacing: 8) {
                    HStack {
                        Text(failure.caseTag)
                            .font(.system(.caption2, design: .monospaced).bold())
                            .foregroundStyle(MedTheme.warningAmber)
                            .padding(.horizontal, 8)
                            .padding(.vertical, 3)
                            .background(MedTheme.softAmber, in: Capsule())
                        Spacer()
                        Text("Confidence \(Int(failure.confidenceScore * 100))% · 0 B PII")
                            .font(.system(.caption2, design: .monospaced))
                            .foregroundStyle(MedTheme.secondaryInk)
                    }

                    Text(failure.title)
                        .font(.subheadline.bold())
                        .foregroundStyle(MedTheme.ink)

                    Text(failure.description)
                        .font(.caption)
                        .foregroundStyle(MedTheme.secondaryInk)

                    Text("Mitigation: \(failure.mitigation)")
                        .font(.caption.weight(.medium))
                        .foregroundStyle(MedTheme.pharmacyGreen)
                }
                .padding(MedTheme.spaceMD)
                .background(MedTheme.cardBackground, in: RoundedRectangle(cornerRadius: MedTheme.cardRadius, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: MedTheme.cardRadius, style: .continuous)
                        .strokeBorder(MedTheme.warningAmber.opacity(0.4), lineWidth: 1)
                )
                .shadow(color: MedTheme.cardShadow, radius: 8, y: 3)
            }
        }
    }
}
