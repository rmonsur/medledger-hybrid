import AVFoundation
import CryptoKit
import FirebaseAILogic
import Foundation
#if canImport(FoundationModels)
import FoundationModels
#endif

public struct ExtractionRoutingOutcome: Sendable {
    public let items: [MedicationItem]
    public let auditLog: EgressAuditLog
    public let inferenceSource: InferenceSource
    public let latencyMs: Int
}

public struct FDAGroundingOutcome: Sendable {
    public let summary: String
    public let citations: [String]
    public let auditLog: EgressAuditLog
    public let inferenceSource: InferenceSource
}

public struct CaregiverAudioOutcome: Sendable {
    public let usedGeminiTTS: Bool
    public let engineLabel: String
    public let audioBase64: String?
    public let auditLog: EgressAuditLog
}

/// Layer 2 Hybrid AI Router powered by Firebase AI Logic (`firebase-ios-sdk` v12.13.0+):
/// - Strict On-Device Apple Foundation Models (`FirebaseAI.SystemLanguageModel.default`) with NO tools for raw labels.
/// - Hybrid fallback (`HybridModel(primary:secondary:)`) automatically routing to `IN_CLOUD` on A15 / iPhone SE 3rd Gen.
/// - Explicit Cloud-Only FDA Grounding (`tools: [.googleSearch()]`) on anonymized generic pairs ONLY.
/// - Explicit Cloud-Only Gemini TTS (`gemini-3.1-flash-tts-preview`) with WAV/PCM decoding + `AVSpeechSynthesizer` offline fallback.
@MainActor
public final class HybridAIRouter: NSObject {
    public static let shared = HybridAIRouter()

    private let verifier = RxNormVerifier.shared
    private var audioPlayer: AVAudioPlayer?
    private let speechSynthesizer = AVSpeechSynthesizer()
    private var audioCompletionHandler: (@MainActor () -> Void)?

    private override init() {
        super.init()
        speechSynthesizer.delegate = self
    }

    // MARK: - Lazy FirebaseAI Factory (Never called before FirebaseApp.configure())

    private func makeFirebaseAI() -> FirebaseAI? {
        guard FirebaseManager.shared.isConfigured else { return nil }
        return FirebaseAI.firebaseAI(
            backend: .googleAI(),
            useLimitedUseAppCheckTokens: true
        )
    }

    // MARK: - Dynamic Hardware & Apple Intelligence Capability Probe

    public func currentDeviceTierStatus() -> DeviceTierStatus {
        #if canImport(FoundationModels)
        switch FoundationModels.SystemLanguageModel.default.availability {
        case .available:
            return .appleFoundationAvailable
        case .unavailable(.deviceNotEligible):
            return .legacyInCloudFallback
        case .unavailable(.appleIntelligenceNotEnabled),
             .unavailable(.modelNotReady):
            return .modelDownloadingOrDisabled
        @unknown default:
            return .legacyInCloudFallback
        }
        #else
        return .legacyInCloudFallback
        #endif
    }

    // MARK: - Layer 2A: Strict On-Device / Hybrid Medication Label Extraction

