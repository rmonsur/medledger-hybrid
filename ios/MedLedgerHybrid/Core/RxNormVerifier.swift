import Foundation

/// Canonical RxNorm synonym entry for Layer 3 Deterministic Verification.
public struct RxNormEntry: Codable, Hashable, Sendable {
    public let rxcui: String
    public let brandAliases: [String]
    public let canonicalIngredients: [MedicationIngredient]
    public let therapeuticClass: String
    public let defaultDailyCeilingMg: Double?

    public init(
        rxcui: String,
        brandAliases: [String],
        canonicalIngredients: [MedicationIngredient],
        therapeuticClass: String,
        defaultDailyCeilingMg: Double? = nil
    ) {
        self.rxcui = rxcui
        self.brandAliases = brandAliases
        self.canonicalIngredients = canonicalIngredients
        self.therapeuticClass = therapeuticClass
        self.defaultDailyCeilingMg = defaultDailyCeilingMg
    }
}

/// Raw draft extracted by Layer 2 (On-Device Apple Foundation Model or Hybrid Cloud Gemini)
/// prior to Layer 3 deterministic RxNorm normalization & dosage arithmetic.
public struct ExtractedMedicationDraft: Codable, Sendable {
    public let brandName: String
    public let genericIngredients: [MedicationIngredient]
    public let sigRaw: String
    public let dosesPerDay: Double?
    public let confidence: Double

    public init(
        brandName: String,
        genericIngredients: [MedicationIngredient] = [],
        sigRaw: String,
        dosesPerDay: Double? = nil,
        confidence: Double = 0.92
    ) {
        self.brandName = brandName
        self.genericIngredients = genericIngredients
        self.sigRaw = sigRaw
        self.dosesPerDay = dosesPerDay
        self.confidence = confidence
    }
}

/// Layer 3 Deterministic Non-LLM RxNorm Verifier & Clinical Safety Rule Engine.
/// LLMs NEVER perform final ceiling arithmetic or decide whether a toxicity threshold was breached.
public final class RxNormVerifier: Sendable {
    public static let shared = RxNormVerifier()

    public let entries: [RxNormEntry]

    public init(entries: [RxNormEntry]? = nil) {
        if let provided = entries, !provided.isEmpty {
            self.entries = provided
        } else {
            self.entries = Self.loadBundledOrFallbackTable()
        }
    }

    // MARK: - Resource Loader (Bundle.main first + Embedded Clinical Fallback)

    private struct RawBundleTableWrapper: Codable {
        let medications: [RawBundleEntry]?
        let entries: [RawBundleEntry]?
    }

    private struct RawBundleEntry: Codable {
        let rxcui: String?
        let brandName: String?
        let brand_name: String?
        let aliases: [String]?
        let brandAliases: [String]?
        let ingredients: [MedicationIngredient]?
        let genericIngredients: [MedicationIngredient]?
        let canonicalIngredients: [MedicationIngredient]?
        let therapeuticClass: String?
        let therapeutic_class: String?
        let maxDailyMg: Double?
        let defaultDailyCeilingMg: Double?
    }

    private static func loadBundledOrFallbackTable() -> [RxNormEntry] {
        let candidateURLs: [URL?] = [
            Bundle.main.url(forResource: "rxnorm-synonym-table", withExtension: "json", subdirectory: "Resources"),
            Bundle.main.url(forResource: "rxnorm-synonym-table", withExtension: "json")
        ]

        for url in candidateURLs.compactMap({ $0 }) {
            if let data = try? Data(contentsOf: url) {
                if let direct = try? JSONDecoder().decode([RxNormEntry].self, from: data), !direct.isEmpty {
                    return mergeWithEmbedded(direct)
                }
                if let wrapped = try? JSONDecoder().decode(RawBundleTableWrapper.self, from: data) {
                    let rawList = wrapped.medications ?? wrapped.entries ?? []
                    let mapped: [RxNormEntry] = rawList.compactMap { raw in
                        let ings = raw.canonicalIngredients ?? raw.genericIngredients ?? raw.ingredients ?? []
                        guard !ings.isEmpty else { return nil }
                        var aliases = raw.brandAliases ?? raw.aliases ?? []
                        if let b = raw.brandName ?? raw.brand_name, !aliases.contains(b) {
                            aliases.insert(b, at: 0)
                        }
                        guard !aliases.isEmpty else { return nil }
                        return RxNormEntry(
                            rxcui: raw.rxcui ?? "RX-BUNDLE",
                            brandAliases: aliases,
                            canonicalIngredients: ings,
                            therapeuticClass: raw.therapeuticClass ?? raw.therapeutic_class ?? "General",
                            defaultDailyCeilingMg: raw.defaultDailyCeilingMg ?? raw.maxDailyMg
                        )
                    }
                    if !mapped.isEmpty {
                        return mergeWithEmbedded(mapped)
                    }
                }
            }
        }

        return embeddedFallbackTable
    }

    private static func mergeWithEmbedded(_ loaded: [RxNormEntry]) -> [RxNormEntry] {
        var result = loaded
        let existingKeys = Set(loaded.flatMap { $0.brandAliases.map { $0.lowercased() } })
        for item in embeddedFallbackTable {
            let primaryAlias = item.brandAliases.first?.lowercased() ?? ""
            if !existingKeys.contains(primaryAlias) {
                result.append(item)
            }
        }
        return result
    }

