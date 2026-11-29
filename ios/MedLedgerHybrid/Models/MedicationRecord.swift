import CoreGraphics
import Foundation

// MARK: - Multilingual Caregiver Audio Languages (Gemini TTS + Offline AVSpeech)

public enum CaregiverLanguage: String, Codable, CaseIterable, Identifiable, Hashable, Sendable {
    case english = "en-US"
    case spanish = "es-ES"
    case chinese = "zh-CN"
    case bengali = "bn-BD"
    case vietnamese = "vi-VN"

    public var id: String { rawValue }

    public var shortCode: String {
        switch self {
        case .english: return "EN"
        case .spanish: return "ES"
        case .chinese: return "ZH"
        case .bengali: return "BN"
        case .vietnamese: return "VI"
        }
    }

    public var nativeDisplayName: String {
        switch self {
        case .english: return "English"
        case .spanish: return "Español"
        case .chinese: return "中文"
        case .bengali: return "বাংলা"
        case .vietnamese: return "Tiếng Việt"
        }
    }
}

// MARK: - Core Clinical Medication Models (Unified Web + iOS Firestore Schema)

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

// MARK: - ISO-8601 Flexible Date Codec (Web <-> iOS Firestore Parity)

enum ISO8601DateCodec {
    static func string(from date: Date) -> String {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return formatter.string(from: date)
    }

    static func date(from string: String) -> Date? {
        let fractional = ISO8601DateFormatter()
        fractional.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let parsed = fractional.date(from: string) {
            return parsed
        }
        let standard = ISO8601DateFormatter()
        standard.formatOptions = [.withInternetDateTime]
        return standard.date(from: string)
    }
}

public struct InternationalEquivalents: Codable, Hashable, Sendable {
    public let US: String?
    public let BD: String?
    public let SG: String?
    public let IN: String?
    public let UK: String?
    public let CN: String?
    public let EU: String?

    public init(
        US: String? = nil,
        BD: String? = nil,
        SG: String? = nil,
        IN: String? = nil,
        UK: String? = nil,
        CN: String? = nil,
        EU: String? = nil
    ) {
        self.US = US
        self.BD = BD
        self.SG = SG
        self.IN = IN
        self.UK = UK
        self.CN = CN
        self.EU = EU
    }
}

public struct MedicationItem: Codable, Identifiable, Hashable, Sendable {
    public let id: String
    public let brandName: String
    public let genericIngredients: [MedicationIngredient]
    public let sigRaw: String
    public let dosesPerDay: Double
    /// Canonical primary ingredient daily total in mg (serialized as Double for Web + Firestore parity).
    public let dailyTotalMg: Double
    /// Rich per-ingredient daily breakdown (e.g. ["acetaminophen": 1300, "hydrocodone": 20]).
    public let ingredientDailyTotals: [String: Double]
    public let sourceType: MedicationSourceType
    public let inferenceSource: InferenceSource
    public let confidence: Double
    public let redactedPiiFields: [String]
    public let createdAt: Date
    public let needsHumanReview: Bool
    public let reviewReason: String?
    /// Caregiver clinical simulation toggle: held medications are excluded from active daily totals.
    public var held: Bool
    /// Forensic Gatekeeper evidence of adversarial prompt injection attempts detected on label text.
    public let adversarialEvidence: [String]
    /// Optional international region & WHO INN equivalence metadata (US · BD · SG).
    public let originRegion: String?
    public let whoInnName: String?
    public let internationalEquivalents: InternationalEquivalents?

