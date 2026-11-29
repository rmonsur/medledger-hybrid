import Charts
import SwiftUI

/// F-2 Frontier iOS View: Serene "Dose" 24-Hour Cumulative Exposure Timeline + SwiftPieces
/// Plots hour-by-hour (`00:00 -> 24:00`) cumulative Acetaminophen or Ibuprofen load
/// against a dashed crimson FDA ceiling rule, pinpointing the exact breach hour (`18:00`)
/// with `GlassSegments` ingredient switch and 1-tap `ElasticButton` resolution (`Hold Tylenol / Hold Napa / Hold Panadol`).
public struct ToxicityTimelineView: View {
    @Bindable var viewModel: LedgerViewModel
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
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
        viewModel.primaryConflictingHomeBottle(for: activeIngredient)
    }

    public var body: some View {
        let isBreached = peakMg > ceilingMg
        let lineTint: Color = isBreached ? DoseTheme.danger : DoseTheme.accent

        VStack(alignment: .leading, spacing: 14) {
            AdaptableStack(horizontalAlignment: .leading, verticalAlignment: .center, spacing: 10) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("24-hour \(activeIngredient) exposure")
                        .font(.headline)
                        .foregroundStyle(DoseTheme.ink)
                    Text(isBreached
                         ? "Crosses the safe limit at \(firstBreachPoint?.label ?? "18:00")"
                         : "Stays safely below the daily ceiling")
                        .font(.caption)
                        .foregroundStyle(isBreached ? DoseTheme.danger : DoseTheme.secondaryInk)
                }
                Spacer()
                if viewModel.cumulativeAcetaminophenMg > 0 && viewModel.cumulativeIbuprofenMg > 0 {
                    GlassSegments(
                        options: ["acetaminophen", "ibuprofen"],
                        selection: $selectedIngredient,
                        height: 32,
                        style: DosePiecesStyle.segmentsCompact
                    ) { ing in
                        ing == "acetaminophen" ? "APAP" : "NSAID"
                    }
                    .frame(width: 132)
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
                            colors: [lineTint.opacity(0.24), lineTint.opacity(0.02)],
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

                // Dashed Crimson FDA Adult Max Ceiling RuleMark
                RuleMark(y: .value("FDA Limit", ceilingMg))
                    .foregroundStyle(DoseTheme.danger.opacity(0.85))
                    .lineStyle(StrokeStyle(lineWidth: 1.5, dash: [6, 4]))
                    .annotation(position: .top, alignment: .trailing) {
                        Text("\(Int(ceilingMg).formatted()) mg limit")
                            .font(.system(.caption2, design: .monospaced).weight(.semibold))
                            .foregroundStyle(DoseTheme.danger)
                            .padding(.horizontal, 7)
                            .padding(.vertical, 2)
                            .background(DoseTheme.softCrimson, in: Capsule())
                    }

                // Breach Hour Callout
                if let breach = firstBreachPoint {
                    PointMark(
                        x: .value("Breach Hour", breach.hour),
                        y: .value("Breach mg", breach.cumulativeMg)
                    )
                    .symbolSize(85)
                    .foregroundStyle(DoseTheme.danger)
                    .annotation(position: .top, alignment: .center) {
                        Text("\(breach.label) · \(Int(breach.cumulativeMg).formatted()) mg")
                            .font(.system(.caption2, design: .monospaced).bold())
                            .foregroundStyle(.white)
                            .padding(.horizontal, 8)
                            .padding(.vertical, 4)
                            .background(DoseTheme.danger, in: Capsule())
                    }
                }
            }
            .chartXScale(domain: 0...24)
            .chartYScale(domain: 0...max(ceilingMg * 1.25, peakMg * 1.18))
            .chartXAxis {
                AxisMarks(values: [0, 6, 12, 18, 24]) { value in
                    AxisGridLine(stroke: StrokeStyle(lineWidth: 0.5))
                    AxisValueLabel {
                        if let h = value.as(Int.self) {
                            Text(String(format: "%02d:00", h))
                                .font(.system(size: 10, design: .monospaced))
                                .foregroundStyle(DoseTheme.secondaryInk)
                        }
                    }
                }
            }
            .chartYAxis {
                AxisMarks(position: .leading) { value in
                    AxisGridLine(stroke: StrokeStyle(lineWidth: 0.5))
                    AxisValueLabel {
                        if let mg = value.as(Double.self) {
                            Text("\(Int(mg))")
                                .font(.system(size: 10, design: .monospaced))
                                .foregroundStyle(DoseTheme.secondaryInk)
                        }
                    }
                }
            }
            .frame(height: 186)
            .animation(reduceMotion ? nil : .spring(response: 0.45, dampingFraction: 0.8), value: peakMg)

            // 1-Tap ElasticButton Caregiver Resolution Action (supports US Tylenol, BD Napa, SG Panadol)
            if let candidate = homeBottleCandidate {
                AdaptableStack(horizontalAlignment: .leading, verticalAlignment: .center, spacing: 12) {
                    Text(candidate.held
                         ? "\(candidate.brandName) paused · Peak \(Int(peakMg).formatted()) mg"
                         : "Pause \(candidate.brandName) to stay under \(Int(ceilingMg).formatted()) mg")
                        .font(.caption)
                        .foregroundStyle(candidate.held ? DoseTheme.accent : DoseTheme.secondaryInk)
                        .fixedSize(horizontal: false, vertical: true)
                    Spacer()
                    Button {
                        withAnimation(reduceMotion ? nil : .spring(response: 0.4, dampingFraction: 0.8)) {
                            viewModel.toggleItemHeld(id: candidate.id)
                        }
                    } label: {
                        Text(viewModel.holdButtonTitle(for: activeIngredient))
                            .font(.caption.bold())
                    }
                    .buttonStyle(
                        .elastic(
                            ElasticButton.Style(
                                fill: candidate.held ? DoseTheme.accentSolid : DoseTheme.dangerSolid,
                                ink: .white,
                                radius: nil,
                                height: 44,
                                padding: 14,
                                depth: false
                            )
                        )
                    )
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 8)
                .background(
                    candidate.held ? DoseTheme.softMint : DoseTheme.softCrimson.opacity(0.75),
                    in: RoundedRectangle(cornerRadius: DoseTheme.innerRadius, style: .continuous)
                )
            }
        }
        .padding(DoseTheme.spaceMD)
        .glassSurface(.rect(cornerRadius: DoseTheme.outerRadius), style: DosePiecesStyle.glassCard)
        .doseCardBorder(
            cornerRadius: DoseTheme.outerRadius,
            accentColor: isBreached ? DoseTheme.danger.opacity(0.35) : DoseTheme.borderSubtle,
            isEmphasized: isBreached
        )
    }
}