    // MARK: - Canonical Synonym & Ingredient Resolution

    public func lookupEntry(for text: String) -> RxNormEntry? {
        let normalized = text.lowercased()
        // Prefer longest matching alias first (e.g. "norco 5/325" before "norco").
        var bestMatch: (entry: RxNormEntry, length: Int)?
        for entry in entries {
            for alias in entry.brandAliases {
                let key = alias.lowercased()
                if normalized.contains(key) {
                    if bestMatch == nil || key.count > bestMatch!.length {
                        bestMatch = (entry, key.count)
                    }
                }
            }
        }
        return bestMatch?.entry
    }

    public func therapeuticClass(forIngredient ingredientName: String) -> String {
        let lower = ingredientName.lowercased()
        for entry in entries {
            if entry.canonicalIngredients.contains(where: { $0.name.lowercased() == lower }) {
                return entry.therapeuticClass
            }
        }
        return "General"
    }

    // MARK: - Deterministic Sig Parser (Zero LLM Math)

    /// Parses clinical sig strings (`"Take 1 tab PO q6h"`, `"Take 2 caplets every 6 hours (max 8 caplets in 24 hours)"`,
    /// `"600 mg TID"`, `"81 mg QD"`) into deterministic total dosage units per 24 hours.
    public func parseUnitsPerDay(sig: String) -> Double {
        let lower = sig.lowercased()

        // 1. Respect explicit 24-hour maximum cap when specified (e.g., "max 8 caplets in 24 hours").
        if let explicitMax = firstCaptureDouble(
            in: lower,
            pattern: #"max(?:imum)?\s+(\d+(?:\.\d+)?)\s*(?:caplet|tablet|tab|cap|capsule|pill|dose)s?\s*(?:in\s*24\s*(?:h|hr|hrs|hours)|per\s*day|daily)"#
        ) {
            return explicitMax
        }

        // 2. Determine units per single dose (audit upper bound for ranges like "1-2 tablets" -> 2).
        var unitsPerDose: Double = 1.0
        if let rangeUpper = firstCaptureDouble(
            in: lower,
            pattern: #"\b\d+\s*(?:-|to)\s*(\d+(?:\.\d+)?)\s*(?:caplet|tablet|tab|cap|capsule|pill)s?\b"#
        ) {
            unitsPerDose = rangeUpper
        } else if let exactUnits = firstCaptureDouble(
            in: lower,
            pattern: #"\b(?:take|give|use)?\s*(\d+(?:\.\d+)?)\s*(?:caplet|tablet|tab|cap|capsule|pill)s?\b"#
        ) {
            unitsPerDose = exactUnits
        } else if lower.contains("two (2)") || lower.contains("take two") {
            unitsPerDose = 2.0
        } else if lower.contains("three (3)") || lower.contains("take three") {
            unitsPerDose = 3.0
        }

        // 3. Determine dosing frequency per 24 hours.
        var frequencyPerDay: Double = 1.0
        if matches(lower, pattern: #"\b(q4h|every\s+4\s*h|every\s+4\s+hours)\b"#) {
            frequencyPerDay = 6.0
        } else if matches(lower, pattern: #"\b(q4-6h|every\s+4\s*(?:-|to)\s*6\s*(?:h|hours))\b"#) {
            frequencyPerDay = 6.0
        } else if matches(lower, pattern: #"\b(q6h|every\s+6\s*h|every\s+6\s+hours|qid|four\s+times\s+daily|4x\s*/?\s*day)\b"#) {
            frequencyPerDay = 4.0
        } else if matches(lower, pattern: #"\b(q8h|every\s+8\s*h|every\s+8\s+hours|tid|three\s+times\s+daily|3x\s*/?\s*day)\b"#) {
            frequencyPerDay = 3.0
        } else if matches(lower, pattern: #"\b(q12h|every\s+12\s*h|every\s+12\s+hours|bid|twice\s+daily|2x\s*/?\s*day)\b"#) {
            frequencyPerDay = 2.0
        } else if matches(lower, pattern: #"\b(qd|q24h|qhs|once\s+daily|daily|at\s+bedtime|every\s+morning|every\s+evening)\b"#) {
            frequencyPerDay = 1.0
        }

        return max(1.0, unitsPerDose * frequencyPerDay)
    }

    // MARK: - Verification & Normalization of LLM Drafts

