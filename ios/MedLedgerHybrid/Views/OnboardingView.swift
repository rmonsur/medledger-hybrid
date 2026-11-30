import SwiftUI

/// Screen 0: Calm, Spacious 1-Page Use-Case Onboarding ("Dose")
/// Three focused workflows + instant Open Scanner CTA with generous typography and zero gesture contention.
public struct OnboardingView: View {
    @Bindable var viewModel: LedgerViewModel
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    public init(viewModel: LedgerViewModel) {
        self.viewModel = viewModel
    }

    public var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                headerBar
                heroPrompt
                useCaseStack
                bottomBar
            }
            .padding(.horizontal, 18)
            .padding(.top, 16)
            .padding(.bottom, 28)
            .frame(maxWidth: 580)
            .frame(maxWidth: .infinity)
        }
        .background(DoseTheme.paper.ignoresSafeArea())
    }

    // MARK: - Brand + Single-Line Offline Available Chip

    private var headerBar: some View {
        HStack(spacing: 10) {
            HStack(spacing: 9) {
                ZStack {
                    RoundedRectangle(cornerRadius: 10, style: .continuous)
                        .fill(DoseTheme.accentSolid)
                        .frame(width: 32, height: 32)
                    Image(systemName: "cross.case.fill")
                        .font(.system(size: 14, weight: .semibold))
                        .foregroundStyle(.white)
                }
                Text("MedLedger")
                    .font(.title3.weight(.bold))
                    .foregroundStyle(DoseTheme.ink)
            }

            Spacer(minLength: 8)

            HStack(spacing: 6) {
                Image(systemName: "checkmark.circle.fill")
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(DoseTheme.accent)
                    .accessibilityHidden(true)

                Text("Offline Available")
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(DoseTheme.accent)
                    .lineLimit(1)
                    .fixedSize(horizontal: true, vertical: false)
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 7)
            .background(DoseTheme.softMint, in: Capsule())
        }
    }

    // MARK: - Clear, Condensed Hero Prompt

    private var heroPrompt: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("What are you checking?")
                .font(.system(size: 29, weight: .bold, design: .rounded))
                .tracking(-0.4)
                .foregroundStyle(DoseTheme.ink)
                .minimumScaleFactor(0.85)
                .fixedSize(horizontal: false, vertical: true)

            Text("Catch hidden double doses across discharge papers, foreign packs, and zero-Wi-Fi blackout zones.")
                .font(.callout)
                .lineSpacing(3)
                .foregroundStyle(DoseTheme.secondaryInk)
                .fixedSize(horizontal: false, vertical: true)
        }
        .padding(.top, 4)
    }

    // MARK: - 4 Spacious Task Cards (Native Scroll-Safe Buttons)

    private var useCaseStack: some View {
        VStack(spacing: 14) {
            ForEach(AppUseCase.allCases) { useCase in
                useCaseCard(for: useCase)
            }
        }
    }

    private func useCaseCard(for useCase: AppUseCase) -> some View {
        let isDisaster = useCase == .disaster
        let tileFill = isDisaster ? DoseTheme.softAmber : DoseTheme.softMint
        let tintColor = isDisaster ? DoseTheme.warningAmber : DoseTheme.accent

        return Button {
            viewModel.selectUseCase(useCase)
        } label: {
            HStack(alignment: .center, spacing: 14) {
                ZStack {
                    RoundedRectangle(cornerRadius: 14, style: .continuous)
                        .fill(tileFill)
                        .frame(width: 48, height: 48)
                    Image(systemName: useCase.systemImage)
                        .font(.system(size: 20, weight: .semibold))
                        .symbolRenderingMode(.hierarchical)
                        .foregroundStyle(tintColor)
                        .accessibilityHidden(true)
                }

                VStack(alignment: .leading, spacing: 5) {
                    HStack(alignment: .center, spacing: 8) {
                        Text(useCase.title)
                            .font(.headline.weight(.bold))
                            .foregroundStyle(DoseTheme.ink)
                            .lineLimit(1)
                            .minimumScaleFactor(0.8)
                            .layoutPriority(1)

                        Spacer(minLength: 4)

                        Text(useCase.badgeText)
                            .font(.system(size: 11, weight: .semibold, design: .monospaced))
                            .foregroundStyle(tintColor)
                            .lineLimit(1)
                            .fixedSize(horizontal: true, vertical: false)
                            .padding(.horizontal, 8)
                            .padding(.vertical, 4)
                            .background(tileFill, in: Capsule())
                    }

                    Text(useCase.subtitle)
                        .font(.subheadline)
                        .lineSpacing(2)
                        .foregroundStyle(DoseTheme.secondaryInk)
                        .fixedSize(horizontal: false, vertical: true)
                        .multilineTextAlignment(.leading)
                }

                Image(systemName: "chevron.right")
                    .font(.footnote.weight(.bold))
                    .foregroundStyle(DoseTheme.secondaryInk.opacity(0.75))
                    .accessibilityHidden(true)
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 16)
            .frame(maxWidth: .infinity, minHeight: 84, alignment: .leading)
            .background(DoseTheme.surface, in: RoundedRectangle(cornerRadius: DoseTheme.outerRadius, style: .continuous))
            .doseCardBorder(
                cornerRadius: DoseTheme.outerRadius,
                accentColor: isDisaster ? DoseTheme.warningAmber.opacity(0.4) : DoseTheme.borderSubtle,
                isEmphasized: false
            )
            .shadow(color: DoseTheme.cardShadow, radius: 8, y: 3)
        }
        .buttonStyle(.elastic(squash: reduceMotion ? 1.0 : 0.98))
        .accessibilityElement(children: .combine)
        .accessibilityLabel("\(useCase.title), \(useCase.badgeText). \(useCase.subtitle)")
        .accessibilityAddTraits(.isButton)
    }

    // MARK: - Primary Open Scanner CTA

    private var bottomBar: some View {
        VStack(spacing: 14) {
            Button {
                viewModel.openScannerDirectly()
            } label: {
                Label("Open Scanner", systemImage: "viewfinder")
                    .font(.headline.weight(.semibold))
                    .frame(maxWidth: .infinity)
            }
            .buttonStyle(.elastic(DosePiecesStyle.primaryButton))

            Text("Private by default · Personal info stays on your iPhone")
                .font(.footnote)
                .foregroundStyle(DoseTheme.secondaryInk)
                .multilineTextAlignment(.center)
                .frame(maxWidth: .infinity)
        }
        .padding(.top, 6)
    }
}
