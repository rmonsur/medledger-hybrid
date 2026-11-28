import SwiftUI
import UIKit

/// F-1 Frontier iOS View: Live AR Optical PII Shield Camera
/// Streams live `AVCaptureSession` frames (or bundled bottle Live AR Preview Mode on iOS Simulator),
/// snaps opaque clinical-slate PII redaction shields onto live video coordinates BEFORE capture,
/// renders a 3-sector 360° Cylindrical Coverage Ring, projects instant Acetaminophen ceiling math
/// onto a Spatial AR Safety HUD Pill, and fires CoreHaptics double-pulse warnings on conflict entry!
public struct LiveARScannerView: View {
    @Bindable var viewModel: LedgerViewModel
    @Environment(\.dismiss) private var dismiss

    @State private var cameraSession = LiveCameraSession()
    @State private var didTriggerCriticalHaptic = false
    @State private var pulseCriticalHUD = false
    @State private var isCommitting = false

    public init(viewModel: LedgerViewModel) {
        self.viewModel = viewModel
    }

    private var projectedCumulativeApapMg: Double {
        let existing = viewModel.cumulativeAcetaminophenMg
        let live = cameraSession.liveDetectedApapMg
        // Avoid double counting if the exact scanned bottle is already in the active ledger.
        if let brand = cameraSession.liveDetectedBrand,
           viewModel.medications.contains(where: { !$0.held && $0.brandName.lowercased().contains(brand.lowercased()) }) {
            return existing
        }
        return existing + live
    }

    private var isProjectedCriticalBreach: Bool {
        projectedCumulativeApapMg > viewModel.acetaminophenCeilingMg
    }

    public var body: some View {
        ZStack {
            // Full-bleed live camera feed or Simulator Live AR Preview Mode
            liveViewportBackground

            // Top HUD bar + Floating Spatial AR Safety HUD Pill
            VStack(spacing: 12) {
                topControlBar
                spatialSafetyHUDPill
                Spacer()
                bottomCoverageAndCommitDock
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 12)
        }
        .background(Color.black.ignoresSafeArea())
        .onAppear {
            let initialFixture = viewModel.selectedFixture ?? viewModel.bundledFixtures.first
            cameraSession.start(defaultFixture: initialFixture)
        }
        .onDisappear {
            cameraSession.stop()
        }
        .onChange(of: isProjectedCriticalBreach) { _, breached in
            if breached && !didTriggerCriticalHaptic {
                didTriggerCriticalHaptic = true
                fireCriticalDoublePulseHaptic()
                withAnimation(.easeInOut(duration: 0.7).repeatForever(autoreverses: true)) {
                    pulseCriticalHUD = true
                }
            } else if !breached {
                didTriggerCriticalHaptic = false
                pulseCriticalHUD = false
            }
        }
    }

    // MARK: - Full-Bleed Camera / Simulator Live AR Viewport with Tracking Shields

    private var liveViewportBackground: some View {
        ZStack {
            if cameraSession.isSimulatorPreviewMode {
                if let simImage = cameraSession.simulatorPreviewImage {
                    GeometryReader { geo in
                        ZStack {
                            Color.black
                            Image(uiImage: simImage)
                                .resizable()
                                .scaledToFit()
                                .overlay {
                                    arRedactionShieldOverlay
                                }
                                .frame(width: geo.size.width, height: geo.size.height)
                        }
                    }
                    .ignoresSafeArea()
                }
            } else {
                CameraPreviewLayerView(session: cameraSession.captureSession)
                    .ignoresSafeArea()
                    .overlay {
                        arRedactionShieldOverlay
                    }
            }

            // Subtle clinical viewfinder framing brackets
            RoundedRectangle(cornerRadius: 24, style: .continuous)
                .strokeBorder(
                    isProjectedCriticalBreach ? MedTheme.criticalCoral.opacity(0.8) : MedTheme.vibrantTeal.opacity(0.65),
                    style: StrokeStyle(lineWidth: 2, dash: [14, 8])
                )
                .padding(.horizontal, 20)
                .padding(.vertical, 118)
                .allowsHitTesting(false)
        }
    }

