@preconcurrency import AVFoundation
import CoreGraphics
import CoreImage
import Foundation
import SwiftUI
import UIKit
import Vision

/// Snapshot published from the background serial Vision queue back to the `@MainActor` AR HUD.
public struct LiveARFrameTelemetry: Sendable {
    public let redactedRegions: [RedactedRegion]
    public let sanitizedLines: [String]
    public let detectedBrand: String?
    public let detectedApapMgPerDay: Double
    public let detectedIbuprofenMgPerDay: Double
    public let phiMaskedSector: Bool
    public let drugStrengthSector: Bool
    public let sigWarningsSector: Bool
    public let frameImageData: Data?
    public let processingFps: Double
}

/// Thread-safe background delegate executing throttled (~6–8 Hz) Apple Vision OCR
/// directly on `CVPixelBuffer` video frames with zero main-thread blocking.
private final class LiveVisionVideoDelegate: NSObject, AVCaptureVideoDataOutputSampleBufferDelegate, @unchecked Sendable {
    private let ciContext = CIContext(options: [.useSoftwareRenderer: false])
    private let minFrameInterval: TimeInterval = 0.145 // ~6.9 Hz target cadence
    private var lastProcessedTimestamp: CFAbsoluteTime = 0
    private var isProcessingFrame: Bool = false
    private let onTelemetry: @Sendable (LiveARFrameTelemetry) -> Void

    init(onTelemetry: @escaping @Sendable (LiveARFrameTelemetry) -> Void) {
        self.onTelemetry = onTelemetry
        super.init()
    }

    func captureOutput(
        _ output: AVCaptureOutput,
        didOutput sampleBuffer: CMSampleBuffer,
        from connection: AVCaptureConnection
    ) {
        let now = CFAbsoluteTimeGetCurrent()
        guard !isProcessingFrame, (now - lastProcessedTimestamp) >= minFrameInterval else {
            return
        }
        guard let pixelBuffer = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }

        isProcessingFrame = true
        let delta = max(0.05, now - lastProcessedTimestamp)
        lastProcessedTimestamp = now
        defer { isProcessingFrame = false }

        let observations = PIIFirewall.recognizeTextObservations(
            pixelBuffer: pixelBuffer,
            orientation: .right
        )

        var regions: [RedactedRegion] = []
        var sanitizedLines: [String] = []
        var phiSeen = false
        var drugSeen = false
        var sigSeen = false

        for obs in observations {
            if let pii = PIIFirewall.classifyPiiLine(obs.text) {
                phiSeen = true
                regions.append(
                    RedactedRegion(
                        label: "REDACTED // \(pii.fieldType)",
                        fieldType: pii.fieldType,
                        normalizedRect: obs.normalizedRect.insetBy(dx: -0.01, dy: -0.005)
                            .intersection(CGRect(x: 0, y: 0, width: 1, height: 1))
                    )
                )
            } else {
                let scrub = PIIFirewall.scrubPiiText(obs.text)
                if !scrub.fieldTypes.isEmpty {
                    phiSeen = true
                    regions.append(
                        RedactedRegion(
                            label: "REDACTED // \(scrub.fieldTypes.first ?? "PHI")",
                            fieldType: scrub.fieldTypes.first ?? "PHI",
                            normalizedRect: obs.normalizedRect
                        )
                    )
                }
                let clean = scrub.sanitized
                if !clean.isEmpty {
                    sanitizedLines.append(clean)
                    let lower = clean.lowercased()
                    if lower.contains("mg") || RxNormVerifier.shared.lookupEntry(for: clean) != nil {
                        drugSeen = true
                    }
                    if lower.contains("take") || lower.contains("every") || lower.contains("q6h") || lower.contains("warning") || lower.contains("daily") {
                        sigSeen = true
                    }
                }
            }
        }

        let joinedText = sanitizedLines.joined(separator: "\n")
        let extracted = RxNormVerifier.shared.deterministicExtractItems(
            fromSanitizedText: joinedText,
            sourceType: .bottle,
            inferenceSource: .onDevice,
            redactedFields: Array(Set(regions.map(\.fieldType))),
            ocrConfidence: 0.92,
            minConfidence: 0.75
        )

        let apapTotal = extracted.reduce(0.0) { $0 + ($1.ingredientDailyTotals["acetaminophen"] ?? 0) }
        let ibuTotal = extracted.reduce(0.0) { $0 + ($1.ingredientDailyTotals["ibuprofen"] ?? 0) }

        // Encode latest frame only when drug text or PHI is actively tracked so Commit is instantaneous.
        var jpegData: Data? = nil
        if drugSeen || phiSeen {
            let ciImage = CIImage(cvPixelBuffer: pixelBuffer).oriented(.right)
            if let cgImg = ciContext.createCGImage(ciImage, from: ciImage.extent) {
                jpegData = UIImage(cgImage: cgImg).jpegData(compressionQuality: 0.82)
            }
        }

