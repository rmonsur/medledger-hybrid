import Charts
import SwiftUI

/// F-2 Frontier iOS View: Serene "Dose" 24-Hour Cumulative Exposure Timeline
/// Plots hour-by-hour (`00:00 -> 24:00`) cumulative Acetaminophen or Ibuprofen load
/// against a dashed crimson FDA ceiling rule, pinpointing the exact breach hour (`18:00`)
/// with a 1-tap "Hold Home Tylenol" live resolution simulation.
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
        let lineTint: Color = isBreached ? MedTheme.crimson : MedTheme.pharmacyGreen

        VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .center) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("24-hour \(activeIngredient) exposure")
                        .font(.headline)
                        .foregroundStyle(MedTheme.ink)
                    Text(isBreached
                         ? "Crosses the safe limit at \(firstBreachPoint?.label ?? "18:00")"
                         : "Stays safely below the daily ceiling")
                        .font(.caption)
                        .foregroundStyle(isBreached ? MedTheme.crimson : MedTheme.secondaryInk)
                }
                Spacer()
                if viewModel.cumulativeAcetaminophenMg > 0 && viewModel.cumulativeIbuprofenMg > 0 {
                    Picker("Ingredient", selection: $selectedIngredient) {
                        Text("APAP").tag("acetaminophen")
                        Text("NSAID").tag("ibuprofen")
                    }
                    .pickerStyle(.segmented)
                    .frame(width: 124)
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
                    .foregroundStyle(MedTheme.crimson.opacity(0.85))
                    .lineStyle(StrokeStyle(lineWidth: 1.5, dash: [6, 4]))
                    .annotation(position: .top, alignment: .trailing) {
                        Text("\(Int(ceilingMg).formatted()) mg limit")
                            .font(.system(.caption2, design: .monospaced).weight(.semibold))
                            .foregroundStyle(MedTheme.crimson)
                            .padding(.horizontal, 7)
                            .padding(.vertical, 2)
                            .background(MedTheme.softCrimson, in: Capsule())
                    }

                // Breach Hour Callout
                if let breach = firstBreachPoint {
                    PointMark(
                        x: .value("Breach Hour", breach.hour),
                        y: .value("Breach mg", breach.cumulativeMg)
                    )
                    .symbolSize(85)
                    .foregroundStyle(MedTheme.crimson)
                    .annotation(position: .top, alignment: .center) {
                        Text("\(breach.label) · \(Int(breach.cumulativeMg).formatted()) mg")
                            .font(.system(.caption2, design: .monospaced).bold())
                            .foregroundStyle(.white)
                            .padding(.horizontal, 8)
                            .padding(.vertical, 4)
                            .background(MedTheme.crimson, in: Capsule())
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
                                .foregroundStyle(MedTheme.secondaryInk)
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
                                .foregroundStyle(MedTheme.secondaryInk)
                        }
                    }
                }
            }
            .frame(height: 186)
            .animation(.spring(response: 0.45, dampingFraction: 0.8), value: peakMg)

            // 1-Tap Caregiver Resolution Action
            if let candidate = homeBottleCandidate {
                HStack(spacing: 12) {
                    Text(candidate.held
                         ? "\(candidate.brandName) paused · Peak \(Int(peakMg).formatted()) mg"
                         : "Pause \(candidate.brandName) to stay under \(Int(ceilingMg).formatted()) mg")
                        .font(.caption)
                        .foregroundStyle(candidate.held ? MedTheme.pharmacyGreen : MedTheme.secondaryInk)
                        .fixedSize(horizontal: false, vertical: true)
                    Spacer()
                    Button {
                        withAnimation(.spring(response: 0.4, dampingFraction: 0.8)) {
                            viewModel.toggleItemHeld(id: candidate.id)
                        }
                    } label: {
                        Text(candidate.held ? "Resume" : (activeIngredient == "acetaminophen" ? "Hold Tylenol" : "Hold NSAID"))
                            .font(.caption.bold())
                            .padding(.horizontal, 14)
                            .frame(height: 36)
                            .foregroundStyle(.white)
                            .background(candidate.held ? MedTheme.pharmacyGreen : MedTheme.crimson, in: Capsule())
                    }
                    .frame(minHeight: 44)
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 6)
                .background(
                    candidate.held ? MedTheme.softMint : MedTheme.softCrimson.opacity(0.75),
                    in: RoundedRectangle(cornerRadius: MedTheme.innerRadius, style: .continuous)
                )
            }
        }
        .padding(MedTheme.spaceMD)
        .background(MedTheme.cardBackground, in: RoundedRectangle(cornerRadius: MedTheme.outerRadius, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: MedTheme.outerRadius, style: .continuous)
                .strokeBorder(isBreached ? MedTheme.crimson.opacity(0.35) : MedTheme.borderSubtle, lineWidth: 1)
        )
        .shadow(color: MedTheme.cardShadow, radius: 12, y: 4)
    }
}