    private var arRedactionShieldOverlay: some View {
        GeometryReader { geo in
            ForEach(cameraSession.liveRedactedRegions) { region in
                let rect = CGRect(
                    x: region.normalizedRect.minX * geo.size.width,
                    y: region.normalizedRect.minY * geo.size.height,
                    width: max(64, region.normalizedRect.width * geo.size.width),
                    height: max(22, region.normalizedRect.height * geo.size.height)
                )

                ZStack(alignment: .leading) {
                    RoundedRectangle(cornerRadius: 5, style: .continuous)
                        .fill(MedTheme.clinicalSlate.opacity(0.96))
                        .overlay(
                            RoundedRectangle(cornerRadius: 5, style: .continuous)
                                .strokeBorder(MedTheme.vibrantTeal, lineWidth: 1.5)
                        )
                        .shadow(color: MedTheme.vibrantTeal.opacity(0.45), radius: 6)

                    HStack(spacing: 4) {
                        Image(systemName: "lock.fill")
                            .font(.system(size: 8, weight: .bold))
                            .foregroundStyle(MedTheme.vibrantTeal)
                        Text("REDACTED // \(region.fieldType)")
                            .font(.system(size: 9, weight: .bold, design: .monospaced))
                            .foregroundStyle(.white)
                            .lineLimit(1)
                    }
                    .padding(.horizontal, 5)
                }
                .frame(width: rect.width, height: rect.height)
                .position(x: rect.midX, y: rect.midY)
                .transition(.opacity.combined(with: .scale(scale: 0.94)))
            }
        }
        .animation(.spring(response: 0.25, dampingFraction: 0.85), value: cameraSession.liveRedactedRegions)
    }

    // MARK: - Top Control & Telemetry Strip

    private var topControlBar: some View {
        HStack(spacing: 10) {
            Button {
                cameraSession.stop()
                dismiss()
            } label: {
                Image(systemName: "xmark")
                    .font(.headline.bold())
                    .foregroundStyle(.white)
                    .frame(width: 44, height: 44)
                    .background(.ultraThinMaterial, in: Circle())
            }
            .accessibilityLabel("Close live camera")

            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 6) {
                    Circle()
                        .fill(MedTheme.vibrantTeal)
                        .frame(width: 7, height: 7)
                        .accessibilityHidden(true)
                    Text(cameraSession.isSimulatorPreviewMode ? "Live AR preview" : "Live privacy camera")
                        .font(.caption.bold())
                        .foregroundStyle(.white)
                }
                Text(String(format: "%.1f Hz · %d fields hidden · 0 B sent", cameraSession.currentFps, cameraSession.liveRedactedRegions.count))
                    .font(.system(size: 10, design: .monospaced))
                    .foregroundStyle(.white.opacity(0.8))
            }

            Spacer()