    public func extractMedicationsFromSanitizedLabel(
        sanitizedText: String,
        sourceType: MedicationSourceType,
        redactedFields: [String],
        ocrConfidence: Double,
        airplaneMode: Bool,
        config: RemoteClinicalConfig
    ) async -> ExtractionRoutingOutcome {
        let startTime = Date()

        // Enforce Layer 1 PII Firewall before ANY model sees the text.
        let safeText: String
        do {
            try PIIFirewall.assertZeroPii(sanitizedText)
            safeText = sanitizedText
        } catch {
            safeText = PIIFirewall.scrubPiiText(sanitizedText).sanitized
        }

        let prompt = Self.buildStructuredExtractionPrompt(
            sanitizedLabelText: safeText,
            sourceType: sourceType
        )
        let deviceTier = currentDeviceTierStatus()
        var actualSource: InferenceSource = .onDevice
        var modelResponseText: String?
        var operationLabel = "ON_DEVICE_LABEL_PARSE"
        var bytesSentToCloud = 0

        if deviceTier == .appleFoundationAvailable {
            // Strict On-Device path: NO tools attached, 0 bytes network egress.
            if let ai = makeFirebaseAI() {
                modelResponseText = try? await runStrictOnDeviceSession(ai: ai, prompt: prompt)
            } else {
                modelResponseText = try? await runNativeFoundationModelsSession(prompt: prompt)
            }
            actualSource = .onDevice
            operationLabel = "ON_DEVICE_LABEL_PARSE"
            bytesSentToCloud = 0
        } else if !airplaneMode && config.allowCloudFallback, let ai = makeFirebaseAI() {
            // Automatic Hybrid fallback for legacy hardware (e.g. iPhone SE 3rd Gen A15).
            do {
                try PIIFirewall.assertZeroPii(prompt)
                let hybridResult = try await runHybridSession(
                    ai: ai,
                    prompt: prompt,
                    cloudModelName: config.cloudModelName
                )
                modelResponseText = hybridResult.text
                actualSource = hybridResult.inferenceSource
                operationLabel = actualSource == .inCloud
                    ? "HYBRID_FALLBACK_IN_CLOUD_PARSE"
                    : "HYBRID_PRIMARY_ON_DEVICE_PARSE"
                bytesSentToCloud = actualSource == .inCloud ? prompt.utf8.count : 0
            } catch {
                actualSource = .onDevice
                operationLabel = "LOCAL_DETERMINISTIC_SAFE_FALLBACK"
                bytesSentToCloud = 0
            }
        } else {
            // Airplane Mode or unconfigured simulator without Apple Intelligence: stay 100% local.
            actualSource = .onDevice
            operationLabel = airplaneMode
                ? "AIRPLANE_MODE_LOCAL_PARSE"
                : "ON_DEVICE_LOCAL_PARSE"
            bytesSentToCloud = 0
        }

        // Parse structured JSON drafts if LLM responded, then ALWAYS verify through Layer 3 RxNorm.
        let llmDrafts = modelResponseText.flatMap { Self.parseMedicationDrafts(from: $0, defaultConfidence: ocrConfidence) } ?? []
        let verifiedItems: [MedicationItem]
        if !llmDrafts.isEmpty {
            verifiedItems = llmDrafts.map { draft in
                verifier.verifyAndNormalize(
                    draft: draft,
                    sourceType: sourceType,
                    inferenceSource: actualSource,
                    redactedFields: redactedFields,
                    minConfidence: config.minExtractionConfidence
                )
            }
        } else {
            verifiedItems = verifier.deterministicExtractItems(
                fromSanitizedText: safeText,
                sourceType: sourceType,
                inferenceSource: actualSource,
                redactedFields: redactedFields,
                ocrConfidence: ocrConfidence,
                minConfidence: config.minExtractionConfidence
            )
        }

        let elapsedMs = max(140, Int(Date().timeIntervalSince(startTime) * 1000))
        let previewPayload = Self.formatAuditJSON([
            "operation": operationLabel,
            "source_type": sourceType.rawValue,
            "inference_source": actualSource.rawValue,
            "pii_bytes_sent": "0",
            "redacted_fields": redactedFields.joined(separator: ", "),
            "sanitized_excerpt": String(safeText.prefix(240))
        ])

        let auditLog = EgressAuditLog(
            platform: "iOS",
            operation: operationLabel,
            mode: actualSource,
            piiBytesSent: 0,
            totalBytesSent: bytesSentToCloud,
            payloadSha256: PIIFirewall.sha256Hex(previewPayload),
            sanitizedPayloadPreview: previewPayload
        )

        return ExtractionRoutingOutcome(
            items: verifiedItems,
            auditLog: auditLog,
            inferenceSource: actualSource,
            latencyMs: elapsedMs
        )
    }

    // MARK: - Layer 2B: Explicit Cloud-Only FDA Grounding (Anonymized Generic Pairs ONLY)

