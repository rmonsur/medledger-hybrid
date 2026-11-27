import Charts
import SwiftUI

/// F-2 Frontier iOS View: Native Swift Charts 24-Hour Cumulative Toxicity Exposure Timeline
/// Plots hour-by-hour (`00:00 -> 24:00`) cumulative Acetaminophen (or Ibuprofen) exposure
/// against a dashed red FDA ceiling `RuleMark`, pinpointing exact breach hour (`18:00`) with
/// 1-tap caregiver "Hold Home Tylenol" live resolution simulation!
public struct ToxicityTimelineView: View {
    @Bindable var viewModel: LedgerViewModel
    @State private var selectedIngredient: String = "acetaminophen"

    public init(viewModel: LedgerViewModel) {
        self.viewModel = viewModel
    }

    private var activeIngredient: String {
        if selectedIngredient == "ibuprofen" && viewModel.cumulativeIbuprofenMg > 0 {
            return "ibuprofen"
        }
        if viewModel.cumulativeAcetaminophenMg == 0 && viewModel.cumulativeIbuprofenMg > 0 {
            return "ibuprofen"
        }
        return "acetaminophen"
    }

    private var ceilingMg: Double {
        activeIngredient == "ibuprofen"
            ? viewModel.ibuprofenCeilingMg
            : viewModel.acetaminophenCeilingMg
    }

    private var points: [HourlyExposurePoint] {
        viewModel.hourlyExposureTimeline(for: activeIngredient)
    }

    private var peakMg: Double {
        points.map(\.cumulativeMg).max() ?? 0
    }

    private var firstBreachPoint: HourlyExposurePoint? {
        points.first(where: { $0.isBreach })
    }

    private var homeBottleCandidate: MedicationItem? {
        viewModel.medications.first(where: {
            $0.sourceType == .bottle
            && ($0.ingredientDailyTotals[activeIngredient] ?? 0) > 0
            && ($0.brandName.lowercased().contains("tylenol") || $0.brandName.lowercased().contains("advil"))
        }) ?? viewModel.medications.first(where: {
            ($0.ingredientDailyTotals[activeIngredient] ?? 0) > 0
        })
    }