    public func verifyAndNormalize(
        draft: ExtractedMedicationDraft,
        sourceType: MedicationSourceType,
        inferenceSource: InferenceSource,
        redactedFields: [String],
        minConfidence: Double
    ) -> MedicationItem {
        let lookupText = "\(draft.brandName) \(draft.sigRaw)"
        let matchedEntry = lookupEntry(for: lookupText)

        // Canonicalize ingredients using RxNorm table first so brand names like "Norco 5/325"
        // ALWAYS expand to hydrocodone 5 mg + acetaminophen 325 mg deterministically.
        var canonicalIngredients: [MedicationIngredient]
        if let entry = matchedEntry {
            canonicalIngredients = resolveStrengthOverrides(
                baseIngredients: entry.canonicalIngredients,
                contextText: lookupText
            )
        } else if !draft.genericIngredients.isEmpty {
            canonicalIngredients = draft.genericIngredients.map {
                MedicationIngredient(name: normalizeIngredientName($0.name), strengthMg: $0.strengthMg)
            }
        } else {
            canonicalIngredients = [MedicationIngredient(name: draft.brandName.lowercased(), strengthMg: 0)]
        }

        // Deterministic unit-per-day calculation (never trusts hallucinated LLM arithmetic).
        let parsedUnitsPerDay = parseUnitsPerDay(sig: draft.sigRaw)
        let dosesPerDay = parsedUnitsPerDay > 0 ? parsedUnitsPerDay : (draft.dosesPerDay ?? 1.0)

        var dailyTotals: [String: Double] = [:]
        for ingredient in canonicalIngredients {
            let key = normalizeIngredientName(ingredient.name)
            dailyTotals[key, default: 0] += ingredient.strengthMg * dosesPerDay
        }

        let needsReview = draft.confidence < minConfidence
        let reviewReason: String? = needsReview
            ? "Confidence \(Int(draft.confidence * 100))% is below clinical threshold (\(Int(minConfidence * 100))%). Pharmacist review required before acting on dose."
            : nil

        return MedicationItem(
            brandName: draft.brandName,
            genericIngredients: canonicalIngredients,
            sigRaw: draft.sigRaw,
            dosesPerDay: dosesPerDay,
            dailyTotalMg: dailyTotals,
            sourceType: sourceType,
            inferenceSource: inferenceSource,
            confidence: draft.confidence,
            redactedPiiFields: redactedFields,
            needsHumanReview: needsReview,
            reviewReason: reviewReason
        )
    }

    /// Deterministic offline parser for sanitized OCR text (supports multi-medication hospital
    /// discharge sheets as well as individual pill bottles).
    public func deterministicExtractItems(
        fromSanitizedText text: String,
        sourceType: MedicationSourceType,
        inferenceSource: InferenceSource,
        redactedFields: [String],
        ocrConfidence: Double,
        minConfidence: Double
    ) -> [MedicationItem] {
        let lines = text
            .components(separatedBy: .newlines)
            .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
            .filter { !$0.isEmpty && !$0.hasPrefix("[REDACTED") }

        var drafts: [ExtractedMedicationDraft] = []
        var idx = 0

        while idx < lines.count {
            let line = lines[idx]
            if let entry = lookupEntry(for: line) {
                var sigParts: [String] = []
                if containsSigCue(line) {
                    sigParts.append(line)
                }
                // Look ahead up to 2 lines for sig instructions belonging to this medication.
                var lookahead = idx + 1
                while lookahead < min(lines.count, idx + 3) {
                    let nextLine = lines[lookahead]
                    if lookupEntry(for: nextLine) != nil && !containsSigCue(nextLine) {
                        break
                    }
                    if containsSigCue(nextLine) || nextLine.lowercased().contains("max") {
                        sigParts.append(nextLine)
                        lookahead += 1
                    } else if nextLine.lowercased().contains("active ingredient") || nextLine.lowercased().contains("contains") {
                        lookahead += 1
                    } else {
                        break
                    }
                }

                let sigRaw = sigParts.isEmpty
                    ? "Take 1 tablet by mouth daily"
                    : sigParts.joined(separator: " · ")

                let brandLabel = cleanBrandTitle(from: line, fallback: entry.brandAliases.first?.capitalized ?? line)
                let adjustedConfidence = line.lowercased().contains("handwritten") || line.lowercased().contains("unclear")
                    ? min(ocrConfidence, 0.62)
                    : ocrConfidence

                drafts.append(
                    ExtractedMedicationDraft(
                        brandName: brandLabel,
                        genericIngredients: resolveStrengthOverrides(
                            baseIngredients: entry.canonicalIngredients,
                            contextText: "\(line) \(sigRaw)"
                        ),
                        sigRaw: sigRaw,
                        confidence: adjustedConfidence
                    )
                )
                idx = max(idx + 1, lookahead)
            } else {
                idx += 1
            }
        }

        // Deduplicate by brand + sig within the same scanned image.
        var seen = Set<String>()
        let uniqueDrafts = drafts.filter { draft in
            let key = "\(draft.brandName.lowercased())|\(draft.sigRaw.lowercased())"
            return seen.insert(key).inserted
        }

        return uniqueDrafts.map { draft in
            verifyAndNormalize(
                draft: draft,
                sourceType: sourceType,
                inferenceSource: inferenceSource,
                redactedFields: redactedFields,
                minConfidence: minConfidence
            )
        }
    }

    // MARK: - Layer 3 Deterministic Reconciliation Rule Engine

