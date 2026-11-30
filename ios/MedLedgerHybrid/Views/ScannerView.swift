import PhotosUI
import SwiftUI
import UIKit

/// Screen 1: Calm "Dose" Kitchen-Counter Scanner + SwiftPieces
/// Warm morning paper, one pharmacy emerald, tactile `MotionCard` Live AR launcher,
/// `GlassSegments` Bottle/Discharge selector, `ElasticButton` CTAs, `GlassSurface` framing,
/// draggable privacy curtain, and collapsed-by-default OCR inspector.
public struct ScannerView: View {
    @Bindable var viewModel: LedgerViewModel
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var selectedPhotoItems: [PhotosPickerItem] = []
    @State private var showCameraSheet = false
    @State private var showLiveARCamera = false
    @State private var showCameraUnavailableAlert = false
    @State private var showOcrDisclosure = false
    /// Curtain split fraction in [0.0 ... 1.0]: left displays Redacted Safe Bitmap, right displays Original.
    @State private var curtainSplit: CGFloat = 0.74

    public init(viewModel: LedgerViewModel) {
        self.viewModel = viewModel
    }

    public var body: some View {
        ScrollView {
            VStack(spacing: 20) {
                heroCard
                DualPrescriptionCompareCard(
                    viewModel: viewModel,
                    mode: viewModel.activeUseCase == .disaster ? .disaster : .discharge
                )
                if let refusal = viewModel.lowLegibilityRefusalBanner {
                    lowLegibilityRefusalCard(refusal)
                }
                liveARCameraCard
                sampleLabelsSection
                importOrPhotographCard
                privacyCurtainCard
                calmSafetyFootnote
            }
            .padding(DoseTheme.spaceMD)
        }
        .background(DoseTheme.paper.ignoresSafeArea())
        .navigationTitle("Scan")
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
        .alert("Still camera unavailable on simulator", isPresented: $showCameraUnavailableAlert) {
            Button("Open live AR preview") { showLiveARCamera = true }
            Button("Cancel", role: .cancel) {}
        } message: {
            Text("Use the Live AR privacy camera preview, tap a sample label, or choose photos to test local scanning in Simulator.")
        }
    }

    // MARK: - Calm Pharmacy-Emerald Hero Card (ElasticButton CTAs)

    private var heroCard: some View {
        VStack(alignment: .leading, spacing: 14) {
            VStack(alignment: .leading, spacing: 6) {
                Text("Check home bottles against discharge")
                    .font(.title3.bold())
                    .foregroundStyle(.white)
                    .fixedSize(horizontal: false, vertical: true)

                Text("Names and birthdates stay on your phone.")
                    .font(.subheadline)
                    .foregroundStyle(.white.opacity(0.88))
            }

            HStack(spacing: 10) {
                Button {
                    Task { await viewModel.runFlagshipNorcoTylenolScenario() }
                } label: {
                    HStack(spacing: 8) {
                        if viewModel.isScanning {
                            ProgressView().tint(DoseTheme.pharmacyGreenDeep)
                        } else {
                            Image(systemName: "play.fill")
                                .font(.caption.bold())
                        }
                        Text("Run Demo")
                    }
                    .frame(maxWidth: .infinity)
                }
                .buttonStyle(.elastic(DosePiecesStyle.whiteHeroButton))
                .disabled(viewModel.isScanning)

                Button {
                    Task { await viewModel.runFullFiveFixtureClinicalSuite() }
                } label: {
                    Text("All 5")
                        .font(.subheadline.weight(.semibold))
                        .padding(.horizontal, 20)
                        .frame(height: 48)
                        .foregroundStyle(.white)
                        .background(.white.opacity(0.18), in: RoundedRectangle(cornerRadius: DoseTheme.innerRadius, style: .continuous))
                }
                .buttonStyle(.elastic)
                .disabled(viewModel.isScanning)
            }

            if let banner = viewModel.scanStatusBanner {
                Text(banner)
                    .font(.caption)
                    .foregroundStyle(.white.opacity(0.92))
                    .lineLimit(2)
            }
        }
        .padding(20)
        .background(
            LinearGradient(
                colors: [DoseTheme.pharmacyGreenSolid, DoseTheme.pharmacyGreenDeep],
                startPoint: .topLeading,
                endPoint: .bottomTrailing
            ),
            in: RoundedRectangle(cornerRadius: DoseTheme.outerRadius, style: .continuous)
        )
        .shadow(color: DoseTheme.pharmacyGreenDeep.opacity(0.22), radius: 14, y: 6)
    }

    // MARK: - Frontier #4: Honest Low-Legibility Refusal Banner (< 12 Readable OCR Chars)

