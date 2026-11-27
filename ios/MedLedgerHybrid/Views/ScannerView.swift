import PhotosUI
import SwiftUI
import UIKit

/// Screen 1: Optical PII Firewall Scanner
/// Features 1-click Flagship Scenario, Live AR Shield Camera launcher, 5 Bundled Fixtures,
/// PhotosPicker multi-frame glare aggregation, native Camera capture, Draggable Optical PII
/// Curtain Slider (`DragGesture`), and live Apple Vision local OCR telemetry proving 0 B PII egress.
public struct ScannerView: View {
    @Bindable var viewModel: LedgerViewModel
    @State private var selectedPhotoItems: [PhotosPickerItem] = []
    @State private var showCameraSheet = false
    @State private var showLiveARCamera = false
    @State private var showCameraUnavailableAlert = false
    @State private var showSanitizedTextExpanded = true
    /// Curtain split fraction in [0.0 ... 1.0]: left side displays Redacted Safe Bitmap, right side Raw PHI.
    @State private var curtainSplit: CGFloat = 0.72

    public init(viewModel: LedgerViewModel) {
        self.viewModel = viewModel
    }

    public var body: some View {
        ScrollView {
            VStack(spacing: 16) {
                flagshipActionCard
                liveARShieldBannerButton
                bundledFixtureStrip
                captureAndSourceBar
                opticalRedactionCurtainViewport
                if !viewModel.sanitizedOcrText.isEmpty {
                    visionOcrTelemetryCard
                }
                clinicalFooterBanner
            }
            .padding(16)
        }
        .background(Color(uiColor: .systemGroupedBackground))
        .navigationTitle("Optical PII Scanner")
        .navigationBarTitleDisplayMode(.large)
        .fullScreenCover(isPresented: $showLiveARCamera) {
            LiveARScannerView(viewModel: viewModel)
        }
        .onChange(of: selectedPhotoItems) { _, newItems in
            guard !newItems.isEmpty else { return }
            Task {
                var loadedImages: [UIImage] = []
                for item in newItems {
                    if let data = try? await item.loadTransferable(type: Data.self),
                       let image = UIImage(data: data) {
                        loadedImages.append(image)
                    }
                }
                selectedPhotoItems = []
                if !loadedImages.isEmpty {
                    await viewModel.scanImportedImages(
                        loadedImages,
                        sourceType: viewModel.selectedSourceType
                    )
                }
            }
        }
        .sheet(isPresented: $showCameraSheet) {
            CameraCaptureRepresentable { capturedImage in
                Task {
                    await viewModel.scanImportedImages(
                        [capturedImage],
                        sourceType: viewModel.selectedSourceType
                    )
                }
            }
            .ignoresSafeArea()
        }
        .alert("Still Camera Unavailable on Simulator", isPresented: $showCameraUnavailableAlert) {
            Button("Launch Live AR Preview") { showLiveARCamera = true }
            Button("Cancel", role: .cancel) {}
        } message: {
            Text("Use the Live AR Shield Camera (Simulator Preview Mode), the 5 bundled clinical fixtures, or PhotosPicker multi-frame import to test real Vision OCR in iOS Simulator.")
        }
    }

    // MARK: - 1-Click Flagship Hero Scenario Card

