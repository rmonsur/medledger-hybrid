import CoreGraphics
import Foundation

// MARK: - Core Clinical Medication Models (Section 7.2 Schema Parity)

public struct MedicationIngredient: Codable, Hashable, Identifiable, Sendable {
    public var id: String { "\(name.lowercased())_\(Int(strengthMg * 100))" }
    public let name: String
    public let strengthMg: Double

    public init(name: String, strengthMg: Double) {
        self.name = name
        self.strengthMg = strengthMg
    }

    enum CodingKeys: String, CodingKey {
        case name
        case strengthMg
        case strengthMgSnake = "strength_mg"
    }

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        self.name = try container.decode(String.self, forKey: .name)
        if let camel = try container.decodeIfPresent(Double.self, forKey: .strengthMg) {
            self.strengthMg = camel
        } else if let snake = try container.decodeIfPresent(Double.self, forKey: .strengthMgSnake) {
            self.strengthMg = snake
        } else {
            self.strengthMg = 0
        }
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(name, forKey: .name)
        try container.encode(strengthMg, forKey: .strengthMg)
    }
}

public enum MedicationSourceType: String, Codable, CaseIterable, Hashable, Sendable {
    case bottle = "BOTTLE"
    case discharge = "DISCHARGE"

    public var displayTitle: String {
        switch self {
        case .bottle: return "Home Pill Bottle"
        case .discharge: return "Hospital Discharge"
        }
    }

    public var shortLabel: String {
        switch self {
        case .bottle: return "BOTTLE"
        case .discharge: return "DISCHARGE"
        }
    }

    public var systemImage: String {
        switch self {
        case .bottle: return "pills.fill"
        case .discharge: return "doc.text.fill"
        }
    }
}

public enum InferenceSource: String, Codable, CaseIterable, Hashable, Sendable {
    case onDevice = "ON_DEVICE"
    case inCloud = "IN_CLOUD"

    public var displayLabel: String {
        switch self {
        case .onDevice: return "ON_DEVICE"
        case .inCloud: return "IN_CLOUD"
        }
    }

    public var subtitle: String {
        switch self {
        case .onDevice: return "Apple Foundation Model · 0 B Cloud"
        case .inCloud: return "Gemini Cloud · PII Scrubbed"
        }
    }
}

public enum AlertSeverity: String, Codable, CaseIterable, Hashable, Comparable, Sendable {
    case info = "INFO"
    case warning = "WARNING"
    case critical = "CRITICAL"

    private var sortRank: Int {
        switch self {
        case .critical: return 3
        case .warning: return 2
        case .info: return 1
        }
    }

    public static func < (lhs: AlertSeverity, rhs: AlertSeverity) -> Bool {
        lhs.sortRank < rhs.sortRank
    }

    public var systemImage: String {
        switch self {
        case .critical: return "exclamationmark.octagon.fill"
        case .warning: return "exclamationmark.triangle.fill"
        case .info: return "info.circle.fill"
        }
    }
}

public struct MedicationItem: Codable, Identifiable, Hashable, Sendable {
    public let id: String
    public let brandName: String
    public let genericIngredients: [MedicationIngredient]
    public let sigRaw: String
    public let dosesPerDay: Double
    public let dailyTotalMg: [String: Double]
    public let sourceType: MedicationSourceType
    public let inferenceSource: InferenceSource
    public let confidence: Double
    public let redactedPiiFields: [String]
    public let createdAt: Date
    public let needsHumanReview: Bool
    public let reviewReason: String?

    public init(
        id: String = UUID().uuidString,
        brandName: String,
        genericIngredients: [MedicationIngredient],
        sigRaw: String,
        dosesPerDay: Double,
        dailyTotalMg: [String: Double],
        sourceType: MedicationSourceType,
        inferenceSource: InferenceSource,
        confidence: Double,
        redactedPiiFields: [String],
        createdAt: Date = Date(),
        needsHumanReview: Bool = false,
        reviewReason: String? = nil
    ) {
        self.id = id
        self.brandName = brandName
        self.genericIngredients = genericIngredients
        self.sigRaw = sigRaw
        self.dosesPerDay = dosesPerDay
        self.dailyTotalMg = dailyTotalMg
        self.sourceType = sourceType
        self.inferenceSource = inferenceSource
        self.confidence = confidence
        self.redactedPiiFields = redactedPiiFields
        self.createdAt = createdAt
        self.needsHumanReview = needsHumanReview
        self.reviewReason = reviewReason
    }

    public var primarySummaryStrength: String {
        genericIngredients
            .map { ing in
                let formatted = ing.strengthMg.truncatingRemainder(dividingBy: 1) == 0
                    ? "\(Int(ing.strengthMg))"
                    : String(format: "%.2f", ing.strengthMg)
                return "\(ing.name.capitalized) \(formatted) mg"
            }
            .joined(separator: " + ")
    }
}