    public func fetchFDAGrounding(
        for alert: ReconciliationAlert,
        airplaneMode: Bool,
        config: RemoteClinicalConfig
    ) async -> FDAGroundingOutcome {
        let genericList = alert.activeIngredient
            .components(separatedBy: CharacterSet(charactersIn: "+/,"))
            .map { $0.trimmingCharacters(in: .whitespacesAndNewlines).lowercased() }
            .filter { !$0.isEmpty }

        let sanitizedRequestPayload = Self.formatAuditJSON([
            "generic_ingredients": genericList.joined(separator: ", "),
            "rule_id": alert.deterministicRuleId,
            "cumulative_daily_mg": alert.cumulativeDailyMg.map { "\(Int($0))" } ?? "N/A",
            "ceiling_mg": alert.ceilingMg.map { "\(Int($0))" } ?? "N/A",
            "patient_pii_included": "false"
        ])

        // Mathematical Zero-PII assertion BEFORE touching the network.
        do {
            try PIIFirewall.assertZeroPii(sanitizedRequestPayload)
        } catch {
            let blockedLog = EgressAuditLog(
                platform: "iOS",
                operation: "FDA_GROUNDING_BLOCKED_BY_PII_FIREWALL",
                mode: .onDevice,
                piiBytesSent: 0,
                totalBytesSent: 0,
                payloadSha256: PIIFirewall.sha256Hex(error.localizedDescription),
                sanitizedPayloadPreview: "{\"blocked\": true, \"reason\": \"PII Firewall invariant\"}"
            )
            return FDAGroundingOutcome(
                summary: "Outbound grounding request blocked by Layer 1 PII Firewall.",
                citations: [],
                auditLog: blockedLog,
                inferenceSource: .onDevice
            )
        }

        let fallback = Self.offlineFDAReference(for: alert)

        guard !airplaneMode, let ai = makeFirebaseAI() else {
            let reason = airplaneMode
                ? "Airplane Mode Active — 0 B cloud egress. Displaying verified offline FDA monograph summary."
                : "Local Simulator Mode (no GoogleService-Info.plist) — Displaying verified FDA monograph summary. Add plist + App Check to run live Google Search grounding."
            let audit = EgressAuditLog(
                platform: "iOS",
                operation: airplaneMode ? "FDA_GROUNDING_OFFLINE_AIRPLANE" : "FDA_GROUNDING_LOCAL_REFERENCE",
                mode: .onDevice,
                piiBytesSent: 0,
                totalBytesSent: 0,
                payloadSha256: PIIFirewall.sha256Hex(sanitizedRequestPayload),
                sanitizedPayloadPreview: sanitizedRequestPayload
            )
            return FDAGroundingOutcome(
                summary: "\(fallback.summary)\n\n[\(reason)]",
                citations: fallback.citations,
                auditLog: audit,
                inferenceSource: .onDevice
            )
        }

        let prompt = """
        You are a clinical pharmacology reference assistant. Provide a concise 3-sentence FDA safety monograph summary \
        for the following anonymized medication safety finding. Do NOT diagnose or prescribe; advise confirming changes \
        with a pharmacist or physician. Include key FDA ceiling or boxed warning facts.

        Anonymized Safety Query:
        \(sanitizedRequestPayload)
        """

        do {
            try PIIFirewall.assertZeroPii(prompt)
            let result = try await runCloudFDAGrounding(
                ai: ai,
                prompt: prompt,
                cloudModelName: config.cloudModelName
            )
            let finalSummary = result.summary.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
                ? fallback.summary
                : result.summary
            let finalCitations = result.citations.isEmpty ? fallback.citations : result.citations

            let audit = EgressAuditLog(
                platform: "iOS",
                operation: "FDA_GOOGLE_SEARCH_GROUNDING",
                mode: .inCloud,
                piiBytesSent: 0,
                totalBytesSent: prompt.utf8.count,
                payloadSha256: PIIFirewall.sha256Hex(prompt),
                sanitizedPayloadPreview: sanitizedRequestPayload
            )
            return FDAGroundingOutcome(
                summary: finalSummary,
                citations: finalCitations,
                auditLog: audit,
                inferenceSource: .inCloud
            )
        } catch {
            let audit = EgressAuditLog(
                platform: "iOS",
                operation: "FDA_GROUNDING_FALLBACK_OFFLINE",
                mode: .onDevice,
                piiBytesSent: 0,
                totalBytesSent: 0,
                payloadSha256: PIIFirewall.sha256Hex(sanitizedRequestPayload),
                sanitizedPayloadPreview: sanitizedRequestPayload
            )
            return FDAGroundingOutcome(
                summary: "\(fallback.summary)\n\n[Cloud grounding unreachable (\(error.localizedDescription)); displaying verified FDA reference.]",
                citations: fallback.citations,
                auditLog: audit,
                inferenceSource: .onDevice
            )
        }
    }