        let telemetry = LiveARFrameTelemetry(
            redactedRegions: regions,
            sanitizedLines: sanitizedLines,
            detectedBrand: extracted.first?.brandName,
            detectedApapMgPerDay: apapTotal,
            detectedIbuprofenMgPerDay: ibuTotal,
            phiMaskedSector: phiSeen,
            drugStrengthSector: drugSeen,
            sigWarningsSector: sigSeen,
            frameImageData: jpegData,
            processingFps: min(8.0, 1.0 / delta)
        )
        onTelemetry(telemetry)
    }
}

/// Continuous Live AR Camera & Vision Engine (`AVCaptureSession` on hardware,
/// seamless Live AR Fixture Preview Mode when running on iOS Simulator without a camera).
@MainActor
@Observable
public final class LiveCameraSession {
    public let captureSession = AVCaptureSession()

    public private(set) var isRunning: Bool = false
    public private(set) var isSimulatorPreviewMode: Bool = false
    public private(set) var cameraPermissionDenied: Bool = false

    public private(set) var liveRedactedRegions: [RedactedRegion] = []
    public private(set) var liveSanitizedLines: [String] = []
    public private(set) var liveDetectedBrand: String?
    public private(set) var liveDetectedApapMg: Double = 0
    public private(set) var liveDetectedIbuprofenMg: Double = 0

    // 360-degree Cylindrical Coverage Ring Sectors
    public private(set) var phiMaskedCaptured: Bool = false
    public private(set) var drugStrengthCaptured: Bool = false
    public private(set) var sigWarningsCaptured: Bool = false

    public private(set) var currentFps: Double = 0
    public private(set) var framesAnalyzed: Int = 0
    public private(set) var lastCapturedImage: UIImage?

    // Simulator Live AR Fixture cycling state
    public var simulatorActiveFixture: BundledFixture?
    public private(set) var simulatorPreviewImage: UIImage?

    private let visionQueue = DispatchQueue(label: "com.medledger.live-ar-vision", qos: .userInitiated)
    private let sessionQueue = DispatchQueue(label: "com.medledger.live-ar-session", qos: .userInitiated)
    private var videoDelegate: LiveVisionVideoDelegate?
    private var isConfigured: Bool = false
    private var simulatorTask: Task<Void, Never>?

    public var completedSectorsCount: Int {
        (phiMaskedCaptured ? 1 : 0) + (drugStrengthCaptured ? 1 : 0) + (sigWarningsCaptured ? 1 : 0)
    }

    public var readableCharacterCount: Int {
        PIIFirewall.readableCharacterCount(in: liveSanitizedLines.joined(separator: " "))
    }

    public var isLowLegibilityFrame: Bool {
        framesAnalyzed >= 2 && readableCharacterCount < 12
    }

    public init() {}

    public func start(defaultFixture: BundledFixture?) {
        simulatorActiveFixture = defaultFixture
        resetCoverageSectors()

        guard AVCaptureDevice.default(for: .video) != nil else {
            // Simulator or camera-less environment: enter Live AR Preview Mode with real Vision OCR.
            isSimulatorPreviewMode = true
            isRunning = true
            startSimulatorARLoop()
            return
        }

        let authStatus = AVCaptureDevice.authorizationStatus(for: .video)
        switch authStatus {
        case .authorized:
            configureAndRunHardwareSession()
        case .notDetermined:
            AVCaptureDevice.requestAccess(for: .video) { [weak self] granted in
                Task { @MainActor in
                    guard let self else { return }
                    if granted {
                        self.configureAndRunHardwareSession()
                    } else {
                        self.cameraPermissionDenied = true
                        self.isSimulatorPreviewMode = true
                        self.isRunning = true
                        self.startSimulatorARLoop()
                    }
                }
            }
        default:
            cameraPermissionDenied = true
            isSimulatorPreviewMode = true
            isRunning = true
            startSimulatorARLoop()
        }
    }

    public func stop() {
        simulatorTask?.cancel()
        simulatorTask = nil
        isRunning = false

        if !isSimulatorPreviewMode {
            let session = captureSession
            sessionQueue.async {
                if session.isRunning {
                    session.stopRunning()
                }
            }
        }
    }

    public func switchSimulatorFixture(_ fixture: BundledFixture) {
        simulatorActiveFixture = fixture
        resetCoverageSectors()
        if isSimulatorPreviewMode {
            simulatorTask?.cancel()
            startSimulatorARLoop()
        }
    }

    public func resetCoverageSectors() {
        phiMaskedCaptured = false
        drugStrengthCaptured = false
        sigWarningsCaptured = false
        liveRedactedRegions = []
        liveSanitizedLines = []
        liveDetectedBrand = nil
        liveDetectedApapMg = 0
        liveDetectedIbuprofenMg = 0
    }

    // MARK: - Hardware AVCaptureSession Pipeline