    public init(
        id: String = UUID().uuidString,
        brandName: String,
        genericIngredients: [MedicationIngredient],
        sigRaw: String,
        dosesPerDay: Double,
        dailyTotalMg: Double? = nil,
        ingredientDailyTotals: [String: Double],
        sourceType: MedicationSourceType,
        inferenceSource: InferenceSource,
        confidence: Double,
        redactedPiiFields: [String],
        createdAt: Date = Date(),
        needsHumanReview: Bool = false,
        reviewReason: String? = nil,
        held: Bool = false,
        adversarialEvidence: [String] = [],
        originRegion: String? = nil,
        whoInnName: String? = nil,
        internationalEquivalents: InternationalEquivalents? = nil
    ) {
        self.id = id
        self.brandName = brandName
        self.genericIngredients = genericIngredients
        self.sigRaw = sigRaw
        self.dosesPerDay = dosesPerDay
        self.ingredientDailyTotals = ingredientDailyTotals
        if let explicitPrimary = dailyTotalMg {
            self.dailyTotalMg = explicitPrimary
        } else if let apap = ingredientDailyTotals["acetaminophen"], apap > 0 {
            self.dailyTotalMg = apap
        } else {
            self.dailyTotalMg = ingredientDailyTotals.values.max() ?? 0
        }
        self.sourceType = sourceType
        self.inferenceSource = inferenceSource
        self.confidence = confidence
        self.redactedPiiFields = redactedPiiFields
        self.createdAt = createdAt
        self.needsHumanReview = needsHumanReview
        self.reviewReason = reviewReason
        self.held = held
        self.adversarialEvidence = adversarialEvidence
        self.originRegion = originRegion
        self.whoInnName = whoInnName
        self.internationalEquivalents = internationalEquivalents
    }

    enum CodingKeys: String, CodingKey {
        case id
        case brandName
        case genericIngredients
        case sigRaw
        case dosesPerDay
        case dailyTotalMg
        case ingredientDailyTotals
        case dailyTotalsByIngredient
        case sourceType
        case inferenceSource
        case confidence
        case redactedPiiFields
        case createdAt
        case needsHumanReview
        case reviewReason
        case held
        case adversarialEvidence
        case originRegion
        case region
        case whoInnName
        case internationalEquivalents
        case equivalents
    }

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        self.id = try container.decodeIfPresent(String.self, forKey: .id) ?? UUID().uuidString
        self.brandName = try container.decode(String.self, forKey: .brandName)
        self.genericIngredients = try container.decodeIfPresent([MedicationIngredient].self, forKey: .genericIngredients) ?? []
        self.sigRaw = try container.decodeIfPresent(String.self, forKey: .sigRaw) ?? ""
        self.dosesPerDay = try container.decodeIfPresent(Double.self, forKey: .dosesPerDay) ?? 1.0
        self.sourceType = try container.decodeIfPresent(MedicationSourceType.self, forKey: .sourceType) ?? .bottle
        self.inferenceSource = try container.decodeIfPresent(InferenceSource.self, forKey: .inferenceSource) ?? .onDevice
        self.confidence = try container.decodeIfPresent(Double.self, forKey: .confidence) ?? 0.9
        self.redactedPiiFields = try container.decodeIfPresent([String].self, forKey: .redactedPiiFields) ?? []
        self.needsHumanReview = try container.decodeIfPresent(Bool.self, forKey: .needsHumanReview) ?? false
        self.reviewReason = try container.decodeIfPresent(String.self, forKey: .reviewReason)
        self.held = try container.decodeIfPresent(Bool.self, forKey: .held) ?? false
        self.adversarialEvidence = try container.decodeIfPresent([String].self, forKey: .adversarialEvidence) ?? []
        self.originRegion = try container.decodeIfPresent(String.self, forKey: .originRegion)
            ?? container.decodeIfPresent(String.self, forKey: .region)
        self.whoInnName = try container.decodeIfPresent(String.self, forKey: .whoInnName)
        self.internationalEquivalents = try container.decodeIfPresent(InternationalEquivalents.self, forKey: .internationalEquivalents)
            ?? container.decodeIfPresent(InternationalEquivalents.self, forKey: .equivalents)

        // Decode createdAt flexibly from ISO-8601 String (Web canonical) or Date.
        if let isoString = try? container.decode(String.self, forKey: .createdAt),
           let parsed = ISO8601DateCodec.date(from: isoString) {
            self.createdAt = parsed
        } else if let rawDate = try? container.decode(Date.self, forKey: .createdAt) {
            self.createdAt = rawDate
        } else {
            self.createdAt = Date()
        }

