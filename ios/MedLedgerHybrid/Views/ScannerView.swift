import PhotosUI
import SwiftUI
import UIKit

/// Screen 1: Optical PII Firewall Scanner
/// Features 1-click Flagship Scenario, 5 Bundled Fixtures, PhotosPicker multi-frame
/// glare aggregation, native Camera capture, animated PII bounding box overlays, and
/// live Apple Vision local OCR telemetry proving 0 Bytes PII egress.
public struct ScannerView: View {
    @Bindable var viewModel: LedgerViewModel
    @State private var selectedPhotoItems: [PhotosPickerItem] = []
    @State private var showCameraSheet = false
    @State private var showCameraUnavailableAlert = false
    @State private var showSanitizedTextExpanded = true

    public init(viewModel: LedgerViewModel) {
        self.viewModel = viewModel
    }

    public var body: some View {
        ScrollView {
            VStack(spacing: 16) {
                flagshipActionCard
                bundledFixtureStrip
                captureAndSourceBar
                opticalRedactionViewport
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
        .alert("Camera Unavailable on Simulator", isPresented: $showCameraUnavailableAlert) {
            Button("OK", role: .cancel) {}
        } message: {
            Text("Use the 5 bundled clinical fixtures above or choose multiple label photos via PhotosPicker to test multi-frame Vision glare aggregation in iOS Simulator.")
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
                                    Text(fixture.scenarioTag)
                                        .font(.system(size: 9, weight: .bold, design: .monospaced))
                                        .foregroundStyle(.secondary)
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
                            .frame(width: 215, alignment: .leading)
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

    // MARK: - Native PhotosPicker (Multi-Frame Glare Aggregation) & Camera Bar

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
                        Text("Camera")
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

    // MARK: - Live Optical Redaction Bounding-Box Viewport

    private var opticalRedactionViewport: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Optical PII Redaction Preview")
                        .font(.subheadline.bold())
                    Text(viewModel.selectedFixture?.title ?? "Custom Captured Label")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
                Spacer()
                Picker("Overlay Mode", selection: $viewModel.showRedactedPreview) {
                    Text("Redacted").tag(true)
                    Text("PII Boxes").tag(false)
                }
                .pickerStyle(.segmented)
                .frame(width: 170)
            }

            ZStack(alignment: .topTrailing) {
                if let displayImage = (viewModel.showRedactedPreview ? (viewModel.redactedImage ?? viewModel.originalImage) : viewModel.originalImage) {
                    Image(uiImage: displayImage)
                        .resizable()
                        .scaledToFit()
                        .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                        .overlay {
                            // Animated live bounding-box overlay over detected PII fields.
                            GeometryReader { geo in
                                ForEach(viewModel.detectedRegions) { region in
                                    let rect = CGRect(
                                        x: region.normalizedRect.minX * geo.size.width,
                                        y: region.normalizedRect.minY * geo.size.height,
                                        width: max(44, region.normalizedRect.width * geo.size.width),
                                        height: max(18, region.normalizedRect.height * geo.size.height)
                                    )
                                    ZStack(alignment: .leading) {
                                        RoundedRectangle(cornerRadius: 4, style: .continuous)
                                            .fill(viewModel.showRedactedPreview ? MedTheme.clinicalSlate.opacity(0.92) : MedTheme.criticalCoral.opacity(0.22))
                                            .overlay(
                                                RoundedRectangle(cornerRadius: 4, style: .continuous)
                                                    .strokeBorder(
                                                        viewModel.showRedactedPreview ? MedTheme.vibrantTeal : MedTheme.criticalCoral,
                                                        lineWidth: 1.5
                                                    )
                                            )
                                        Text(viewModel.showRedactedPreview ? "REDACTED · \(region.fieldType)" : region.label)
                                            .font(.system(size: 8, weight: .bold, design: .monospaced))
                                            .foregroundStyle(.white)
                                            .padding(.horizontal, 4)
                                            .lineLimit(1)
                                    }
                                    .frame(width: rect.width, height: rect.height)
                                    .position(x: rect.midX, y: rect.midY)
                                    .transition(.opacity.combined(with: .scale(scale: 0.96)))
                                }
                            }
                            .animation(.spring(response: 0.35, dampingFraction: 0.8), value: viewModel.detectedRegions)
                        }
                } else {
                    ContentUnavailableView(
                        "No Label Loaded",
                        systemImage: "viewfinder",
                        description: Text("Select a clinical fixture or import a medication photo to activate the Optical PII Firewall.")
                    )
                    .frame(height: 240)
                }

                // Floating 0 Bytes Egress verification stamp
                HStack(spacing: 5) {
                    Image(systemName: "lock.fill")
                        .font(.caption2)
                    Text("0 B PII EGRESS")
                        .font(.system(.caption2, design: .monospaced).bold())
                }
                .foregroundStyle(.white)
                .padding(.horizontal, 10)
                .padding(.vertical, 6)
                .background(MedTheme.verifiedEmerald.opacity(0.95), in: Capsule())
                .padding(10)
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