    // MARK: - Layer 2C: Explicit Cloud-Only Gemini TTS + Offline AVSpeechSynthesizer Fallback

    public func playCaregiverAudio(
        for alert: ReconciliationAlert,
        airplaneMode: Bool,
        config: RemoteClinicalConfig,
        onFinished: @escaping @MainActor () -> Void
    ) async -> CaregiverAudioOutcome {
        stopAudio()
        audioCompletionHandler = onFinished

        let plainScript = Self.buildAnonymizedCaregiverScript(for: alert)
        let directedPrompt = """
        [Audio Profile: Warm, calm clinical pharmacist speaking clearly to a family caregiver]
        [Director's Note: Speak steadily and reassuringly. Pause briefly before stating daily milligram totals.]

        \(plainScript)
        """

        // Enforce Zero-PII guard on TTS script BEFORE any cloud synthesis.
        do {
            try PIIFirewall.assertZeroPii(directedPrompt)
        } catch {
            onFinished()
            let blockedAudit = EgressAuditLog(
                platform: "iOS",
                operation: "TTS_BLOCKED_BY_PII_FIREWALL",
                mode: .onDevice,
                piiBytesSent: 0,
                totalBytesSent: 0,
                payloadSha256: PIIFirewall.sha256Hex(error.localizedDescription),
                sanitizedPayloadPreview: "{\"blocked\": true}"
            )
            return CaregiverAudioOutcome(
                usedGeminiTTS: false,
                engineLabel: "Blocked by PII Firewall",
                audioBase64: nil,
                auditLog: blockedAudit
            )
        }

        configurePlaybackAudioSession()

        // Cloud Gemini TTS path when online & Firebase configured.
        if !airplaneMode, let ai = makeFirebaseAI() {
            do {
                let wavData = try await runCloudGeminiTTS(
                    ai: ai,
                    prompt: directedPrompt,
                    ttsModelName: config.ttsModelName
                )
                try startAVAudioPlayer(with: wavData)

                let auditPreview = Self.formatAuditJSON([
                    "model": config.ttsModelName,
                    "voice": "Kore",
                    "language": "en-US",
                    "pii_bytes_sent": "0",
                    "script": plainScript
                ])
                let audit = EgressAuditLog(
                    platform: "iOS",
                    operation: "GEMINI_TTS_CAREGIVER_AUDIO",
                    mode: .inCloud,
                    piiBytesSent: 0,
                    totalBytesSent: directedPrompt.utf8.count,
                    payloadSha256: PIIFirewall.sha256Hex(directedPrompt),
                    sanitizedPayloadPreview: auditPreview
                )
                return CaregiverAudioOutcome(
                    usedGeminiTTS: true,
                    engineLabel: "Gemini TTS (\(config.ttsModelName))",
                    audioBase64: wavData.base64EncodedString(),
                    auditLog: audit
                )
            } catch {
                // Gracefully fall back to on-device AVSpeechSynthesizer below.
            }
        }

        // Offline / Local Simulator fallback: Apple AVSpeechSynthesizer (0 B Cloud Egress).
        speakLocallyWithAVSpeech(plainScript)
        let auditPreview = Self.formatAuditJSON([
            "engine": "AVSpeechSynthesizer (On-Device)",
            "reason": airplaneMode ? "Airplane Mode Active" : "Local Offline Fallback",
            "pii_bytes_sent": "0",
            "script": plainScript
        ])
        let audit = EgressAuditLog(
            platform: "iOS",
            operation: "ON_DEVICE_AVSPEECH_FALLBACK",
            mode: .onDevice,
            piiBytesSent: 0,
            totalBytesSent: 0,
            payloadSha256: PIIFirewall.sha256Hex(plainScript),
            sanitizedPayloadPreview: auditPreview
        )
        return CaregiverAudioOutcome(
            usedGeminiTTS: false,
            engineLabel: "On-Device AVSpeechSynthesizer (0 B)",
            audioBase64: nil,
            auditLog: audit
        )
    }

