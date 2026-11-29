/**
 * Normalized Bundled Fixtures Loader & RxNorm Lookup Utilities
 * Safely normalizes `shared/fixtures-manifest.json` (array or `{ fixtures: [...] }`)
 * into canonical `FixtureCase` objects matching `@/types/medledger`.
 */

import rawManifest from '@shared/fixtures-manifest.json';
import { DEFAULT_RXNORM_TABLE } from '@/lib/rxnormVerifier';
import type {
  CountryRegion,
  FixtureCase,
  PiiFieldType,
  PiiRegion,
  SourceType,
} from '@/types/medledger';

interface RawPiiRegion {
  label?: string;
  fieldType?: string;
  text?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
}

interface RawFixtureManifestItem {
  id: string;
  title: string;
  subtitle?: string;
  scenarioTag?: string;
  sourceType?: string;
  imageFile?: string;
  imageUrl?: string;
  rawOcrText: string;
  piiRegions?: RawPiiRegion[];
  pairedFixtureIds?: string[];
  expectedAlertRuleId?: string;
  isFailureModeCase?: boolean;
  failureModeType?: 'CURVED_GLARE' | 'HANDWRITTEN_SIG' | 'NONE';
  region?: string;
}

function normalizeCountryRegion(raw?: string): CountryRegion | undefined {
  const upper = (raw ?? '').toUpperCase().trim();
  if (
    upper === 'US' ||
    upper === 'BD' ||
    upper === 'SG' ||
    upper === 'IN' ||
    upper === 'UK' ||
    upper === 'CN' ||
    upper === 'EU' ||
    upper === 'GLOBAL'
  ) {
    return upper;
  }
  return undefined;
}

function normalizePiiFieldType(raw?: string): PiiFieldType {
  const upper = (raw ?? '').toUpperCase().trim();
  switch (upper) {
    case 'NAME':
    case 'PATIENT_NAME':
    case 'PATIENT':
      return 'NAME';
    case 'DOB':
    case 'DATE_OF_BIRTH':
      return 'DOB';
    case 'ADDRESS':
    case 'HOME_ADDRESS':
      return 'ADDRESS';
    case 'PHONE':
    case 'PHONE_NUMBER':
      return 'PHONE';
    case 'PRESCRIBER':
    case 'PHYSICIAN':
    case 'PROVIDER':
      return 'PRESCRIBER';
    case 'MRN':
    case 'MEDICAL_RECORD_NUMBER':
      return 'MRN';
    case 'RX_NUMBER':
    case 'RX':
    case 'OTC_REF':
    default:
      return 'RX_NUMBER';
  }
}

function normalizeSourceType(raw?: string): SourceType {
  return (raw ?? '').toUpperCase() === 'DISCHARGE' ? 'DISCHARGE' : 'BOTTLE';
}

function extractRawList(manifest: unknown): RawFixtureManifestItem[] {
  if (Array.isArray(manifest)) {
    return manifest as RawFixtureManifestItem[];
  }
  if (
    manifest &&
    typeof manifest === 'object' &&
    'fixtures' in manifest &&
    Array.isArray((manifest as { fixtures?: unknown }).fixtures)
  ) {
    return (manifest as { fixtures: RawFixtureManifestItem[] }).fixtures;
  }
  return [];
}

export const BUNDLED_FIXTURES: FixtureCase[] = extractRawList(rawManifest).map((item) => {
  const imageUrl =
    item.imageUrl ?? (item.imageFile ? `/fixtures/${item.imageFile}` : '/fixtures/norco-5-325-bottle.png');

  const piiRegions: PiiRegion[] = (item.piiRegions ?? []).map((region) => ({
    label: region.label ?? normalizePiiFieldType(region.fieldType),
    fieldType: normalizePiiFieldType(region.fieldType),
    text: region.text ?? '',
    x: typeof region.x === 'number' ? region.x : 0.1,
    y: typeof region.y === 'number' ? region.y : 0.1,
    width: typeof region.width === 'number' ? region.width : 0.2,
    height: typeof region.height === 'number' ? region.height : 0.05,
  }));

  const region = normalizeCountryRegion(item.region);

  return {
    id: item.id,
    title: item.title,
    subtitle: item.subtitle ?? '',
    scenarioTag: item.scenarioTag ?? 'reconciliation',
    sourceType: normalizeSourceType(item.sourceType),
    imageUrl,
    rawOcrText: item.rawOcrText,
    piiRegions,
    pairedFixtureIds: item.pairedFixtureIds,
    expectedAlertRuleId: item.expectedAlertRuleId,
    isFailureModeCase: item.isFailureModeCase,
    failureModeType: item.failureModeType,
    ...(region ? { region } : {}),
  };
});

/**
 * Splits multi-bottle OCR captures (e.g., `[BOTTLE 1] ... [BOTTLE 2] ...`)
 * into individual clean bottle blocks so Layer 2/3 extracts every active bottle.
 */
export function splitBottleBlocks(rawOcrText: string): string[] {
  if (!/\[BOTTLE\s+\d+\]/i.test(rawOcrText)) {
    return [rawOcrText];
  }
  const chunks = rawOcrText
    .split(/(?=\[BOTTLE\s+\d+\])/i)
    .map((chunk) => chunk.trim())
    .filter((chunk) => /^\[BOTTLE\s+\d+\]/i.test(chunk));
  return chunks.length > 0 ? chunks : [rawOcrText];
}

/**
 * Resolves the NLM RxNorm CUI for an active generic ingredient name.
 */
export function getIngredientRxCui(genericName: string): string | undefined {
  const normalized = genericName.toLowerCase().trim();
  const match = DEFAULT_RXNORM_TABLE.ingredients.find(
    (entry) => entry.genericName.toLowerCase() === normalized,
  );
  return match?.rxcui;
}

/**
 * Resolves the NLM RxNorm CUI for a canonical brand product name.
 */
export function getBrandRxCui(brandName: string): string | undefined {
  const normalized = brandName.toLowerCase().trim();
  const match = DEFAULT_RXNORM_TABLE.brandProducts.find(
    (entry) =>
      entry.brandName.toLowerCase() === normalized ||
      entry.aliases.some((alias) => alias.toLowerCase() === normalized),
  );
  return match?.rxcui;
}