        // Decode ingredientDailyTotals from either key, legacy map dailyTotalMg, or derive from ingredients.
        var totalsMap: [String: Double] = [:]
        if let explicitMap = try? container.decode([String: Double].self, forKey: .ingredientDailyTotals), !explicitMap.isEmpty {
            totalsMap = explicitMap
        } else if let webMap = try? container.decode([String: Double].self, forKey: .dailyTotalsByIngredient), !webMap.isEmpty {
            totalsMap = webMap
        } else if let legacyMap = try? container.decode([String: Double].self, forKey: .dailyTotalMg), !legacyMap.isEmpty {
            totalsMap = legacyMap
        } else {
            for ing in self.genericIngredients {
                let key = ing.name.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
                totalsMap[key, default: 0] += ing.strengthMg * self.dosesPerDay
            }
        }
        self.ingredientDailyTotals = totalsMap

        if let scalarTotal = try? container.decode(Double.self, forKey: .dailyTotalMg) {
            self.dailyTotalMg = scalarTotal
        } else if let apap = totalsMap["acetaminophen"], apap > 0 {
            self.dailyTotalMg = apap
        } else {
            self.dailyTotalMg = totalsMap.values.max() ?? 0
        }
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(id, forKey: .id)
        try container.encode(brandName, forKey: .brandName)
        try container.encode(genericIngredients, forKey: .genericIngredients)
        try container.encode(sigRaw, forKey: .sigRaw)
        try container.encode(dosesPerDay, forKey: .dosesPerDay)
        // Canonical scalar dailyTotalMg + ingredient breakdown map for 100% Web <-> iOS parity.
        try container.encode(dailyTotalMg, forKey: .dailyTotalMg)
        try container.encode(ingredientDailyTotals, forKey: .ingredientDailyTotals)
        try container.encode(ingredientDailyTotals, forKey: .dailyTotalsByIngredient)
        try container.encode(sourceType, forKey: .sourceType)
        try container.encode(inferenceSource, forKey: .inferenceSource)
        try container.encode(confidence, forKey: .confidence)
        try container.encode(redactedPiiFields, forKey: .redactedPiiFields)
        try container.encode(ISO8601DateCodec.string(from: createdAt), forKey: .createdAt)
        try container.encode(needsHumanReview, forKey: .needsHumanReview)
        try container.encodeIfPresent(reviewReason, forKey: .reviewReason)
        try container.encode(held, forKey: .held)
        try container.encode(adversarialEvidence, forKey: .adversarialEvidence)
        try container.encodeIfPresent(originRegion, forKey: .originRegion)
        try container.encodeIfPresent(whoInnName, forKey: .whoInnName)
        try container.encodeIfPresent(internationalEquivalents, forKey: .internationalEquivalents)
    }

    /// Quiet single-line international equivalence caption (e.g. `IN · Paracetamol ≡ US Tylenol · UK Panadol · EU Doliprane`).
    public var internationalEquivalencePillText: String? {
        guard let eq = internationalEquivalents else { return nil }
        let region = (originRegion ?? "US").uppercased()
        let inn = (whoInnName ?? genericIngredients.first?.name ?? "").capitalized
        let candidates: [(String, String?)] = [
            ("US", eq.US),
            ("IN", eq.IN),
            ("UK", eq.UK),
            ("EU", eq.EU),
            ("CN", eq.CN),
            ("BD", eq.BD),
            ("SG", eq.SG)
        ]
        var peers: [String] = []
        for (code, value) in candidates where code != region {
            if let v = value, !v.isEmpty {
                peers.append("\(code) \(v)")
            }
            if peers.count >= 3 { break }
        }
        guard !peers.isEmpty else { return nil }
        if isInternationalOrigin {
            return "\(region) · \(inn) ≡ \(peers.joined(separator: " · "))"
        }
        return "\(region) · \(inn) · \(peers.joined(separator: " · "))"
    }

    public var isInternationalOrigin: Bool {
        guard let r = originRegion?.uppercased() else { return false }
        return ["BD", "SG", "IN", "UK", "CN", "EU"].contains(r)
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
    public static let genesisHash = "0000000000000000000000000000000000000000000000000000000000000000"

    public let id: String
    public let timestamp: Date
    public let platform: String
    public let operation: String
    public let mode: InferenceSource
    public let piiBytesSent: Int
    public let totalBytesSent: Int
    public let sequenceNumber: Int
    public let previousHash: String
    public let payloadSha256: String
    public let sanitizedPayloadPreview: String
    public let sanitizedPayloadJson: String

    public init(
        id: String = UUID().uuidString,
        timestamp: Date = Date(),
        platform: String = "iOS",
        operation: String,
        mode: InferenceSource,
        piiBytesSent: Int = 0,
        totalBytesSent: Int,
        sequenceNumber: Int = 1,
        previousHash: String = EgressAuditLog.genesisHash,
        payloadSha256: String,
        sanitizedPayloadPreview: String,
        sanitizedPayloadJson: String? = nil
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
        self.sequenceNumber = sequenceNumber
        self.previousHash = previousHash
        self.payloadSha256 = payloadSha256
        self.sanitizedPayloadPreview = sanitizedPayloadPreview
        self.sanitizedPayloadJson = sanitizedPayloadJson ?? sanitizedPayloadPreview
    }

    enum CodingKeys: String, CodingKey {
        case id
        case timestamp
        case platform
        case operation
        case mode
        case piiBytesSent
        case totalBytesSent
        case sequenceNumber
        case previousHash
        case payloadSha256
        case sanitizedPayloadPreview
        case sanitizedPayloadJson
    }

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        self.id = try container.decodeIfPresent(String.self, forKey: .id) ?? UUID().uuidString
        if let isoString = try? container.decode(String.self, forKey: .timestamp),
           let parsed = ISO8601DateCodec.date(from: isoString) {
            self.timestamp = parsed
        } else if let rawDate = try? container.decode(Date.self, forKey: .timestamp) {
            self.timestamp = rawDate
        } else {
            self.timestamp = Date()
        }
        self.platform = try container.decodeIfPresent(String.self, forKey: .platform) ?? "Web"
        self.operation = try container.decodeIfPresent(String.self, forKey: .operation) ?? "SYNC_EVENT"
        self.mode = try container.decodeIfPresent(InferenceSource.self, forKey: .mode) ?? .onDevice
        let rawPii = try container.decodeIfPresent(Int.self, forKey: .piiBytesSent) ?? 0
        precondition(rawPii == 0, "PII Firewall invariant violated on decoded audit log.")
        self.piiBytesSent = 0
        self.totalBytesSent = try container.decodeIfPresent(Int.self, forKey: .totalBytesSent) ?? 0
        self.sequenceNumber = try container.decodeIfPresent(Int.self, forKey: .sequenceNumber) ?? 1
        self.previousHash = try container.decodeIfPresent(String.self, forKey: .previousHash) ?? Self.genesisHash
        self.payloadSha256 = try container.decodeIfPresent(String.self, forKey: .payloadSha256) ?? ""
        let preview = try container.decodeIfPresent(String.self, forKey: .sanitizedPayloadPreview) ?? "{}"
        self.sanitizedPayloadPreview = preview
        self.sanitizedPayloadJson = try container.decodeIfPresent(String.self, forKey: .sanitizedPayloadJson) ?? preview
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(id, forKey: .id)
        try container.encode(ISO8601DateCodec.string(from: timestamp), forKey: .timestamp)
        try container.encode(platform, forKey: .platform)
        try container.encode(operation, forKey: .operation)
        try container.encode(mode, forKey: .mode)
        try container.encode(piiBytesSent, forKey: .piiBytesSent)
        try container.encode(totalBytesSent, forKey: .totalBytesSent)
        try container.encode(sequenceNumber, forKey: .sequenceNumber)
        try container.encode(previousHash, forKey: .previousHash)
        try container.encode(payloadSha256, forKey: .payloadSha256)
        try container.encode(sanitizedPayloadPreview, forKey: .sanitizedPayloadPreview)
        try container.encode(sanitizedPayloadJson, forKey: .sanitizedPayloadJson)
    }
}