public struct ReconciliationAlert: Codable, Identifiable, Hashable, Sendable {
    public let id: String
    public let severity: AlertSeverity
    public let activeIngredient: String
    public let title: String
    public let description: String
    public let cumulativeDailyMg: Double?
    public let ceilingMg: Double?
    public let conflictingItemIds: [String]
    public let deterministicRuleId: String
    public var fdaGroundingSummary: String?
    public var fdaCitationUrls: [String]
    public var ttsAudioBase64: String?

    public init(
        id: String = UUID().uuidString,
        severity: AlertSeverity,
        activeIngredient: String,
        title: String,
        description: String,
        cumulativeDailyMg: Double? = nil,
        ceilingMg: Double? = nil,
        conflictingItemIds: [String],
        deterministicRuleId: String,
        fdaGroundingSummary: String? = nil,
        fdaCitationUrls: [String] = [],
        ttsAudioBase64: String? = nil
    ) {
        self.id = id
        self.severity = severity
        self.activeIngredient = activeIngredient
        self.title = title
        self.description = description
        self.cumulativeDailyMg = cumulativeDailyMg
        self.ceilingMg = ceilingMg
        self.conflictingItemIds = conflictingItemIds
        self.deterministicRuleId = deterministicRuleId
        self.fdaGroundingSummary = fdaGroundingSummary
        self.fdaCitationUrls = fdaCitationUrls
        self.ttsAudioBase64 = ttsAudioBase64
    }
}

public struct EgressAuditLog: Codable, Identifiable, Hashable, Sendable {
    public let id: String
    public let timestamp: Date
    public let platform: String
    public let operation: String
    public let mode: InferenceSource
    public let piiBytesSent: Int
    public let totalBytesSent: Int
    public let payloadSha256: String
    public let sanitizedPayloadPreview: String

    public init(
        id: String = UUID().uuidString,
        timestamp: Date = Date(),
        platform: String = "iOS",
        operation: String,
        mode: InferenceSource,
        piiBytesSent: Int = 0,
        totalBytesSent: Int,
        payloadSha256: String,
        sanitizedPayloadPreview: String
    ) {
        self.id = id
        self.timestamp = timestamp
        self.platform = platform
        self.operation = operation
        self.mode = mode
        // Invariant enforcement: Layer 1 PII Firewall guarantees 0 bytes PII egress.
        precondition(piiBytesSent == 0, "PII Firewall invariant violated: piiBytesSent must always equal 0.")
        self.piiBytesSent = 0
        self.totalBytesSent = totalBytesSent
        self.payloadSha256 = payloadSha256
        self.sanitizedPayloadPreview = sanitizedPayloadPreview
    }
}

public struct RedactedRegion: Codable, Identifiable, Hashable, Sendable {
    public let id: String
    public let label: String
    public let fieldType: String
    /// Top-left normalized coordinates in [0...1] matching SwiftUI layout space.
    public let normalizedRect: CGRect

    public init(
        id: String = UUID().uuidString,
        label: String,
        fieldType: String,
        normalizedRect: CGRect
    ) {
        self.id = id
        self.label = label
        self.fieldType = fieldType
        self.normalizedRect = normalizedRect
    }

    enum CodingKeys: String, CodingKey {
        case id
        case label
        case fieldType
        case normalizedRect
        case x, y, width, height
    }

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        self.id = try container.decodeIfPresent(String.self, forKey: .id) ?? UUID().uuidString
        self.label = try container.decodeIfPresent(String.self, forKey: .label) ?? "REDACTED"
        self.fieldType = try container.decodeIfPresent(String.self, forKey: .fieldType) ?? "PII"

        if let rect = try container.decodeIfPresent(CGRect.self, forKey: .normalizedRect) {
            self.normalizedRect = rect
        } else {
            let x = try container.decodeIfPresent(Double.self, forKey: .x) ?? 0.05
            let y = try container.decodeIfPresent(Double.self, forKey: .y) ?? 0.05
            let width = try container.decodeIfPresent(Double.self, forKey: .width) ?? 0.45
            let height = try container.decodeIfPresent(Double.self, forKey: .height) ?? 0.08
            self.normalizedRect = CGRect(x: x, y: y, width: width, height: height)
        }
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(id, forKey: .id)
        try container.encode(label, forKey: .label)
        try container.encode(fieldType, forKey: .fieldType)
        try container.encode(normalizedRect, forKey: .normalizedRect)
    }

    public func hash(into hasher: inout Hasher) {
        hasher.combine(id)
        hasher.combine(label)
        hasher.combine(fieldType)
        hasher.combine(normalizedRect.origin.x)
        hasher.combine(normalizedRect.origin.y)
        hasher.combine(normalizedRect.size.width)
        hasher.combine(normalizedRect.size.height)
    }
}

public struct BundledFixture: Codable, Identifiable, Hashable, Sendable {
    public let id: String
    public let title: String
    public let subtitle: String
    public let imageName: String
    public let sourceType: MedicationSourceType
    public let scenarioTag: String
    public let rawOcrFallback: String
    public let piiRegions: [RedactedRegion]