    private func lowLegibilityRefusalCard(_ message: String) -> some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: "sun.max.trianglebadge.exclamationmark")
                .font(.title3)
                .foregroundStyle(DoseTheme.warningAmber)
                .accessibilityHidden(true)

            VStack(alignment: .leading, spacing: 4) {
                Text("Could not read label clearly")
                    .font(.subheadline.bold())
                    .foregroundStyle(DoseTheme.ink)
                Text(message)
                    .font(.caption)
                    .foregroundStyle(DoseTheme.secondaryInk)
                    .fixedSize(horizontal: false, vertical: true)
            }

            Spacer(minLength: 4)

            Button {
                viewModel.lowLegibilityRefusalBanner = nil
            } label: {
                Image(systemName: "xmark")
                    .font(.caption.bold())
                    .foregroundStyle(DoseTheme.secondaryInk)
                    .frame(width: 32, height: 32)
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Dismiss legibility notice")
        }
        .padding(14)
        .background(DoseTheme.softAmber, in: RoundedRectangle(cornerRadius: DoseTheme.cardRadius, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: DoseTheme.cardRadius, style: .continuous)
                .strokeBorder(DoseTheme.warningAmber.opacity(0.45), lineWidth: 1.2)
        )
    }

    // MARK: - Tactile MotionCard Live AR Privacy Camera Launcher

    private var liveARCameraCard: some View {
        MotionCard(
            maxAngle: reduceMotion ? 0 : 4,
            cornerRadius: DoseTheme.outerRadius,
            attitude: .zero,
            style: .init(
                fill: DoseTheme.surface,
                foreground: DoseTheme.ink,
                sheen: reduceMotion ? 0 : 0.14,
                shadowOpacity: 0.08,
                pressScale: reduceMotion ? 1.0 : 0.98
            ),
            action: {
                DoseHaptics.impactLight()
                showLiveARCamera = true
            }
        ) {
            HStack(spacing: 14) {
                ZStack {
                    RoundedRectangle(cornerRadius: DoseTheme.innerRadius, style: .continuous)
                        .fill(DoseTheme.softMint)
                        .frame(width: 48, height: 48)
                    Image(systemName: "camera.viewfinder")
                        .font(.title3.weight(.semibold))
                        .foregroundStyle(DoseTheme.accent)
                        .accessibilityHidden(true)
                }

                VStack(alignment: .leading, spacing: 3) {
                    Text("Live AR privacy camera")
                        .font(.subheadline.bold())
                        .foregroundStyle(DoseTheme.ink)
                    Text("Hides names live as you scan a bottle")
                        .font(.caption.weight(.regular))
                        .foregroundStyle(DoseTheme.secondaryInk)
                }

                Spacer()

                Image(systemName: "chevron.right")
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(DoseTheme.secondaryInk)
                    .accessibilityHidden(true)
            }
            .padding(DoseTheme.spaceMD)
            .frame(minHeight: 72)
            .overlay(
                RoundedRectangle(cornerRadius: DoseTheme.outerRadius, style: .continuous)
                    .strokeBorder(DoseTheme.borderSubtle, lineWidth: 1)
            )
        }
    }

    // MARK: - Clean Sample Labels Strip (US + BD + SG Fixtures)

    private var sampleLabelsSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Text("Sample labels")
                    .font(.headline)
                    .foregroundStyle(DoseTheme.ink)
                Spacer()
                Text("US · BD · SG")
                    .font(.system(.caption2, design: .monospaced).weight(.semibold))
                    .foregroundStyle(DoseTheme.secondaryInk)
            }

            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 12) {
                    ForEach(viewModel.bundledFixtures) { fixture in
                        let isSelected = viewModel.selectedFixture?.id == fixture.id
                        let alreadyInLedger = isFixtureInLedger(fixture)
                        Button {
                            Task { await viewModel.scanFixture(fixture, appendToLedger: true) }
                        } label: {
                            VStack(alignment: .leading, spacing: 8) {
                                HStack {
                                    Text(badgeLabel(for: fixture))
                                        .font(.caption2.weight(.semibold))
                                        .foregroundStyle(fixture.sourceType == .discharge ? DoseTheme.cloudIndigo : DoseTheme.accent)
                                    Spacer()
                                    if alreadyInLedger {
                                        Image(systemName: "checkmark.circle.fill")
                                            .font(.caption)
                                            .foregroundStyle(DoseTheme.accent)
                                    }
                                }

                                Text(shortTitle(for: fixture))
                                    .font(.subheadline.bold())
                                    .foregroundStyle(DoseTheme.ink)
                                    .lineLimit(1)

                                Text(shortDoseSummary(for: fixture))
                                    .font(.system(.caption, design: .monospaced))
                                    .foregroundStyle(DoseTheme.secondaryInk)
                                    .lineLimit(1)
                            }
                            .padding(14)
                            .frame(width: 200, alignment: .leading)
                            .background(DoseTheme.surface, in: RoundedRectangle(cornerRadius: DoseTheme.cardRadius, style: .continuous))
                            .overlay(
                                RoundedRectangle(cornerRadius: DoseTheme.cardRadius, style: .continuous)
                                    .strokeBorder(isSelected ? DoseTheme.accent : DoseTheme.borderSubtle, lineWidth: isSelected ? 2 : 1)
                            )
                            .shadow(color: DoseTheme.cardShadow, radius: 8, y: 3)
                        }
                        .buttonStyle(.elastic)
                        .disabled(viewModel.isScanning)
                    }
                }
                .padding(.vertical, 2)
            }
        }
    }

    // MARK: - Import or Photograph Card (GlassSurface + GlassSegments + ElasticButton)

    private var importOrPhotographCard: some View {
        VStack(alignment: .leading, spacing: 14) {
            VStack(alignment: .leading, spacing: 8) {
                Text("Import or unwrap 3 bottle angles")
                    .font(.subheadline.bold())
                    .foregroundStyle(DoseTheme.ink)

                GlassSegments(
                    options: [MedicationSourceType.bottle, MedicationSourceType.discharge],
                    selection: $viewModel.selectedSourceType,
                    height: 36,
                    style: DosePiecesStyle.segmentsCompact
                ) { source in
                    source == .bottle ? "Home bottle" : "Hospital discharge"
                }
            }

            HStack(spacing: 10) {
                PhotosPicker(
                    selection: $selectedPhotoItems,
                    maxSelectionCount: 3,
                    matching: .images
                ) {
                    Label("1–3 photos", systemImage: "photo.on.rectangle.angled")
                        .font(.subheadline.weight(.semibold))
                        .lineLimit(1)
                        .minimumScaleFactor(0.85)
                        .frame(maxWidth: .infinity)
                        .frame(height: 46)
                        .foregroundStyle(DoseTheme.accent)
                        .background(DoseTheme.softMint, in: RoundedRectangle(cornerRadius: DoseTheme.innerRadius, style: .continuous))
                }
                .disabled(viewModel.isScanning)

                Button {
                    if UIImagePickerController.isSourceTypeAvailable(.camera) {
                        showCameraSheet = true
                    } else {
                        showCameraUnavailableAlert = true
                    }
                } label: {
                    Label("Camera", systemImage: "camera")
                }
                .buttonStyle(.elastic(DosePiecesStyle.primaryButton))
                .disabled(viewModel.isScanning)
            }
        }
        .padding(DoseTheme.spaceMD)
        .glassSurface(.rect(cornerRadius: DoseTheme.outerRadius), style: DosePiecesStyle.glassCard)
        .overlay(
            RoundedRectangle(cornerRadius: DoseTheme.outerRadius, style: .continuous)
                .strokeBorder(DoseTheme.borderSubtle, lineWidth: 1)
        )
    }

    // MARK: - Calm GlassSurface Draggable Privacy Curtain Card

    private var privacyCurtainCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .firstTextBaseline) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Privacy shield")
                        .font(.headline)
                        .foregroundStyle(DoseTheme.ink)
                    Text("Drag to compare masked and original label")
                        .font(.caption)
                        .foregroundStyle(DoseTheme.secondaryInk)
                }
                Spacer()
                Button {
                    DoseHaptics.selection()
                    withAnimation(reduceMotion ? nil : .spring(response: 0.35)) {
                        curtainSplit = curtainSplit > 0.5 ? 0.14 : 0.88
                    }
                } label: {
                    Text(curtainSplit > 0.5 ? "Show original" : "Hide names")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(DoseTheme.accent)
                        .padding(.horizontal, 10)
                        .padding(.vertical, 6)
                        .background(DoseTheme.softMint, in: Capsule())
                }
                .buttonStyle(.elastic)
                .frame(minHeight: 44)
            }

            if let original = viewModel.originalImage {
                let redacted = viewModel.redactedImage ?? original
                ZStack {
                    Image(uiImage: original)
                        .resizable()
                        .scaledToFit()
                        .overlay { piiBoxOverlay(filled: false) }

                    Image(uiImage: redacted)
                        .resizable()
                        .scaledToFit()
                        .overlay { piiBoxOverlay(filled: true) }
                        .mask(alignment: .leading) {
                            GeometryReader { geo in
                                Rectangle()
                                    .frame(width: max(0, geo.size.width * curtainSplit))
                            }
                        }

                    GeometryReader { geo in
                        let xPos = geo.size.width * curtainSplit
                        ZStack {
                            Rectangle()
                                .fill(DoseTheme.accentSolid)
                                .frame(width: 2.5, height: geo.size.height)
                                .position(x: xPos, y: geo.size.height / 2)

                            HStack(spacing: 3) {
                                Image(systemName: "chevron.left")
                                Image(systemName: "lock.fill")
                                Image(systemName: "chevron.right")
                            }
                            .font(.system(size: 10, weight: .bold))
                            .foregroundStyle(.white)
                            .padding(.horizontal, 9)
                            .padding(.vertical, 7)
                            .background(DoseTheme.clinicalSlate, in: Capsule())
                            .overlay(Capsule().strokeBorder(.white.opacity(0.8), lineWidth: 1.5))
                            .shadow(radius: 4)
                            .position(x: xPos, y: geo.size.height / 2)

                            HStack {
                                Text("Hidden locally")
                                    .font(.caption2.weight(.semibold))
                                    .foregroundStyle(.white)
                                    .padding(.horizontal, 9)
                                    .padding(.vertical, 4)
                                    .background(DoseTheme.accentSolid.opacity(0.92), in: Capsule())
                                Spacer()
                                Text("Original")
                                    .font(.caption2.weight(.semibold))
                                    .foregroundStyle(.white)
                                    .padding(.horizontal, 9)
                                    .padding(.vertical, 4)
                                    .background(DoseTheme.clinicalSlate.opacity(0.84), in: Capsule())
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
                .clipShape(RoundedRectangle(cornerRadius: DoseTheme.innerRadius, style: .continuous))
            } else {
                ContentUnavailableView(
                    "No label selected",
                    systemImage: "viewfinder",
                    description: Text("Pick a sample label above or open the live camera.")
                )
                .frame(height: 220)
            }

            if !viewModel.redactedFieldTypes.isEmpty || !viewModel.detectedRegions.isEmpty {
                let count = max(viewModel.redactedFieldTypes.count, viewModel.detectedRegions.count)
                HStack(spacing: 6) {
                    Image(systemName: "checkmark.shield.fill")
                        .font(.caption)
                        .foregroundStyle(DoseTheme.accent)
                    Text("\(count) personal fields hidden locally · 0 bytes sent")
                        .font(.caption)
                        .foregroundStyle(DoseTheme.secondaryInk)
                }
            }

            // Collapsed-by-default OCR disclosure so raw text stays out of the way until inspected
            if !viewModel.sanitizedOcrText.isEmpty {
                DisclosureGroup(isExpanded: $showOcrDisclosure) {
                    VStack(alignment: .leading, spacing: 8) {
                        HStack(spacing: 12) {
                            Text("Time: \(viewModel.lastScanLatencyMs) ms")
                            Text("Confidence: \(Int(viewModel.lastOcrConfidence * 100))%")
                            if viewModel.lastFrameCount > 1 {
                                Text("\(viewModel.lastFrameCount) frames")
                            }
                        }
                        .font(.system(.caption2, design: .monospaced))
                        .foregroundStyle(DoseTheme.secondaryInk)
                        .padding(.top, 4)

                        Text(viewModel.sanitizedOcrText)
                            .font(.system(.caption, design: .monospaced))
                            .foregroundStyle(DoseTheme.ink)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .padding(10)
                            .background(DoseTheme.subtleSurface, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                    }
                } label: {
                    Text("Inspect scanned text")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(DoseTheme.accent)
                }
                .padding(.top, 2)
            }
        }
        .padding(DoseTheme.spaceMD)
        .glassSurface(.rect(cornerRadius: DoseTheme.outerRadius), style: DosePiecesStyle.glassCard)
        .overlay(
            RoundedRectangle(cornerRadius: DoseTheme.outerRadius, style: .continuous)
                .strokeBorder(DoseTheme.borderSubtle, lineWidth: 1)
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
                        .fill(filled ? DoseTheme.clinicalSlate.opacity(0.95) : DoseTheme.danger.opacity(0.18))
                        .overlay(
                            RoundedRectangle(cornerRadius: 4, style: .continuous)
                                .strokeBorder(
                                    filled ? DoseTheme.vibrantTeal : DoseTheme.danger,
                                    lineWidth: 1.5
                                )
                        )
                    Text(filled ? "Hidden" : region.label)
                        .font(.system(size: 8, weight: .semibold))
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

    private var calmSafetyFootnote: some View {
        Text("For medication organization only — confirm any dosage changes with your pharmacist or doctor.")
            .font(.caption2)
            .foregroundStyle(DoseTheme.secondaryInk)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 4)
    }

    // MARK: - Plain-Language Sample Label Helpers

    private func badgeLabel(for fixture: BundledFixture) -> String {
        if let region = fixture.region?.uppercased(), region == "BD" || region == "SG" {
            return region == "BD" ? "🇧🇩 Bangladesh" : "🇸🇬 Singapore"
        }
        return fixture.sourceType == .discharge ? "Discharge" : "Home bottle"
    }

    private func shortTitle(for fixture: BundledFixture) -> String {
        switch fixture.id {
        case "fixture-norco-5-325": return "Norco 5/325 mg"
        case "fixture-tylenol-500": return "Tylenol 500 mg"
        case "fixture-discharge-sheet": return "Discharge summary"
        case "fixture-advil-nsaid": return "Advil 200 mg"
        case "fixture-aspirin-lipitor": return "Aspirin & Lipitor"
        case "fixture-bd-napa-extend": return "Napa Extend 665 mg"
        case "fixture-sg-panadol-cardiprin": return "Panadol & Cardiprin"
        default: return fixture.title
        }
    }

    private func shortDoseSummary(for fixture: BundledFixture) -> String {
        switch fixture.id {
        case "fixture-norco-5-325": return "1,300 mg/day APAP"
        case "fixture-tylenol-500": return "4,000 mg/day APAP"
        case "fixture-discharge-sheet": return "4 discharge orders"
        case "fixture-advil-nsaid": return "1,600 mg/day NSAID"
        case "fixture-aspirin-lipitor": return "325 mg · 40 mg"
        case "fixture-bd-napa-extend": return "3,990 mg/day Paracetamol"
        case "fixture-sg-panadol-cardiprin": return "4,000 mg + 100 mg ASA"
        default: return fixture.subtitle
        }
    }

    private func isFixtureInLedger(_ fixture: BundledFixture) -> Bool {
        let lowerTitle = shortTitle(for: fixture).lowercased()
        return viewModel.medications.contains { item in
            let brand = item.brandName.lowercased()
            if fixture.id == "fixture-norco-5-325" { return brand.contains("norco") }
            if fixture.id == "fixture-tylenol-500" { return brand.contains("tylenol") }
            if fixture.id == "fixture-discharge-sheet" { return item.sourceType == .discharge }
            if fixture.id == "fixture-advil-nsaid" { return brand.contains("advil") }
            if fixture.id == "fixture-aspirin-lipitor" { return brand.contains("aspirin") || brand.contains("lipitor") }
            if fixture.id == "fixture-bd-napa-extend" { return brand.contains("napa") }
            if fixture.id == "fixture-sg-panadol-cardiprin" { return brand.contains("panadol") || brand.contains("cardiprin") }
            return brand.contains(lowerTitle)
        }
    }
}

// MARK: - Side-by-Side 2-Photo Juxtaposition & Unified Camera Card (Discharge · Travel · Disaster)

public enum DualCompareMode {
    case discharge
    case travel
    case disaster
}

public struct DualPrescriptionCompareCard: View {
    @Bindable var viewModel: LedgerViewModel
    let mode: DualCompareMode
    @Environment(\.colorScheme) private var colorScheme
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    @State private var showCameraSheet = false
    @State private var showLiveARCamera = false
    @State private var showCameraUnavailableAlert = false
    @State private var pickedPhotoItems: [PhotosPickerItem] = []

    public init(viewModel: LedgerViewModel, mode: DualCompareMode) {
        self.viewModel = viewModel
        self.mode = mode
    }

    private var headerTitle: String {
        switch mode {
        case .discharge: return "Scan 1 Rx or multiple bottles"
        case .travel: return "Snap Rx or foreign packs"
        case .disaster: return "Scan chronic Rx & relief packs"
        }
    }

    private var emptyGuidance: String {
        switch mode {
        case .discharge:
            return "No 2-photo minimum: even 1 doctor prescription sheet checks every medication on the page for double dosage and 7-country equivalents."
        case .travel:
            return "Snap 1 prescription or multiple foreign packs to resolve 7-country equivalents and catch overlapping active ingredients."
        case .disaster:
            return "Works with Wi-Fi off (0 B network). Capture 1 prescription or add donated relief boxes offline."
        }
    }

    private var primaryAlert: ReconciliationAlert? {
        viewModel.alerts.first(where: { $0.severity == .critical }) ?? viewModel.alerts.first
    }

    private var mediaOutlineColor: Color {
        colorScheme == .dark ? Color.white.opacity(0.12) : Color.black.opacity(0.1)
    }

    public var body: some View {
        let photoCount = viewModel.capturedPhotos.count
        let activeMedCount = viewModel.medications.filter { !$0.held }.count
        let cameraButtonLabel = photoCount == 0 ? "Take photo" : "Add photo \(photoCount + 1)"
        let pickerButtonLabel = photoCount == 0 ? "Photos" : "Add photos"

        VStack(alignment: .leading, spacing: 14) {
            // Header
            HStack(alignment: .center, spacing: 8) {
                Image(systemName: mode == .travel ? "camera.viewfinder" : (mode == .disaster ? "wifi.slash" : "doc.viewfinder.fill"))
                    .font(.subheadline.weight(.bold))
                    .foregroundStyle(mode == .disaster ? DoseTheme.warningAmber : DoseTheme.accent)
                Text(headerTitle)
                    .font(.headline.weight(.bold))
                    .foregroundStyle(DoseTheme.ink)
                    .lineLimit(1)
                    .minimumScaleFactor(0.82)
                Spacer(minLength: 4)
                Text(photoCount == 0 ? "1+ photos" : "\(photoCount)p · \(activeMedCount) meds")
                    .font(.system(.caption2, design: .monospaced).weight(.bold))
                    .monospacedDigit()
                    .foregroundStyle(mode == .disaster ? DoseTheme.warningAmber : DoseTheme.accent)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 4)
                    .background(mode == .disaster ? DoseTheme.softAmber : DoseTheme.softMint, in: Capsule())
            }

            // Flexible 0..N Photo Strip (single Rx sheet works cleanly on its own — NO mandatory 2-photo lock!)
            if viewModel.capturedPhotos.isEmpty {
                VStack(spacing: 8) {
                    Image(systemName: "camera.viewfinder")
                        .font(.title2.weight(.medium))
                        .foregroundStyle(DoseTheme.accent)
                    Text("Tap Camera or Photos to scan 1+ labels")
                        .font(.subheadline.weight(.bold))
                        .foregroundStyle(DoseTheme.ink)
                    Text(emptyGuidance)
                        .font(.caption)
                        .foregroundStyle(DoseTheme.secondaryInk)
                        .multilineTextAlignment(.center)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .padding(.horizontal, 14)
                .padding(.vertical, 18)
                .frame(maxWidth: .infinity)
                .background(DoseTheme.paper, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: 14, style: .continuous)
                        .strokeBorder(style: StrokeStyle(lineWidth: 1, dash: [5, 4]))
                        .foregroundStyle(DoseTheme.borderSubtle)
                )
            } else {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(alignment: .top, spacing: 10) {
                        ForEach(Array(viewModel.capturedPhotos.enumerated()), id: \.element.id) { index, preview in
                            capturedPhotoTile(index: index, preview: preview)
                        }
                    }
                    .padding(.vertical, 2)
                }
            }

            // Unified Camera + Multi-Photo Picker row (can add 1 single Rx sheet OR 2, 3, 4+ bottles!)
            HStack(spacing: 10) {
                Button {
                    if UIImagePickerController.isSourceTypeAvailable(.camera) {
                        showCameraSheet = true
                    } else {
                        showCameraUnavailableAlert = true
                    }
                } label: {
                    Label(cameraButtonLabel, systemImage: "camera.fill")
                        .font(.subheadline.weight(.semibold))
                        .lineLimit(1)
                        .minimumScaleFactor(0.85)
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(.elastic(DosePiecesStyle.primaryButton))
                .disabled(viewModel.isScanning)

                PhotosPicker(selection: $pickedPhotoItems, maxSelectionCount: 6, matching: .images) {
                    Label(pickerButtonLabel, systemImage: "photo.on.rectangle.angled")
                        .font(.subheadline.weight(.semibold))
                        .lineLimit(1)
                        .minimumScaleFactor(0.85)
                        .padding(.horizontal, 14)
                        .frame(height: 46)
                        .foregroundStyle(DoseTheme.accent)
                        .background(DoseTheme.softMint, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                }
                .disabled(viewModel.isScanning)
            }

            // In Travel mode, lead with the 7-Country Equivalents Grid right under the snapped strip/pack!
            let equivalentsList = viewModel.allActiveMedicationEquivalents
            if mode == .travel && !equivalentsList.isEmpty {
                allMedicationsEquivalentsSection(equivalentsList)
            }

            // OUTCOME 1: Immediate Double-Dosage & Interaction Verdict + 5-Language TTS Bar
            if let alert = primaryAlert {
                inlineVerdictAndVoiceBar(alert: alert)
            } else if activeMedCount > 0 {
                HStack(spacing: 8) {
                    Image(systemName: "checkmark.seal.fill")
                        .foregroundStyle(DoseTheme.accent)
                    Text("Checked \(activeMedCount) medication\(activeMedCount == 1 ? "" : "s") — no double dosage detected.")
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(DoseTheme.accent)
                }
                .padding(12)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(DoseTheme.softMint, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            }

            // OUTCOME 2: Per-Medication 7-Jurisdiction International Equivalents (for Discharge & Disaster modes)
            if mode != .travel && !equivalentsList.isEmpty {
                allMedicationsEquivalentsSection(equivalentsList)
            }
        }
        .padding(16)
        .background(DoseTheme.surface, in: RoundedRectangle(cornerRadius: DoseTheme.outerRadius, style: .continuous))
        .doseCardBorder(
            cornerRadius: DoseTheme.outerRadius,
            accentColor: mode == .disaster ? DoseTheme.warningAmber.opacity(0.4) : DoseTheme.borderSubtle,
            isEmphasized: false
        )
        .shadow(color: DoseTheme.cardShadow, radius: 10, y: 4)
        .sheet(isPresented: $showCameraSheet) {
            CameraCaptureRepresentable { captured in
                Task { @MainActor in
                    await viewModel.capturePhoto(captured, sourceType: mode == .travel ? .bottle : nil)
                }
            }
            .ignoresSafeArea()
        }
        .fullScreenCover(isPresented: $showLiveARCamera) {
            LiveARScannerView(viewModel: viewModel)
        }
        .alert("Camera preview on Simulator", isPresented: $showCameraUnavailableAlert) {
            Button("Open Live AR Camera") { showLiveARCamera = true }
            Button("Load Sample Pair") {
                Task {
                    switch mode {
                    case .discharge:
                        await viewModel.runFlagshipNorcoTylenolScenario()
                    case .travel:
                        await viewModel.runTravelDemo(country: viewModel.selectedTravelCountry, openLedger: false)
                    case .disaster:
                        await viewModel.runDisasterBlackoutScenario()
                    }
                }
            }
            Button("Cancel", role: .cancel) {}
        } message: {
            Text("Use the Photos button to select 1 or more prescription/bottle images from Simulator Photos, open Live AR Preview, or load the sample labels.")
        }
        .onChange(of: pickedPhotoItems) { _, newItems in
            guard !newItems.isEmpty else { return }
            let selected = newItems
            pickedPhotoItems = []
            Task {
                for item in selected {
                    if let data = try? await item.loadTransferable(type: Data.self),
                       let img = UIImage(data: data) {
                        await viewModel.capturePhoto(img, sourceType: mode == .travel ? .bottle : nil)
                    }
                }
            }
        }
    }

    private func capturedPhotoTile(index: Int, preview: CapturedSlotPreview) -> some View {
        let isHwBusy = viewModel.handwritingBusyPhotoId == preview.id
        let tileWidth: CGFloat = viewModel.capturedPhotos.count == 1 ? 268 : 206

        return VStack(alignment: .leading, spacing: 7) {
            HStack(spacing: 6) {
                Text("\(index + 1)")
                    .font(.system(size: 11, weight: .bold, design: .monospaced))
                    .foregroundStyle(.white)
                    .frame(width: 20, height: 20)
                    .background(DoseTheme.accentSolid, in: Circle())
                Text(preview.usedHandwritingAi ? "Photo \(index + 1) · AI" : "Photo \(index + 1)")
                    .font(.caption.weight(.bold))
                    .foregroundStyle(DoseTheme.ink)
                    .lineLimit(1)
                Spacer(minLength: 4)
                Text(preview.redactedCount > 0 ? "\(preview.redactedCount) PII" : "0 B PII")
                    .font(.system(size: 10, weight: .bold, design: .monospaced))
                    .foregroundStyle(DoseTheme.accent)
                    .padding(.horizontal, 6)
                    .padding(.vertical, 2)
                    .background(DoseTheme.softMint, in: Capsule())
                Button {
                    viewModel.removeCapturedPhoto(id: preview.id)
                } label: {
                    Image(systemName: "xmark.circle.fill")
                        .font(.system(size: 16))
                        .foregroundStyle(DoseTheme.secondaryInk)
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Remove photo \(index + 1)")
            }

            Image(uiImage: preview.image)
                .resizable()
                .scaledToFill()
                .frame(height: 100)
                .frame(maxWidth: .infinity)
                .clipped()
                .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: 10, style: .continuous)
                        .strokeBorder(mediaOutlineColor, lineWidth: 1)
                )

            Text(preview.brandTitle)
                .font(.caption.weight(.bold))
                .foregroundStyle(DoseTheme.ink)
                .lineLimit(1)
            Text(preview.doseSummary)
                .font(.system(size: 11, weight: .semibold, design: .monospaced))
                .monospacedDigit()
                .foregroundStyle(DoseTheme.accent)
                .lineLimit(2)
                .fixedSize(horizontal: false, vertical: true)

            if preview.isLiveCapture && !viewModel.airplaneMode && preview.headerMaskedJpegData != nil {
                Button {
                    Task { await viewModel.runHandwritingAi(forPhotoId: preview.id) }
                } label: {
                    HStack(spacing: 5) {
                        if isHwBusy {
                            ProgressView().controlSize(.mini)
                        } else {
                            Image(systemName: "sparkles")
                                .font(.caption2.weight(.bold))
                        }
                        Text(isHwBusy ? "Reading handwriting…" : "Read handwriting (AI)")
                            .font(.caption2.weight(.bold))
                            .lineLimit(1)
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 7)
                    .foregroundStyle(preview.needsHandwritingHelp ? .white : DoseTheme.accent)
                    .background(
                        preview.needsHandwritingHelp ? DoseTheme.accentSolid : DoseTheme.softMint,
                        in: RoundedRectangle(cornerRadius: 8, style: .continuous)
                    )
                }
                .buttonStyle(.plain)
                .disabled(isHwBusy || viewModel.isScanning)
            }
        }
        .padding(10)
        .frame(width: tileWidth, alignment: .leading)
        .background(DoseTheme.paper, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 14, style: .continuous)
                .strokeBorder(DoseTheme.borderSubtle, lineWidth: 1)
        )
    }

    private func allMedicationsEquivalentsSection(_ list: [MedicationEquivalentSummary]) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Label("7-Country Equivalents (\(list.count))", systemImage: "globe.asia.australia.fill")
                    .font(.caption.weight(.bold))
                    .foregroundStyle(DoseTheme.accent)
                Spacer()
                Text("US · BD · IN · UK · EU · CN · SG")
                    .font(.system(size: 10, weight: .semibold, design: .monospaced))
                    .foregroundStyle(DoseTheme.secondaryInk)
            }

            ForEach(list) { row in
                let countryRows: [(String, String?)] = [
                    ("🇺🇸 US", row.equivalents.US),
                    ("🇧🇩 BD", row.equivalents.BD),
                    ("🇮🇳 IN", row.equivalents.IN),
                    ("🇬🇧 UK", row.equivalents.UK),
                    ("🇪🇺 EU", row.equivalents.EU),
                    ("🇨🇳 CN", row.equivalents.CN),
                    ("🇸🇬 SG", row.equivalents.SG)
                ]

                VStack(alignment: .leading, spacing: 6) {
                    HStack(alignment: .firstTextBaseline, spacing: 6) {
                        Text(row.brandName)
                            .font(.caption.weight(.bold))
                            .foregroundStyle(DoseTheme.ink)
                            .lineLimit(1)
                        Spacer(minLength: 4)
                        Text(row.dailyDoseSummary)
                            .font(.system(size: 10, weight: .semibold, design: .monospaced))
                            .monospacedDigit()
                            .foregroundStyle(DoseTheme.accent)
                            .lineLimit(1)
                    }

                    Text("WHO INN: \(row.whoInnName)")
                        .font(.system(size: 10, weight: .medium, design: .monospaced))
                        .foregroundStyle(DoseTheme.secondaryInk)

                    LazyVGrid(columns: [GridItem(.adaptive(minimum: 86), spacing: 5)], spacing: 5) {
                        ForEach(countryRows, id: \.0) { flagCode, brand in
                            VStack(alignment: .leading, spacing: 1) {
                                Text(flagCode)
                                    .font(.system(size: 9, weight: .bold))
                                    .foregroundStyle(DoseTheme.secondaryInk)
                                Text(brand ?? "—")
                                    .font(.caption2.weight(.semibold))
                                    .foregroundStyle(DoseTheme.ink)
                                    .lineLimit(1)
                            }
                            .padding(.horizontal, 7)
                            .padding(.vertical, 5)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(DoseTheme.paper, in: RoundedRectangle(cornerRadius: 7, style: .continuous))
                        }
                    }
                }
                .padding(10)
                .background(DoseTheme.surface, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: 10, style: .continuous)
                        .strokeBorder(DoseTheme.borderSubtle, lineWidth: 1)
                )
            }
        }
        .padding(12)
        .background(DoseTheme.softMint.opacity(0.6), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
    }

    private func inlineVerdictAndVoiceBar(alert: ReconciliationAlert) -> some View {
        let isCritical = alert.severity == .critical
        let isSpeaking = viewModel.isSpeakingAlertId == alert.id
        let isLoadingAudio = viewModel.isLoadingAudioForAlertId == alert.id

        return VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .top, spacing: 8) {
                Image(systemName: isCritical ? "exclamationmark.octagon.fill" : "exclamationmark.triangle.fill")
                    .font(.subheadline)
                    .foregroundStyle(isCritical ? DoseTheme.danger : DoseTheme.warningAmber)

                VStack(alignment: .leading, spacing: 4) {
                    Text(alert.title)
                        .font(.subheadline.weight(.bold))
                        .foregroundStyle(isCritical ? DoseTheme.danger : DoseTheme.ink)
                        .fixedSize(horizontal: false, vertical: true)

                    Text(alert.description)
                        .font(.caption)
                        .foregroundStyle(DoseTheme.ink)
                        .fixedSize(horizontal: false, vertical: true)

                    if let total = alert.cumulativeDailyMg, let ceiling = alert.ceilingMg, total > 0, ceiling > 0 {
                        Text("Combined: \(Int(total).formatted()) / \(Int(ceiling).formatted()) mg/day")
                            .font(.system(.caption, design: .monospaced).weight(.bold))
                            .monospacedDigit()
                            .foregroundStyle(total > ceiling ? DoseTheme.danger : DoseTheme.accent)
                    }
                }
            }

            // 5-Language TTS Instruction Controls right beneath captured prescription(s)
            GlassSegments(
                options: CaregiverLanguage.allCases,
                selection: $viewModel.selectedAudioLanguage,
                height: 36,
                style: DosePiecesStyle.segmentsCompact
            ) { lang in
                switch lang {
                case .english: return "EN"
                case .spanish: return "ES"
                case .chinese: return "中文"
                case .bengali: return "বাংলা"
                case .vietnamese: return "VI"
                }
            }

            Button {
                Task { await viewModel.toggleCaregiverAudio(for: alert) }
            } label: {
                HStack(spacing: 8) {
                    if isLoadingAudio {
                        ProgressView().tint(.white)
                    } else {
                        Image(systemName: isSpeaking ? "stop.fill" : "speaker.wave.2.fill")
                            .font(.subheadline.weight(.semibold))
                    }
                    Text(
                        isLoadingAudio
                            ? "Preparing audio…"
                            : (isSpeaking ? "Stop voice guidance" : "Listen in \(viewModel.selectedAudioLanguage.nativeDisplayName)")
                    )
                    .font(.subheadline.weight(.semibold))
                }
                .frame(maxWidth: .infinity)
            }
            .buttonStyle(.elastic(isSpeaking ? DosePiecesStyle.dangerButton : DosePiecesStyle.primaryButton))
            .disabled(isLoadingAudio)
        }
        .padding(12)
        .background(
            isCritical ? DoseTheme.softCrimson : DoseTheme.softAmber,
            in: RoundedRectangle(cornerRadius: 12, style: .continuous)
        )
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