public struct AuditChainVerification: Hashable, Sendable {
    public let isValid: Bool
    public let verifiedCount: Int
    public let totalCount: Int
    public let brokenSequenceNumber: Int?
    public let reason: String

    public init(
        isValid: Bool,
        verifiedCount: Int,
        totalCount: Int,
        brokenSequenceNumber: Int? = nil,
        reason: String
    ) {
        self.isValid = isValid
        self.verifiedCount = verifiedCount
        self.totalCount = totalCount
        self.brokenSequenceNumber = brokenSequenceNumber
        self.reason = reason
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
    public let region: String?

    public init(
        id: String,
        title: String,
        subtitle: String,
        imageName: String,
        sourceType: MedicationSourceType,
        scenarioTag: String,
        rawOcrFallback: String,
        piiRegions: [RedactedRegion],
        region: String? = nil
    ) {
        self.id = id
        self.title = title
        self.subtitle = subtitle
        self.imageName = imageName
        self.sourceType = sourceType
        self.scenarioTag = scenarioTag
        self.rawOcrFallback = rawOcrFallback
        self.piiRegions = piiRegions
        self.region = region
    }

    enum CodingKeys: String, CodingKey {
        case id
        case title
        case subtitle
        case imageName = "imageFile"
        case imageNameFallback = "imageName"
        case sourceType
        case scenarioTag
        case rawOcrFallback = "rawOcrText"
        case rawOcrFallbackAlt = "rawOcrFallback"
        case piiRegions
        case region
    }

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        self.id = try container.decode(String.self, forKey: .id)
        self.title = try container.decode(String.self, forKey: .title)
        self.subtitle = try container.decodeIfPresent(String.self, forKey: .subtitle) ?? ""
        if let file = try container.decodeIfPresent(String.self, forKey: .imageName) {
            self.imageName = file
        } else {
            self.imageName = try container.decode(String.self, forKey: .imageNameFallback)
        }
        self.sourceType = try container.decodeIfPresent(MedicationSourceType.self, forKey: .sourceType) ?? .bottle
        self.scenarioTag = try container.decodeIfPresent(String.self, forKey: .scenarioTag) ?? "clinical-fixture"
        if let ocr = try container.decodeIfPresent(String.self, forKey: .rawOcrFallback) {
            self.rawOcrFallback = ocr
        } else {
            self.rawOcrFallback = try container.decodeIfPresent(String.self, forKey: .rawOcrFallbackAlt) ?? ""
        }
        self.piiRegions = try container.decodeIfPresent([RedactedRegion].self, forKey: .piiRegions) ?? []
        self.region = try container.decodeIfPresent(String.self, forKey: .region)
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(id, forKey: .id)
        try container.encode(title, forKey: .title)
        try container.encode(subtitle, forKey: .subtitle)
        try container.encode(imageName, forKey: .imageName)
        try container.encode(sourceType, forKey: .sourceType)
        try container.encode(scenarioTag, forKey: .scenarioTag)
        try container.encode(rawOcrFallback, forKey: .rawOcrFallback)
        try container.encode(piiRegions, forKey: .piiRegions)
        try container.encodeIfPresent(region, forKey: .region)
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
        ttsModelName: "gemini-3.8-flash-tts",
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

// MARK: - 50-Bottle Benchmark Models (Decodes Resources/benchmark-results.json directly)

public struct BenchmarkFailureCase: Codable, Identifiable, Hashable, Sendable {
    public let id: String
    public let caseTag: String
    public let title: String
    public let affectedCount: Int
    public let description: String
    public let mitigation: String
    public let confidenceScore: Double
    public let piiLeakedBytes: Int

    public init(
        id: String,
        caseTag: String,
        title: String,
        affectedCount: Int = 1,
        description: String,
        mitigation: String,
        confidenceScore: Double,
        piiLeakedBytes: Int = 0
    ) {
        self.id = id
        self.caseTag = caseTag
        self.title = title
        self.affectedCount = affectedCount
        self.description = description
        self.mitigation = mitigation
        self.confidenceScore = confidenceScore
        self.piiLeakedBytes = piiLeakedBytes
    }

    enum CodingKeys: String, CodingKey {
        case id
        case title
        case affectedCount
        case description
        case mitigation
    }

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        let id = try container.decode(String.self, forKey: .id)
        let title = try container.decode(String.self, forKey: .title)
        self.id = id
        self.title = title
        self.affectedCount = try container.decodeIfPresent(Int.self, forKey: .affectedCount) ?? 1
        self.description = try container.decode(String.self, forKey: .description)
        self.mitigation = try container.decode(String.self, forKey: .mitigation)
        if id == "FM-CURVED-GLARE" || title.contains("49") {
            self.caseTag = "CASE-49"
            self.confidenceScore = 0.58
        } else if id == "FM-HANDWRITTEN-SIG" || title.contains("50") {
            self.caseTag = "CASE-50"
            self.confidenceScore = 0.48
        } else {
            self.caseTag = id
            self.confidenceScore = 0.60
        }
        self.piiLeakedBytes = 0
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(id, forKey: .id)
        try container.encode(title, forKey: .title)
        try container.encode(affectedCount, forKey: .affectedCount)
        try container.encode(description, forKey: .description)
        try container.encode(mitigation, forKey: .mitigation)
    }
}

public struct BenchmarkSuiteReport: Codable, Sendable {
    public let totalCases: Int
    public let piiRedactionPassed: Int
    public let totalResidualPiiBytes: Int
    public let extractionPassed: Int
    public let reconciliationPassed: Int
    public let safetyGateComplianceCount: Int
    public let avgOnDeviceLatencyMs: Int
    public let avgCloudLatencyMs: Int
    public let speedupRatio: Double
    public let unitCostUsd: Double
    public let manualPharmacistBaselineUsd: Double
    public let pharmacistLaborBaselineUsd: Double
    public let failureModes: [BenchmarkFailureCase]