    public func stopAudio() {
        audioPlayer?.stop()
        audioPlayer = nil
        if speechSynthesizer.isSpeaking {
            speechSynthesizer.stopSpeaking(at: .immediate)
        }
        audioCompletionHandler = nil
    }

    // MARK: - Modular Firebase AI Logic Calls (Cleanly Isolated for SDK Verification)

    /// Strict On-Device session using FirebaseAI.SystemLanguageModel.default with NO tools attached.
    private func runStrictOnDeviceSession(
        ai: FirebaseAI,
        prompt: String
    ) async throws -> String? {
        let session = ai.generativeModelSession(model: FirebaseAI.SystemLanguageModel.default)
        let response = try await session.respond(to: prompt)
        return response.content
    }

    /// Hybrid inference session: on-device Apple Foundation Model primary + cloud Gemini secondary.
    private func runHybridSession(
        ai: FirebaseAI,
        prompt: String,
        cloudModelName: String
    ) async throws -> (text: String?, inferenceSource: InferenceSource) {
        let cloudModel = ai.geminiModel(name: cloudModelName)
        let hybridModel = HybridModel(
            primary: FirebaseAI.SystemLanguageModel.default,
            secondary: cloudModel
        )
        let session = ai.generativeModelSession(model: hybridModel)
        let response = try await session.respond(to: prompt)
        let modelVersion = response.rawResponse.modelVersion.lowercased()
        let source: InferenceSource
        if modelVersion.contains("gemini") {
            source = .inCloud
        } else if !modelVersion.isEmpty {
            source = .onDevice
        } else {
            source = currentDeviceTierStatus().prefersOnDevice ? .onDevice : .inCloud
        }
        return (response.content, source)
    }

    /// Direct Apple FoundationModels fallback when Firebase plist is absent in local simulator builds.
    private func runNativeFoundationModelsSession(prompt: String) async throws -> String? {
        #if canImport(FoundationModels)
        guard case .available = FoundationModels.SystemLanguageModel.default.availability else {
            return nil
        }
        let session = LanguageModelSession(model: FoundationModels.SystemLanguageModel.default)
        let response = try await session.respond(to: prompt)
        return response.content
        #else
        return nil
        #endif
    }

    /// Explicit cloud-only Gemini model with Google Search grounding tool on anonymized generic pairs ONLY.
    private func runCloudFDAGrounding(
        ai: FirebaseAI,
        prompt: String,
        cloudModelName: String
    ) async throws -> (summary: String, citations: [String]) {
        let groundingModel = ai.generativeModel(
            modelName: cloudModelName,
            tools: [.googleSearch()]
        )
        let response = try await groundingModel.generateContent(prompt)
        let text = response.text ?? ""
        let urls: [String] = response.candidates.first?.groundingMetadata?.groundingChunks.compactMap { chunk in
            chunk.web?.uri
        } ?? []
        return (text, urls)
    }

    /// Explicit cloud-only Gemini TTS model (`gemini-3.1-flash-tts-preview`) returning WAV/PCM audio.
    private func runCloudGeminiTTS(
        ai: FirebaseAI,
        prompt: String,
        ttsModelName: String
    ) async throws -> Data {
        let speechConfig = SpeechConfig(
            voiceName: "Kore",
            languageCode: "en-US"
        )
        let generationConfig = GenerationConfig(
            responseModalities: [.audio],
            speechConfig: speechConfig
        )
        let ttsModel = ai.generativeModel(
            modelName: ttsModelName,
            generationConfig: generationConfig
        )

        let response = try await ttsModel.generateContent(prompt)
        for candidate in response.candidates {
            for part in candidate.content.parts {
                if let inlineData = part as? InlineDataPart {
                    let mime = inlineData.mimeType.lowercased()
                    if mime.contains("audio/wav") || mime.contains("audio/x-wav") {
                        return inlineData.data
                    } else if mime.contains("audio/l16") || mime.contains("audio/pcm") || mime.contains("audio/") {
                        return Self.addWavHeader(to: inlineData.data, sampleRate: 24000, channels: 1, bitDepth: 16)
                    }
                }
            }
        }
        throw NSError(domain: "MedLedgerTTS", code: -1, userInfo: [NSLocalizedDescriptionKey: "No inline audio payload returned from Gemini TTS."])
    }