            Text("0 B private")
                .font(.caption2.bold())
                .foregroundStyle(.white)
                .padding(.horizontal, 10)
                .padding(.vertical, 5)
                .background(MedTheme.pharmacyGreenSolid, in: Capsule())
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 8)
        .background(MedTheme.clinicalSlate.opacity(0.84), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
    }

    // MARK: - Floating Spatial AR Safety HUD Pill

    private var spatialSafetyHUDPill: some View {
        let ceiling = viewModel.acetaminophenCeilingMg
        let projected = projectedCumulativeApapMg
        let overage = max(0, projected - ceiling)

        return HStack(spacing: 10) {
            Circle()
                .fill(isProjectedCriticalBreach ? MedTheme.criticalCoral : MedTheme.verifiedEmerald)
                .frame(width: 11, height: 11)
                .scaleEffect(pulseCriticalHUD ? 1.35 : 1.0)

            VStack(alignment: .leading, spacing: 2) {
                if isProjectedCriticalBreach {
                    Text("STOP · \(Int(projected).formatted()) mg/d APAP (+\(Int(overage).formatted()) OVER)")
                        .font(.system(.caption, design: .monospaced).bold())
                        .foregroundStyle(.white)
                } else if projected > 0 {
                    Text("SAFE · \(Int(projected).formatted()) mg/d APAP (MAX \(Int(ceiling).formatted()) mg)")
                        .font(.system(.caption, design: .monospaced).bold())
                        .foregroundStyle(.white)
                } else {
                    Text("SCANNING BOTTLE · POINT AT LABEL")
                        .font(.system(.caption, design: .monospaced).bold())
                        .foregroundStyle(.white)
                }

                if let brand = cameraSession.liveDetectedBrand {
                    Text("Spotted: \(brand)")
                        .font(.caption2)
                        .foregroundStyle(.white.opacity(0.82))
                }
            }

            Spacer()

            if isProjectedCriticalBreach {
                Image(systemName: "exclamationmark.octagon.fill")
                    .font(.title3)
                    .foregroundStyle(.white)
            }
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 10)
        .background(
            (isProjectedCriticalBreach ? MedTheme.criticalCoral : MedTheme.clinicalSlate).opacity(0.92),
            in: Capsule()
        )
        .overlay(
            Capsule()
                .strokeBorder(
                    isProjectedCriticalBreach ? Color.white.opacity(0.65) : MedTheme.vibrantTeal.opacity(0.6),
                    lineWidth: 1.5
                )
        )
        .shadow(color: (isProjectedCriticalBreach ? MedTheme.criticalCoral : MedTheme.clinicalSlate).opacity(0.45), radius: 12)
    }

    // MARK: - Bottom 360° Cylindrical Coverage Ring + Simulator Switcher + Commit CTA

    private var bottomCoverageAndCommitDock: some View {
        VStack(spacing: 12) {
            if cameraSession.isSimulatorPreviewMode {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(viewModel.bundledFixtures.prefix(3)) { fixture in
                            let active = cameraSession.simulatorActiveFixture?.id == fixture.id
                            Button {
                                cameraSession.switchSimulatorFixture(fixture)
                            } label: {
                                Text(fixture.id == "fixture-norco-5-325" ? "Bottle: Norco 5/325" : (fixture.id == "fixture-tylenol-500" ? "Bottle: Tylenol 500" : "Discharge Sheet"))
                                    .font(.caption2.bold())
                                    .foregroundStyle(active ? MedTheme.clinicalSlate : .white)
                                    .padding(.horizontal, 10)
                                    .padding(.vertical, 6)
                                    .background(active ? .white : .white.opacity(0.16), in: Capsule())
                            }
                        }
                    }
                }
            }

            HStack(spacing: 14) {
                // 3-Sector 360° Cylindrical Bottle Coverage Ring
                ZStack {
                    coverageArc(startDeg: -90, endDeg: 22, filled: cameraSession.phiMaskedCaptured)
                    coverageArc(startDeg: 30, endDeg: 142, filled: cameraSession.drugStrengthCaptured)
                    coverageArc(startDeg: 150, endDeg: 262, filled: cameraSession.sigWarningsCaptured)
                    VStack(spacing: 0) {
                        Text("\(cameraSession.completedSectorsCount)/3")
                            .font(.system(.caption, design: .monospaced).bold())
                            .foregroundStyle(.white)
                        Text("360°")
                            .font(.system(size: 8, weight: .bold, design: .monospaced))
                            .foregroundStyle(MedTheme.vibrantTeal)
                    }
                }
                .frame(width: 56, height: 56)

                VStack(alignment: .leading, spacing: 4) {
                    Text("360° Cylindrical Coverage Ring")
                        .font(.caption.bold())
                        .foregroundStyle(.white)
                    HStack(spacing: 6) {
                        sectorChip("PHI Masked", done: cameraSession.phiMaskedCaptured)
                        sectorChip("Drug & Strength", done: cameraSession.drugStrengthCaptured)
                        sectorChip("Sig & Warnings", done: cameraSession.sigWarningsCaptured)
                    }
                }
                Spacer()
            }

            Button {
                guard !isCommitting else { return }
                isCommitting = true
                Task {
                    await viewModel.commitLiveARCapture(
                        image: cameraSession.lastCapturedImage,
                        fallbackFixture: cameraSession.isSimulatorPreviewMode ? cameraSession.simulatorActiveFixture : nil,
                        sourceType: cameraSession.simulatorActiveFixture?.sourceType ?? viewModel.selectedSourceType
                    )
                    cameraSession.stop()
                    isCommitting = false
                    dismiss()
                }
            } label: {
                HStack(spacing: 8) {
                    if isCommitting {
                        ProgressView().tint(MedTheme.clinicalSlate)
                    } else {
                        Image(systemName: "checkmark.shield.fill")
                    }
                    Text("Commit Redacted Frame to Ledger")
                        .font(.subheadline.bold())
                }
                .frame(maxWidth: .infinity)
                .padding(.vertical, 14)
                .foregroundStyle(MedTheme.clinicalSlate)
                .background(.white, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            }
            .disabled(isCommitting)
        }
        .padding(14)
        .background(MedTheme.clinicalSlate.opacity(0.9), in: RoundedRectangle(cornerRadius: 20, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 20, style: .continuous)
                .strokeBorder(.white.opacity(0.14), lineWidth: 1)
        )
    }

    private func coverageArc(startDeg: Double, endDeg: Double, filled: Bool) -> some View {
        Circle()
            .trim(from: CGFloat((startDeg + 90) / 360.0), to: CGFloat((endDeg + 90) / 360.0))
            .stroke(
                filled ? MedTheme.vibrantTeal : Color.white.opacity(0.22),
                style: StrokeStyle(lineWidth: 5.5, lineCap: .round)
            )
            .rotationEffect(.degrees(-90))
            .animation(.spring(response: 0.35), value: filled)
    }

    private func sectorChip(_ title: String, done: Bool) -> some View {
        HStack(spacing: 3) {
            Image(systemName: done ? "checkmark.circle.fill" : "circle.dashed")
                .font(.system(size: 8))
            Text(title)
                .font(.system(size: 9, weight: .semibold))
                .lineLimit(1)
        }
        .foregroundStyle(done ? MedTheme.vibrantTeal : .white.opacity(0.62))
    }

    private func fireCriticalDoublePulseHaptic() {
        let generator = UINotificationFeedbackGenerator()
        generator.prepare()
        generator.notificationOccurred(.error)
        Task {
            try? await Task.sleep(for: .milliseconds(220))
            generator.notificationOccurred(.error)
        }
    }
}
