import SwiftUI

/// Screen 0: Calm, Zero-Clutter 1-Page Use-Case Onboarding ("Dose" + SwiftPieces)
/// Lets caregivers choose their exact safety task in 1 tap using tactile `MotionCard` surfaces
/// and a quiet `StatusMorph` privacy indicator — zero multi-step wizards or clutter.
public struct OnboardingView: View {
    @Bindable var viewModel: LedgerViewModel
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    public init(viewModel: LedgerViewModel) {
        self.viewModel = viewModel
    }

    public var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                headerBar
                heroPrompt
                useCaseStack
                bottomBar
            }
            .padding(.horizontal, 16)
            .padding(.top, 12)
            .padding(.bottom, 22)
            .frame(maxWidth: 580)
            .frame(maxWidth: .infinity)
        }
        .background(DoseTheme.paper.ignoresSafeArea())
    }

    // MARK: - Subtle Brand + StatusMorph Privacy Header

    private var headerBar: some View {
        AdaptableStack(horizontalAlignment: .leading, verticalAlignment: .center, spacing: 10) {
            HStack(spacing: 8) {
                ZStack {
                    RoundedRectangle(cornerRadius: 9, style: .continuous)
                        .fill(DoseTheme.accentSolid)
                        .frame(width: 28, height: 28)
                    Image(systemName: "cross.case.fill")
                        .font(.system(size: 13, weight: .semibold))
                        .foregroundStyle(.white)
                }
                Text("MedLedger")
                    .font(.headline.weight(.bold))
                    .foregroundStyle(DoseTheme.ink)
            }

            Spacer(minLength: 8)

            HStack(spacing: 6) {
                StatusMorph(
                    state: .success,
                    size: 15,
                    lineWidth: 2,
                    tint: DoseTheme.accentSolid,
                    pops: false,
                    style: DosePiecesStyle.statusMorph
                )
                .accessibilityHidden(true)

                Text("0 B private · Offline ready")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(DoseTheme.accent)
                    .lineLimit(2)
            }
            .padding(.horizontal, 11)
            .padding(.vertical, 6)
            .background(DoseTheme.softMint, in: Capsule())
        }
    }

    // MARK: - Calm 2-Line Prompt

    private var heroPrompt: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text("What are you checking?")
                .font(.system(size: 27, weight: .bold, design: .rounded))
                .tracking(-0.4)
                .foregroundStyle(DoseTheme.ink)
                .minimumScaleFactor(0.85)
                .fixedSize(horizontal: false, vertical: true)

            Text("Names and birthdates never leave your iPhone.")
                .font(.subheadline)
                .foregroundStyle(DoseTheme.secondaryInk)
                .fixedSize(horizontal: false, vertical: true)
        }
        .padding(.top, 2)
    }

    // MARK: - 4 Tactile SwiftPieces MotionCard Task Cards

    private var useCaseStack: some View {
        VStack(spacing: 11) {
            ForEach(AppUseCase.allCases) { useCase in
                useCaseCard(for: useCase)
            }
        }
    }

    private func useCaseCard(for useCase: AppUseCase) -> some View {
        MotionCard(
            maxAngle: reduceMotion ? 0 : 5,
            cornerRadius: DoseTheme.outerRadius,
            attitude: .zero,
            style: .init(
                fill: DoseTheme.surface,
                foreground: DoseTheme.ink,
                sheen: reduceMotion ? 0 : 0.15,
                shadowOpacity: 0.08,
                pressScale: reduceMotion ? 1.0 : 0.98
            ),
            action: {
                viewModel.selectUseCase(useCase)
            }
        ) {
            HStack(alignment: .center, spacing: 14) {
                ZStack {
                    RoundedRectangle(cornerRadius: 12, style: .continuous)
                        .fill(DoseTheme.softMint)
                        .frame(width: 44, height: 44)
                    Image(systemName: useCase.systemImage)
                        .font(.system(size: 18, weight: .semibold))
                        .symbolRenderingMode(.hierarchical)
                        .foregroundStyle(DoseTheme.accent)
                        .accessibilityHidden(true)
                }

                VStack(alignment: .leading, spacing: 3) {
                    AdaptableStack(horizontalAlignment: .leading, verticalAlignment: .center, spacing: 6) {
                        Text(useCase.title)
                            .font(.subheadline.weight(.bold))
                            .foregroundStyle(DoseTheme.ink)
                            .fixedSize(horizontal: false, vertical: true)
                            .layoutPriority(1)

                        Spacer(minLength: 4)

                        Text(useCase.badgeText)
                            .font(.system(size: 10, weight: .semibold, design: .monospaced))
                            .foregroundStyle(DoseTheme.accent)
                            .lineLimit(1)
                            .fixedSize(horizontal: true, vertical: false)
                            .padding(.horizontal, 7)
                            .padding(.vertical, 3)
                            .background(DoseTheme.softMint, in: Capsule())
                    }

                    Text(useCase.subtitle)
                        .font(.caption.weight(.regular))
                        .foregroundStyle(DoseTheme.secondaryInk)
                        .fixedSize(horizontal: false, vertical: true)
                        .multilineTextAlignment(.leading)
                }

                Image(systemName: "chevron.right")
                    .font(.caption.weight(.bold))
                    .foregroundStyle(DoseTheme.secondaryInk.opacity(0.8))
                    .accessibilityHidden(true)
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 12)
            .frame(maxWidth: .infinity, minHeight: 72, alignment: .leading)
            .doseCardBorder(cornerRadius: DoseTheme.outerRadius)
        }
        .accessibilityElement(children: .combine)
        .accessibilityLabel("\(useCase.title), \(useCase.badgeText). \(useCase.subtitle)")
        .accessibilityAddTraits(.isButton)
    }

    // MARK: - Quiet Secondary Action + Attribution Footer

    private var bottomBar: some View {
        VStack(spacing: 14) {
            Button {
                viewModel.activeUseCase = .discharge
                viewModel.selectedTab = .scanner
            } label: {
                Label("Open bottle scanner directly", systemImage: "viewfinder")
                    .frame(maxWidth: .infinity)
            }
            .buttonStyle(.elastic(DosePiecesStyle.primaryButton))

            Text("Works offline · UI crafted with SwiftPieces")
                .font(.caption2)
                .foregroundStyle(DoseTheme.secondaryInk)
                .frame(maxWidth: .infinity, alignment: .center)
        }
        .padding(.top, 4)
    }
}
