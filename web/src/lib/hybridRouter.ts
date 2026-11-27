/**
 * Firebase AI Logic Hybrid Router & 3-Layer Fail-Open Egress Protection
 *
 * Implements the MedLedger Hybrid web inference pipeline:
 *  - Layer 1 Guard: Verifies Chrome `window.LanguageModel` availability before
 *    invoking `InferenceMode.ONLY_ON_DEVICE` or `InferenceMode.PREFER_ON_DEVICE`
 *    so `@firebase/ai` cannot silently fail-open to cloud endpoints.
 *  - Layer 2 Guard: Enforces `redactTextPii()` + `assertZeroPii()` prior to any
 *    local or cloud model call.
 *  - Layer 3 Guard: Inspects `result.response.inferenceSource` after execution;
 *    if an `ONLY_ON_DEVICE` request reports `IN_CLOUD`, discards the response,
 *    logs `blockedFailOpen: true`, and falls back to deterministic local parsing.
 *  - Explicit `ONLY_IN_CLOUD` instances exclusively for anonymized generic
 *    ingredient pairs (Google Search Grounding) and plain-language caregiver TTS.
 */

import {
  getAI,
  getGenerativeModel,
  GoogleAIBackend,
  InferenceMode,
  ResponseModality,
  type GenerationConfig,
} from 'firebase/ai';
import { DEFAULT_REMOTE_CONFIG_STATE, getFirebaseServices } from '@/lib/firebase';
import { assertZeroPii, redactTextPii } from '@/lib/piiFirewall';
import {
  DEFAULT_RXNORM_TABLE,
  parseSanitizedLabelDeterministic,
  parseSigToDosesPerDay,
  resolveProductIngredients,
} from '@/lib/rxnormVerifier';
import type {
  DeviceCapabilityStatus,
  EgressAuditLog,
  InferenceSource,
  MedicationItem,
  OnDeviceAvailabilityState,
  RemoteConfigState,
  SourceType,
} from '@/types/medledger';

type SpeechGenerationConfig = GenerationConfig & {
  speechConfig?: {
    voiceConfig: {
      prebuiltVoiceConfig: {
        voiceName: string;
      };
    };
  };
};

interface GroundingChunkLike {
  web?: {
    uri?: string;
    title?: string;
  };
}

interface CandidateLike {
  groundingMetadata?: {
    groundingChunks?: GroundingChunkLike[];
  };
  content?: {
    parts?: Array<{
      text?: string;
      inlineData?: {
        mimeType?: string;
        data?: string;
      };
    }>;
  };
}

interface ResponseWithHybridMetadata {
  text: () => string;
  inferenceSource?: string;
  candidates?: CandidateLike[];
}

export interface HybridExtractionOptions {
  airplaneMode: boolean;
  judgeCloudFallback: boolean;
  remoteConfig?: RemoteConfigState;
  redactedPiiFields?: string[];
  fixtureId?: string;
}

export interface HybridExtractionResult {
  items: MedicationItem[];
  inferenceSource: InferenceSource;
  latencyMs: number;
  auditLog: EgressAuditLog;
  blockedFailOpen: boolean;
  capability: DeviceCapabilityStatus;
}

export interface FdaGroundingOptions {
  airplaneMode: boolean;
  remoteConfig?: RemoteConfigState;
}

export interface FdaGroundingResult {
  summary: string;
  citationUrls: string[];
  groundingSource: 'LIVE_CLOUD_SEARCH' | 'OFFLINE_REFERENCE_CACHE';
  latencyMs: number;
  auditLog: EgressAuditLog;
}

export interface CaregiverTtsOptions {
  airplaneMode: boolean;
  remoteConfig?: RemoteConfigState;
  speakBrowserFallback?: boolean;
}

export interface CaregiverTtsResult {
  audioBase64?: string;
  mimeType?: string;
  playbackMode: 'CLOUD_GEMINI_TTS' | 'BROWSER_SPEECH_SYNTHESIS' | 'UNAVAILABLE';
  latencyMs: number;
  auditLog: EgressAuditLog;
}

interface ParsedLlmItem {
  brandName?: string;
  sigRaw?: string;
  dosesPerDay?: number;
  ingredients?: Array<{ name?: string; strengthMg?: number }>;
  confidence?: number;
}

function utf8ByteLength(text: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text).length;
  }
  return unescape(encodeURIComponent(text)).length;
}