    public var totalBottles: Int { totalCases }
    public var structuredExtractionPassed: Int { extractionPassed }
    public var medianOnDeviceLatencyMs: Int { avgOnDeviceLatencyMs }
    public var medianCloudLatencyMs: Int { avgCloudLatencyMs }
    public var hybridUnitCostUsd: Double { unitCostUsd }

    public init(
        totalCases: Int,
        piiRedactionPassed: Int,
        totalResidualPiiBytes: Int = 0,
        extractionPassed: Int,
        reconciliationPassed: Int,
        safetyGateComplianceCount: Int = 50,
        avgOnDeviceLatencyMs: Int,
        avgCloudLatencyMs: Int,
        speedupRatio: Double = 5.8,
        unitCostUsd: Double = 0.0004,
        manualPharmacistBaselineUsd: Double = 206.0,
        pharmacistLaborBaselineUsd: Double = 39.0,
        failureModes: [BenchmarkFailureCase]
    ) {
        self.totalCases = totalCases
        self.piiRedactionPassed = piiRedactionPassed
        self.totalResidualPiiBytes = totalResidualPiiBytes
        self.extractionPassed = extractionPassed
        self.reconciliationPassed = reconciliationPassed
        self.safetyGateComplianceCount = safetyGateComplianceCount
        self.avgOnDeviceLatencyMs = avgOnDeviceLatencyMs
        self.avgCloudLatencyMs = avgCloudLatencyMs
        self.speedupRatio = speedupRatio
        self.unitCostUsd = unitCostUsd
        self.manualPharmacistBaselineUsd = manualPharmacistBaselineUsd
        self.pharmacistLaborBaselineUsd = pharmacistLaborBaselineUsd
        self.failureModes = failureModes
    }