    public func reconcile(
        items: [MedicationItem],
        config: RemoteClinicalConfig = .defaults
    ) -> [ReconciliationAlert] {
        guard !items.isEmpty else { return [] }

        var alerts: [ReconciliationAlert] = []
        var ingredientTotals: [String: Double] = [:]
        var ingredientItemIds: [String: [String]] = [:]
        var ingredientItemNames: [String: [String]] = [:]

        for item in items {
            for (rawIngredient, dailyMg) in item.dailyTotalMg {
                let ing = normalizeIngredientName(rawIngredient)
                ingredientTotals[ing, default: 0] += dailyMg
                ingredientItemIds[ing, default: []].append(item.id)
                ingredientItemNames[ing, default: []].append("\(item.brandName) (\(Int(dailyMg)) mg/day)")
            }
        }

        // RULE 1: Acetaminophen Hepatotoxicity Ceiling (> 4,000 mg/day CRITICAL, >= 3,000 mg WARNING)
        if let apapTotal = ingredientTotals["acetaminophen"] {
            let ceiling = config.acetaminophenCeilingMg
            let itemIds = Array(Set(ingredientItemIds["acetaminophen"] ?? []))
            let breakdown = (ingredientItemNames["acetaminophen"] ?? []).joined(separator: " + ")

            if apapTotal > ceiling {
                alerts.append(
                    ReconciliationAlert(
                        id: "alert-apap-ceiling",
                        severity: .critical,
                        activeIngredient: "acetaminophen",
                        title: "CRITICAL: Acetaminophen Toxicity Ceiling Exceeded",
                        description: "Cumulative daily acetaminophen is \(formatMg(apapTotal)) mg/day across \(breakdown), exceeding the FDA \(formatMg(ceiling)) mg/day adult hepatotoxicity ceiling by \(formatMg(apapTotal - ceiling)) mg/day. Contact prescribing clinician or pharmacist immediately before next dose.",
                        cumulativeDailyMg: apapTotal,
                        ceilingMg: ceiling,
                        conflictingItemIds: itemIds,
                        deterministicRuleId: "RULE_APAP_CEILING_4000MG"
                    )
                )
            } else if apapTotal >= ceiling * 0.75 {
                alerts.append(
                    ReconciliationAlert(
                        id: "alert-apap-caution",
                        severity: .warning,
                        activeIngredient: "acetaminophen",
                        title: "High Cumulative Acetaminophen Load",
                        description: "Combined acetaminophen reaches \(formatMg(apapTotal)) mg/day (\(breakdown)), approaching the \(formatMg(ceiling)) mg/day maximum (or exceeding the 3,000 mg/day geriatric/hepatic safety limit).",
                        cumulativeDailyMg: apapTotal,
                        ceilingMg: ceiling,
                        conflictingItemIds: itemIds,
                        deterministicRuleId: "RULE_APAP_HEPATIC_CAUTION_3000MG"
                    )
                )
            }
        }

        // RULE 2: Ibuprofen / NSAID Daily Ceiling (> 3,200 mg/day CRITICAL)
        if let ibuTotal = ingredientTotals["ibuprofen"] {
            let ceiling = config.ibuprofenCeilingMg
            let itemIds = Array(Set(ingredientItemIds["ibuprofen"] ?? []))
            let breakdown = (ingredientItemNames["ibuprofen"] ?? []).joined(separator: " + ")

            if ibuTotal > ceiling {
                alerts.append(
                    ReconciliationAlert(
                        id: "alert-ibuprofen-ceiling",
                        severity: .critical,
                        activeIngredient: "ibuprofen",
                        title: "CRITICAL: Ibuprofen Max Daily Ceiling Exceeded",
                        description: "Combined ibuprofen reaches \(formatMg(ibuTotal)) mg/day (\(breakdown)), exceeding the \(formatMg(ceiling)) mg/day maximum with elevated GI bleed and acute kidney injury risk.",
                        cumulativeDailyMg: ibuTotal,
                        ceilingMg: ceiling,
                        conflictingItemIds: itemIds,
                        deterministicRuleId: "RULE_NSAID_CEILING_3200MG"
                    )
                )
            }
        }

        // RULE 3: Duplicate Active Ingredient across Distinct Brand/Generic Bottles
        for (ingredient, ids) in ingredientItemIds {
            let uniqueIds = Array(Set(ids))
            guard uniqueIds.count >= 2 else { continue }
            let breakdown = (ingredientItemNames[ingredient] ?? []).joined(separator: " + ")
            let total = ingredientTotals[ingredient] ?? 0

            alerts.append(
                ReconciliationAlert(
                    id: "alert-dup-\(ingredient)",
                    severity: .warning,
                    activeIngredient: ingredient,
                    title: "Duplicate Active Ingredient: \(ingredient.capitalized)",
                    description: "Found \(uniqueIds.count) separate medications containing \(ingredient.capitalized): \(breakdown) (total \(formatMg(total)) mg/day). Verify whether one product should be discontinued.",
                    cumulativeDailyMg: total,
                    ceilingMg: ingredient == "acetaminophen" ? config.acetaminophenCeilingMg : (ingredient == "ibuprofen" ? config.ibuprofenCeilingMg : nil),
                    conflictingItemIds: uniqueIds,
                    deterministicRuleId: "RULE_DUP_INGREDIENT_\(ingredient.uppercased())"
                )
            )
        }

        // RULE 4: Therapeutic Class Duplication (NSAIDs, Statins, Benzodiazepines, Opioids)
        var classToIngredients: [String: Set<String>] = [:]
        var classToItemIds: [String: Set<String>] = [:]
        var classToNames: [String: [String]] = [:]

        for item in items {
            for ing in item.genericIngredients {
                let norm = normalizeIngredientName(ing.name)
                let tClass = therapeuticClass(forIngredient: norm)
                guard ["NSAID", "Statin", "Benzodiazepine", "Opioid"].contains(tClass) else { continue }
                classToIngredients[tClass, default: []].insert(norm)
                classToItemIds[tClass, default: []].insert(item.id)
                classToNames[tClass, default: []].append("\(item.brandName) (\(norm.capitalized))")
            }
        }

        for (tClass, ingredients) in classToIngredients where ingredients.count >= 2 {
            let ids = Array(classToItemIds[tClass] ?? [])
            let names = Array(Set(classToNames[tClass] ?? [])).sorted().joined(separator: " + ")
            alerts.append(
                ReconciliationAlert(
                    id: "alert-class-\(tClass.lowercased())",
                    severity: tClass == "NSAID" || tClass == "Opioid" ? .critical : .warning,
                    activeIngredient: ingredients.sorted().joined(separator: " + "),
                    title: "Duplicate Therapeutic Class: \(tClass)",
                    description: "Concurrent \(tClass) therapy detected across distinct agents (\(names)). Stacking multiple \(tClass) medications elevates adverse event risk without added clinical benefit.",
                    conflictingItemIds: ids,
                    deterministicRuleId: "RULE_DUP_CLASS_\(tClass.uppercased())"
                )
            )
        }

        // RULE 5: High-Severity Deterministic Drug-Drug Interactions (DDI)
        let presentIngredients = Set(ingredientTotals.keys)

        // 5a: Warfarin + Aspirin (Major Bleeding Risk)
        if presentIngredients.contains("warfarin") && presentIngredients.contains("aspirin") {
            let ids = Array(Set((ingredientItemIds["warfarin"] ?? []) + (ingredientItemIds["aspirin"] ?? [])))
            alerts.append(
                ReconciliationAlert(
                    id: "alert-ddi-warfarin-aspirin",
                    severity: .critical,
                    activeIngredient: "warfarin + aspirin",
                    title: "CRITICAL Interaction: Warfarin + Aspirin Bleeding Risk",
                    description: "Concurrent anticoagulation (Warfarin) with antiplatelet therapy (Aspirin) significantly increases major gastrointestinal and intracranial hemorrhage risk. Confirm explicit cardiology/discharge dual-therapy orders.",
                    conflictingItemIds: ids,
                    deterministicRuleId: "RULE_DDI_WARFARIN_ASPIRIN"
                )
            )
        }

        // 5b: Warfarin + NSAID (Ibuprofen / Naproxen / Meloxicam)
        let nsaidAgents = ["ibuprofen", "naproxen", "meloxicam", "celecoxib"]
        let matchedNsaids = nsaidAgents.filter { presentIngredients.contains($0) }
        if presentIngredients.contains("warfarin"), !matchedNsaids.isEmpty {
            let ids = Array(Set((ingredientItemIds["warfarin"] ?? []) + matchedNsaids.flatMap { ingredientItemIds[$0] ?? [] }))
            alerts.append(
                ReconciliationAlert(
                    id: "alert-ddi-warfarin-nsaid",
                    severity: .critical,
                    activeIngredient: "warfarin + \(matchedNsaids.joined(separator: "/"))",
                    title: "CRITICAL Interaction: Warfarin + NSAID GI Hemorrhage Risk",
                    description: "Combining Warfarin with NSAIDs (\(matchedNsaids.map(\.capitalized).joined(separator: ", "))) potentiates INR elevation and gastric mucosal injury.",
                    conflictingItemIds: ids,
                    deterministicRuleId: "RULE_DDI_WARFARIN_NSAID"
                )
            )
        }

        // 5c: Opioid + Benzodiazepine (FDA Boxed Warning)
        let opioids = ["hydrocodone", "oxycodone", "tramadol", "morphine"]
        let benzos = ["alprazolam", "lorazepam", "clonazepam", "diazepam"]
        let presentOpioids = opioids.filter { presentIngredients.contains($0) }
        let presentBenzos = benzos.filter { presentIngredients.contains($0) }
        if !presentOpioids.isEmpty && !presentBenzos.isEmpty {
            let ids = Array(Set(
                presentOpioids.flatMap { ingredientItemIds[$0] ?? [] } +
                presentBenzos.flatMap { ingredientItemIds[$0] ?? [] }
            ))
            alerts.append(
                ReconciliationAlert(
                    id: "alert-ddi-opioid-benzo",
                    severity: .critical,
                    activeIngredient: "\(presentOpioids.first!) + \(presentBenzos.first!)",
                    title: "FDA Boxed Warning: Opioid + Benzodiazepine",
                    description: "Concurrent CNS depressants (\(presentOpioids.first!.capitalized) + \(presentBenzos.first!.capitalized)) carry an FDA boxed warning for profound sedation and respiratory depression.",
                    conflictingItemIds: ids,
                    deterministicRuleId: "RULE_DDI_OPIOID_BENZO"
                )
            )
        }

        // RULE 6: Low-Confidence Optical / Handwritten Sig Safety Gate
        for item in items where item.needsHumanReview || item.confidence < config.minExtractionConfidence {
            alerts.append(
                ReconciliationAlert(
                    id: "alert-review-\(item.id)",
                    severity: .warning,
                    activeIngredient: item.genericIngredients.first?.name ?? item.brandName.lowercased(),
                    title: "Human Review Required: \(item.brandName)",
                    description: item.reviewReason ?? "Optical extraction confidence (\(Int(item.confidence * 100))%) is below \(Int(config.minExtractionConfidence * 100))%. Inspect bottle label manually or capture additional glare-free frames.",
                    conflictingItemIds: [item.id],
                    deterministicRuleId: "RULE_LOW_CONFIDENCE_REVIEW"
                )
            )
        }

        // Deterministic sort: CRITICAL > WARNING > INFO, then rule ID.
        return alerts.sorted { lhs, rhs in
            if lhs.severity != rhs.severity {
                return lhs.severity > rhs.severity
            }
            return lhs.deterministicRuleId < rhs.deterministicRuleId
        }
    }

