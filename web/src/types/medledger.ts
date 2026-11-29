/**
 * MedLedger Hybrid — Canonical TypeScript Domain Models (Blueprint Section 7.2)
 * Shared across Chrome Web Caregiver Portal, Deterministic RxNorm Engine,
 * Optical PII Firewall, Firebase AI Logic Hybrid Router, and Firestore Sync.
 */

export interface MedicationIngredient {
  /** Normalized lowercase generic active ingredient name (e.g., "acetaminophen") */
  name: string;
  /** Milligrams per single tablet/caplet/dose unit */
  strengthMg: number;
}

export type SourceType = 'BOTTLE' | 'DISCHARGE';

export type InferenceSource = 'ON_DEVICE' | 'IN_CLOUD';

export type AlertSeverity = 'CRITICAL' | 'WARNING' | 'INFO';

export type CaregiverLanguage = 'en-US' | 'es-ES' | 'zh-CN' | 'bn-BD' | 'vi-VN';

export type CountryRegion = 'US' | 'BD' | 'SG' | 'IN' | 'UK' | 'CN' | 'EU' | 'GLOBAL';

export interface InternationalEquivalents {
  US?: string;
  BD?: string;
  SG?: string;
  IN?: string;
  UK?: string;
  CN?: string;
  EU?: string;
}

export type ModelEngine =
  | 'APPLE_FOUNDATION'
  | 'CHROME_GEMINI_NANO'
  | 'GEMINI_FLASH_LITE_CLOUD'
  | 'GEMINI_TTS_CLOUD'
  | 'DETERMINISTIC_LOCAL';

export type PiiFieldType =
  | 'NAME'
  | 'DOB'
  | 'ADDRESS'
  | 'PHONE'
  | 'PRESCRIBER'
  | 'RX_NUMBER'
  | 'MRN';

export interface PiiRegion {
  /** Display stamp label (e.g., "PATIENT NAME", "RX NUMBER") */
  label: string;
  /** Canonical PII taxonomy field */
  fieldType: PiiFieldType;
  /** Raw sensitive text detected locally (never sent off-device) */
  text: string;
  /** Normalized (0..1) or pixel coordinate X */
  x: number;
  /** Normalized (0..1) or pixel coordinate Y */
  y: number;
  /** Normalized (0..1) or pixel width */
  width: number;
  /** Normalized (0..1) or pixel height */
  height: number;
}

export interface MedicationItem {
  id: string;
  brandName: string;
  genericIngredients: MedicationIngredient[];
  sigRaw: string;
  dosesPerDay: number;
  /** Total cumulative mg/day across the primary or combined active ingredients */
  dailyTotalMg: number;
  sourceType: SourceType;
  inferenceSource: InferenceSource;
  /** Parsing confidence in [0, 1]; values < 0.75 trigger needsHumanReview */
  confidence: number;
  /** List of PII field categories scrubbed locally before extraction */
  redactedPiiFields: string[];
  /** ISO-8601 UTC timestamp */
  createdAt: string;
  /** Optional fixture ID when loaded from bundled test cases */
  fixtureId?: string;
  /** Set when handwritten sig, curved glare, or low confidence requires caregiver review */
  needsHumanReview?: boolean;
  /** Human-readable clinical explanation for why review is flagged */
  reviewReason?: string;
  /** Interactive caregiver hold toggle: when true, excluded from active cumulative mg totals */
  held?: boolean;
  /** Forensic prompt-injection evidence captured deterministically without executing instructions */
  adversarialEvidence?: string[];
  /** Originating capture device platform for cross-platform sync provenance */
  platform?: 'iOS' | 'Web';
  /** Resolved NLM RxNorm concept identifier (RxCUI) */
  rxcui?: string;
  /** Originating market region of the matched medication product */
  originRegion?: CountryRegion;
  /** WHO International Nonproprietary Name (e.g., "paracetamol", "acetylsalicylic acid") */
  whoInnName?: string;
  /** Cross-border regional brand equivalents across US, BD, and SG */
  internationalEquivalents?: InternationalEquivalents;
}