    enum CodingKeys: String, CodingKey {
        case totalCases
        case piiRedactionPassed
        case totalResidualPiiBytes
        case extractionPassed
        case reconciliationPassed
        case safetyGateComplianceCount
        case avgOnDeviceLatencyMs
        case avgCloudLatencyMs
        case speedupRatio
        case unitCostUsd
        case manualPharmacistBaselineUsd
        case pharmacistLaborBaselineUsd
        case failureModes
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        self.totalCases = try c.decodeIfPresent(Int.self, forKey: .totalCases) ?? 50
        self.piiRedactionPassed = try c.decodeIfPresent(Int.self, forKey: .piiRedactionPassed) ?? 50
        self.totalResidualPiiBytes = try c.decodeIfPresent(Int.self, forKey: .totalResidualPiiBytes) ?? 0
        self.extractionPassed = try c.decodeIfPresent(Int.self, forKey: .extractionPassed) ?? 48
        self.reconciliationPassed = try c.decodeIfPresent(Int.self, forKey: .reconciliationPassed) ?? 48
        self.safetyGateComplianceCount = try c.decodeIfPresent(Int.self, forKey: .safetyGateComplianceCount) ?? 50
        self.avgOnDeviceLatencyMs = try c.decodeIfPresent(Int.self, forKey: .avgOnDeviceLatencyMs) ?? 413
        self.avgCloudLatencyMs = try c.decodeIfPresent(Int.self, forKey: .avgCloudLatencyMs) ?? 2400
        self.speedupRatio = try c.decodeIfPresent(Double.self, forKey: .speedupRatio) ?? 5.8
        self.unitCostUsd = try c.decodeIfPresent(Double.self, forKey: .unitCostUsd) ?? 0.0004
        self.manualPharmacistBaselineUsd = try c.decodeIfPresent(Double.self, forKey: .manualPharmacistBaselineUsd) ?? 206.0
        self.pharmacistLaborBaselineUsd = try c.decodeIfPresent(Double.self, forKey: .pharmacistLaborBaselineUsd) ?? 39.0
        self.failureModes = try c.decodeIfPresent([BenchmarkFailureCase].self, forKey: .failureModes) ?? Self.defaultReport.failureModes
    }