    public var body: some View {
        let isBreached = peakMg > ceilingMg
        let lineTint: Color = isBreached ? MedTheme.criticalCoral : MedTheme.verifiedEmerald

        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 3) {
                    Text("24-HOUR CUMULATIVE EXPOSURE TIMELINE")
                        .font(.system(.caption2, design: .monospaced).bold())
                        .foregroundStyle(isBreached ? MedTheme.criticalCoral : MedTheme.deepTeal)
                    Text("\(activeIngredient.capitalized) Pharmacokinetic Load (00:00 → 24:00)")
                        .font(.subheadline.bold())
                }
                Spacer()
                if viewModel.cumulativeAcetaminophenMg > 0 && viewModel.cumulativeIbuprofenMg > 0 {
                    Picker("Ingredient", selection: $selectedIngredient) {
                        Text("APAP").tag("acetaminophen")
                        Text("NSAID").tag("ibuprofen")
                    }
                    .pickerStyle(.segmented)
                    .frame(width: 122)
                }
            }

            Chart {
                ForEach(points) { pt in
                    AreaMark(
                        x: .value("Hour", pt.hour),
                        y: .value("Cumulative mg", pt.cumulativeMg)
                    )
                    .interpolationMethod(.stepEnd)
                    .foregroundStyle(
                        LinearGradient(
                            colors: [lineTint.opacity(0.32), lineTint.opacity(0.03)],
                            startPoint: .top,
                            endPoint: .bottom
                        )
                    )

                    LineMark(
                        x: .value("Hour", pt.hour),
                        y: .value("Cumulative mg", pt.cumulativeMg)
                    )
                    .interpolationMethod(.stepEnd)
                    .lineStyle(StrokeStyle(lineWidth: 2.5))
                    .foregroundStyle(lineTint)
                }

                // Dashed Red FDA Adult Max Ceiling RuleMark
                RuleMark(y: .value("FDA Ceiling", ceilingMg))
                    .foregroundStyle(MedTheme.criticalCoral)
                    .lineStyle(StrokeStyle(lineWidth: 1.8, dash: [6, 4]))
                    .annotation(position: .top, alignment: .trailing) {
                        Text("FDA Ceiling \(Int(ceilingMg).formatted()) mg")
                            .font(.system(size: 9, weight: .bold, design: .monospaced))
                            .foregroundStyle(MedTheme.criticalCoral)
                            .padding(.horizontal, 6)
                            .padding(.vertical, 2)
                            .background(MedTheme.criticalCoral.opacity(0.12), in: Capsule())
                    }

                // Exact Breach Hour PointMark Callout (e.g., 18:00 — 5,300 mg)
                if let breach = firstBreachPoint {
                    PointMark(
                        x: .value("Breach Hour", breach.hour),
                        y: .value("Breach mg", breach.cumulativeMg)
                    )
                    .symbolSize(90)
                    .foregroundStyle(MedTheme.criticalCoral)
                    .annotation(position: .top, alignment: .center) {
                        VStack(spacing: 1) {
                            Text("BREACH @ \(breach.label)")
                                .font(.system(size: 9, weight: .bold, design: .monospaced))
                            Text("\(Int(breach.cumulativeMg).formatted()) mg (+\(Int(breach.cumulativeMg - ceilingMg).formatted()))")
                                .font(.system(size: 9, weight: .bold, design: .monospaced))
                        }
                        .foregroundStyle(.white)
                        .padding(.horizontal, 7)
                        .padding(.vertical, 4)
                        .background(MedTheme.criticalCoral, in: RoundedRectangle(cornerRadius: 6, style: .continuous))
                    }
                }
            }
            .chartXScale(domain: 0...24)
            .chartYScale(domain: 0...max(ceilingMg * 1.25, peakMg * 1.18))
            .chartXAxis {
                AxisMarks(values: [0, 6, 12, 18, 24]) { value in
                    AxisGridLine()
                    AxisValueLabel {
                        if let h = value.as(Int.self) {
                            Text(String(format: "%02d:00", h))
                                .font(.system(size: 10, design: .monospaced))
                        }
                    }
                }
            }
            .chartYAxis {
                AxisMarks(position: .leading) { value in
                    AxisGridLine()
                    AxisValueLabel {
                        if let mg = value.as(Double.self) {
                            Text("\(Int(mg))")
                                .font(.system(size: 10, design: .monospaced))
                        }
                    }
                }
            }
            .frame(height: 196)
            .animation(.spring(response: 0.45, dampingFraction: 0.8), value: peakMg)

            // 1-Tap Caregiver Resolution Simulation ("Hold Home Tylenol")
            if let candidate = homeBottleCandidate {
                HStack(spacing: 10) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(candidate.held ? "Resolution Active: \(candidate.brandName) Held" : "Interactive Resolution Simulation")
                            .font(.caption.bold())
                            .foregroundStyle(candidate.held ? MedTheme.verifiedEmerald : .primary)
                        Text(candidate.held
                             ? "Peak 24h exposure safely reduced to \(Int(peakMg).formatted()) mg (below \(Int(ceilingMg).formatted()) mg ceiling)."
                             : "Tap to simulate pausing \(candidate.brandName) before the \(firstBreachPoint?.label ?? "18:00") breach dose.")
                            .font(.caption2)
                            .foregroundStyle(.secondary)
                    }
                    Spacer()
                    Button {
                        withAnimation(.spring(response: 0.4, dampingFraction: 0.8)) {
                            viewModel.toggleItemHeld(id: candidate.id)
                        }
                    } label: {
                        HStack(spacing: 5) {
                            Image(systemName: candidate.held ? "arrow.uturn.backward.circle.fill" : "pause.circle.fill")
                            Text(candidate.held ? "Resume" : (activeIngredient == "acetaminophen" ? "Hold Home Tylenol" : "Hold Home NSAID"))
                                .font(.caption2.bold())
                        }
                        .padding(.horizontal, 12)
                        .padding(.vertical, 8)
                        .foregroundStyle(.white)
                        .background(candidate.held ? MedTheme.deepTeal : MedTheme.criticalCoral, in: Capsule())
                    }
                }
                .padding(10)
                .background(
                    (candidate.held ? MedTheme.verifiedEmerald : MedTheme.criticalCoral).opacity(0.08),
                    in: RoundedRectangle(cornerRadius: 12, style: .continuous)
                )
            }
        }
        .padding(16)
        .background(MedTheme.cardBackground, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .strokeBorder(isBreached ? MedTheme.criticalCoral.opacity(0.45) : MedTheme.borderSubtle, lineWidth: 1.2)
        )
    }
}
