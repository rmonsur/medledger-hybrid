import SwiftUI
import UIKit

// MARK: - Best-in-Class Haptic Engine (Prepared Feedback Generators)
// Inspired by Jordan Morgan's "A Best-in-Class iOS App" (Book Three: Haptics)

@MainActor
public enum DoseHaptics {
    private static let selectionGenerator = UISelectionFeedbackGenerator()
    private static let lightImpact = UIImpactFeedbackGenerator(style: .light)
    private static let mediumImpact = UIImpactFeedbackGenerator(style: .medium)
    private static let notificationGenerator = UINotificationFeedbackGenerator()

    public static func selection() {
        selectionGenerator.prepare()
        selectionGenerator.selectionChanged()
    }

    public static func impactLight() {
        lightImpact.prepare()
        lightImpact.impactOccurred()
    }

    public static func impactMedium() {
        mediumImpact.prepare()
        mediumImpact.impactOccurred()
    }

    public static func success() {
        notificationGenerator.prepare()
        notificationGenerator.notificationOccurred(.success)
    }

    public static func warning() {
        notificationGenerator.prepare()
        notificationGenerator.notificationOccurred(.warning)
    }

    public static func error() {
        notificationGenerator.prepare()
        notificationGenerator.notificationOccurred(.error)
    }
}

// MARK: - VoiceOver Live Clinical Announcer
// Inspired by Book One (Accessibility Notifications)

@MainActor
public enum DoseAccessibility {
    public static func announce(_ message: String) {
        guard !message.isEmpty else { return }
        UIAccessibility.post(notification: .announcement, argument: message)
    }
}

// MARK: - AdaptableStack (Reflows HStack -> VStack at Accessibility Dynamic Type Sizes)
// Inspired by Book One (Dynamic Type: AdaptableStack)

public struct AdaptableStack<Content: View>: View {
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    private let horizontalAlignment: HorizontalAlignment
    private let verticalAlignment: VerticalAlignment
    private let spacing: CGFloat?
    private let content: () -> Content

    public init(
        horizontalAlignment: HorizontalAlignment = .leading,
        verticalAlignment: VerticalAlignment = .center,
        spacing: CGFloat? = nil,
        @ViewBuilder content: @escaping () -> Content
    ) {
        self.horizontalAlignment = horizontalAlignment
        self.verticalAlignment = verticalAlignment
        self.spacing = spacing
        self.content = content
    }

    public var body: some View {
        if dynamicTypeSize.isAccessibilitySize {
            VStack(alignment: horizontalAlignment, spacing: spacing ?? 8, content: content)
        } else {
            HStack(alignment: verticalAlignment, spacing: spacing, content: content)
        }
    }
}

// MARK: - Non-Destructive Floating Undo Banner (Warm-Paper "Dose" Style)
// Inspired by Book Two (Feedback & Reinforcement: BannerDeleteView) & Book Three (Undo & Redo)

public struct DoseUndoBannerItem: Identifiable, Equatable, Sendable {
    public let id: UUID
    public let message: String
    public let actionTitle: String

    public init(id: UUID = UUID(), message: String, actionTitle: String = "Undo") {
        self.id = id
        self.message = message
        self.actionTitle = actionTitle
    }
}

public struct DoseUndoToast: View {
    let banner: DoseUndoBannerItem
    let onUndo: () -> Void
    let onDismiss: () -> Void

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.accessibilityReduceTransparency) private var reduceTransparency

    public init(
        banner: DoseUndoBannerItem,
        onUndo: @escaping () -> Void,
        onDismiss: @escaping () -> Void
    ) {
        self.banner = banner
        self.onUndo = onUndo
        self.onDismiss = onDismiss
    }

    public var body: some View {
        HStack(spacing: 12) {
            Image(systemName: "arrow.uturn.backward.circle.fill")
                .font(.title3)
                .symbolRenderingMode(.hierarchical)
                .foregroundStyle(DoseTheme.accent)
                .accessibilityHidden(true)

            Text(banner.message)
                .font(.subheadline.weight(.medium))
                .foregroundStyle(DoseTheme.ink)
                .lineLimit(2)
                .fixedSize(horizontal: false, vertical: true)

            Spacer(minLength: 6)

            Button {
                DoseHaptics.success()
                onUndo()
            } label: {
                Text(banner.actionTitle)
                    .font(.subheadline.weight(.bold))
                    .foregroundStyle(.white)
                    .padding(.horizontal, 14)
                    .frame(minHeight: 36)
                    .background(DoseTheme.accentSolid, in: Capsule())
            }
            .buttonStyle(.plain)
            .keyboardShortcut("z", modifiers: .command)
            .accessibilityLabel("\(banner.actionTitle) — \(banner.message)")

            Button {
                onDismiss()
            } label: {
                Image(systemName: "xmark")
                    .font(.caption.weight(.bold))
                    .foregroundStyle(DoseTheme.secondaryInk)
                    .frame(width: 32, height: 32)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Dismiss undo banner")
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 10)
        .background {
            if reduceTransparency {
                RoundedRectangle(cornerRadius: 18, style: .continuous)
                    .fill(DoseTheme.surface)
            } else {
                RoundedRectangle(cornerRadius: 18, style: .continuous)
                    .fill(.regularMaterial)
            }
        }
        .overlay(
            RoundedRectangle(cornerRadius: 18, style: .continuous)
                .strokeBorder(DoseTheme.accent.opacity(0.32), lineWidth: 1.2)
        )
        .shadow(color: Color.black.opacity(0.14), radius: 16, y: 6)
        .padding(.horizontal, 16)
        .transition(
            reduceMotion
                ? .opacity
                : .move(edge: .bottom).combined(with: .opacity)
        )
    }
}

