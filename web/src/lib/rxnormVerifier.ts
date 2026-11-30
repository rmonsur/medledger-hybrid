/**
 * Layer 3 — Deterministic Non-LLM RxNorm Verification Engine
 *
 * Non-probabilistic clinical safety commit gate shared conceptually with Swift iOS.
 * Consumes `shared/rxnorm-synonym-table.json` to:
 *   1. Parse clinical sig notation into exact daily doses + confidence scores
 *   2. Map brand/combination products to canonical generic active ingredients
 *   3. Compute cumulative 24-hour active-ingredient exposure across all bottles & discharge sheets
 *   4. Flag ceiling breaches, brand/generic duplicates, therapeutic class duplicates,
 *      FDA interaction pairs, and discharge-vs-home discrepancies entirely offline.
 */

import rawRxNormTable from '@shared/rxnorm-synonym-table.json';
import type {
  AlertSeverity,
  CountryRegion,
  InternationalEquivalents,
  MedicationIngredient,
  MedicationItem,
  PharmacokineticDoseEvent,
  PharmacokineticHourPoint,
  PharmacokineticTimeline,
  ReconciliationAlert,
  RxNormBrandProductEntry,
  RxNormIngredientEntry,
  RxNormSynonymTable,
  SourceType,
} from '@/types/medledger';

export const DEFAULT_RXNORM_TABLE: RxNormSynonymTable = rawRxNormTable as RxNormSynonymTable;

export interface SigParseResult {
  dosesPerDay: number;
  unitsPerDose: number;
  frequencyPerDay: number;
  confidence: number;
  needsHumanReview: boolean;
  reviewReason?: string;
}

export interface ProductResolutionResult {
  canonicalBrandName: string;
  ingredients: MedicationIngredient[];
  rxcui?: string;
  matched: boolean;
  confidence: number;
  region?: CountryRegion;
  whoInnName?: string;
  equivalents?: InternationalEquivalents;
}

export interface OfflineInternationalBrandMatch {
  brandName: string;
  region: CountryRegion;
  whoInnName: string;
  usGenericName: string;
  rxcui: string;
  strengthMg: number;
  equivalents: InternationalEquivalents;
  ingredients: MedicationIngredient[];
}

export interface IngredientDailySummary {
  ingredient: string;
  displayName: string;
  cumulativeDailyMg: number;
  ceilingMg: number;
  warningThresholdMg: number;
  percentOfCeiling: number;
  itemIds: string[];
  fdaUrl: string;
}

export interface ReconciliationOverrides {
  acetaminophenCeilingMg?: number;
  ibuprofenCeilingMg?: number;
  table?: RxNormSynonymTable;
}

const WORD_TO_NUMBER: Record<string, number> = {
  half: 0.5,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
};

const AMBIGUOUS_SIG_PATTERN =
  /q\s*\?\s*h|\?\?|\[(?:unclear|illegible|glare|smudged|handwritten[^\]]*)\]|\uFFFD/i;

const UNIT_KEYWORDS =
  '(?:tablets?|tabs?|caplets?|capsules?|caps?|softgels?|liqui-?gels?|pills?|patches?|packets?|sachets?|chewables?|doses?|lozenges?|sprays?|drops?|comprim[eé]s?|g[eé]lules?|tabletten|kapseln|comprimidos?)';

const PACK_COUNT_CONTEXT_PATTERN =
  /\b(?:pack\s+of|box\s+of|bottle\s+of|strip\s+of|contains?|qty|quantity|count|film-?coated|effervescent|dispersible|coated|sustained[- ]release|extended[- ]release|gastro[- ]resistant|enteric[- ]coated|oral)\b/i;

const NON_LATIN_SCRIPT_PATTERN = /[\u4E00-\u9FFF\u0980-\u09FF\u0900-\u097F]/;