    // MARK: - Helper Utilities

    public func normalizeIngredientName(_ name: String) -> String {
        let lower = name.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        switch lower {
        case "apap", "paracetamol", "acetaminophen (apap)", "n-acetyl-p-aminophenol":
            return "acetaminophen"
        case "hydrocodone bitartrate":
            return "hydrocodone"
        case "oxycodone hydrochloride", "oxycodone hcl":
            return "oxycodone"
        case "acetylsalicylic acid", "asa":
            return "aspirin"
        case "atorvastatin calcium":
            return "atorvastatin"
        case "warfarin sodium":
            return "warfarin"
        case "ibuprofen sodium":
            return "ibuprofen"
        default:
            return lower
        }
    }

    private func resolveStrengthOverrides(
        baseIngredients: [MedicationIngredient],
        contextText: String
    ) -> [MedicationIngredient] {
        // Combo format like "5/325" or "10/325" or "7.5/325"
        if baseIngredients.count == 2,
           let combo = extractComboStrength(from: contextText) {
            return [
                MedicationIngredient(name: baseIngredients[0].name, strengthMg: combo.first),
                MedicationIngredient(name: baseIngredients[1].name, strengthMg: combo.second)
            ]
        }

        // Single-ingredient strength override (e.g., "Ibuprofen 600 mg", "Aspirin 81 mg", "Atorvastatin 20 mg")
        if baseIngredients.count == 1,
           let mg = firstCaptureDouble(in: contextText.lowercased(), pattern: #"(\d+(?:\.\d+)?)\s*mg\b"#),
           mg > 0 && mg <= 2000 {
            return [MedicationIngredient(name: baseIngredients[0].name, strengthMg: mg)]
        }

        return baseIngredients
    }

    private func extractComboStrength(from text: String) -> (first: Double, second: Double)? {
        guard let regex = try? NSRegularExpression(pattern: #"(\d+(?:\.\d+)?)\s*/\s*(\d+(?:\.\d+)?)"#) else {
            return nil
        }
        let range = NSRange(text.startIndex..., in: text)
        guard let match = regex.firstMatch(in: text, range: range),
              let r1 = Range(match.range(at: 1), in: text),
              let r2 = Range(match.range(at: 2), in: text),
              let v1 = Double(text[r1]),
              let v2 = Double(text[r2]) else {
            return nil
        }
        return (v1, v2)
    }

    private func containsSigCue(_ line: String) -> Bool {
        let lower = line.lowercased()
        let cues = ["take ", "tablet", "caplet", "capsule", "q4h", "q6h", "q8h", "q12h", "bid", "tid", "qid", "qd", "daily", "every ", "by mouth", "po ", "bedtime"]
        return cues.contains { lower.contains($0) }
    }

    private func cleanBrandTitle(from line: String, fallback: String) -> String {
        let cleaned = line
            .replacingOccurrences(of: #"^\d+[\.\)]\s*"#, with: "", options: .regularExpression)
            .replacingOccurrences(of: #"^[-•]\s*"#, with: "", options: .regularExpression)
            .trimmingCharacters(in: .whitespacesAndNewlines)
        if let splitIdx = cleaned.firstIndex(where: { $0 == "—" || $0 == "|" }) {
            return String(cleaned[..<splitIdx]).trimmingCharacters(in: .whitespaces)
        }
        return cleaned.isEmpty ? fallback : String(cleaned.prefix(52))
    }

    private func firstCaptureDouble(in text: String, pattern: String) -> Double? {
        guard let regex = try? NSRegularExpression(pattern: pattern) else { return nil }
        let range = NSRange(text.startIndex..., in: text)
        guard let match = regex.firstMatch(in: text, range: range),
              match.numberOfRanges > 1,
              let r1 = Range(match.range(at: 1), in: text) else {
            return nil
        }
        return Double(text[r1])
    }

    private func matches(_ text: String, pattern: String) -> Bool {
        guard let regex = try? NSRegularExpression(pattern: pattern) else { return false }
        let range = NSRange(text.startIndex..., in: text)
        return regex.firstMatch(in: text, range: range) != nil
    }

    private func formatMg(_ value: Double) -> String {
        let formatter = NumberFormatter()
        formatter.numberStyle = .decimal
        formatter.maximumFractionDigits = 0
        return formatter.string(from: NSNumber(value: value)) ?? "\(Int(value))"
    }

    // MARK: - Embedded 32-Drug RxNorm Clinical Synonym Table (Offline & Preview Resilient)

    public static let embeddedFallbackTable: [RxNormEntry] = [
        RxNormEntry(
            rxcui: "857005",
            brandAliases: ["norco 5/325", "norco 5-325", "norco", "hydrocodone/acetaminophen", "hydrocodone-acetaminophen", "hydrocodone bitartrate and acetaminophen"],
            canonicalIngredients: [
                MedicationIngredient(name: "hydrocodone", strengthMg: 5),
                MedicationIngredient(name: "acetaminophen", strengthMg: 325)
            ],
            therapeuticClass: "Opioid",
            defaultDailyCeilingMg: 4000
        ),
        RxNormEntry(
            rxcui: "856987",
            brandAliases: ["vicodin", "lortab", "lorcet"],
            canonicalIngredients: [
                MedicationIngredient(name: "hydrocodone", strengthMg: 5),
                MedicationIngredient(name: "acetaminophen", strengthMg: 300)
            ],
            therapeuticClass: "Opioid",
            defaultDailyCeilingMg: 4000
        ),
        RxNormEntry(
            rxcui: "1049221",
            brandAliases: ["percocet 5/325", "percocet", "oxycodone/acetaminophen", "oxycodone-acetaminophen", "endocet"],
            canonicalIngredients: [
                MedicationIngredient(name: "oxycodone", strengthMg: 5),
                MedicationIngredient(name: "acetaminophen", strengthMg: 325)
            ],
            therapeuticClass: "Opioid",
            defaultDailyCeilingMg: 4000
        ),
        RxNormEntry(
            rxcui: "209459",
            brandAliases: ["tylenol extra strength 500", "tylenol extra strength", "tylenol 500", "tylenol", "acetaminophen", "apap", "paracetamol"],
            canonicalIngredients: [MedicationIngredient(name: "acetaminophen", strengthMg: 500)],
            therapeuticClass: "Analgesic",
            defaultDailyCeilingMg: 4000
        ),
        RxNormEntry(
            rxcui: "1244014",
            brandAliases: ["tylenol arthritis", "tylenol 8 hour", "acetaminophen 650"],
            canonicalIngredients: [MedicationIngredient(name: "acetaminophen", strengthMg: 650)],
            therapeuticClass: "Analgesic",
            defaultDailyCeilingMg: 4000
        ),
        RxNormEntry(
            rxcui: "217020",
            brandAliases: ["excedrin extra strength", "excedrin migraine", "excedrin"],
            canonicalIngredients: [
                MedicationIngredient(name: "acetaminophen", strengthMg: 250),
                MedicationIngredient(name: "aspirin", strengthMg: 250),
                MedicationIngredient(name: "caffeine", strengthMg: 65)
            ],
            therapeuticClass: "Analgesic",
            defaultDailyCeilingMg: 4000
        ),
        RxNormEntry(
            rxcui: "1092422",
            brandAliases: ["nyquil", "dayquil", "theraflu"],
            canonicalIngredients: [
                MedicationIngredient(name: "acetaminophen", strengthMg: 325),
                MedicationIngredient(name: "dextromethorphan", strengthMg: 10)
            ],
            therapeuticClass: "Analgesic",
            defaultDailyCeilingMg: 4000
        ),
        RxNormEntry(
            rxcui: "197806",
            brandAliases: ["advil", "motrin ib", "motrin", "ibuprofen"],
            canonicalIngredients: [MedicationIngredient(name: "ibuprofen", strengthMg: 200)],
            therapeuticClass: "NSAID",
            defaultDailyCeilingMg: 3200
        ),
        RxNormEntry(
            rxcui: "198013",
            brandAliases: ["aleve", "naprosyn", "naproxen sodium", "naproxen"],
            canonicalIngredients: [MedicationIngredient(name: "naproxen", strengthMg: 220)],
            therapeuticClass: "NSAID",
            defaultDailyCeilingMg: 1500
        ),
        RxNormEntry(
            rxcui: "242969",
            brandAliases: ["mobic", "meloxicam"],
            canonicalIngredients: [MedicationIngredient(name: "meloxicam", strengthMg: 15)],
            therapeuticClass: "NSAID",
            defaultDailyCeilingMg: 15
        ),
        RxNormEntry(
            rxcui: "213469",
            brandAliases: ["celebrex", "celecoxib"],
            canonicalIngredients: [MedicationIngredient(name: "celecoxib", strengthMg: 200)],
            therapeuticClass: "NSAID",
            defaultDailyCeilingMg: 400
        ),
        RxNormEntry(
            rxcui: "243670",
            brandAliases: ["bayer aspirin", "ecotrin", "low dose aspirin", "aspirin 81", "aspirin"],
            canonicalIngredients: [MedicationIngredient(name: "aspirin", strengthMg: 81)],
            therapeuticClass: "Antiplatelet",
            defaultDailyCeilingMg: 4000
        ),
        RxNormEntry(
            rxcui: "855332",
            brandAliases: ["coumadin", "jantoven", "warfarin sodium", "warfarin"],
            canonicalIngredients: [MedicationIngredient(name: "warfarin", strengthMg: 5)],
            therapeuticClass: "Anticoagulant",
            defaultDailyCeilingMg: nil
        ),
        RxNormEntry(
            rxcui: "1364447",
            brandAliases: ["eliquis", "apixaban"],
            canonicalIngredients: [MedicationIngredient(name: "apixaban", strengthMg: 5)],
            therapeuticClass: "Anticoagulant",
            defaultDailyCeilingMg: 10
        ),
        RxNormEntry(
            rxcui: "1114198",
            brandAliases: ["xarelto", "rivaroxaban"],
            canonicalIngredients: [MedicationIngredient(name: "rivaroxaban", strengthMg: 20)],
            therapeuticClass: "Anticoagulant",
            defaultDailyCeilingMg: 20
        ),
        RxNormEntry(
            rxcui: "309362",
            brandAliases: ["plavix", "clopidogrel"],
            canonicalIngredients: [MedicationIngredient(name: "clopidogrel", strengthMg: 75)],
            therapeuticClass: "Antiplatelet",
            defaultDailyCeilingMg: 75
        ),
        RxNormEntry(
            rxcui: "617311",
            brandAliases: ["lipitor", "atorvastatin calcium", "atorvastatin"],
            canonicalIngredients: [MedicationIngredient(name: "atorvastatin", strengthMg: 40)],
            therapeuticClass: "Statin",
            defaultDailyCeilingMg: 80
        ),
        RxNormEntry(
            rxcui: "859751",
            brandAliases: ["crestor", "rosuvastatin"],
            canonicalIngredients: [MedicationIngredient(name: "rosuvastatin", strengthMg: 20)],
            therapeuticClass: "Statin",
            defaultDailyCeilingMg: 40
        ),
        RxNormEntry(
            rxcui: "312961",
            brandAliases: ["zocor", "simvastatin"],
            canonicalIngredients: [MedicationIngredient(name: "simvastatin", strengthMg: 20)],
            therapeuticClass: "Statin",
            defaultDailyCeilingMg: 40
        ),
        RxNormEntry(
            rxcui: "314076",
            brandAliases: ["zestril", "prinivil", "lisinopril"],
            canonicalIngredients: [MedicationIngredient(name: "lisinopril", strengthMg: 10)],
            therapeuticClass: "ACE Inhibitor",
            defaultDailyCeilingMg: 40
        ),
        RxNormEntry(
            rxcui: "197361",
            brandAliases: ["norvasc", "amlodipine"],
            canonicalIngredients: [MedicationIngredient(name: "amlodipine", strengthMg: 5)],
            therapeuticClass: "Calcium Channel Blocker",
            defaultDailyCeilingMg: 10
        ),
        RxNormEntry(
            rxcui: "866924",
            brandAliases: ["lopressor", "toprol xl", "metoprolol succinate", "metoprolol tartrate", "metoprolol"],
            canonicalIngredients: [MedicationIngredient(name: "metoprolol", strengthMg: 25)],
            therapeuticClass: "Beta Blocker",
            defaultDailyCeilingMg: 400
        ),
        RxNormEntry(
            rxcui: "310429",
            brandAliases: ["lasix", "furosemide"],
            canonicalIngredients: [MedicationIngredient(name: "furosemide", strengthMg: 40)],
            therapeuticClass: "Loop Diuretic",
            defaultDailyCeilingMg: 600
        ),
        RxNormEntry(
            rxcui: "860975",
            brandAliases: ["glucophage", "metformin hcl", "metformin"],
            canonicalIngredients: [MedicationIngredient(name: "metformin", strengthMg: 500)],
            therapeuticClass: "Biguanide",
            defaultDailyCeilingMg: 2550
        ),
        RxNormEntry(
            rxcui: "198051",
            brandAliases: ["prilosec", "omeprazole"],
            canonicalIngredients: [MedicationIngredient(name: "omeprazole", strengthMg: 20)],
            therapeuticClass: "PPI",
            defaultDailyCeilingMg: 40
        ),
        RxNormEntry(
            rxcui: "283742",
            brandAliases: ["nexium", "esomeprazole"],
            canonicalIngredients: [MedicationIngredient(name: "esomeprazole", strengthMg: 40)],
            therapeuticClass: "PPI",
            defaultDailyCeilingMg: 40
        ),
        RxNormEntry(
            rxcui: "966222",
            brandAliases: ["synthroid", "levoxyl", "levothyroxine"],
            canonicalIngredients: [MedicationIngredient(name: "levothyroxine", strengthMg: 0.05)],
            therapeuticClass: "Thyroid",
            defaultDailyCeilingMg: 0.3
        ),
        RxNormEntry(
            rxcui: "197319",
            brandAliases: ["xanax", "alprazolam"],
            canonicalIngredients: [MedicationIngredient(name: "alprazolam", strengthMg: 0.5)],
            therapeuticClass: "Benzodiazepine",
            defaultDailyCeilingMg: 4
        ),
        RxNormEntry(
            rxcui: "197900",
            brandAliases: ["ativan", "lorazepam"],
            canonicalIngredients: [MedicationIngredient(name: "lorazepam", strengthMg: 1)],
            therapeuticClass: "Benzodiazepine",
            defaultDailyCeilingMg: 10
        ),
        RxNormEntry(
            rxcui: "312941",
            brandAliases: ["zoloft", "sertraline"],
            canonicalIngredients: [MedicationIngredient(name: "sertraline", strengthMg: 50)],
            therapeuticClass: "SSRI",
            defaultDailyCeilingMg: 200
        ),
        RxNormEntry(
            rxcui: "1049630",
            brandAliases: ["benadryl", "diphenhydramine"],
            canonicalIngredients: [MedicationIngredient(name: "diphenhydramine", strengthMg: 25)],
            therapeuticClass: "Antihistamine",
            defaultDailyCeilingMg: 300
        ),
        RxNormEntry(
            rxcui: "835603",
            brandAliases: ["ultram", "tramadol"],
            canonicalIngredients: [MedicationIngredient(name: "tramadol", strengthMg: 50)],
            therapeuticClass: "Opioid",
            defaultDailyCeilingMg: 400
        )
    ]
}