// MARK: - App Switcher Privacy Shield (Hides Sensitive Medications When Inactive / Backgrounded)
// Inspired by Book Four (Security & Privacy: SPFig1View) & Book One (Reduce Transparency)

public struct DoseAppSwitcherPrivacyOverlay: View {
    @Environment(\.accessibilityReduceTransparency) private var reduceTransparency

    public init() {}

    public var body: some View {
        ZStack {
            if reduceTransparency {
                DoseTheme.paper.ignoresSafeArea()
            } else {
                Rectangle()
                    .fill(.ultraThinMaterial)
                    .ignoresSafeArea()
            }

            VStack(spacing: 14) {
                ZStack {
                    Circle()
                        .fill(DoseTheme.softMint)
                        .frame(width: 68, height: 68)
                    Image(systemName: "lock.shield.fill")
                        .font(.system(size: 30, weight: .semibold))
                        .symbolRenderingMode(.hierarchical)
                        .foregroundStyle(DoseTheme.accent)
                }

                VStack(spacing: 4) {
                    Text("MedLedger Privacy Shield")
                        .font(.headline.weight(.bold))
                        .foregroundStyle(DoseTheme.ink)
                    Text("Medication details stay hidden while switching apps.")
                        .font(.subheadline)
                        .foregroundStyle(DoseTheme.secondaryInk)
                        .multilineTextAlignment(.center)
                }
            }
            .padding(24)
            .background(
                DoseTheme.surface,
                in: RoundedRectangle(cornerRadius: DoseTheme.outerRadius, style: .continuous)
            )
            .overlay(
                RoundedRectangle(cornerRadius: DoseTheme.outerRadius, style: .continuous)
                    .strokeBorder(DoseTheme.borderSubtle, lineWidth: 1)
            )
            .shadow(color: Color.black.opacity(0.12), radius: 20, y: 8)
            .padding(.horizontal, 32)
        }
        .accessibilityElement(children: .combine)
        .accessibilityLabel("MedLedger Privacy Shield active. Medication details are hidden while switching apps.")
    }
}

// MARK: - Differentiate Without Color + High-Contrast Status Pill
// Inspired by Book One (User Preferences: Differentiate Without Color, Increase Contrast)

public struct DoseStatusPill: View {
    public enum Tone {
        case safe
        case warning
        case danger
        case neutral
    }

    let title: String
    let systemImage: String
    let tone: Tone

    @Environment(\.accessibilityDifferentiateWithoutColor) private var differentiateWithoutColor
    @Environment(\.colorSchemeContrast) private var colorSchemeContrast

    public init(_ title: String, systemImage: String, tone: Tone) {
        self.title = title
        self.systemImage = systemImage
        self.tone = tone
    }

    private var foreground: Color {
        switch tone {
        case .safe: return DoseTheme.accent
        case .warning: return DoseTheme.warningAmber
        case .danger: return DoseTheme.danger
        case .neutral: return DoseTheme.secondaryInk
        }
    }

    private var background: Color {
        switch tone {
        case .safe: return DoseTheme.softMint
        case .warning: return DoseTheme.softAmber
        case .danger: return DoseTheme.softCrimson
        case .neutral: return DoseTheme.subtleSurface
        }
    }

    public var body: some View {
        HStack(spacing: 4) {
            Image(systemName: systemImage)
                .font(.system(size: 10, weight: .bold))
                .symbolRenderingMode(.hierarchical)
                .accessibilityHidden(true)
            Text(title)
                .font(.caption.bold())
                .lineLimit(1)
        }
        .foregroundStyle(foreground)
        .padding(.horizontal, 10)
        .padding(.vertical, 4)
        .background(background, in: Capsule())
        .overlay(
            Capsule()
                .strokeBorder(
                    foreground.opacity(
                        (differentiateWithoutColor || colorSchemeContrast == .increased) ? 0.7 : 0.0
                    ),
                    lineWidth: colorSchemeContrast == .increased ? 1.5 : 1
                )
        )
    }
}

// MARK: - High-Contrast Aware Card Border Modifier

public extension View {
    func doseCardBorder(
        cornerRadius: CGFloat = DoseTheme.outerRadius,
        accentColor: Color = DoseTheme.borderSubtle,
        isEmphasized: Bool = false
    ) -> some View {
        modifier(
            DoseHighContrastBorderModifier(
                cornerRadius: cornerRadius,
                accentColor: accentColor,
                isEmphasized: isEmphasized
            )
        )
    }
}

private struct DoseHighContrastBorderModifier: ViewModifier {
    let cornerRadius: CGFloat
    let accentColor: Color
    let isEmphasized: Bool

    @Environment(\.colorSchemeContrast) private var contrast
    @Environment(\.legibilityWeight) private var legibilityWeight

    func body(content: Content) -> some View {
        let baseWidth: CGFloat = isEmphasized ? 1.5 : 1.0
        let width: CGFloat = (contrast == .increased || legibilityWeight == .bold) ? baseWidth + 0.75 : baseWidth
        content.overlay(
            RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                .strokeBorder(
                    contrast == .increased && !isEmphasized ? DoseTheme.secondaryInk.opacity(0.65) : accentColor,
                    lineWidth: width
                )
        )
    }
}