function normalizeToken(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchesTermInText(normalizedText: string, normalizedTerm: string): boolean {
  if (!normalizedTerm) return false;
  if (NON_LATIN_SCRIPT_PATTERN.test(normalizedTerm)) {
    return normalizedText.includes(normalizedTerm);
  }
  const pattern = new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(normalizedTerm)}(?:$|[^a-z0-9])`, 'i');
  return pattern.test(normalizedText);
}

/**
 * Bounded Levenshtein edit distance for handwritten OCR typo recovery
 * (e.g. "AMLODIFNE" / "AMLODI ANE" -> "amlodipine").
 */
function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > 2) return 99;
  const prev = new Array<number>(n + 1);
  const curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j += 1) prev[j] = j;
  for (let i = 1; i <= m; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= n; j += 1) prev[j] = curr[j];
  }
  return prev[n];
}

function fuzzyMatchesCanonicalName(normalizedText: string, canonicalTerm: string): boolean {
  if (canonicalTerm.length < 7 || !/^[a-z]+$/.test(canonicalTerm)) return false;
  const rawWords = normalizedText.match(/[a-z]{3,}/g) ?? [];
  const candidates: string[] = [...rawWords];
  // Also join adjacent OCR fragments split inside a single handwritten drug name (e.g. "amlodi" + "ane" -> "amlodiane")
  for (let i = 0; i + 1 < rawWords.length; i += 1) {
    const joined = rawWords[i] + rawWords[i + 1];
    if (joined.length >= 7 && joined.length <= canonicalTerm.length + 2) {
      candidates.push(joined);
    }
  }
  const prefix = canonicalTerm.slice(0, 3);
  const maxDist = canonicalTerm.length >= 8 ? 2 : 1;
  return candidates.some(
    (w) =>
      w.length >= 6 &&
      w.startsWith(prefix) &&
      levenshteinDistance(w, canonicalTerm) <= maxDist,
  );
}

function parseUnitCount(sig: string): { unitsPerDose: number; matched: boolean } {
  // Chinese dosing unit: "每次2片" / "一次1粒" / "每次1袋"
  const cjkUnitMatch = sig.match(/(?:每次|一次|服)\s*(\d+(?:\.\d+)?)\s*(?:片|粒|袋|包|丸|颗)/);
  if (cjkUnitMatch) {
    const count = Number.parseFloat(cjkUnitMatch[1]);
    if (Number.isFinite(count) && count > 0 && count <= 4) {
      return { unitsPerDose: count, matched: true };
    }
  }

  // Range such as "1-2 tablets" or "1 to 2 caplets" -> use conservative upper safety bound
  const rangeRegex = new RegExp(
    `\\b(\\d+(?:\\.\\d+)?)\\s*(?:-|to)\\s*(\\d+(?:\\.\\d+)?)\\s*${UNIT_KEYWORDS}\\b`,
    'i',
  );
  const rangeMatch = sig.match(rangeRegex);
  if (rangeMatch) {
    const high = Number.parseFloat(rangeMatch[2]);
    if (Number.isFinite(high) && high > 0 && high <= 6) {
      return { unitsPerDose: high, matched: true };
    }
  }

  // Fractional "1/2 tablet"
  const fracRegex = new RegExp(`\\b1\\/2\\s*${UNIT_KEYWORDS}\\b`, 'i');
  if (fracRegex.test(sig)) {
    return { unitsPerDose: 0.5, matched: true };
  }

  // Numeric "2 caplets" / "1 tab" — guard against pack counts ("20 film-coated tablets", "100 caplets", "16 tablets")
  const numRegex = new RegExp(`\\b(\\d+(?:\\.\\d+)?)\\s*(?:[a-z-]+\\s+){0,2}${UNIT_KEYWORDS}\\b`, 'gi');
  let numMatch: RegExpExecArray | null = numRegex.exec(sig);
  while (numMatch !== null) {
    const count = Number.parseFloat(numMatch[1]);
    const matchStart = Math.max(0, numMatch.index - 24);
    const localWindow = sig.slice(matchStart, numMatch.index + numMatch[0].length + 12);
    const isPackQuantity = count > 4 || PACK_COUNT_CONTEXT_PATTERN.test(localWindow);
    if (!isPackQuantity && Number.isFinite(count) && count > 0) {
      return { unitsPerDose: count, matched: true };
    }
    numMatch = numRegex.exec(sig);
  }

  // Spelled-out word "one tablet" / "two caplets"
  const wordRegex = new RegExp(
    `\\b(half|one|two|three|four|five|six)\\s*${UNIT_KEYWORDS}\\b`,
    'i',
  );
  const wordMatch = sig.match(wordRegex);
  if (wordMatch) {
    const mapped = WORD_TO_NUMBER[wordMatch[1].toLowerCase()];
    if (mapped !== undefined && mapped <= 4) {
      return { unitsPerDose: mapped, matched: true };
    }
  }

  return { unitsPerDose: 1, matched: false };
}

/**
 * Parses South Asian / Commonwealth / Cardiology triplet & quadruplet dosing shorthand:
 *   "1+0+1" -> 2/day, "1+1+1" -> 3/day, "0+0+1" -> 1/day, "1+0+0" -> 1/day,
 *   "0.5+0+0.5" -> 1/day, "1/2+0+1/2" -> 1/day, "1-0-1" -> 2/day, "1+0+1+0" -> 2/day.
 */
function parseTripletScheduleTotal(sig: string): number | null {
  const token = '(?:\\d+(?:\\.\\d+)?|1\\/2|½)';
  const parsePart = (raw: string): number => {
    if (raw === '1/2' || raw === '½') return 0.5;
    return Number.parseFloat(raw);
  };

  // Plus-separated schedule (e.g., 1+0+1, 0+0+1, 1+1+1, 0.5+0+0.5, 1+0+1+0)
  const plusRegex = new RegExp(
    `(?:^|[^\\d/.-])(${token})\\s*\\+\\s*(${token})\\s*\\+\\s*(${token})(?:\\s*\\+\\s*(${token}))?(?=$|[^\\d+])`,
  );
  const plusMatch = sig.match(plusRegex);
  if (plusMatch) {
    const parts = [plusMatch[1], plusMatch[2], plusMatch[3], plusMatch[4]]
      .filter((p): p is string => Boolean(p))
      .map(parsePart);
    if (parts.every((n) => Number.isFinite(n) && n >= 0 && n <= 4)) {
      const total = Math.round(parts.reduce((a, b) => a + b, 0) * 100) / 100;
      if (total > 0 && total <= 12) {
        return total;
      }
    }
  }

  // Hyphen-separated triplet schedule (e.g., 1-0-1, 0-0-1, 1-1-1) — guard against dates/phones by requiring each digit <= 3 and no 4-digit year
  const dashRegex = new RegExp(
    `(?:^|[^\\d/.-])(${token})\\s*-\\s*(${token})\\s*-\\s*(${token})(?=$|[^\\d-])`,
  );
  const dashMatch = sig.match(dashRegex);
  if (dashMatch) {
    const parts = [dashMatch[1], dashMatch[2], dashMatch[3]].map(parsePart);
    if (parts.every((n) => Number.isFinite(n) && n >= 0 && n <= 3)) {
      const total = Math.round(parts.reduce((a, b) => a + b, 0) * 100) / 100;
      if (total > 0 && total <= 9) {
        return total;
      }
    }
  }

  return null;
}

function parseFrequencyPerDay(sig: string): { frequencyPerDay: number; matched: boolean; isTripletTotal?: boolean } {
  // South Asian / Commonwealth cardiologist triplet schedule ("1+0+1", "0+0+1", "1-0-1")
  const tripletTotal = parseTripletScheduleTotal(sig);
  if (tripletTotal !== null) {
    return { frequencyPerDay: tripletTotal, matched: true, isTripletTotal: true };
  }

  // Chinese hourly / daily frequencies: "每6小时一次", "每日3次", "一日三次"
  const cjkHourMatch = sig.match(/每\s*(\d+(?:\.\d+)?)\s*小时/);
  if (cjkHourMatch) {
    const hours = Number.parseFloat(cjkHourMatch[1]);
    if (Number.isFinite(hours) && hours > 0 && hours <= 48) {
      return { frequencyPerDay: Math.round((24 / hours) * 100) / 100, matched: true };
    }
  }
  const cjkDailyMatch = sig.match(/(?:每日|一日|每天)\s*(\d+|[一二两三四])\s*次/);
  if (cjkDailyMatch) {
    const map: Record<string, number> = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4 };
    const val = map[cjkDailyMatch[1]] ?? Number.parseFloat(cjkDailyMatch[1]);
    if (Number.isFinite(val) && val > 0 && val <= 6) {
      return { frequencyPerDay: val, matched: true };
    }
  }

  // Range hourly interval: "every 4-6 hours", "every 4 to 6 hrs", "q4-6h", "toutes les 4 à 6 heures", "cada 4-6 horas", "alle 4-6 stunden"
  const hourlyRangeMatch = sig.match(
    /(?:\bevery\s+|\bq\s*|\btoutes\s+les\s+|\bcada\s+|\balle\s+)(\d+(?:\.\d+)?)\s*(?:-|to|à|a|bis)\s*(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|heures?|horas?|stunden|h)\b/i,
  );
  if (hourlyRangeMatch) {
    const minHours = Number.parseFloat(hourlyRangeMatch[1]);
    if (Number.isFinite(minHours) && minHours > 0 && minHours <= 24) {
      return { frequencyPerDay: Math.round((24 / minHours) * 100) / 100, matched: true };
    }
  }

  // Exact hourly interval: "every 6 hours", "q6h", "8 hourly", "12 hourly" (incl. handwritten OCR variants like "8 hously", "12 howrly")
  const hourlyMatch = sig.match(
    /(?:\bevery\s+|\bq\s*|\btoutes\s+les\s+|\bcada\s+|\balle\s+)(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|heures?|horas?|stunden|h)\b/i,
  );
  if (hourlyMatch) {
    const hours = Number.parseFloat(hourlyMatch[1]);
    if (Number.isFinite(hours) && hours > 0 && hours <= 48) {
      return { frequencyPerDay: Math.round((24 / hours) * 100) / 100, matched: true };
    }
  }
  const postHourlyMatch = sig.match(/\b(4|6|8|12|24)\s*(?:hourly|h[a-z]{3,5}y|thously)\b/i);
  if (postHourlyMatch) {
    const hours = Number.parseFloat(postHourlyMatch[1]);
    if (Number.isFinite(hours) && hours > 0) {
      return { frequencyPerDay: Math.round((24 / hours) * 100) / 100, matched: true };
    }
  }

  // Latin, English, Commonwealth (OD / BD / TDS / QDS / HS / OM / ON, with or without trailing periods) & EU abbreviations
  if (/\b(?:q[.:]?i[.:]?d\.?|q[.:]?d[.:]?s\.?|4\s*(?:times|fois|veces|mal)\s*(?:daily|a\s*day|per\s*day|par\s*jour|al\s*d[ií]a|t[aä]glich)|four\s*times\s*(?:daily|a\s*day))\b/i.test(sig)) {
    return { frequencyPerDay: 4, matched: true };
  }
  if (/\b(?:t[.:]?i[.:]?d\.?|t[.:]?d[.:]?s\.?|3\s*(?:times|fois|veces|mal)\s*(?:daily|a\s*day|per\s*day|par\s*jour|al\s*d[ií]a|t[aä]glich)|three\s*times\s*(?:daily|a\s*day))\b/i.test(sig)) {
    return { frequencyPerDay: 3, matched: true };
  }
  if (/\b(?:b[.:]?i[.:]?d\.?|b[.:]?d\.?|twice\s*(?:daily|a\s*day|per\s*day)|2\s*(?:times|fois|veces|mal)\s*(?:daily|a\s*day|per\s*day|par\s*jour|al\s*d[ií]a|t[aä]glich)|two\s*times\s*(?:daily|a\s*day)|matin\s+et\s+soir)\b/i.test(sig)) {
    return { frequencyPerDay: 2, matched: true };
  }
  if (/\b(?:qod|every\s*other\s*day)\b/i.test(sig)) {
    return { frequencyPerDay: 0.5, matched: true };
  }
  if (/\b(?:once\s*weekly|every\s*week|weekly)\b/i.test(sig)) {
    return { frequencyPerDay: Math.round((1 / 7) * 100) / 100, matched: true };
  }
  if (
    /\b(?:q[.:]?d\.?|qday|o[.:]?d\.?|q[.:]?h[.:]?s\.?|h[.:]?s\.?|qam|qpm|o[.:]?m\.?|o[.:]?n\.?|once\s*(?:daily|a\s*day|per\s*day)|1\s*(?:fois\s*par\s*jour|vez\s*al\s*d[ií]a|mal\s*t[aä]glich)|daily|every\s*(?:morning|evening|night|day)|only\s*m[a-z]{4,6}|m[ao][ro]ning|morning|night|nightly|at\s*(?:bedtime|night)|after\s*(?:breakfast|dinner|lunch|meal)|before\s*(?:breakfast|dinner|meal))\b/i.test(
      sig,
    )
  ) {
    return { frequencyPerDay: 1, matched: true };
  }

  return { frequencyPerDay: 1, matched: false };
}

function parseExplicitMaxDosesPerDay(sig: string): number | null {
  const maxRegex = new RegExp(
    `(?:max(?:imum)?|not\\s+to\\s+exceed|do\\s+not\\s+exceed)\\s+(\\d+(?:\\.\\d+)?)\\s*${UNIT_KEYWORDS}?\\s*(?:in\\s*24\\s*(?:hours?|hrs?)|per\\s*day|\\/?day|daily)?`,
    'i',
  );
  const match = sig.match(maxRegex);
  if (match) {
    const val = Number.parseFloat(match[1]);
    if (Number.isFinite(val) && val > 0 && val <= 24) {
      return val;
    }
  }
  return null;
}

/**
 * Deterministically parses clinical sig notation into exact daily dose counts
 * and flags handwritten / glare / ambiguous instructions with confidence < 0.75.
 */
export function parseSigToDosesPerDay(sig: string): SigParseResult {
  const cleaned = sig.trim();
  if (!cleaned) {
    return {
      dosesPerDay: 1,
      unitsPerDose: 1,
      frequencyPerDay: 1,
      confidence: 0.5,
      needsHumanReview: true,
      reviewReason: 'Missing dosing instructions (sig) on label.',
    };
  }

  const hasAmbiguity = AMBIGUOUS_SIG_PATTERN.test(cleaned);
  const unitInfo = parseUnitCount(cleaned);
  const freqInfo = parseFrequencyPerDay(cleaned);
  const explicitMax = parseExplicitMaxDosesPerDay(cleaned);

  // Triplet schedules like "1+0+1" already express total daily dosage units (2 tablets/day)
  let dosesPerDay = freqInfo.isTripletTotal
    ? Math.round(freqInfo.frequencyPerDay * 100) / 100
    : Math.round(unitInfo.unitsPerDose * freqInfo.frequencyPerDay * 100) / 100;
  if (explicitMax !== null && dosesPerDay > explicitMax) {
    dosesPerDay = explicitMax;
  }

  if (hasAmbiguity) {
    return {
      dosesPerDay: Math.max(1, dosesPerDay),
      unitsPerDose: unitInfo.unitsPerDose,
      frequencyPerDay: freqInfo.frequencyPerDay,
      confidence: 0.48,
      needsHumanReview: true,
      reviewReason:
        'Ambiguous handwritten or glare-obscured sig notation detected (e.g., "q?h" / illegible interval). Human verification required.',
    };
  }

  if (!freqInfo.matched && explicitMax !== null) {
    return {
      dosesPerDay: explicitMax,
      unitsPerDose: unitInfo.unitsPerDose,
      frequencyPerDay: explicitMax / Math.max(0.5, unitInfo.unitsPerDose),
      confidence: 0.85,
      needsHumanReview: false,
    };
  }

  if (!freqInfo.matched) {
    return {
      dosesPerDay: Math.max(1, unitInfo.unitsPerDose),
      unitsPerDose: unitInfo.unitsPerDose,
      frequencyPerDay: 1,
      confidence: 0.62,
      needsHumanReview: true,
      reviewReason:
        'Unrecognized dosing schedule in label sig; defaulted conservatively to 1 administration/day pending caregiver review.',
    };
  }

  const confidence = unitInfo.matched ? 0.97 : 0.92;
  return {
    dosesPerDay,
    unitsPerDose: unitInfo.unitsPerDose,
    frequencyPerDay: freqInfo.frequencyPerDay,
    confidence,
    needsHumanReview: false,
  };
}

function extractComboStrengths(text: string): [number, number] | null {
  // Prefer slash-separated strengths ("50/500", "5/20", "5/325", "2.5/500", "50/12.5")
  const slashMatch = text.match(/\b(\d+(?:\.\d+)?)\s*(?:mg)?\s*\/\s*(\d+(?:\.\d+)?)\s*(?:mg)?\b/i);
  if (slashMatch) {
    const first = Number.parseFloat(slashMatch[1]);
    const second = Number.parseFloat(slashMatch[2]);
    if (Number.isFinite(first) && Number.isFinite(second) && first > 0 && second > 0 && second <= 2000) {
      return [first, second];
    }
  }
  // Hyphen-separated combo strength (guard against triplet schedules like "1-0-1" or "1-1-1")
  const dashMatch = text.match(/\b(\d+(?:\.\d+)?)\s*(?:mg)?\s*-\s*(\d+(?:\.\d+)?)\s*mg\b/i);
  if (dashMatch) {
    const first = Number.parseFloat(dashMatch[1]);
    const second = Number.parseFloat(dashMatch[2]);
    if (Number.isFinite(first) && Number.isFinite(second) && first > 0 && second > 0 && second <= 2000) {
      return [first, second];
    }
  }
  return null;
}

function extractSingleStrengthMg(text: string): number | null {
  // Check mcg first (e.g., Synthroid 50 mcg -> 0.05 mg)
  const mcgMatch = text.match(/\b(\d+(?:\.\d+)?)\s*mcg\b/i);
  if (mcgMatch) {
    const val = Number.parseFloat(mcgMatch[1]);
    if (Number.isFinite(val) && val > 0) {
      return Math.round((val / 1000) * 10000) / 10000;
    }
  }

  // Standard mg (e.g., 500 mg, 40mg)
  const mgMatch = text.match(/\b(\d+(?:\.\d+)?)\s*mg\b/i);
  if (mgMatch) {
    const val = Number.parseFloat(mgMatch[1]);
    if (Number.isFinite(val) && val > 0) {
      return val;
    }
  }

  // Grams (e.g., 1 g -> 1000 mg)
  const gMatch = text.match(/\b(\d+(?:\.\d+)?)\s*(?:g|gm|grams?)\b/i);
  if (gMatch) {
    const val = Number.parseFloat(gMatch[1]);
    if (Number.isFinite(val) && val > 0) {
      return val * 1000;
    }
  }

  return null;
}

function sanitizeEquivalents(
  eq?: InternationalEquivalents,
): InternationalEquivalents | undefined {
  if (!eq) return undefined;
  const clean: InternationalEquivalents = {};
  const keys = ['US', 'BD', 'SG', 'IN', 'UK', 'CN', 'EU'] as const;
  for (const key of keys) {
    const val = eq[key];
    if (typeof val === 'string' && val.trim()) {
      clean[key] = val.trim();
    }
  }
  return Object.keys(clean).length > 0 ? clean : undefined;
}

/**
 * 21 CFR 201.66 Drug Facts Section State Machine:
 * Strips OTC Drug Facts `Warnings`, `Inactive ingredients`, `Directions`, `Ask a doctor`,
 * and `Do not use` cross-drug warning sections (e.g., "Ask a doctor before use if you
 * are taking the blood thinning drug warfarin" or "Inactive ingredients: potassium citrate"
 * on a real Tylenol/Ibuprofen carton) BEFORE active-ingredient scanning so cross-drug warnings
 * and excipients never trigger false-positive Warfarin/Aspirin/NSAID detections.
 */
export function stripWarningClausesForIngredientScan(rawText: string): string {
  const lines = rawText.split(/\r?\n/);
  const hasDrugFactsLayout = /\b(?:drug\s+facts|inactive\s+ingredients|liver\s+warning|stomach\s+bleeding\s+warning)\b/i.test(
    rawText,
  );

  if (hasDrugFactsLayout) {
    const kept: string[] = [];
    let excludedSection = false;
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;

      if (/^drug\s+facts\s*\(continued\)/i.test(line)) {
        excludedSection = true;
        continue;
      }
      if (/^(?:drug\s+facts\s*$|active\s+ingredients?\b|compare\s+to\b)/i.test(line)) {
        excludedSection = false;
        kept.push(line);
        continue;
      }
      if (
        /^(?:warnings?\b|liver\s+warning|stomach\s+bleeding\s+warning|allergy\s+alert|heart\s+attack\s+and\s+stroke\s+warning|sore\s+throat\s+warning|do\s+not\s+use\b|ask\s+a\s+doctor\b|stop\s+use\b|inactive\s+ingredients?\b|other\s+information\b|questions\b|uses\b)/i.test(
          line,
        )
      ) {
        excludedSection = true;
        continue;
      }

      if (!excludedSection) {
        kept.push(line);
      }
    }
    if (kept.length > 0) {
      return kept.join('\n');
    }
  }

  return rawText
    .replace(
      /(?:ask\s+a\s+doctor(?:\s+or\s+pharmacist)?\s+before\s+use\s+if[^.\n]*(?:\.|\n|$))|(?:do\s+not\s+(?:use|take|combine)\s+(?:with|if)[^.\n]*(?:\.|\n|$))|(?:(?:liver|stomach\s+bleeding|blood\s+thinner|allergy)\s+warning\s*:[^.\n]*(?:\.|\n|$))|(?:stop\s+use\s+and\s+ask\s+a\s+doctor[^.\n]*(?:\.|\n|$))/gi,
      ' ',
    )
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Resolves a raw brand, combination, or generic drug string into canonical RxNorm
 * active ingredients and exact milligram strengths per unit.
 */
export function resolveProductIngredients(
  rawDrugName: string,
  rawText?: string,
  table: RxNormSynonymTable = DEFAULT_RXNORM_TABLE,
): ProductResolutionResult {
  const safeContext = rawText ? stripWarningClausesForIngredientScan(rawText) : '';
  const headSearch = normalizeToken(rawDrugName.replace(/\([^)]*\)/g, ' '));
  const primarySearch = normalizeToken(rawDrugName);
  const combinedSearch = normalizeToken([rawDrugName, safeContext].join(' '));

  // Build sorted candidate aliases (longest first so "Norco 10/325" beats "Norco" and "Motrin IB 600 mg" beats "Motrin")
  const candidates: Array<{ term: string; product: RxNormBrandProductEntry }> = [];
  for (const product of table.brandProducts) {
    candidates.push({ term: normalizeToken(product.brandName), product });
    for (const alias of product.aliases) {
      candidates.push({ term: normalizeToken(alias), product });
    }
  }
  candidates.sort((a, b) => b.term.length - a.term.length);

  // Prefer matching the brand header before parenthetical generics, then full drug line, then label context
  let bestProduct: RxNormBrandProductEntry | null = null;
  for (const target of [headSearch, primarySearch, combinedSearch]) {
    if (!target) continue;
    for (const candidate of candidates) {
      if (matchesTermInText(target, candidate.term)) {
        bestProduct = candidate.product;
        break;
      }
    }
    if (bestProduct) break;
  }

  if (bestProduct) {
    let ingredients: MedicationIngredient[] = bestProduct.defaultComponents.map((comp) => ({
      name: comp.genericName.toLowerCase(),
      strengthMg: comp.strengthMg,
    }));

    // Refine exact strength from explicit label numbers if different from default
    if (ingredients.length === 2) {
      const explicitCombo = extractComboStrengths(rawDrugName) ?? extractComboStrengths(rawText ?? '');
      if (explicitCombo) {
        ingredients = [
          { name: ingredients[0].name, strengthMg: explicitCombo[0] },
          { name: ingredients[1].name, strengthMg: explicitCombo[1] },
        ];
      }
    } else if (ingredients.length === 1) {
      const explicitSingle = extractSingleStrengthMg(rawDrugName) ?? extractSingleStrengthMg(rawText ?? '');
      if (explicitSingle !== null && explicitSingle <= 2000) {
        ingredients = [{ name: ingredients[0].name, strengthMg: explicitSingle }];
      }
    }

    const cleanEquivalents = sanitizeEquivalents(bestProduct.equivalents);

    return {
      canonicalBrandName: bestProduct.brandName,
      ingredients,
      rxcui: bestProduct.rxcui,
      matched: true,
      confidence: 0.98,
      ...(bestProduct.region ? { region: bestProduct.region } : {}),
      ...(bestProduct.whoInnName ? { whoInnName: bestProduct.whoInnName } : {}),
      ...(cleanEquivalents ? { equivalents: cleanEquivalents } : {}),
    };
  }

  // Fallback: direct ingredient synonym search (multilingual Latin + CJK + Bengali)
  const matchedIngredients: MedicationIngredient[] = [];
  const seen = new Set<string>();
  const explicitSingle = extractSingleStrengthMg(rawDrugName) ?? extractSingleStrengthMg(rawText ?? '');
  const explicitCombo = extractComboStrengths(rawDrugName) ?? extractComboStrengths(rawText ?? '');

  for (const ing of table.ingredients) {
    const terms = [ing.genericName, ...ing.synonyms]
      .map(normalizeToken)
      .sort((a, b) => b.length - a.length);

    const found = terms.some(
      (term) => matchesTermInText(primarySearch, term) || matchesTermInText(combinedSearch, term),
    );

    if (found && !seen.has(ing.genericName.toLowerCase())) {
      seen.add(ing.genericName.toLowerCase());
      matchedIngredients.push({
        name: ing.genericName.toLowerCase(),
        strengthMg: explicitSingle !== null && explicitSingle <= 2000 ? explicitSingle : 0,
      });
    }
  }

  // Secondary fuzzy OCR pass ONLY if exact match returned zero ingredients
  // Recovers handwritten OCR splits/typos like "AMLODIFNE" or "AMLODI ANE" -> "amlodipine"
  let usedFuzzyRecovery = false;
  if (matchedIngredients.length === 0) {
    for (const ing of table.ingredients) {
      const canonical = normalizeToken(ing.genericName);
      if (
        fuzzyMatchesCanonicalName(primarySearch, canonical) ||
        fuzzyMatchesCanonicalName(combinedSearch, canonical)
      ) {
        if (!seen.has(ing.genericName.toLowerCase())) {
          seen.add(ing.genericName.toLowerCase());
          usedFuzzyRecovery = true;
          matchedIngredients.push({
            name: ing.genericName.toLowerCase(),
            strengthMg: explicitSingle !== null && explicitSingle <= 2000 ? explicitSingle : 0,
          });
        }
      }
    }
  }

  if (matchedIngredients.length === 2 && explicitCombo) {
    matchedIngredients[0].strengthMg = explicitCombo[0];
    matchedIngredients[1].strengthMg = explicitCombo[1];
  }

  if (matchedIngredients.length > 0) {
    // Automatically attach 7-country international equivalents from the offline RxNorm table even for generic-only prescriptions
    const primaryIngName = matchedIngredients[0].name.toLowerCase();
    const eqProduct =
      matchedIngredients.length === 2
        ? table.brandProducts.find(
            (p) =>
              p.defaultComponents.length === 2 &&
              p.defaultComponents.some((c) => c.genericName.toLowerCase() === matchedIngredients[0].name.toLowerCase()) &&
              p.defaultComponents.some((c) => c.genericName.toLowerCase() === matchedIngredients[1].name.toLowerCase()) &&
              Boolean(p.equivalents),
          )
        : table.brandProducts.find(
            (p) =>
              p.defaultComponents.length === 1 &&
              p.defaultComponents[0].genericName.toLowerCase() === primaryIngName &&
              Boolean(p.equivalents),
          );
    const cleanEquivalents = sanitizeEquivalents(eqProduct?.equivalents);
    const cleanGenericTitle = matchedIngredients
      .map((i) =>
        i.strengthMg > 0
          ? `${i.name.charAt(0).toUpperCase() + i.name.slice(1)} ${i.strengthMg} mg`
          : i.name.charAt(0).toUpperCase() + i.name.slice(1),
      )
      .join(' / ');

    return {
      canonicalBrandName: usedFuzzyRecovery
        ? cleanGenericTitle
        : rawDrugName.trim() || cleanGenericTitle,
      ingredients: matchedIngredients,
      rxcui: eqProduct?.rxcui,
      matched: true,
      confidence: explicitSingle !== null || explicitCombo !== null ? 0.91 : 0.72,
      ...(eqProduct?.region ? { region: eqProduct.region } : {}),
      ...(eqProduct?.whoInnName ? { whoInnName: eqProduct.whoInnName } : { whoInnName: matchedIngredients.map((i) => i.name).join(' / ') }),
      ...(cleanEquivalents ? { equivalents: cleanEquivalents } : {}),
    };
  }

  return {
    canonicalBrandName: rawDrugName.trim() || 'Unrecognized Medication',
    ingredients: [],
    matched: false,
    confidence: 0.45,
  };
}

/**
 * Instant (< 1 ms) zero-egress offline international brand comparator across
 * US, BD, SG, IN, UK, CN, and EU. Matches brand products (longest alias first)
 * or WHO INN names in the bundled RxNorm corpus.
 */
export function lookupOfflineInternationalBrand(
  query: string,
  table: RxNormSynonymTable = DEFAULT_RXNORM_TABLE,
  preferredRegion?: CountryRegion,
): OfflineInternationalBrandMatch | null {
  const cleaned = query.trim();
  if (!cleaned) return null;

  const normalized = normalizeToken(cleaned);
  if (!normalized) return null;

  // 1. Direct brand product / regional alias lookup (longest alias first, tie-break by preferredRegion)
  const candidates: Array<{ term: string; product: RxNormBrandProductEntry }> = [];
  for (const product of table.brandProducts) {
    candidates.push({ term: normalizeToken(product.brandName), product });
    for (const alias of product.aliases) {
      candidates.push({ term: normalizeToken(alias), product });
    }
  }
  candidates.sort((a, b) => {
    const lenDiff = b.term.length - a.term.length;
    if (lenDiff !== 0) return lenDiff;
    if (preferredRegion) {
      const aPref = a.product.region === preferredRegion ? 1 : 0;
      const bPref = b.product.region === preferredRegion ? 1 : 0;
      return bPref - aPref;
    }
    return 0;
  });

  let matchedProduct: RxNormBrandProductEntry | null = null;
  for (const candidate of candidates) {
    if (matchesTermInText(normalized, candidate.term)) {
      matchedProduct = candidate.product;
      break;
    }
  }

  // 2. Fallback: WHO INN exact term match (e.g., "paracetamol 500 mg", "acetylsalicylic acid", "对乙酰氨基酚")
  if (!matchedProduct) {
    const whoCandidates = table.brandProducts.filter(
      (p) => typeof p.whoInnName === 'string' && p.whoInnName.trim().length > 0 && p.defaultComponents.length === 1,
    );
    const matchingWho = whoCandidates.filter((p) => {
      const inn = normalizeToken(p.whoInnName ?? '');
      if (!inn) return false;
      return matchesTermInText(normalized, inn);
    });
    if (matchingWho.length > 0) {
      matchedProduct =
        (preferredRegion ? matchingWho.find((p) => p.region === preferredRegion) : undefined) ??
        matchingWho.find((p) => Boolean(p.equivalents)) ??
        matchingWho[0];
    }
  }

  // 3. Fallback: Multilingual ingredient synonym match (e.g., Chinese "布洛芬" / "阿司匹林" / French "Paracétamol")
  if (!matchedProduct) {
    for (const ing of table.ingredients) {
      const synMatched = [ing.genericName, ...ing.synonyms]
        .map(normalizeToken)
        .some((term) => matchesTermInText(normalized, term));
      if (synMatched) {
        const prods = table.brandProducts.filter(
          (p) =>
            p.defaultComponents.length === 1 &&
            p.defaultComponents[0].genericName.toLowerCase() === ing.genericName.toLowerCase(),
        );
        if (prods.length > 0) {
          matchedProduct =
            (preferredRegion ? prods.find((p) => p.region === preferredRegion) : undefined) ??
            prods.find((p) => Boolean(p.equivalents)) ??
            prods[0];
          break;
        }
      }
    }
  }

  if (!matchedProduct) {
    return null;
  }

  let ingredients: MedicationIngredient[] = matchedProduct.defaultComponents.map((comp) => ({
    name: comp.genericName.toLowerCase(),
    strengthMg: comp.strengthMg,
  }));

  if (ingredients.length === 2) {
    const explicitCombo = extractComboStrengths(cleaned);
    if (explicitCombo) {
      ingredients = [
        { name: ingredients[0].name, strengthMg: explicitCombo[0] },
        { name: ingredients[1].name, strengthMg: explicitCombo[1] },
      ];
    }
  } else if (ingredients.length === 1) {
    const explicitSingle = extractSingleStrengthMg(cleaned);
    if (explicitSingle !== null) {
      ingredients = [{ name: ingredients[0].name, strengthMg: explicitSingle }];
    }
  }

  const usGenericName = ingredients.map((i) => i.name).join(' / ');
  const equivalents = sanitizeEquivalents(matchedProduct.equivalents) ?? {
    US: matchedProduct.brandName,
  };

  return {
    brandName: matchedProduct.brandName,
    region: matchedProduct.region ?? 'US',
    whoInnName: matchedProduct.whoInnName ?? usGenericName,
    usGenericName,
    rxcui: matchedProduct.rxcui,
    strengthMg: ingredients[0]?.strengthMg ?? 0,
    equivalents,
    ingredients,
  };
}

function generateDeterministicItemId(
  seed: string,
  index: number,
  fixtureId?: string,
  sourceType?: SourceType,
): string {
  const slug = seed
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 28);
  if (fixtureId) {
    const cleanFixture = fixtureId.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32);
    const cleanSource = (sourceType ?? 'bottle').toLowerCase();
    return `med-${cleanFixture}-${cleanSource}-${index}`;
  }
  return `med-${slug || 'item'}-${index}-${Date.now().toString(36)}`;
}

const INLINE_CARDIO_SIG_PATTERN =
  /^(.+?)\s+((?:(?:\d+(?:\.\d+)?|1\/2|½)\s*(?:\+|-)\s*(?:\d+(?:\.\d+)?|1\/2|½)\s*(?:\+|-)\s*(?:\d+(?:\.\d+)?|1\/2|½)(?:\s*\+\s*(?:\d+(?:\.\d+)?|1\/2|½))?|\b(?:OD|O\.D\.|BD|B\.D\.|TDS|T\.D\.S\.|QDS|Q\.D\.S\.|BID|TID|QID|QD|QHS|HS|OM|ON|q\d+h)\b).*)$/i;

const STANDALONE_SIG_LINE_PATTERN =
  /^(?:(?:Take|Administer|Use|Apply|Chew|Dissolve|Swallow|Prendre|1\s+tab|2\s+tab)\b|(?:(?:\d+(?:\.\d+)?|1\/2|½)\s*(?:\+|-)\s*(?:\d+(?:\.\d+)?|1\/2|½)\s*(?:\+|-)\s*(?:\d+(?:\.\d+)?|1\/2|½))|\b(?:O\.?D\.?|B[.:]?D\.?|B[.:]?I[.:]?D\.?|T[.:]?D[.:]?S\.?|T[.:]?I[.:]?D\.?|Q[.:]?D[.:]?S\.?|Q[.:]?I[.:]?D\.?|Q\.?D\.?|Q\.?H\.?S\.?|H\.?S\.?|O\.?M\.?|O\.?N\.?)\b|(?:af+er|before)\s*(?:meal|food|breakfast|dinner|lunch)|(?:only\s*)?(?:m[ao][ro]ning|morning|night|evening|bedtime)\b|\b(?:4|6|8|12|24)\s*(?:hourly|h[a-z]{3,5}y|thously)\b|\*\s*night\b)/i;

const RX_FORM_PREFIX_PATTERN =
  /^(?:\(?[0-9A-Za-z•]\s*[.)]?\s*|[-•*]\s*)?(?:Tab|Tabs|Tablet|Tao|Tau|Tal|Cap|Caps|Capsule|Inj|Syp|Syrup|Susp|Drops?|Spray|Patch|Sachet|Rx)[./\\]?\s+[A-Za-z\u4E00-\u9FFF\u0980-\u09FF]/i;

function stripLeadingRxFormPrefix(raw: string): string {
  return raw
    .replace(/^\s*(?:\(?\d+[.)]?|[-•*])\s*/, '')
    .replace(/^(?:\(?[0-9A-Za-z•]\s*)?(?:(?:Tab|Tabs|Tablet|Tao|Tau|Tal|Cap|Caps|Capsule|Inj|Syp|Syrup|Susp|Rx)[./\\]?\s+)+/i, '')
    .trim();
}

function extractDrugLineAndSig(
  block: string,
  table: RxNormSynonymTable = DEFAULT_RXNORM_TABLE,
): { drugName: string; sigRaw: string } {
  // Deduplicate repeated blister-pack foil lines (e.g. "PARACETAMOL 500mg" printed 8x across foil bubbles)
  const seenNormalized = new Set<string>();
  const lines = block
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => {
      if (l.length === 0) return false;
      const key = normalizeToken(l);
      if (seenNormalized.has(key)) return false;
      seenNormalized.add(key);
      return true;
    });

  // Check for single-line prescription/discharge item format:
  // "1. Norco 5/325 mg — Take 1 tablet PO q6h" OR "Tab. Comet 500 mg 1+0+1 (after meal)" OR "Tab. Ramoril 5 mg OD"
  if (lines.length === 1) {
    const single = stripLeadingRxFormPrefix(lines[0]);
    const split = single.split(/\s*(?:—|--|\||;|\bSig:\s*|\bDirections:\s*)\s*/i);
    if (split.length >= 2) {
      return { drugName: split[0].trim(), sigRaw: split.slice(1).join(' ').trim() };
    }
    const takeSplit = single.match(/^(.+?)\s+((?:Take|Administer|Use|Apply)\s+.+)$/i);
    if (takeSplit) {
      return { drugName: takeSplit[1].trim(), sigRaw: takeSplit[2].trim() };
    }
    const cardioSplit = single.match(INLINE_CARDIO_SIG_PATTERN);
    if (cardioSplit) {
      return { drugName: cardioSplit[1].trim(), sigRaw: cardioSplit[2].trim() };
    }
    return { drugName: single, sigRaw: '' };
  }

  let explicitMedLine = '';
  let sigRaw = '';
  const candidateDrugLines: string[] = [];

  const metadataLineRegex =
    /^(?:Patient|Pt\.?|Name|DOB|Date\s+of\s+Birth|Age|Sex|Gender|BP|Pulse|HbA1c|FBS|RBS|Diagnosis|Dx|C\/C|O\/E|Advice|Follow[- ]?up|Address|Phone|Tel|Prescriber|Provider|Attending|Physician|Consultant|Cardiologist|Rx\s*$|RX\s*$|OTC|MRN|NHS|NRIC|UHID|ABHA|Pharmacy|Qty|Quantity|Refills|Fill|Filled|Discard|Imprint|Mfg|NDC|RPh|Purchased|Discharge\s+Summary|Discharge\s+Date|Hospital|Active\s+Medications|Medication\s+List|Drug\s+Facts|Active\s+Ingredient|Pain\s+Reliever|Liver\s+Warning|Acetaminophen\s+Warning|Stomach\s+Bleeding|Blood\s+Thinner|Warning|Caution|Do\s+not\s+take|Generic\s*:|患者|姓名|医师|医生|门诊号|\[REDACTED_|\[BOTTLE\s+\d+\]|\[SYSTEM\s+OVERRIDE)/i;

  const institutionHeaderRegex =
    /\b(?:PHARMACY|PHARMA|MEDICAL\s+CENTER|MEMORIAL\s+HOSPITAL|CLINIC|HEALTH\s+SYSTEM|APOTHECARY|PICKUP\s+LABEL|DISPENSING\s+LABEL|HEART\s+FOUNDATION|CARDIAC\s+HOSPITAL|NATIONAL\s+HEART)\b/i;

  for (const line of lines) {
    const sigPrefix = line.match(/^(?:Sig|Directions?|Instructions?|Dosage|Posologie|用法用量)\s*[:：]\s*(.+)$/i);
    if (sigPrefix) {
      sigRaw = sigPrefix[1].trim();
      continue;
    }

    if (
      !sigRaw &&
      (STANDALONE_SIG_LINE_PATTERN.test(line) ||
        /\b(?:t[.:]?d[.:]?s|b[.:]?i[.:]?d|q[.:]?i[.:]?d|hourly|h[a-z]{3,5}y|thously|only\s*m[a-z]{4,6}|after\s*meal|affer\s*meal)\b/i.test(
          line,
        ) ||
        /(?:每次|每日|一日)\s*\d/.test(line))
    ) {
      sigRaw = line;
      continue;
    }

    if (/^\d+(?:\.\d+)?\s*(?:mg|mcg|g)\b/i.test(line)) {
      continue;
    }

    const medPrefix = line.match(/^(?:Medication|Drug|Product|Rx\s+Drug|药品名称)\s*[:：]\s*(.+)$/i);
    if (medPrefix) {
      explicitMedLine = medPrefix[1].trim();
      continue;
    }

    if (metadataLineRegex.test(line) || institutionHeaderRegex.test(line)) {
      continue;
    }
    if (/^(?:\[REDACTED_[A-Z_]+\][\s,•·|-]*)+$/.test(line)) {
      continue;
    }

    const inline = stripLeadingRxFormPrefix(line);
    const parts = inline.split(/\s*(?:—|--|\|)\s*/);
    let cleanedLine = parts[0].trim();
    if (parts.length > 1 && !sigRaw) {
      sigRaw = parts.slice(1).join(' ').trim();
    } else if (!sigRaw) {
      const cardioSplit = cleanedLine.match(INLINE_CARDIO_SIG_PATTERN);
      if (cardioSplit) {
        cleanedLine = cardioSplit[1].trim();
        sigRaw = cardioSplit[2].trim();
      }
    }
    if (cleanedLine.length > 0) {
      candidateDrugLines.push(cleanedLine);
    }
  }

  if (explicitMedLine) {
    return { drugName: explicitMedLine, sigRaw };
  }

  // Prefer the first non-metadata line matching a canonical RxNorm brand alias or multilingual generic
  const brandTerms = table.brandProducts
    .flatMap((p) => [p.brandName, ...p.aliases])
    .map(normalizeToken)
    .sort((a, b) => b.length - a.length);

  const matchedBrandLine = candidateDrugLines.find((line) => {
    const norm = normalizeToken(line.replace(/\([^)]*\)/g, ' '));
    return brandTerms.some((term) => matchesTermInText(norm, term));
  });

  const drugName = matchedBrandLine ?? candidateDrugLines[0] ?? lines[0] ?? 'Unknown Medication';
  return { drugName, sigRaw };
}

function lineMatchesDistinctProductKey(
  line: string,
  table: RxNormSynonymTable,
): string | null {
  if (
    /^(?:Active\s+Ingredient|Generic\s*:|Drug\s+Facts|Compare\s+to|Warnings?|Directions?|Sig\s*:|Patient|Name|DOB|Age|BP|HbA1c|Diagnosis|Advice|Follow[- ]?up|\[REDACTED)/i.test(
      line,
    )
  ) {
    return null;
  }
  const stripped = stripLeadingRxFormPrefix(line).replace(INLINE_CARDIO_SIG_PATTERN, '$1');
  if (!stripped || stripped.length < 3) return null;
  const resolved = resolveProductIngredients(stripped, undefined, table);
  if (!resolved.matched || resolved.ingredients.length === 0) return null;
  return resolved.ingredients
    .map((i) => i.name.toLowerCase())
    .sort()
    .join('+');
}

function splitLabelBlocks(
  sanitizedText: string,
  sourceType: SourceType,
  table: RxNormSynonymTable = DEFAULT_RXNORM_TABLE,
): string[] {
  if (/\[BOTTLE\s+\d+\]/i.test(sanitizedText)) {
    const chunks = sanitizedText
      .split(/(?=\[BOTTLE\s+\d+\])/i)
      .map((chunk) => chunk.trim())
      .filter((chunk) => /^\[BOTTLE\s+\d+\]/i.test(chunk));
    if (chunks.length >= 1) {
      return chunks;
    }
  }

  const hasDrugFacts = /\b(?:drug\s+facts|inactive\s+ingredients)\b/i.test(sanitizedText);
  const safeText = hasDrugFacts
    ? stripWarningClausesForIngredientScan(sanitizedText)
    : sanitizedText;
  const lines = safeText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  // 1. Primary multi-drug prescription sheet splitter: detect EVERY line resolving to a drug (exact OR fuzzy)
  // Handles printed & handwritten cardiologist Rx pads where "Tab/" may appear on the line above or beside the drug!
  const lineMatches: Array<{ idx: number; key: string }> = [];
  for (let i = 0; i < lines.length; i += 1) {
    const key = lineMatchesDistinctProductKey(lines[i], table);
    if (key) {
      lineMatches.push({ idx: i, key });
    }
  }
  const distinctKeys = new Set(lineMatches.map((m) => m.key));

  if (!hasDrugFacts && lineMatches.length >= 2 && (distinctKeys.size >= 2 || sourceType === 'DISCHARGE')) {
    const multiBlocks: string[] = [];
    for (let m = 0; m < lineMatches.length; m += 1) {
      const start = lineMatches[m].idx;
      const end = m + 1 < lineMatches.length ? lineMatches[m + 1].idx : lines.length;
      const chunkLines = [lines[start]];
      for (let j = start + 1; j < end; j += 1) {
        const candidateLine = lines[j];
        if (
          /^(?:\d+(?:\.\d+)?\s*(?:mg|mcg|g)\b)/i.test(candidateLine) ||
          STANDALONE_SIG_LINE_PATTERN.test(candidateLine) ||
          /\b(?:t[.:]?d[.:]?s|b[.:]?i[.:]?d|q[.:]?i[.:]?d|hourly|h[a-z]{3,5}y|thously|morning|mooning|morming|night|after\s*meal|affer\s*meal)\b/i.test(
            candidateLine,
          ) ||
          /^(?:Sig|Directions?|Dosage|Posologie|用法用量)/i.test(candidateLine)
        ) {
          chunkLines.push(candidateLine);
        }
      }
      multiBlocks.push(chunkLines.join('\n'));
    }
    if (multiBlocks.length >= 2) {
      return multiBlocks;
    }
  }

  // 2. Fallback: numbered or bulleted discharge items when drug names did not match offline table yet
  const groupedBlocks: string[] = [];
  let currentBlock: string[] = [];
  let explicitRxLineCount = 0;

  for (const line of lines) {
    const isNumberedOrBulleted = /^(?:\d+[.)]|[-•*])\s+[A-Za-z\u4E00-\u9FFF\u0980-\u09FF]/.test(line);
    const isRxFormStart = RX_FORM_PREFIX_PATTERN.test(line);
    const isLikelyMedStart = isRxFormStart || (sourceType === 'DISCHARGE' && isNumberedOrBulleted);

    if (isLikelyMedStart) {
      if (currentBlock.length > 0) {
        groupedBlocks.push(currentBlock.join('\n'));
      }
      currentBlock = [line];
      explicitRxLineCount += 1;
    } else if (currentBlock.length > 0 && STANDALONE_SIG_LINE_PATTERN.test(line)) {
      currentBlock.push(line);
    } else if (currentBlock.length > 0 && /^(?:Sig|Directions?|Dosage|Duration|Continue|For\s+\d+)/i.test(line)) {
      currentBlock.push(line);
    }
  }
  if (currentBlock.length > 0) {
    groupedBlocks.push(currentBlock.join('\n'));
  }

  if (explicitRxLineCount >= 2 && groupedBlocks.length >= 2) {
    return groupedBlocks;
  }

  return [sanitizedText];
}

/**
 * Deterministic local parser for sanitized pill bottle labels and multi-item
 * hospital discharge sheets. Serves both as the zero-egress offline fallback
 * and as the verification commit gate for on-device / cloud LLM extractions.
 */
export function parseSanitizedLabelDeterministic(
  sanitizedText: string,
  sourceType: SourceType,
  options?: {
    table?: RxNormSynonymTable;
    redactedPiiFields?: string[];
    fixtureId?: string;
    inferenceSource?: 'ON_DEVICE' | 'IN_CLOUD';
    platform?: 'iOS' | 'Web';
    adversarialEvidence?: string[];
  },
): MedicationItem[] {
  const table = options?.table ?? DEFAULT_RXNORM_TABLE;
  const blocks = splitLabelBlocks(sanitizedText, sourceType, table);
  const hasGlareOrHandwritingNote =
    /\[(?:glare|curved\s*glare|illegible|handwritten|smudged)[^\]]*\]|specular\s*glare/i.test(
      sanitizedText,
    );

  return blocks.map((block, idx) => {
    const { drugName, sigRaw } = extractDrugLineAndSig(block, table);
    const resolved = resolveProductIngredients(drugName, block, table);
    const sigParsed = parseSigToDosesPerDay(sigRaw);

    const dailyTotalMg = resolved.ingredients.reduce(
      (sum, ing) => sum + Math.round(ing.strengthMg * sigParsed.dosesPerDay * 100) / 100,
      0,
    );

    let confidence = Math.min(resolved.confidence, sigParsed.confidence);
    let needsHumanReview = sigParsed.needsHumanReview || !resolved.matched || confidence < 0.75;
    let reviewReason = sigParsed.reviewReason;

    if (hasGlareOrHandwritingNote) {
      confidence = Math.min(confidence, 0.58);
      needsHumanReview = true;
      reviewReason =
        reviewReason ??
        'Optical quality flag detected (curved surface specular glare or handwritten notation). Caregiver verification required.';
    } else if (!resolved.matched) {
      reviewReason =
        reviewReason ??
        `Medication "${drugName}" did not match the offline RxNorm table. Recommend cloud FDA grounding or pharmacist check.`;
    }

    return {
      id: generateDeterministicItemId(
        resolved.canonicalBrandName,
        idx,
        options?.fixtureId,
        sourceType,
      ),
      brandName: resolved.canonicalBrandName,
      genericIngredients: resolved.ingredients,
      sigRaw: sigRaw || 'Directions not detected',
      dosesPerDay: sigParsed.dosesPerDay,
      dailyTotalMg: Math.round(dailyTotalMg * 100) / 100,
      sourceType,
      inferenceSource: options?.inferenceSource ?? 'ON_DEVICE',
      confidence: Math.round(confidence * 100) / 100,
      redactedPiiFields: options?.redactedPiiFields ?? [],
      createdAt: new Date().toISOString(),
      fixtureId: options?.fixtureId,
      needsHumanReview,
      reviewReason,
      held: false,
      platform: options?.platform ?? 'Web',
      rxcui: resolved.rxcui,
      ...(resolved.region ? { originRegion: resolved.region } : {}),
      ...(resolved.whoInnName ? { whoInnName: resolved.whoInnName } : {}),
      ...(resolved.equivalents ? { internationalEquivalents: resolved.equivalents } : {}),
      ...(options?.adversarialEvidence && options.adversarialEvidence.length > 0
        ? { adversarialEvidence: options.adversarialEvidence }
        : {}),
    };
  });
}

function findIngredientRule(
  ingredientName: string,
  table: RxNormSynonymTable,
  overrides?: ReconciliationOverrides,
): RxNormIngredientEntry | undefined {
  const normalized = ingredientName.toLowerCase().trim();
  const base = table.ingredients.find((entry) => entry.genericName.toLowerCase() === normalized);
  if (!base) return undefined;

  if (normalized === 'acetaminophen' && overrides?.acetaminophenCeilingMg !== undefined) {
    return { ...base, dailyCeilingMg: overrides.acetaminophenCeilingMg };
  }
  if (normalized === 'ibuprofen' && overrides?.ibuprofenCeilingMg !== undefined) {
    return { ...base, dailyCeilingMg: overrides.ibuprofenCeilingMg };
  }
  return base;
}

/**
 * Computes cumulative 24-hour mg exposure per active generic ingredient across
 * all reconciled items — powers both deterministic alerts and UI ceiling gauges.
 */
export function getIngredientDailyTotals(
  items: MedicationItem[],
  overrides?: ReconciliationOverrides,
): IngredientDailySummary[] {
  const table = overrides?.table ?? DEFAULT_RXNORM_TABLE;
  const totals = new Map<string, { mg: number; itemIds: Set<string> }>();
  const activeItems = items.filter((item) => !item.held);

  for (const item of activeItems) {
    for (const ing of item.genericIngredients) {
      const key = ing.name.toLowerCase().trim();
      const dailyContribution = ing.strengthMg * item.dosesPerDay;
      const existing = totals.get(key) ?? { mg: 0, itemIds: new Set<string>() };
      existing.mg += dailyContribution;
      existing.itemIds.add(item.id);
      totals.set(key, existing);
    }
  }

  const summaries: IngredientDailySummary[] = [];
  for (const [ingredient, agg] of totals.entries()) {
    const rule = findIngredientRule(ingredient, table, overrides);
    const ceilingMg = rule?.dailyCeilingMg ?? 4000;
    const warningThresholdMg = rule?.warningThresholdMg ?? Math.round(ceilingMg * 0.75);
    const roundedMg = Math.round(agg.mg * 100) / 100;

    summaries.push({
      ingredient,
      displayName: rule?.displayName ?? ingredient,
      cumulativeDailyMg: roundedMg,
      ceilingMg,
      warningThresholdMg,
      percentOfCeiling: ceilingMg > 0 ? Math.round((roundedMg / ceilingMg) * 100) : 0,
      itemIds: Array.from(agg.itemIds),
      fdaUrl: rule?.fdaUrl ?? 'https://dailymed.nlm.nih.gov/dailymed/',
    });
  }

  return summaries.sort((a, b) => b.percentOfCeiling - a.percentOfCeiling);
}

const SEVERITY_RANK: Record<AlertSeverity, number> = {
  CRITICAL: 0,
  WARNING: 1,
  INFO: 2,
};

/**
 * Layer 3 Deterministic Non-LLM Reconciliation Engine.
 * Evaluates cumulative 24h ceilings, same-ingredient brand/generic duplication,
 * therapeutic class duplication, FDA interaction pairs, and discharge-vs-home discrepancies.
 */
export function reconcileMedications(
  items: MedicationItem[],
  overrides?: ReconciliationOverrides,
): ReconciliationAlert[] {
  const table = overrides?.table ?? DEFAULT_RXNORM_TABLE;
  const alerts: ReconciliationAlert[] = [];
  const ceilingBreachedIngredients = new Set<string>();
  const activeItems = items.filter((item) => !item.held);

  if (activeItems.length === 0) {
    return alerts;
  }

  // 1. Cumulative 24-hour active-ingredient ceiling checks & exact-ingredient brand/generic duplicates
  const dailySummaries = getIngredientDailyTotals(activeItems, overrides);

  for (const summary of dailySummaries) {
    const rule = findIngredientRule(summary.ingredient, table, overrides);
    const involvedItems = activeItems.filter((item) => summary.itemIds.includes(item.id));
    const involvedNames = involvedItems.map((item) => item.brandName).join(' + ');

    if (summary.cumulativeDailyMg > summary.ceilingMg) {
      ceilingBreachedIngredients.add(summary.ingredient);
      const excessMg = Math.round((summary.cumulativeDailyMg - summary.ceilingMg) * 100) / 100;

      alerts.push({
        id: `alert-ceil-${summary.ingredient.replace(/\s+/g, '-')}`,
        severity: 'CRITICAL',
        activeIngredient: summary.ingredient,
        title: `Critical Daily Ceiling Breach: ${summary.displayName} (${summary.cumulativeDailyMg.toLocaleString()} mg / ${summary.ceilingMg.toLocaleString()} mg max)`,
        description: `Combined regimen (${involvedNames}) delivers ${summary.cumulativeDailyMg.toLocaleString()} mg/day of ${summary.ingredient}, exceeding the ${summary.ceilingMg.toLocaleString()} mg/day adult ceiling by ${excessMg.toLocaleString()} mg/day (${rule?.riskCategory ?? 'TOXICITY_RISK'}). Verify immediately with a licensed pharmacist or prescriber.`,
        cumulativeDailyMg: summary.cumulativeDailyMg,
        ceilingMg: summary.ceilingMg,
        conflictingItemIds: summary.itemIds,
        deterministicRuleId: `RXN-CEIL-${summary.ingredient.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}`,
        fdaCitationUrls: [summary.fdaUrl],
        groundingSource: 'OFFLINE_REFERENCE_CACHE',
      });
    } else if (summary.itemIds.length >= 2) {
      // Multiple bottles/discharge entries sharing the exact same generic active ingredient
      const isHighRiskCategory =
        rule?.riskCategory === 'ANTICOAGULATION_BLEEDING' ||
        rule?.riskCategory === 'OPIOID_RESPIRATORY_DEPRESSION' ||
        rule?.riskCategory === 'HEPATOTOXICITY' ||
        rule?.riskCategory === 'SEVERE_HYPOGLYCEMIA' ||
        rule?.riskCategory === 'HYPOTENSION_HYPERKALEMIA' ||
        rule?.riskCategory === 'HYPOTENSION_EDEMA' ||
        rule?.riskCategory === 'LACTIC_ACIDOSIS' ||
        summary.ingredient === 'metformin' ||
        summary.ingredient === 'amlodipine';

      alerts.push({
        id: `alert-exact-dup-${summary.ingredient.replace(/\s+/g, '-')}`,
        severity: isHighRiskCategory ? 'CRITICAL' : 'WARNING',
        activeIngredient: summary.ingredient,
        title: `Double Dose Detected: ${summary.displayName}`,
        description: `Multiple medications (${involvedNames}) contain the same active ingredient (${summary.ingredient}), totaling ${summary.cumulativeDailyMg.toLocaleString()} mg/day against a ${summary.ceilingMg.toLocaleString()} mg/day reference ceiling. Confirm with your doctor or pharmacist which single product should remain active.`,
        cumulativeDailyMg: summary.cumulativeDailyMg,
        ceilingMg: summary.ceilingMg,
        conflictingItemIds: summary.itemIds,
        deterministicRuleId: `RXN-EXACT-DUP-${summary.ingredient.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}`,
        fdaCitationUrls: [summary.fdaUrl],
        groundingSource: 'OFFLINE_REFERENCE_CACHE',
      });
    } else if (
      summary.warningThresholdMg > 0 &&
      summary.cumulativeDailyMg > summary.warningThresholdMg
    ) {
      alerts.push({
        id: `alert-warn-${summary.ingredient.replace(/\s+/g, '-')}`,
        severity: 'WARNING',
        activeIngredient: summary.ingredient,
        title: `High Daily Exposure Warning: ${summary.displayName} (${summary.cumulativeDailyMg.toLocaleString()} mg/day)`,
        description: `${involvedNames} approaches the ${summary.ceilingMg.toLocaleString()} mg/day ceiling for ${summary.ingredient} (warning threshold ${summary.warningThresholdMg.toLocaleString()} mg/day). Avoid adding OTC products containing ${summary.ingredient}.`,
        cumulativeDailyMg: summary.cumulativeDailyMg,
        ceilingMg: summary.ceilingMg,
        conflictingItemIds: summary.itemIds,
        deterministicRuleId: `RXN-WARN-${summary.ingredient.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}`,
        fdaCitationUrls: [summary.fdaUrl],
        groundingSource: 'OFFLINE_REFERENCE_CACHE',
      });
    }
  }

  // 2. Therapeutic Class Duplication (Statins, NSAIDs, Opioids, Anticoagulants, ACEi, Beta-Blockers, PPIs)
  for (const classRule of table.therapeuticClassDuplicates) {
    const classSet = new Set(classRule.ingredients.map((i) => i.toLowerCase()));
    const matchingItems = activeItems.filter((item) =>
      item.genericIngredients.some((ing) => classSet.has(ing.name.toLowerCase())),
    );

    if (matchingItems.length >= 2) {
      const matchedIngredientNames = Array.from(
        new Set(
          matchingItems.flatMap((item) =>
            item.genericIngredients
              .filter((ing) => classSet.has(ing.name.toLowerCase()))
              .map((ing) => ing.name.toLowerCase()),
          ),
        ),
      );
      const primaryIng = matchedIngredientNames[0] ?? classRule.ingredients[0];
      const primarySummary = dailySummaries.find((s) => s.ingredient === primaryIng);
      const primaryRule = findIngredientRule(primaryIng, table, overrides);

      const isDoubleNsaid = classRule.ruleId === 'RXN-DUP-NSAID';
      const doseBreakdown = matchingItems
        .map((item) => `${item.brandName} (${Math.round(item.dailyTotalMg).toLocaleString()} mg/day)`)
        .join(' + ');

      alerts.push({
        id: `alert-${classRule.ruleId.toLowerCase()}`,
        severity: classRule.severity,
        activeIngredient: matchedIngredientNames.join(' + '),
        title: isDoubleNsaid
          ? `CRITICAL Double NSAID Dosage: ${matchedIngredientNames.map((n) => n.charAt(0).toUpperCase() + n.slice(1)).join(' + ')}`
          : `Double Dose / Duplicate Class: ${classRule.className}`,
        description: `${doseBreakdown}: ${classRule.summary} ${classRule.caregiverActionPrompt}`,
        cumulativeDailyMg: primarySummary?.cumulativeDailyMg ?? 0,
        ceilingMg: primarySummary?.ceilingMg ?? primaryRule?.dailyCeilingMg ?? 0,
        conflictingItemIds: matchingItems.map((i) => i.id),
        deterministicRuleId: classRule.ruleId,
        fdaCitationUrls: primaryRule?.fdaUrl ? [primaryRule.fdaUrl] : [],
        groundingSource: 'OFFLINE_REFERENCE_CACHE',
      });
    }
  }

  // 3. Deterministic Drug-Drug Interaction Pairs (e.g., Warfarin + Aspirin, Opioid + Benzo)
  const ingredientToItems = new Map<string, MedicationItem[]>();
  for (const item of activeItems) {
    for (const ing of item.genericIngredients) {
      const key = ing.name.toLowerCase();
      const list = ingredientToItems.get(key) ?? [];
      list.push(item);
      ingredientToItems.set(key, list);
    }
  }

  for (const pair of table.interactionPairs) {
    const itemsA = ingredientToItems.get(pair.ingredientA.toLowerCase()) ?? [];
    const itemsB = ingredientToItems.get(pair.ingredientB.toLowerCase()) ?? [];

    if (itemsA.length > 0 && itemsB.length > 0) {
      const conflictingIds = Array.from(new Set([...itemsA, ...itemsB].map((i) => i.id)));
      const involvedNames = Array.from(new Set([...itemsA, ...itemsB].map((i) => i.brandName))).join(
        ' + ',
      );
      const sumA = dailySummaries.find((s) => s.ingredient === pair.ingredientA.toLowerCase());

      alerts.push({
        id: `alert-${pair.ruleId.toLowerCase()}`,
        severity: pair.severity,
        activeIngredient: `${pair.ingredientA} + ${pair.ingredientB}`,
        title: pair.title,
        description: `${involvedNames}: ${pair.mechanismSummary} ${pair.caregiverActionPrompt}`,
        cumulativeDailyMg: sumA?.cumulativeDailyMg ?? 0,
        ceilingMg: sumA?.ceilingMg ?? 0,
        conflictingItemIds: conflictingIds,
        deterministicRuleId: pair.ruleId,
        fdaCitationUrls: [pair.fdaUrl],
        groundingSource: 'OFFLINE_REFERENCE_CACHE',
      });
    }
  }

  // 4. Discharge Sheet vs. Home Pill Bottle Dose Discrepancy Detection
  for (const [ingredient, ingItems] of ingredientToItems.entries()) {
    const dischargeItems = ingItems.filter((i) => i.sourceType === 'DISCHARGE');
    const bottleItems = ingItems.filter((i) => i.sourceType === 'BOTTLE');

    if (dischargeItems.length > 0 && bottleItems.length > 0 && !ceilingBreachedIngredients.has(ingredient)) {
      const calcDaily = (list: MedicationItem[]): number =>
        list.reduce((sum, item) => {
          const match = item.genericIngredients.find((g) => g.name.toLowerCase() === ingredient);
          return sum + (match ? match.strengthMg * item.dosesPerDay : 0);
        }, 0);

      const dischargeMg = Math.round(calcDaily(dischargeItems) * 100) / 100;
      const bottleMg = Math.round(calcDaily(bottleItems) * 100) / 100;

      if (Math.abs(dischargeMg - bottleMg) >= 0.01) {
        const rule = findIngredientRule(ingredient, table, overrides);
        alerts.push({
          id: `alert-disc-${ingredient.replace(/\s+/g, '-')}`,
          severity: 'WARNING',
          activeIngredient: ingredient,
          title: `Discharge vs. Home Bottle Discrepancy: ${rule?.displayName ?? ingredient}`,
          description: `Hospital discharge list specifies ${dischargeMg.toLocaleString()} mg/day while home pill bottle totals ${bottleMg.toLocaleString()} mg/day. Reconcile outdated home bottle with the discharging care team.`,
          cumulativeDailyMg: Math.round((dischargeMg + bottleMg) * 100) / 100,
          ceilingMg: rule?.dailyCeilingMg ?? 0,
          conflictingItemIds: [...dischargeItems, ...bottleItems].map((i) => i.id),
          deterministicRuleId: `RXN-DISC-${ingredient.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}`,
          fdaCitationUrls: rule?.fdaUrl ? [rule.fdaUrl] : [],
          groundingSource: 'OFFLINE_REFERENCE_CACHE',
        });
      }
    }
  }

  return alerts.sort((a, b) => {
    const sevDiff = SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
    if (sevDiff !== 0) return sevDiff;
    return b.cumulativeDailyMg - a.cumulativeDailyMg;
  });
}

function scheduleHoursForAdministration(sigRaw: string, frequencyPerDay: number): number[] {
  const count = Math.min(12, Math.max(1, Math.round(frequencyPerDay)));
  if (count === 1) {
    return /\b(?:qhs|bedtime|night|nightly|evening|qpm)\b/i.test(sigRaw) ? [21] : [8];
  }
  if (count === 2) return [8, 20];
  if (count === 3) return [0, 8, 16];
  if (count === 4) return [0, 6, 12, 18];
  if (count === 6) return [0, 4, 8, 12, 16, 20];

  const hours: number[] = [];
  const step = 24 / count;
  for (let i = 0; i < count; i += 1) {
    hours.push(Math.min(23, Math.round(i * step)));
  }
  return hours;
}

/**
 * Computes a deterministic 25-point (0..24h) cumulative pharmacokinetic dose-stacking
 * timeline for a single active generic ingredient across Discharge and Home Bottle items.
 * Held items (`held: true`) remain listed in `events` with `held: true` for visual reference
 * but are excluded from active cumulative totals and `breachHour`.
 */
export function buildPharmacokineticTimeline(
  items: MedicationItem[],
  ingredient: string,
  ceilingMg: number,
): PharmacokineticTimeline {
  const targetIngredient = ingredient.toLowerCase().trim();
  const events: PharmacokineticDoseEvent[] = [];

  for (const item of items) {
    const matchingIng = item.genericIngredients.find(
      (ing) => ing.name.toLowerCase().trim() === targetIngredient,
    );
    if (!matchingIng || matchingIng.strengthMg <= 0 || item.dosesPerDay <= 0) {
      continue;
    }

    const sigParsed = parseSigToDosesPerDay(item.sigRaw);
    const freq =
      sigParsed.frequencyPerDay >= 1
        ? sigParsed.frequencyPerDay
        : Math.max(1, Math.min(6, Math.round(item.dosesPerDay)));
    const scheduleHours = scheduleHoursForAdministration(item.sigRaw, freq);

    const totalDailyIngredientMg = matchingIng.strengthMg * item.dosesPerDay;
    const doseMg = Math.round((totalDailyIngredientMg / scheduleHours.length) * 100) / 100;

    for (const hour of scheduleHours) {
      events.push({
        hour,
        itemId: item.id,
        brandName: item.brandName,
        doseMg,
        sourceType: item.sourceType,
        held: Boolean(item.held),
      });
    }
  }

  events.sort((a, b) => a.hour - b.hour || a.brandName.localeCompare(b.brandName));

  const points: PharmacokineticHourPoint[] = [];
  let breachHour: number | null = null;

  for (let hour = 0; hour <= 24; hour += 1) {
    let dischargeMg = 0;
    let bottleMg = 0;

    for (const ev of events) {
      if (ev.held || ev.hour > hour) continue;
      if (ev.sourceType === 'DISCHARGE') {
        dischargeMg += ev.doseMg;
      } else {
        bottleMg += ev.doseMg;
      }
    }

    dischargeMg = Math.round(dischargeMg * 100) / 100;
    bottleMg = Math.round(bottleMg * 100) / 100;
    const cumulativeMg = Math.round((dischargeMg + bottleMg) * 100) / 100;
    const exceedsCeiling = ceilingMg > 0 && cumulativeMg > ceilingMg;

    if (exceedsCeiling && breachHour === null) {
      breachHour = hour;
    }

    points.push({
      hour,
      cumulativeMg,
      dischargeMg,
      bottleMg,
      exceedsCeiling,
    });
  }

  return {
    ingredient: targetIngredient,
    ceilingMg,
    points,
    events,
    breachHour,
    peakDailyMg: points[24]?.cumulativeMg ?? 0,
  };
}
