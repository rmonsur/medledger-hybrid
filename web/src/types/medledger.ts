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
  /** ISO-8601 UTC timestamp */
  timestamp: string;
  platform: 'iOS' | 'Web';
  operation: string;
  mode: InferenceSource;
  /** Cryptographically & programmatically verified PII bytes transmitted (must always equal 0) */
  piiBytesSent: number;
  /** Total UTF-8 byte length of outbound request (0 for ON_DEVICE operations) */
  totalBytesSent: number;
  /** SHA-256 hex digest of the exact sanitized payload */
  payloadSha256: string;
  /** Truncated preview of the sanitized wire payload */
  sanitizedPayloadPreview: string;
  /** True when the 3-layer fail-open guard actively intercepted and blocked an unexpected cloud fallback */
  blockedFailOpen?: boolean;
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
}

export interface RemoteConfigState {
  cloudModelName: string;
  ttsModelName: string;
  acetaminophenCeilingMg: number;
  ibuprofenCeilingMg: number;
  strictPiiRedaction: boolean;
  allowCloudFallback: boolean;
  minExtractionConfidence: number;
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
  defaultComponents: Array<{
    genericName: string;
    strengthMg: number;
  }>;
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
}