    private func configureAndRunHardwareSession() {
        isSimulatorPreviewMode = false
        let session = captureSession

        if !isConfigured {
            let delegate = LiveVisionVideoDelegate { [weak self] telemetry in
                Task { @MainActor in
                    self?.applyTelemetry(telemetry)
                }
            }
            videoDelegate = delegate
            let queue = visionQueue

            sessionQueue.async {
                session.beginConfiguration()
                session.sessionPreset = .hd1280x720

                if let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .back),
                   let input = try? AVCaptureDeviceInput(device: device),
                   session.canAddInput(input) {
                    session.addInput(input)
                }

                let videoOutput = AVCaptureVideoDataOutput()
                videoOutput.alwaysDiscardsLateVideoFrames = true
                videoOutput.videoSettings = [
                    kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA
                ]
                videoOutput.setSampleBufferDelegate(delegate, queue: queue)
                if session.canAddOutput(videoOutput) {
                    session.addOutput(videoOutput)
                }

                session.commitConfiguration()
                session.startRunning()
            }
            isConfigured = true
        } else {
            sessionQueue.async {
                if !session.isRunning {
                    session.startRunning()
                }
            }
        }

        isRunning = true
    }

    // MARK: - Simulator Live AR Preview Mode (Runs Real Apple Vision OCR on Bundled Bottle)

    private func startSimulatorARLoop() {
        simulatorTask?.cancel()
        guard let fixture = simulatorActiveFixture else { return }

        let image = LedgerViewModel.loadFixtureImage(for: fixture)
        simulatorPreviewImage = image
        lastCapturedImage = image

        simulatorTask = Task { [weak self] in
            guard let self else { return }
            let firewall = PIIFirewall()
            let redaction = await firewall.redactImage(
                image,
                fallbackOcrText: fixture.rawOcrFallback,
                fallbackRegions: fixture.piiRegions
            )
            let extracted = RxNormVerifier.shared.deterministicExtractItems(
                fromSanitizedText: redaction.sanitizedText,
                sourceType: fixture.sourceType,
                inferenceSource: .onDevice,
                redactedFields: redaction.redactedFieldTypes,
                ocrConfidence: redaction.averageConfidence,
                minConfidence: 0.75
            )
            let apap = extracted.reduce(0.0) { $0 + ($1.ingredientDailyTotals["acetaminophen"] ?? 0) }
            let ibu = extracted.reduce(0.0) { $0 + ($1.ingredientDailyTotals["ibuprofen"] ?? 0) }

            // Progressive 360-degree sector lock-in matching physical bottle rotation UX.
            let baseRegions = redaction.detectedRegions.isEmpty ? fixture.piiRegions : redaction.detectedRegions
            var tick = 0
            while !Task.isCancelled {
                tick += 1
                self.framesAnalyzed += 1
                self.currentFps = 7.2
                self.liveRedactedRegions = baseRegions
                self.liveSanitizedLines = redaction.sanitizedText.components(separatedBy: .newlines)
                self.phiMaskedCaptured = true
                if tick >= 2 {
                    self.drugStrengthCaptured = true
                    self.liveDetectedBrand = extracted.first?.brandName ?? fixture.title
                    self.liveDetectedApapMg = apap
                    self.liveDetectedIbuprofenMg = ibu
                }
                if tick >= 4 {
                    self.sigWarningsCaptured = true
                }
                try? await Task.sleep(for: .milliseconds(380))
            }
        }
    }

    private func applyTelemetry(_ telemetry: LiveARFrameTelemetry) {
        framesAnalyzed += 1
        currentFps = telemetry.processingFps
        liveRedactedRegions = telemetry.redactedRegions
        liveSanitizedLines = telemetry.sanitizedLines
        if let brand = telemetry.detectedBrand {
            liveDetectedBrand = brand
        }
        if telemetry.detectedApapMgPerDay > 0 {
            liveDetectedApapMg = telemetry.detectedApapMgPerDay
        }
        if telemetry.detectedIbuprofenMgPerDay > 0 {
            liveDetectedIbuprofenMg = telemetry.detectedIbuprofenMgPerDay
        }
        if telemetry.phiMaskedSector { phiMaskedCaptured = true }
        if telemetry.drugStrengthSector { drugStrengthCaptured = true }
        if telemetry.sigWarningsSector { sigWarningsCaptured = true }
        if let data = telemetry.frameImageData, let img = UIImage(data: data) {
            lastCapturedImage = img
        }
    }
}

// MARK: - SwiftUI AVCaptureVideoPreviewLayer Bridge

public struct CameraPreviewLayerView: UIViewRepresentable {
    public let session: AVCaptureSession

    public init(session: AVCaptureSession) {
        self.session = session
    }

    public func makeUIView(context: Context) -> PreviewContainerView {
        let view = PreviewContainerView()
        view.previewLayer.session = session
        view.previewLayer.videoGravity = .resizeAspectFill
        return view
    }

    public func updateUIView(_ uiView: PreviewContainerView, context: Context) {
        uiView.previewLayer.session = session
    }

    public final class PreviewContainerView: UIView {
        nonisolated override public class var layerClass: AnyClass { AVCaptureVideoPreviewLayer.self }
        var previewLayer: AVCaptureVideoPreviewLayer {
            layer as! AVCaptureVideoPreviewLayer
        }
    }
}