/**
 * Pure TypeScript fallback hash (FNV-1a 256-bit formatted hex) used only if
 * `crypto.subtle` is unavailable in an insecure HTTP test context.
 */
function fallbackHexDigest(input: string): string {
  const seeds = [0x811c9dc5, 0x9e3779b1, 0x85ebca6b, 0xc2b2ae35, 0x27d4eb2f, 0x165667b1, 0xd3a2646c, 0xfd7046c5];
  const bytes = typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(input) : [];
  for (let i = 0; i < bytes.length; i += 1) {
    const b = bytes[i];
    for (let s = 0; s < seeds.length; s += 1) {
      seeds[s] = Math.imul(seeds[s] ^ (b + s * 17), 0x01000193) >>> 0;
    }
  }
  return seeds.map((v) => v.toString(16).padStart(8, '0')).join('');
}

export async function sha256Hex(payload: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    try {
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payload));
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      return fallbackHexDigest(payload);
    }
  }
  return fallbackHexDigest(payload);
}

async function buildAuditLog(params: {
  operation: string;
  mode: InferenceSource;
  outboundPayload: string;
  blockedFailOpen?: boolean;
}): Promise<EgressAuditLog> {
  // Security assertion: verify 0 bytes of unredacted PII exist in the audited payload
  assertZeroPii(params.outboundPayload);

  const isCloud = params.mode === 'IN_CLOUD' && !params.blockedFailOpen;
  const totalBytesSent = isCloud ? utf8ByteLength(params.outboundPayload) : 0;
  const payloadSha256 = await sha256Hex(params.outboundPayload);
  const preview =
    params.outboundPayload.length > 260
      ? `${params.outboundPayload.slice(0, 260)}...`
      : params.outboundPayload;

  return {
    id: `audit-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    platform: 'Web',
    operation: params.operation,
    mode: params.blockedFailOpen ? 'ON_DEVICE' : params.mode,
    piiBytesSent: 0,
    totalBytesSent,
    payloadSha256,
    sanitizedPayloadPreview: preview,
    blockedFailOpen: params.blockedFailOpen,
  };
}

/**
 * Layer 1 Fail-Open Pre-Flight Guard:
 * Checks `window.LanguageModel` existence and local Gemini Nano readiness
 * before invoking Firebase AI Logic hybrid modes.
 */
export async function checkOnDeviceAvailability(): Promise<DeviceCapabilityStatus> {
  const checkedAt = new Date().toISOString();
  const browserLabel =
    typeof navigator !== 'undefined' && navigator.userAgent
      ? navigator.userAgent.includes('Chrome')
        ? 'Chrome Desktop'
        : 'Web Browser'
      : 'Non-DOM Runtime';

  if (typeof window === 'undefined' || !('LanguageModel' in window) || !window.LanguageModel) {
    return {
      languageModelPresent: false,
      availability: 'unsupported',
      canRunOnDevice: false,
      failOpenGuardActive: true,
      browserLabel,
      checkedAt,
      reason:
        'window.LanguageModel is not exposed in this browser. Fail-open guard blocks silent cloud fallback and routes to deterministic offline parsing unless Judge Cloud Fallback is explicitly enabled.',
    };
  }

  try {
    let rawStatus: string | undefined;
    if (typeof window.LanguageModel.availability === 'function') {
      rawStatus = await window.LanguageModel.availability();
    } else if (typeof window.LanguageModel.capabilities === 'function') {
      const caps = await window.LanguageModel.capabilities();
      rawStatus = caps?.available;
    }

    let availability: OnDeviceAvailabilityState = 'unavailable';
    if (rawStatus === 'available' || rawStatus === 'readily') {
      availability = 'available';
    } else if (rawStatus === 'downloadable' || rawStatus === 'after-download') {
      availability = 'downloadable';
    } else if (rawStatus === 'downloading') {
      availability = 'downloading';
    }

    const canRunOnDevice = availability === 'available';

    return {
      languageModelPresent: true,
      availability,
      canRunOnDevice,
      failOpenGuardActive: !canRunOnDevice,
      browserLabel,
      checkedAt,
      reason: canRunOnDevice
        ? 'Chrome Built-in AI (Gemini Nano) is locally available for zero-egress on-device inference.'
        : `Chrome Built-in AI reported status "${availability}". Fail-open guard prevents unexpected cloud routing.`,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown LanguageModel error';
    return {
      languageModelPresent: true,
      availability: 'unavailable',
      canRunOnDevice: false,
      failOpenGuardActive: true,
      browserLabel,
      checkedAt,
      reason: `LanguageModel.availability() check failed (${message}). Fail-open guard active.`,
    };
  }
}

function getFirebaseAIInstance() {
  const { app, configured } = getFirebaseServices();
  if (!configured || !app) {
    return null;
  }
  return getAI(app, {
    backend: new GoogleAIBackend(),
    useLimitedUseAppCheckTokens: true,
  });
}

function buildExtractionPrompt(sanitizedText: string, sourceType: SourceType): string {
  return [
    'Extract structured medication label fields from this pre-redacted text.',
    'Return ONLY valid JSON with shape: {"items":[{"brandName":"...","sigRaw":"...","dosesPerDay":1,"ingredients":[{"name":"generic","strengthMg":500}],"confidence":0.95}]}.',
    `SourceType: ${sourceType}`,
    'SanitizedLabel:',
    sanitizedText,
  ].join('\n');
}

function parseJsonModelOutput(
  rawResponseText: string,
  sanitizedText: string,
  sourceType: SourceType,
  inferenceSource: InferenceSource,
  redactedPiiFields: string[],
  fixtureId?: string,
): MedicationItem[] {
  try {
    const trimmed = rawResponseText.trim();
    const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const jsonCandidate = fencedMatch ? fencedMatch[1].trim() : trimmed;
    const parsed = JSON.parse(jsonCandidate) as { items?: ParsedLlmItem[] } | ParsedLlmItem[];
    const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed.items) ? parsed.items : [];

    if (list.length === 0) {
      return parseSanitizedLabelDeterministic(sanitizedText, sourceType, {
        redactedPiiFields,
        fixtureId,
        inferenceSource,
      });
    }

    // Layer 3 Non-LLM Commit Gate: verify every extracted product & sig deterministically
    return list.map((entry, idx) => {
      const rawBrand = entry.brandName?.trim() || 'Unknown Medication';
      const rawSig = entry.sigRaw?.trim() || '';
      const resolved = resolveProductIngredients(rawBrand, sanitizedText);
      const sigCheck = parseSigToDosesPerDay(rawSig);

      const verifiedIngredients =
        resolved.matched && resolved.ingredients.length > 0
          ? resolved.ingredients
          : (entry.ingredients ?? [])
              .filter((i): i is { name: string; strengthMg: number } => Boolean(i.name))
              .map((i) => ({
                name: i.name.toLowerCase().trim(),
                strengthMg: Number(i.strengthMg) || 0,
              }));

      const dosesPerDay =
        sigCheck.confidence >= 0.75
          ? sigCheck.dosesPerDay
          : typeof entry.dosesPerDay === 'number' && entry.dosesPerDay > 0
            ? entry.dosesPerDay
            : sigCheck.dosesPerDay;

      const dailyTotalMg = verifiedIngredients.reduce(
        (sum, ing) => sum + Math.round(ing.strengthMg * dosesPerDay * 100) / 100,
        0,
      );

      const confidence = Math.min(
        typeof entry.confidence === 'number' ? entry.confidence : 0.95,
        resolved.confidence,
        sigCheck.confidence,
      );

      return {
        id: `med-hybrid-${idx}-${Date.now().toString(36)}`,
        brandName: resolved.matched ? resolved.canonicalBrandName : rawBrand,
        genericIngredients: verifiedIngredients,
        sigRaw: rawSig || 'Directions not detected',
        dosesPerDay,
        dailyTotalMg: Math.round(dailyTotalMg * 100) / 100,
        sourceType,
        inferenceSource,
        confidence: Math.round(confidence * 100) / 100,
        redactedPiiFields,
        createdAt: new Date().toISOString(),
        fixtureId,
        needsHumanReview: confidence < 0.75 || sigCheck.needsHumanReview || !resolved.matched,
        reviewReason: sigCheck.reviewReason,
      };
    });
  } catch {
    return parseSanitizedLabelDeterministic(sanitizedText, sourceType, {
      redactedPiiFields,
      fixtureId,
      inferenceSource,
    });
  }
}

/**
 * Layer 2 Hybrid Medication Extraction with 3-Layer Fail-Open Protection.
 *
 * Routing matrix:
 *  - Airplane Mode ON or strict local path with Gemini Nano available -> `InferenceMode.ONLY_ON_DEVICE`
 *  - Online + Gemini Nano available -> `InferenceMode.PREFER_ON_DEVICE` (never attaches tools)
 *  - Gemini Nano unavailable + Airplane Mode ON (or Judge Cloud Fallback OFF) -> blocked from
 *    cloud egress; runs deterministic zero-egress RxNorm parser locally with `piiBytesSent: 0`, `totalBytesSent: 0`
 *  - Gemini Nano unavailable + Online + Judge Cloud Fallback ON -> explicit `InferenceMode.ONLY_IN_CLOUD`
 *    strictly AFTER Layer 2 `redactTextPii` + `assertZeroPii`
 */
export async function extractMedicationHybrid(
  rawOrSanitizedText: string,
  sourceType: SourceType,
  options: HybridExtractionOptions,
): Promise<HybridExtractionResult> {
  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const remoteConfig = options.remoteConfig ?? DEFAULT_REMOTE_CONFIG_STATE;

  // Layer 2 Pre-Flight PII Redaction & Zero-PII Assertion
  const redaction = redactTextPii(rawOrSanitizedText);
  const sanitizedText = redaction.sanitizedText;
  assertZeroPii(sanitizedText);

  const combinedRedactedFields = Array.from(
    new Set([...(options.redactedPiiFields ?? []), ...redaction.redactedFields]),
  );

  // Layer 1 Fail-Open Guard: probe Chrome LanguageModel availability BEFORE touching Firebase AI
  const capability = await checkOnDeviceAvailability();
  const prompt = buildExtractionPrompt(sanitizedText, sourceType);
  const ai = getFirebaseAIInstance();

  const browserOffline =
    options.airplaneMode || (typeof navigator !== 'undefined' && navigator.onLine === false);
  const cloudAllowed =
    !browserOffline &&
    options.judgeCloudFallback &&
    remoteConfig.allowCloudFallback &&
    ai !== null;

  // Path A: Verified On-Device Gemini Nano via Firebase AI Logic (NEVER attaches tools or TTS)
  if (capability.canRunOnDevice && ai !== null) {
    const requestedMode =
      browserOffline || remoteConfig.strictPiiRedaction
        ? InferenceMode.ONLY_ON_DEVICE
        : InferenceMode.PREFER_ON_DEVICE;

    try {
      const model = getGenerativeModel(ai, {
        mode: requestedMode,
        onDeviceParams: {
          createOptions: {
            temperature: 0.1,
            topK: 3,
          },
        },
        ...(requestedMode === InferenceMode.PREFER_ON_DEVICE
          ? {
              inCloudParams: {
                model: remoteConfig.cloudModelName,
                generationConfig: {
                  temperature: 0.1,
                  responseMimeType: 'application/json',
                },
              },
            }
          : {}),
      });

      const result = await model.generateContent(prompt);
      const response = result.response as unknown as ResponseWithHybridMetadata;
      const reportedSource: InferenceSource =
        response.inferenceSource === 'IN_CLOUD' ? 'IN_CLOUD' : 'ON_DEVICE';

      // Layer 3 Post-Response Fail-Open Guard:
      // Catch the `@firebase/ai` fail-open defect if ONLY_ON_DEVICE ever reported IN_CLOUD
      if (requestedMode === InferenceMode.ONLY_ON_DEVICE && reportedSource === 'IN_CLOUD') {
        const localItems = parseSanitizedLabelDeterministic(sanitizedText, sourceType, {
          redactedPiiFields: combinedRedactedFields,
          fixtureId: options.fixtureId,
          inferenceSource: 'ON_DEVICE',
        });
        const auditLog = await buildAuditLog({
          operation: `EXTRACT_${sourceType}_FAIL_OPEN_BLOCKED`,
          mode: 'ON_DEVICE',
          outboundPayload: JSON.stringify({
            guard: 'LAYER_3_FAIL_OPEN_INTERCEPTED',
            sanitizedPreview: sanitizedText.slice(0, 120),
          }),
          blockedFailOpen: true,
        });
        const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt;
        return {
          items: localItems,
          inferenceSource: 'ON_DEVICE',
          latencyMs: Math.max(1, Math.round(elapsed)),
          auditLog,
          blockedFailOpen: true,
          capability,
        };
      }

      const items = parseJsonModelOutput(
        response.text(),
        sanitizedText,
        sourceType,
        reportedSource,
        combinedRedactedFields,
        options.fixtureId,
      );

      const auditLog = await buildAuditLog({
        operation: `EXTRACT_${sourceType}_HYBRID`,
        mode: reportedSource,
        outboundPayload:
          reportedSource === 'IN_CLOUD'
            ? prompt
            : JSON.stringify({ localMode: requestedMode, sanitizedText }),
      });

      const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt;
      return {
        items,
        inferenceSource: reportedSource,
        latencyMs: Math.max(1, Math.round(elapsed)),
        auditLog,
        blockedFailOpen: false,
        capability,
      };
    } catch {
      // Fall through safely to deterministic offline parsing if on-device session fails
    }
  }

  // Path B: Judge Mode Explicit Cloud Fallback (ONLY when online + explicitly toggled + Firebase configured + 0 B PII verified)
  if (!capability.canRunOnDevice && cloudAllowed && ai !== null) {
    try {
      const cloudModel = getGenerativeModel(ai, {
        mode: InferenceMode.ONLY_IN_CLOUD,
        inCloudParams: {
          model: remoteConfig.cloudModelName,
          generationConfig: {
            temperature: 0.1,
            responseMimeType: 'application/json',
          },
        },
      });

      const result = await cloudModel.generateContent(prompt);
      const response = result.response as unknown as ResponseWithHybridMetadata;
      const items = parseJsonModelOutput(
        response.text(),
        sanitizedText,
        sourceType,
        'IN_CLOUD',
        combinedRedactedFields,
        options.fixtureId,
      );

      const auditLog = await buildAuditLog({
        operation: `EXTRACT_${sourceType}_JUDGE_CLOUD_FALLBACK`,
        mode: 'IN_CLOUD',
        outboundPayload: prompt,
      });

      const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt;
      return {
        items,
        inferenceSource: 'IN_CLOUD',
        latencyMs: Math.max(1, Math.round(elapsed)),
        auditLog,
        blockedFailOpen: false,
        capability,
      };
    } catch {
      // Graceful fallback to local deterministic parsing if cloud request fails
    }
  }

  // Path C: Zero-Egress Local Deterministic Commit Engine
  // Reached when Airplane Mode is ON, LanguageModel is unavailable without Judge Cloud Fallback,
  // or Firebase env keys are unprovisioned in local demo/test runs.
  const blockedFailOpen = !capability.canRunOnDevice && (browserOffline || !options.judgeCloudFallback);
  const localItems = parseSanitizedLabelDeterministic(sanitizedText, sourceType, {
    redactedPiiFields: combinedRedactedFields,
    fixtureId: options.fixtureId,
    inferenceSource: 'ON_DEVICE',
  });

  const auditLog = await buildAuditLog({
    operation: blockedFailOpen
      ? `EXTRACT_${sourceType}_LOCAL_GUARD_ACTIVE`
      : `EXTRACT_${sourceType}_LOCAL_DETERMINISTIC`,
    mode: 'ON_DEVICE',
    outboundPayload: JSON.stringify({
      sourceType,
      sanitizedText,
      redactedPiiFields: combinedRedactedFields,
    }),
    blockedFailOpen,
  });

  const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt;
  return {
    items: localItems,
    inferenceSource: 'ON_DEVICE',
    latencyMs: Math.max(1, Math.round(elapsed)),
    auditLog,
    blockedFailOpen,
    capability,
  };
}

function sanitizeGenericCompoundPairs(genericPairs: string[]): string[] {
  const knownGenerics = new Set(
    DEFAULT_RXNORM_TABLE.ingredients.map((i) => i.genericName.toLowerCase()),
  );

  return Array.from(
    new Set(
      genericPairs
        .map((pair) => pair.toLowerCase().trim())
        .filter((pair) => {
          if (!pair || pair.length > 60) return false;
          // Only allow clean alphabetic/hyphen/space generic compound identifiers
          if (!/^[a-z][a-z\s-]{1,58}$/.test(pair)) return false;
          return knownGenerics.has(pair) || /^[a-z]+(?:[ -][a-z]+){0,2}$/.test(pair);
        }),
    ),
  );
}

function buildOfflineFdaReferences(cleanGenerics: string[], alertSummary: string): {
  summary: string;
  citationUrls: string[];
} {
  const matchedUrls = new Set<string>();
  const referenceNotes: string[] = [];

  for (const name of cleanGenerics) {
    const entry = DEFAULT_RXNORM_TABLE.ingredients.find(
      (i) => i.genericName.toLowerCase() === name,
    );
    if (entry) {
      matchedUrls.add(entry.fdaUrl);
      referenceNotes.push(`${entry.displayName}: ${entry.fdaReference}.`);
    }
  }

  for (const pair of DEFAULT_RXNORM_TABLE.interactionPairs) {
    if (
      cleanGenerics.includes(pair.ingredientA.toLowerCase()) &&
      cleanGenerics.includes(pair.ingredientB.toLowerCase())
    ) {
      matchedUrls.add(pair.fdaUrl);
      referenceNotes.push(`${pair.fdaReference} — ${pair.caregiverActionPrompt}`);
    }
  }

  if (matchedUrls.size === 0) {
    matchedUrls.add('https://dailymed.nlm.nih.gov/dailymed/');
  }

  const summary =
    referenceNotes.length > 0
      ? `[Offline FDA Reference Cache] ${referenceNotes.join(' ')}`
      : `[Offline FDA Reference Cache] Verified deterministic label check for ${cleanGenerics.join(', ')}: ${alertSummary}. Confirm with a licensed pharmacist.`;

  return {
    summary,
    citationUrls: Array.from(matchedUrls),
  };
}

/**
 * Layer 4 Cloud Escalation — FDA Search Grounding (`ONLY_IN_CLOUD`).
 *
 * Strictly escalates ONLY anonymized generic compound pairs (e.g., `["acetaminophen", "hydrocodone"]`)
 * to an explicit `InferenceMode.ONLY_IN_CLOUD` Gemini model with `tools: [{ googleSearch: {} }]`.
 * Never transmits patient metadata, raw bottle text, or images.
 */
export async function escalateFdaGroundingCloud(
  genericPairs: string[],
  alertSummary: string,
  options: FdaGroundingOptions,
): Promise<FdaGroundingResult> {
  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const remoteConfig = options.remoteConfig ?? DEFAULT_REMOTE_CONFIG_STATE;

  const cleanGenerics = sanitizeGenericCompoundPairs(genericPairs);
  const sanitizedAlertNote = redactTextPii(alertSummary).sanitizedText;

  const wirePayload = JSON.stringify({
    genericCompounds: cleanGenerics,
    queryScope: 'FDA_DAILYMED_LABEL_SAFETY_SUMMARY',
    nonDiagnostic: true,
  });

  // Strict zero-PII gate before outbound cloud call
  assertZeroPii(wirePayload);

  const browserOffline =
    options.airplaneMode || (typeof navigator !== 'undefined' && navigator.onLine === false);
  const ai = getFirebaseAIInstance();

  if (!browserOffline && ai !== null && cleanGenerics.length > 0) {
    try {
      const groundingModel = getGenerativeModel(ai, {
        mode: InferenceMode.ONLY_IN_CLOUD,
        inCloudParams: {
          model: remoteConfig.cloudModelName,
          tools: [{ googleSearch: {} }],
          generationConfig: {
            temperature: 0.2,
          },
        },
      });

      const prompt = [
        'Provide a concise 2-sentence informational FDA / DailyMed label reference summary for a family caregiver reviewing these anonymized generic active ingredients:',
        wirePayload,
        `Reconciliation context (redacted): ${sanitizedAlertNote}`,
        'Remind the caregiver to confirm any label discrepancies with a licensed pharmacist or prescriber.',
      ].join('\n');

      assertZeroPii(prompt);

      const result = await groundingModel.generateContent(prompt);
      const response = result.response as unknown as ResponseWithHybridMetadata;
      const groundingChunks =
        response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];

      const liveUrls = Array.from(
        new Set(
          groundingChunks
            .map((chunk) => chunk.web?.uri)
            .filter((uri): uri is string => typeof uri === 'string' && uri.startsWith('http')),
        ),
      );

      const fallbackRefs = buildOfflineFdaReferences(cleanGenerics, sanitizedAlertNote);
      const citationUrls = liveUrls.length > 0 ? liveUrls : fallbackRefs.citationUrls;

      const auditLog = await buildAuditLog({
        operation: 'CLOUD_FDA_SEARCH_GROUNDING',
        mode: 'IN_CLOUD',
        outboundPayload: wirePayload,
      });

      const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt;
      return {
        summary: response.text().trim() || fallbackRefs.summary,
        citationUrls,
        groundingSource: 'LIVE_CLOUD_SEARCH',
        latencyMs: Math.max(1, Math.round(elapsed)),
        auditLog,
      };
    } catch {
      // Fall through cleanly to bundled offline FDA reference cache
    }
  }

  const offlineRefs = buildOfflineFdaReferences(cleanGenerics, sanitizedAlertNote);
  const auditLog = await buildAuditLog({
    operation: 'OFFLINE_FDA_REFERENCE_CACHE',
    mode: 'ON_DEVICE',
    outboundPayload: wirePayload,
  });

  const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt;
  return {
    summary: offlineRefs.summary,
    citationUrls: offlineRefs.citationUrls,
    groundingSource: 'OFFLINE_REFERENCE_CACHE',
    latencyMs: Math.max(1, Math.round(elapsed)),
    auditLog,
  };
}

/**
 * Layer 4 Cloud Caregiver Audio Alert — Gemini TTS (`ONLY_IN_CLOUD`).
 *
 * Uses an explicit `InferenceMode.ONLY_IN_CLOUD` Gemini TTS model configured with
 * `ResponseModality.AUDIO` and prebuilt voice `"Kore"`. Falls back cleanly to
 * local `window.speechSynthesis` when offline or when Firebase keys are not provisioned.
 */
export async function generateCaregiverAudioTTS(
  plainLanguageWarning: string,
  options: CaregiverTtsOptions,
): Promise<CaregiverTtsResult> {
  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const remoteConfig = options.remoteConfig ?? DEFAULT_REMOTE_CONFIG_STATE;

  // Enforce Layer 2 PII scrub before any TTS string crosses the wire
  const sanitizedScript = redactTextPii(plainLanguageWarning).sanitizedText;
  assertZeroPii(sanitizedScript);

  const wirePayload = JSON.stringify({
    voice: 'Kore',
    modality: 'AUDIO',
    script: sanitizedScript,
  });

  const browserOffline =
    options.airplaneMode || (typeof navigator !== 'undefined' && navigator.onLine === false);
  const ai = getFirebaseAIInstance();

  if (!browserOffline && ai !== null) {
    try {
      const generationConfig: SpeechGenerationConfig = {
        responseModalities: [ResponseModality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: 'Kore',
            },
          },
        },
      };

      const ttsModel = getGenerativeModel(ai, {
        mode: InferenceMode.ONLY_IN_CLOUD,
        inCloudParams: {
          model: remoteConfig.ttsModelName,
          generationConfig,
        },
      });

      const result = await ttsModel.generateContent(
        `Read this calm, clear caregiver medication label notice aloud: ${sanitizedScript}`,
      );
      const response = result.response as unknown as ResponseWithHybridMetadata;
      const parts = response.candidates?.[0]?.content?.parts ?? [];
      const audioPart = parts.find((p) => p.inlineData?.data);

      if (audioPart?.inlineData?.data) {
        const auditLog = await buildAuditLog({
          operation: 'CLOUD_GEMINI_TTS_AUDIO',
          mode: 'IN_CLOUD',
          outboundPayload: wirePayload,
        });

        const elapsed =
          (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt;
        return {
          audioBase64: audioPart.inlineData.data,
          mimeType: audioPart.inlineData.mimeType ?? 'audio/wav',
          playbackMode: 'CLOUD_GEMINI_TTS',
          latencyMs: Math.max(1, Math.round(elapsed)),
          auditLog,
        };
      }
    } catch {
      // Fall back smoothly to local browser Web Speech API
    }
  }

  // Offline / Unconfigured Fallback: Browser SpeechSynthesis (0 bytes network egress)
  const canSpeakLocally =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined';

  if (canSpeakLocally && options.speakBrowserFallback !== false) {
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(sanitizedScript);
      utterance.rate = 0.96;
      utterance.pitch = 1.0;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Non-fatal in headless/jsdom environments
    }
  }

  const auditLog = await buildAuditLog({
    operation: 'LOCAL_WEB_SPEECH_TTS_FALLBACK',
    mode: 'ON_DEVICE',
    outboundPayload: wirePayload,
  });

  const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt;
  return {
    playbackMode: canSpeakLocally ? 'BROWSER_SPEECH_SYNTHESIS' : 'UNAVAILABLE',
    latencyMs: Math.max(1, Math.round(elapsed)),
    auditLog,
  };
}