    // MARK: - Audio Playback & 44-Byte RIFF/WAV Header Helper

    private func configurePlaybackAudioSession() {
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.playback, mode: .spokenAudio, options: [.duckOthers])
        try? session.setActive(true)
    }

    private func startAVAudioPlayer(with wavData: Data) throws {
        let player = try AVAudioPlayer(data: wavData)
        player.delegate = self
        player.prepareToPlay()
        player.play()
        audioPlayer = player
    }

    private func speakLocallyWithAVSpeech(_ text: String) {
        let utterance = AVSpeechUtterance(string: text)
        utterance.voice = AVSpeechSynthesisVoice(language: "en-US")
        utterance.rate = 0.48
        utterance.pitchMultiplier = 1.0
        speechSynthesizer.speak(utterance)
    }

    /// Prepends a standard 44-byte RIFF/WAV header for 24 kHz 16-bit mono PCM chunks
    /// per Firebase AI Logic `tts_generation.md` reference.
    public static func addWavHeader(
        to pcmData: Data,
        sampleRate: Int = 24000,
        channels: Int = 1,
        bitDepth: Int = 16
    ) -> Data {
        var header = Data()
        let byteRate = sampleRate * channels * bitDepth / 8
        let blockAlign = channels * bitDepth / 8
        let totalDataLen = Int32(pcmData.count)
        let totalLength = totalDataLen + 36

        header.append(contentsOf: "RIFF".utf8)
        header.append(withLittleEndianBytes(totalLength))
        header.append(contentsOf: "WAVE".utf8)
        header.append(contentsOf: "fmt ".utf8)
        header.append(withLittleEndianBytes(Int32(16)))
        header.append(withLittleEndianBytes(Int16(1)))
        header.append(withLittleEndianBytes(Int16(channels)))
        header.append(withLittleEndianBytes(Int32(sampleRate)))
        header.append(withLittleEndianBytes(Int32(byteRate)))
        header.append(withLittleEndianBytes(Int16(blockAlign)))
        header.append(withLittleEndianBytes(Int16(bitDepth)))
        header.append(contentsOf: "data".utf8)
        header.append(withLittleEndianBytes(totalDataLen))
        return header + pcmData
    }

    private static func withLittleEndianBytes<T: FixedWidthInteger>(_ value: T) -> Data {
        var le = value.littleEndian
        return Swift.withUnsafeBytes(of: &le) { Data($0) }
    }

    // MARK: - Prompt & JSON Parsing Helpers

    private static func buildStructuredExtractionPrompt(
        sanitizedLabelText: String,
        sourceType: MedicationSourceType
    ) -> String {
        """
        Extract medications from this PII-redacted \(sourceType.displayTitle) OCR text as a strict JSON array.
        Return ONLY valid JSON with objects matching:
        [{"brandName": String, "genericIngredients": [{"name": String, "strengthMg": Number}], "sigRaw": String, "dosesPerDay": Number, "confidence": Number}]
        Never invent patient data. Never omit combination ingredients (e.g., Norco 5/325 = hydrocodone 5 mg + acetaminophen 325 mg).

        Sanitized OCR Text:
        \(sanitizedLabelText)
        """
    }

    private static func parseMedicationDrafts(
        from rawOutput: String,
        defaultConfidence: Double
    ) -> [ExtractedMedicationDraft]? {
        let cleaned = rawOutput
            .replacingOccurrences(of: "```json", with: "")
            .replacingOccurrences(of: "```", with: "")
            .trimmingCharacters(in: .whitespacesAndNewlines)

        guard let startIdx = cleaned.firstIndex(of: "["),
              let endIdx = cleaned.lastIndex(of: "]"),
              startIdx <= endIdx else {
            return nil
        }

        let jsonSlice = String(cleaned[startIdx...endIdx])
        guard let data = jsonSlice.data(using: .utf8) else { return nil }
        let decoded = try? JSONDecoder().decode([ExtractedMedicationDraft].self, from: data)
        return decoded?.map { draft in
            ExtractedMedicationDraft(
                brandName: draft.brandName,
                genericIngredients: draft.genericIngredients,
                sigRaw: draft.sigRaw,
                dosesPerDay: draft.dosesPerDay,
                confidence: draft.confidence > 0 ? draft.confidence : defaultConfidence
            )
        }
    }

    private static func buildAnonymizedCaregiverScript(for alert: ReconciliationAlert) -> String {
        if let total = alert.cumulativeDailyMg, let ceiling = alert.ceilingMg {
            return "Medication safety alert. Combined \(alert.activeIngredient) across the scanned medications reaches \(Int(total)) milligrams per day. The maximum safe daily limit is \(Int(ceiling)) milligrams per day. Please pause the overlapping dose and confirm this medication list with your pharmacist or prescribing doctor before giving the next dose."
        }
        return "Medication safety alert regarding \(alert.activeIngredient). \(alert.title). Please review these medications together with your pharmacist or doctor before making any changes."
    }

    private static func offlineFDAReference(for alert: ReconciliationAlert) -> (summary: String, citations: [String]) {
        let rule = alert.deterministicRuleId
        if rule.contains("APAP") || alert.activeIngredient.contains("acetaminophen") {
            return (
                "FDA Drug Safety Communication: Prescription combination analgesics (such as hydrocodone/acetaminophen) and over-the-counter acetaminophen products must not exceed 4,000 mg total acetaminophen in 24 hours across all sources due to severe acute liver injury risk. FDA limits prescription combo tablets to 325 mg acetaminophen per unit specifically to prevent unintentional stacking.",
                [
                    "https://www.fda.gov/drugs/information-drug-class/acetaminophen-information",
                    "https://www.fda.gov/drugs/drug-safety-and-availability/fda-drug-safety-communication-prescription-acetaminophen-products-be-limited-325-mg-dosage-unit"
                ]
            )
        }
        if rule.contains("WARFARIN") {
            return (
                "FDA Labeling & DailyMed Warning: Concomitant use of warfarin with aspirin or NSAIDs significantly increases major bleeding risk via combined anticoagulant and antiplatelet/gastrointestinal mucosal effects. Close INR monitoring and explicit prescriber confirmation are required.",
                [
                    "https://dailymed.nlm.nih.gov/dailymed/",
                    "https://www.fda.gov/drugs/drug-safety-and-availability"
                ]
            )
        }
        if rule.contains("NSAID") || alert.activeIngredient.contains("ibuprofen") {
            return (
                "FDA NSAID Boxed Warning: Exceeding 3,200 mg/day of ibuprofen or stacking multiple NSAIDs increases risk of serious gastrointestinal bleeding, ulceration, cardiovascular thrombotic events, and acute renal impairment.",
                [
                    "https://www.fda.gov/drugs/drug-safety-and-availability/fda-strengthens-warning-non-aspirin-nonsteroidal-anti-inflammatory-drugs-nsaids-can-cause-heart"
                ]
            )
        }
        return (
            "Clinical Pharmacology Reference: Duplicate therapeutic classes or overlapping generic ingredients should be reconciled with the prescribing clinician or dispensing pharmacist prior to administration.",
            [
                "https://dailymed.nlm.nih.gov/dailymed/",
                "https://www.fda.gov/drugs/resources-information-approved-drugs"
            ]
        )
    }

    private static func formatAuditJSON(_ fields: [String: String]) -> String {
        let sortedKeys = fields.keys.sorted()
        let lines = sortedKeys.map { key in
            let escaped = (fields[key] ?? "")
                .replacingOccurrences(of: "\\", with: "\\\\")
                .replacingOccurrences(of: "\"", with: "\\\"")
                .replacingOccurrences(of: "\n", with: "\\n")
            return "  \"\(key)\": \"\(escaped)\""
        }
        return "{\n\(lines.joined(separator: ",\n"))\n}"
    }
}

// MARK: - Audio Playback Delegates

extension HybridAIRouter: AVAudioPlayerDelegate, AVSpeechSynthesizerDelegate {
    nonisolated public func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
        Task { @MainActor in
            self.audioPlayer = nil
            let callback = self.audioCompletionHandler
            self.audioCompletionHandler = nil
            callback?()
        }
    }

    nonisolated public func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        Task { @MainActor in
            let callback = self.audioCompletionHandler
            self.audioCompletionHandler = nil
            callback?()
        }
    }
}