export interface ReconciliationAlert {
  id: string;
  severity: AlertSeverity;
  activeIngredient: string;
  title: string;
  description: string;
  cumulativeDailyMg: number;
  ceilingMg: number;
  conflictingItemIds: string[];
  deterministicRuleId: string;
  fdaGroundingSummary?: string;
  fdaCitationUrls: string[];
  ttsAudioBase64?: string;
  /** Optional indicator of whether FDA grounding came from live cloud or offline cached references */
  groundingSource?: 'LIVE_CLOUD_SEARCH' | 'OFFLINE_REFERENCE_CACHE';
}

export interface EgressAuditLog {
  id: string;
  /** Monotonic cryptographic audit chain index (starts at 1) */
  sequenceNumber: number;
  /** SHA-256 digest of the preceding audit link (or GENESIS_MEDLEDGER_2026 for link 1) */
  previousHash: string;
  /** ISO-8601 UTC timestamp */
  timestamp: string;
  platform: 'iOS' | 'Web';
  operation: string;
  mode: InferenceSource;
  /** Cryptographically & programmatically verified PII bytes transmitted (must always equal 0) */
  piiBytesSent: number;
  /** Total UTF-8 byte length of outbound request (0 for ON_DEVICE operations) */
  totalBytesSent: number;
  /** SHA-256 hex digest binding sequenceNumber|previousHash|timestamp|mode|operation|sanitizedPayloadJson */
  payloadSha256: string;
  /** Full valid JSON payload (<= 4 KB) — never truncated mid-string */
  sanitizedPayloadJson: string;
  /** Valid formatted JSON preview for drawer inspection */
  sanitizedPayloadPreview: string;
  /** True when the 3-layer fail-open guard actively intercepted and blocked an unexpected cloud fallback */
  blockedFailOpen?: boolean;
  /** Exact runtime engine that executed this operation */
  modelEngine?: ModelEngine;
  /** Forensic quotes of prompt-injection override attempts blocked at Layer 1 */
  adversarialEvidence?: string[];
}

export interface AuditChainVerification {
  valid: boolean;
  totalLinks: number;
  brokenAtSequence?: number;
  rootHash: string;
}

export interface SyncRoomState {
  roomCode: string;
  paired: boolean;
  lastRemotePlatform?: 'iOS' | 'Web';
  remoteDeviceLabel?: string;
}

export interface PharmacokineticDoseEvent {
  hour: number;
  itemId: string;
  brandName: string;
  doseMg: number;
  sourceType: SourceType;
  held: boolean;
}

export interface PharmacokineticHourPoint {
  hour: number;
  cumulativeMg: number;
  dischargeMg: number;
  bottleMg: number;
  exceedsCeiling: boolean;
}

export interface PharmacokineticTimeline {
  ingredient: string;
  ceilingMg: number;
  points: PharmacokineticHourPoint[];
  events: PharmacokineticDoseEvent[];
  breachHour: number | null;
  peakDailyMg: number;
}

export interface FixtureCase {
  id: string;
  title: string;
  subtitle: string;
  scenarioTag: string;
  sourceType: SourceType;
  imageUrl: string;
  rawOcrText: string;
  piiRegions: PiiRegion[];
  /** Optional paired fixture IDs (e.g., Norco + Tylenol flagship pair) */
  pairedFixtureIds?: string[];
  /** Optional clinical benchmark metadata */
  expectedAlertRuleId?: string;
  isFailureModeCase?: boolean;
  failureModeType?: 'CURVED_GLARE' | 'HANDWRITTEN_SIG' | 'NONE';
  /** Optional multi-frame aggregated OCR text for 3-angle specular glare recovery demos */
  multiFrameCleanOcrText?: string;
  /** Optional originating market region for cross-border pharmacy box fixtures */
  region?: CountryRegion;
}

export interface RemoteConfigState {
  cloudModelName: string;
  ttsModelName: string;
  acetaminophenCeilingMg: number;
  ibuprofenCeilingMg: number;
  strictPiiRedaction: boolean;
  allowCloudFallback: boolean;
  minExtractionConfidence: number;
  /** Comma-separated active cross-border jurisdictions (v3 Remote Config) */
  supportedJurisdictions?: string;
  /** Minimum readable OCR characters required before auto-commit (blur refusal gate) */
  minReadableOcrChars?: number;
  /** Feature flag enabling progressive `generateContentStream` FDA safety summaries */
  enableFdaStreaming?: boolean;
  /** Minimum supported client version per Firebase Launch Checklist */
  minimumSupportedAppVersion?: string;
  source: 'remote' | 'default' | 'cached';
  fetchedAt: string;
}