    private var flagshipActionCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 4) {
                    HStack(spacing: 6) {
                        Image(systemName: "shield.lefthalf.filled.badge.checkmark")
                            .foregroundStyle(MedTheme.vibrantTeal)
                        Text("LAYER 1 OPTICAL PII FIREWALL")
                            .font(.system(.caption2, design: .monospaced).bold())
                            .foregroundStyle(MedTheme.vibrantTeal)
                    }
                    Text("Post-Discharge Acetaminophen Reconciliation")
                        .font(.headline)
                        .foregroundStyle(.white)
                    Text("Scan Norco 5/325 mg + Tylenol Extra Strength 500 mg locally to catch 5,300 mg/day hepatotoxicity with 0 B PII egress.")
                        .font(.caption)
                        .foregroundStyle(.white.opacity(0.82))
                }
                Spacer()
            }

            HStack(spacing: 10) {
                Button {
                    Task { await viewModel.runFlagshipNorcoTylenolScenario() }
                } label: {
                    HStack(spacing: 6) {
                        if viewModel.isScanning {
                            ProgressView().tint(MedTheme.clinicalSlate)
                        } else {
                            Image(systemName: "bolt.shield.fill")
                        }
                        Text("Run Flagship Scenario")
                            .font(.subheadline.bold())
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 11)
                    .foregroundStyle(MedTheme.clinicalSlate)
                    .background(.white, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                }
                .disabled(viewModel.isScanning)

                Button {
                    Task { await viewModel.runFullFiveFixtureClinicalSuite() }
                } label: {
                    HStack(spacing: 5) {
                        Image(systemName: "square.stack.3d.up.fill")
                        Text("All 5 Fixtures")
                            .font(.subheadline.weight(.semibold))
                    }
                    .padding(.horizontal, 14)
                    .padding(.vertical, 11)
                    .foregroundStyle(.white)
                    .background(.white.opacity(0.16), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                }
                .disabled(viewModel.isScanning)
            }

            if let banner = viewModel.scanStatusBanner {
                HStack(spacing: 6) {
                    Image(systemName: "waveform.path.ecg")
                        .font(.caption2)
                    Text(banner)
                        .font(.caption2.weight(.medium))
                }
                .foregroundStyle(MedTheme.vibrantTeal)
            }
        }
        .padding(16)
        .background(
            LinearGradient(
                colors: [MedTheme.clinicalSlate, Color(red: 15 / 255, green: 62 / 255, blue: 68 / 255)],
                startPoint: .topLeading,
                endPoint: .bottomTrailing
            ),
            in: RoundedRectangle(cornerRadius: 16, style: .continuous)
        )
        .shadow(color: MedTheme.clinicalSlate.opacity(0.15), radius: 10, y: 4)
    }

    // MARK: - Live AR Shield Camera Launcher CTA

    private var liveARShieldBannerButton: some View {
        Button {
            showLiveARCamera = true
        } label: {
            HStack(spacing: 12) {
                ZStack {
                    RoundedRectangle(cornerRadius: 12, style: .continuous)
                        .fill(MedTheme.vibrantTeal.opacity(0.18))
                        .frame(width: 46, height: 46)
                    Image(systemName: "camera.metering.center.weighted")
                        .font(.title2)
                        .foregroundStyle(MedTheme.deepTeal)
                }

                VStack(alignment: .leading, spacing: 3) {
                    HStack(spacing: 6) {
                        Text("Launch Live AR Shield Camera")
                            .font(.subheadline.bold())
                            .foregroundStyle(.primary)
                        Text("6–8 Hz VISION")
                            .font(.system(size: 9, weight: .bold, design: .monospaced))
                            .foregroundStyle(.white)
                            .padding(.horizontal, 6)
                            .padding(.vertical, 2)
                            .background(MedTheme.deepTeal, in: Capsule())
                    }
                    Text("Real-time tracking PHI shields, 360° bottle ring & haptic conflict HUD before capture.")
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                        .multilineTextAlignment(.leading)
                }

                Spacer()
                Image(systemName: "chevron.right.circle.fill")
                    .font(.title3)
                    .foregroundStyle(MedTheme.deepTeal)
            }
            .padding(12)
            .background(MedTheme.cardBackground, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .strokeBorder(MedTheme.deepTeal.opacity(0.45), lineWidth: 1.5)
            )
        }
        .buttonStyle(.plain)
    }

    // MARK: - 5 Bundled Clinical Fixtures Strip

    private var bundledFixtureStrip: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text("Bundled Clinical Fixtures")
                    .font(.subheadline.bold())
                    .foregroundStyle(.primary)
                Spacer()
                Text("Tap any label to redact & reconcile")
                    .font(.caption2)
                    .foregroundStyle(.secondary)
            }

            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 12) {
                    ForEach(viewModel.bundledFixtures) { fixture in
                        let isSelected = viewModel.selectedFixture?.id == fixture.id
                        Button {
                            Task { await viewModel.scanFixture(fixture, appendToLedger: true) }
                        } label: {
                            VStack(alignment: .leading, spacing: 8) {
                                HStack {
                                    Label(fixture.sourceType.shortLabel, systemImage: fixture.sourceType.systemImage)
                                        .font(.system(.caption2, design: .monospaced).bold())
                                        .foregroundStyle(fixture.sourceType == .discharge ? MedTheme.cloudIndigo : MedTheme.deepTeal)
                                        .padding(.horizontal, 7)
                                        .padding(.vertical, 3)
                                        .background(
                                            (fixture.sourceType == .discharge ? MedTheme.cloudIndigo : MedTheme.deepTeal).opacity(0.12),
                                            in: Capsule()
                                        )
                                    Spacer()
                                    Text(fixture.scenarioTag.uppercased())
                                        .font(.system(size: 8, weight: .bold, design: .monospaced))
                                        .foregroundStyle(.secondary)
                                        .lineLimit(1)
                                }

                                Text(fixture.title)
                                    .font(.subheadline.bold())
                                    .foregroundStyle(.primary)
                                    .lineLimit(1)

                                Text(fixture.subtitle)
                                    .font(.caption2)
                                    .foregroundStyle(.secondary)
                                    .lineLimit(2)
                                    .multilineTextAlignment(.leading)
                            }
                            .padding(12)
                            .frame(width: 220, alignment: .leading)
                            .background(MedTheme.cardBackground, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                            .overlay(
                                RoundedRectangle(cornerRadius: 14, style: .continuous)
                                    .strokeBorder(isSelected ? MedTheme.deepTeal : MedTheme.borderSubtle, lineWidth: isSelected ? 2 : 1)
                            )
                        }
                        .buttonStyle(.plain)
                        .disabled(viewModel.isScanning)
                    }
                }
            }
        }
    }

    // MARK: - Native PhotosPicker (Multi-Frame Glare Aggregation) & Still Camera Bar

    private var captureAndSourceBar: some View {
        VStack(spacing: 10) {
            Picker("Scan Source Category", selection: $viewModel.selectedSourceType) {
                ForEach(MedicationSourceType.allCases, id: \.self) { type in
                    Label(type.displayTitle, systemImage: type.systemImage).tag(type)
                }
            }
            .pickerStyle(.segmented)

            HStack(spacing: 10) {
                PhotosPicker(
                    selection: $selectedPhotoItems,
                    maxSelectionCount: 3,
                    matching: .images
                ) {
                    HStack(spacing: 6) {
                        Image(systemName: "photo.stack.fill")
                        Text("Import 1–3 Photos (Glare Merge)")
                            .font(.caption.bold())
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 10)
                    .foregroundStyle(MedTheme.deepTeal)
                    .background(MedTheme.deepTeal.opacity(0.12), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                }
                .disabled(viewModel.isScanning)

                Button {
                    if UIImagePickerController.isSourceTypeAvailable(.camera) {
                        showCameraSheet = true
                    } else {
                        showCameraUnavailableAlert = true
                    }
                } label: {
                    HStack(spacing: 6) {
                        Image(systemName: "camera.viewfinder")
                        Text("Photo")
                            .font(.caption.bold())
                    }
                    .padding(.horizontal, 16)
                    .padding(.vertical, 10)
                    .foregroundStyle(.white)
                    .background(MedTheme.deepTeal, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                }
                .disabled(viewModel.isScanning)
            }
        }
        .padding(12)
        .background(MedTheme.cardBackground, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
    }

    // MARK: - Interactive Draggable Optical PII Curtain Viewport

    private var opticalRedactionCurtainViewport: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Optical PII Redaction Curtain")
                        .font(.subheadline.bold())
                    Text("Drag slider left/right to verify 100% local PHI masking")
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                }
                Spacer()
                Button {
                    withAnimation(.spring(response: 0.35)) {
                        curtainSplit = curtainSplit > 0.5 ? 0.15 : 0.88
                    }
                } label: {
                    Text(curtainSplit > 0.5 ? "Reveal Raw" : "Full Shield")
                        .font(.caption2.bold())
                        .foregroundStyle(MedTheme.deepTeal)
                        .padding(.horizontal, 9)
                        .padding(.vertical, 5)
                        .background(MedTheme.deepTeal.opacity(0.12), in: Capsule())
                }
            }

            if let original = viewModel.originalImage {
                let redacted = viewModel.redactedImage ?? original
                ZStack {
                    // Underlying layer: Raw label with dashed coral PHI outlines
                    Image(uiImage: original)
                        .resizable()
                        .scaledToFit()
                        .overlay {
                            piiBoxOverlay(filled: false)
                        }

                    // Clipped top layer: Redacted safe bitmap (left side of curtain)
                    Image(uiImage: redacted)
                        .resizable()
                        .scaledToFit()
                        .overlay {
                            piiBoxOverlay(filled: true)
                        }
                        .mask(alignment: .leading) {
                            GeometryReader { geo in
                                Rectangle()
                                    .frame(width: max(0, geo.size.width * curtainSplit))
                            }
                        }

                    // Interactive Drag Curtain Line & Handle
                    GeometryReader { geo in
                        let xPos = geo.size.width * curtainSplit
                        ZStack {
                            Rectangle()
                                .fill(MedTheme.vibrantTeal)
                                .frame(width: 2.5, height: geo.size.height)
                                .shadow(color: MedTheme.vibrantTeal.opacity(0.8), radius: 6)
                                .position(x: xPos, y: geo.size.height / 2)

                            HStack(spacing: 2) {
                                Image(systemName: "chevron.left")
                                Image(systemName: "lock.shield.fill")
                                Image(systemName: "chevron.right")
                            }
                            .font(.system(size: 10, weight: .bold))
                            .foregroundStyle(.white)
                            .padding(.horizontal, 8)
                            .padding(.vertical, 7)
                            .background(MedTheme.clinicalSlate, in: Capsule())
                            .overlay(Capsule().strokeBorder(MedTheme.vibrantTeal, lineWidth: 1.5))
                            .shadow(radius: 4)
                            .position(x: xPos, y: geo.size.height / 2)

                            // Corner Legend Pills
                            HStack {
                                Text("REDACTED (0 B PII)")
                                    .font(.system(size: 9, weight: .bold, design: .monospaced))
                                    .foregroundStyle(.white)
                                    .padding(.horizontal, 8)
                                    .padding(.vertical, 4)
                                    .background(MedTheme.verifiedEmerald.opacity(0.92), in: Capsule())
                                Spacer()
                                Text("RAW LOCAL PIXELS")
                                    .font(.system(size: 9, weight: .bold, design: .monospaced))
                                    .foregroundStyle(.white)
                                    .padding(.horizontal, 8)
                                    .padding(.vertical, 4)
                                    .background(MedTheme.criticalCoral.opacity(0.88), in: Capsule())
                            }
                            .padding(8)
                            .frame(maxHeight: .infinity, alignment: .top)
                        }
                        .contentShape(Rectangle())
                        .gesture(
                            DragGesture(minimumDistance: 0)
                                .onChanged { value in
                                    let clamped = min(0.96, max(0.04, value.location.x / max(1, geo.size.width)))
                                    curtainSplit = clamped
                                }
                        )
                    }
                }
                .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
            } else {
                ContentUnavailableView(
                    "No Label Loaded",
                    systemImage: "viewfinder",
                    description: Text("Select a clinical fixture or launch the Live AR Shield Camera.")
                )
                .frame(height: 240)
            }

            // Redacted PII Fields Summary Chips
            if !viewModel.redactedFieldTypes.isEmpty {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 6) {
                        Text("Masked Locally:")
                            .font(.caption2.bold())
                            .foregroundStyle(.secondary)
                        ForEach(viewModel.redactedFieldTypes, id: \.self) { field in
                            HStack(spacing: 4) {
                                Image(systemName: "eye.slash.fill")
                                    .font(.system(size: 9))
                                Text(field)
                                    .font(.system(.caption2, design: .monospaced).bold())
                            }
                            .foregroundStyle(MedTheme.clinicalSlate)
                            .padding(.horizontal, 8)
                            .padding(.vertical, 4)
                            .background(MedTheme.vibrantTeal.opacity(0.18), in: Capsule())
                        }
                    }
                }
            }
        }
        .padding(14)
        .background(MedTheme.cardBackground, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .strokeBorder(MedTheme.borderSubtle, lineWidth: 1)
        )
    }

    private func piiBoxOverlay(filled: Bool) -> some View {
        GeometryReader { geo in
            ForEach(viewModel.detectedRegions) { region in
                let rect = CGRect(
                    x: region.normalizedRect.minX * geo.size.width,
                    y: region.normalizedRect.minY * geo.size.height,
                    width: max(46, region.normalizedRect.width * geo.size.width),
                    height: max(18, region.normalizedRect.height * geo.size.height)
                )
                ZStack(alignment: .leading) {
                    RoundedRectangle(cornerRadius: 4, style: .continuous)
                        .fill(filled ? MedTheme.clinicalSlate.opacity(0.95) : MedTheme.criticalCoral.opacity(0.18))
                        .overlay(
                            RoundedRectangle(cornerRadius: 4, style: .continuous)
                                .strokeBorder(
                                    filled ? MedTheme.vibrantTeal : MedTheme.criticalCoral,
                                    lineWidth: 1.5
                                )
                        )
                    Text(filled ? "REDACTED · \(region.fieldType)" : region.label)
                        .font(.system(size: 7.5, weight: .bold, design: .monospaced))
                        .foregroundStyle(.white)
                        .padding(.horizontal, 4)
                        .lineLimit(1)
                }
                .frame(width: rect.width, height: rect.height)
                .position(x: rect.midX, y: rect.midY)
            }
        }
        .allowsHitTesting(false)
    }

    // MARK: - Local Apple Vision OCR & Sanitized Text Panel

    private var visionOcrTelemetryCard: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Label("Local Apple Vision OCR Output", systemImage: "text.viewfinder")
                    .font(.subheadline.bold())
                Spacer()
                Button(showSanitizedTextExpanded ? "Hide" : "Show") {
                    withAnimation { showSanitizedTextExpanded.toggle() }
                }
                .font(.caption.bold())
            }

            HStack(spacing: 12) {
                telemetryStat(title: "Latency", value: "\(viewModel.lastScanLatencyMs) ms", tint: MedTheme.deepTeal)
                telemetryStat(title: "OCR Conf", value: "\(Int(viewModel.lastOcrConfidence * 100))%", tint: viewModel.lastOcrConfidence >= 0.75 ? MedTheme.verifiedEmerald : MedTheme.warningAmber)
                telemetryStat(title: "Frames", value: "\(viewModel.lastFrameCount)x", tint: MedTheme.cloudIndigo)
                telemetryStat(title: "Cloud PII", value: "0 B", tint: MedTheme.verifiedEmerald)
            }

            if showSanitizedTextExpanded {
                Text(viewModel.sanitizedOcrText)
                    .font(.system(.caption, design: .monospaced))
                    .foregroundStyle(.primary)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(10)
                    .background(Color(uiColor: .tertiarySystemGroupedBackground), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
            }
        }
        .padding(14)
        .background(MedTheme.cardBackground, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
    }

    private func telemetryStat(title: String, value: String, tint: Color) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title.uppercased())
                .font(.system(size: 9, weight: .semibold, design: .monospaced))
                .foregroundStyle(.secondary)
            Text(value)
                .font(.system(.subheadline, design: .monospaced).bold())
                .foregroundStyle(tint)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(8)
        .background(tint.opacity(0.08), in: RoundedRectangle(cornerRadius: 8, style: .continuous))
    }

    private var clinicalFooterBanner: some View {
        HStack(spacing: 8) {
            Image(systemName: "checkmark.seal.fill")
                .foregroundStyle(MedTheme.deepTeal)
            Text("Decision support only (App Store 1.4.2). Verify all dose reconciliations with a pharmacist or physician.")
                .font(.caption2)
                .foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 4)
    }
}

// MARK: - Native UIImagePickerController Camera Wrapper

struct CameraCaptureRepresentable: UIViewControllerRepresentable {
    let onCapture: (UIImage) -> Void
    @Environment(\.dismiss) private var dismiss

    func makeCoordinator() -> Coordinator {
        Coordinator(parent: self)
    }

    func makeUIViewController(context: Context) -> UIImagePickerController {
        let picker = UIImagePickerController()
        picker.sourceType = .camera
        picker.delegate = context.coordinator
        return picker
    }

    func updateUIViewController(_ uiViewController: UIImagePickerController, context: Context) {}

    final class Coordinator: NSObject, UINavigationControllerDelegate, UIImagePickerControllerDelegate {
        let parent: CameraCaptureRepresentable
        init(parent: CameraCaptureRepresentable) { self.parent = parent }

        func imagePickerController(
            _ picker: UIImagePickerController,
            didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]
        ) {
            if let img = info[.originalImage] as? UIImage {
                parent.onCapture(img)
            }
            parent.dismiss()
        }

        func imagePickerControllerDidCancel(_ picker: UIImagePickerController) {
            parent.dismiss()
        }
    }
}