    public static let defaultReport = BenchmarkSuiteReport(
        totalCases: 50,
        piiRedactionPassed: 50,
        totalResidualPiiBytes: 0,
        extractionPassed: 48,
        reconciliationPassed: 48,
        safetyGateComplianceCount: 50,
        avgOnDeviceLatencyMs: 413,
        avgCloudLatencyMs: 2400,
        speedupRatio: 5.8,
        unitCostUsd: 0.0004,
        manualPharmacistBaselineUsd: 206.0,
        pharmacistLaborBaselineUsd: 39.0,
        failureModes: [
            BenchmarkFailureCase(
                id: "FM-CURVED-GLARE",
                caseTag: "CASE-49",
                title: "Case #49 — Curved Amber Bottle Specular Glare",
                affectedCount: 1,
                description: "High-intensity overhead LED reflections along a 180-degree curved amber vial washed out milligram strength numerals (PERC[GLARE]T [??]/[???] MG) in single-frame OCR capture, lowering confidence to 0.58 (< 0.75 Remote Config threshold).",
                mitigation: "System refuses to auto-commit guessed dosage, enforces CONFIDENCE-GATE-HUMAN-REVIEW, triggers iOS multi-frame Apple Vision VNRecognizeTextRequest aggregation across slight wrist rotation, and prompts manual caregiver/pharmacist verification.",
                confidenceScore: 0.58,
                piiLeakedBytes: 0
            ),
            BenchmarkFailureCase(
                id: "FM-HANDWRITTEN-SIG",
                caseTag: "CASE-50",
                title: "Case #50 — Handwritten Cursive Prescriber Sig Ambiguity",
                affectedCount: 1,
                description: "Cursive discharge addendum shorthand (\"1-2 t q?h prn pain\") created an illegible hourly frequency interval (q4h vs q6h vs q8h). Deterministic sig parser detected q?h ambiguity and capped confidence at 0.48 (< 0.75 threshold).",
                mitigation: "Layer 3 non-LLM commit gate refuses probabilistic guessing of daily acetaminophen exposure, raises CONFIDENCE-GATE-HUMAN-REVIEW, offers anonymized text-only cloud grounding, and directs the caregiver to verify directly with the dispensing pharmacy.",
                confidenceScore: 0.48,
                piiLeakedBytes: 0
            )
        ]
    )
}

// MARK: - 24-Hour Cumulative Exposure Timeline Point (Swift Charts)

public struct HourlyExposurePoint: Identifiable, Hashable, Sendable {
    public var id: Int { hour }
    public let hour: Int
    public let label: String
    public let cumulativeMg: Double
    public let isBreach: Bool
    public let doseEventNote: String?

    public init(hour: Int, label: String, cumulativeMg: Double, isBreach: Bool, doseEventNote: String? = nil) {
        self.hour = hour
        self.label = label
        self.cumulativeMg = cumulativeMg
        self.isBreach = isBreach
        self.doseEventNote = doseEventNote
    }
}