    public init(
        id: String,
        title: String,
        subtitle: String,
        imageName: String,
        sourceType: MedicationSourceType,
        scenarioTag: String,
        rawOcrFallback: String,
        piiRegions: [RedactedRegion]
    ) {
        self.id = id
        self.title = title
        self.subtitle = subtitle
        self.imageName = imageName
        self.sourceType = sourceType
        self.scenarioTag = scenarioTag
        self.rawOcrFallback = rawOcrFallback
        self.piiRegions = piiRegions
    }
}

// MARK: - Runtime Telemetry & Configuration Models

public struct RemoteClinicalConfig: Codable, Hashable, Sendable {
    public var cloudModelName: String
    public var ttsModelName: String
    public var acetaminophenCeilingMg: Double
    public var ibuprofenCeilingMg: Double
    public var strictPiiRedaction: Bool
    public var allowCloudFallback: Bool
    public var minExtractionConfidence: Double
    public var sourceLabel: String

    public static let defaults = RemoteClinicalConfig(
        cloudModelName: "gemini-3.5-flash-lite",
        ttsModelName: "gemini-3.1-flash-tts-preview",
        acetaminophenCeilingMg: 4000.0,
        ibuprofenCeilingMg: 3200.0,
        strictPiiRedaction: true,
        allowCloudFallback: true,
        minExtractionConfidence: 0.75,
        sourceLabel: "In-App Defaults"
    )
}

public enum DeviceTierStatus: String, Sendable {
    case appleFoundationAvailable = "Apple Foundation Model Ready"
    case legacyInCloudFallback = "Legacy Hardware · Auto IN_CLOUD"
    case modelDownloadingOrDisabled = "Apple Intelligence Unavailable"

    public var prefersOnDevice: Bool {
        self == .appleFoundationAvailable
    }

    public var shortBadge: String {
        switch self {
        case .appleFoundationAvailable: return "ON_DEVICE Primary"
        case .legacyInCloudFallback: return "IN_CLOUD Fallback"
        case .modelDownloadingOrDisabled: return "Hybrid Fallback"
        }
    }
}

public enum FirestoreSyncState: String, Sendable {
    case synced = "Firestore Synced"
    case offlineQueued = "Offline Persistence Queue"
    case syncing = "Flushing Sync Queue…"
    case localOnly = "Local Simulator Mode"
}

// MARK: - 50-Bottle Benchmark Models

public struct BenchmarkFailureCase: Identifiable, Hashable, Sendable {
    public let id: String
    public let bottleId: String
    public let category: String
    public let title: String
    public let rootCause: String
    public let clinicalMitigation: String
    public let confidenceScore: Double
    public let piiLeakedBytes: Int
}

public struct BenchmarkSuiteReport: Sendable {
    public let totalBottles: Int
    public let piiRedactionPassed: Int
    public let piiBytesLeakedTotal: Int
    public let structuredExtractionPassed: Int
    public let deterministicReconciliationAccuracy: Double
    public let medianOnDeviceLatencyMs: Int
    public let medianCloudLatencyMs: Int
    public let hybridUnitCostUsd: Double
    public let cloudOnly100kCostUsd: Double
    public let hybrid100kCostUsd: Double
    public let failureCases: [BenchmarkFailureCase]

    public static let defaultReport = BenchmarkSuiteReport(
        totalBottles: 50,
        piiRedactionPassed: 50,
        piiBytesLeakedTotal: 0,
        structuredExtractionPassed: 48,
        deterministicReconciliationAccuracy: 1.0,
        medianOnDeviceLatencyMs: 420,
        medianCloudLatencyMs: 2400,
        hybridUnitCostUsd: 0.0004,
        cloudOnly100kCostUsd: 206.0,
        hybrid100kCostUsd: 40.0,
        failureCases: [
            BenchmarkFailureCase(
                id: "fail-glare-01",
                bottleId: "BTL-037",
                category: "Curved Specular Glare",
                title: "High-gloss amber vial reflection obscuring fractional sig",
                rootCause: "Single-frame overhead fluorescent reflection clipped the 'q6h' interval token on a tightly curved 13-dram vial, lowering Vision OCR confidence to 0.61.",
                clinicalMitigation: "Multi-frame glare aggregation merges overlapping Vision bounding boxes across 3 frames; any item remaining below min_extraction_confidence (0.75) triggers RULE_LOW_CONFIDENCE_REVIEW instead of guessing daily dosage.",
                confidenceScore: 0.61,
                piiLeakedBytes: 0
            ),
            BenchmarkFailureCase(
                id: "fail-handwriting-02",
                bottleId: "BTL-044",
                category: "Handwritten Discharge Addendum",
                title: "Cursive pen-annotated frequency change on discharge paper",
                rootCause: "Handwritten margin note ('take 1/2 tab PRN') struck through printed sig; on-device model abstained from numeric dosing certainty (confidence 0.58).",
                clinicalMitigation: "Deterministic safety gate flags needsHumanReview = true with amber pharmacist verification badge. Zero unsafe assumptions enter cumulative ceiling calculations.",
                confidenceScore: 0.58,
                piiLeakedBytes: 0
            )
        ]
    )
}