export type OnDeviceAvailabilityState =
  | 'available'
  | 'downloadable'
  | 'downloading'
  | 'unavailable'
  | 'unsupported';

export interface DeviceCapabilityStatus {
  languageModelPresent: boolean;
  availability: OnDeviceAvailabilityState;
  canRunOnDevice: boolean;
  failOpenGuardActive: boolean;
  browserLabel: string;
  checkedAt: string;
  reason: string;
}

export interface BenchmarkFailureMode {
  id: string;
  title: string;
  affectedCount: number;
  description: string;
  mitigation: string;
}

export interface BenchmarkCaseResult {
  id: string;
  label: string;
  category: string;
  piiRedactionPassed: boolean;
  extractionPassed: boolean;
  reconciliationPassed: boolean;
  confidence: number;
  latencyMs: number;
  inferenceSource: InferenceSource;
  failureReason?: string;
}

export interface BenchmarkReport {
  generatedAt: string;
  totalCases: number;
  piiRedactionPassed: number;
  piiRedactionAccuracyPct: number;
  extractionPassed: number;
  extractionAccuracyPct: number;
  reconciliationPassed: number;
  reconciliationAccuracyPct: number;
  avgOnDeviceLatencyMs: number;
  avgCloudLatencyMs: number;
  unitCostUsd: number;
  manualPharmacistBaselineUsd: number;
  offlineEgressBytes: number;
  failureModes: BenchmarkFailureMode[];
  cases: BenchmarkCaseResult[];
}

export interface RxNormIngredientEntry {
  rxcui: string;
  genericName: string;
  displayName: string;
  dailyCeilingMg: number;
  warningThresholdMg: number;
  unit: string;
  riskCategory: string;
  fdaReference: string;
  fdaUrl: string;
  synonyms: string[];
}

export interface RxNormBrandProductEntry {
  brandName: string;
  aliases: string[];
  rxcui: string;
  region?: CountryRegion;
  whoInnName?: string;
  equivalents?: InternationalEquivalents;
  defaultComponents: Array<{
    genericName: string;
    strengthMg: number;
  }>;
}

export interface ForeignBrandLookupResult {
  queryBrand: string;
  region: CountryRegion;
  whoInnName: string;
  usGenericName: string;
  equivalents: InternationalEquivalents;
  strengthMg: number;
  source: 'OFFLINE_WHO_INN_TABLE' | 'LIVE_CLOUD_GEMINI' | 'OFFLINE_FALLBACK';
  summary: string;
  auditLog: EgressAuditLog;
}

export interface RxNormInteractionPair {
  ruleId: string;
  ingredientA: string;
  ingredientB: string;
  severity: AlertSeverity;
  title: string;
  mechanismSummary: string;
  caregiverActionPrompt: string;
  fdaReference: string;
  fdaUrl: string;
}

export interface RxNormTherapeuticClassDuplicate {
  ruleId: string;
  className: string;
  severity: AlertSeverity;
  ingredients: string[];
  summary: string;
  caregiverActionPrompt: string;
  fdaReference: string;
}

export interface RxNormSynonymTable {
  version: string;
  source: string;
  disclaimer: string;
  ingredients: RxNormIngredientEntry[];
  brandProducts: RxNormBrandProductEntry[];
  interactionPairs: RxNormInteractionPair[];
  therapeuticClassDuplicates: RxNormTherapeuticClassDuplicate[];
}

export interface PiiRedactionResult {
  sanitizedText: string;
  redactedFields: string[];
  piiMatchesCount: number;
  residualPiiBytes: number;
  matches: Array<{
    fieldType: PiiFieldType | 'SSN' | 'EMAIL';
    token: string;
    length: number;
  }>;
}

export interface LedgerSyncState {
  status: 'SYNCED' | 'OFFLINE_QUEUED' | 'SYNCING' | 'LOCAL_DEMO';
  queuedCount: number;
  lastSyncedAt: string | null;
  firebaseConnected: boolean;
  uid: string | null;
  ledgerId: string;
  syncRoom?: SyncRoomState;
}
