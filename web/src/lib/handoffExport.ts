/**
 * Zero-PII Pharmacist Handoff Export Suite (WOW-5)
 *
 * Pure client-side TypeScript, zero external dependencies, zero network egress:
 *  1. Real ISO/IEC 18004 QR Code SVG encoder (Version 4-L / 6-L, GF(256) Reed-Solomon ECC,
 *     BCH(15,5) format bits, penalty-scored masking) scannable by any smartphone camera.
 *  2. HL7 FHIR R4 Bundle (`MedicationStatement` with RxNorm coding + `DetectedIssue` alerts
 *     + SHA-256 Audit Chain Root extension), strictly validated by `assertZeroPii()`.
 *  3. Printable Clinical Pharmacist Handoff Sheet (Save as PDF) with side-by-side
 *     Discharge vs. Home table, deterministic mg equations, FDA URLs, and inline QR SVG.
 */

import { assertZeroPii } from '@/lib/piiFirewall';
import { DEFAULT_RXNORM_TABLE, getIngredientDailyTotals } from '@/lib/rxnormVerifier';
import type { MedicationItem, ReconciliationAlert } from '@/types/medledger';

// ============================================================================
// Pure TypeScript ISO/IEC 18004 QR Code Encoder (Byte Mode, EC Level L)
// Supports Version 4-L (33x33, <= 78 bytes) and Version 6-L (41x41, <= 134 bytes)
// ============================================================================

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(function initGaloisField() {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) {
      x ^= 0x11d;
    }
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function buildRsGenerator(degree: number): Uint8Array {
  let poly: Uint8Array = new Uint8Array([1]);
  for (let i = 0; i < degree; i += 1) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function computeRsEcc(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = buildRsGenerator(ecCount);
  const msg = new Uint8Array(data.length + ecCount);
  msg.set(data, 0);

  for (let i = 0; i < data.length; i += 1) {
    const coef = msg[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j += 1) {
        msg[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }

  return msg.slice(data.length);
}

interface QrVersionSpec {
  version: 4 | 6;
  size: number;
  totalDataCodewords: number;
  blocks: number;
  dataPerBlock: number;
  ecPerBlock: number;
  alignmentCenter: number;
}

const QR_VERSION_4L: QrVersionSpec = {
  version: 4,
  size: 33,
  totalDataCodewords: 80,
  blocks: 1,
  dataPerBlock: 80,
  ecPerBlock: 20,
  alignmentCenter: 26,
};

const QR_VERSION_6L: QrVersionSpec = {
  version: 6,
  size: 41,
  totalDataCodewords: 136,
  blocks: 2,
  dataPerBlock: 68,
  ecPerBlock: 18,
  alignmentCenter: 34,
};

function computeFormatBitsLevelL(maskPattern: number): number {
  const data = (0b01 << 3) | (maskPattern & 0b111); // Level L = 01
  let rem = data << 10;
  for (let bit = 14; bit >= 10; bit -= 1) {
    if ((rem >> bit) & 1) {
      rem ^= 0x537 << (bit - 10);
    }
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function evaluateMaskCondition(mask: number, row: number, col: number): boolean {
  switch (mask) {
    case 0:
      return (row + col) % 2 === 0;
    case 1:
      return row % 2 === 0;
    case 2:
      return col % 3 === 0;
    case 3:
      return (row + col) % 3 === 0;
    case 4:
      return (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0;
    case 5:
      return ((row * col) % 2) + ((row * col) % 3) === 0;
    case 6:
      return (((row * col) % 2) + ((row * col) % 3)) % 2 === 0;
    default:
      return (((row + col) % 2) + ((row * col) % 3)) % 2 === 0;
  }
}

function encodeQrCodewords(rawBytes: Uint8Array, spec: QrVersionSpec): Uint8Array {
  const maxPayloadBytes = spec.totalDataCodewords - 2;
  const payload = rawBytes.slice(0, maxPayloadBytes);

  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i -= 1) {
      bits.push((val >> i) & 1);
    }
  };

  // Byte mode indicator (0100) + 8-bit length + UTF-8 payload
  pushBits(0b0100, 4);
  pushBits(payload.length, 8);
  for (let i = 0; i < payload.length; i += 1) {
    pushBits(payload[i], 8);
  }

  const totalDataBits = spec.totalDataCodewords * 8;
  const terminatorLen = Math.min(4, totalDataBits - bits.length);
  pushBits(0, terminatorLen);

  while (bits.length % 8 !== 0) {
    bits.push(0);
  }

  const dataBytes = new Uint8Array(spec.totalDataCodewords);
  let byteIdx = 0;
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j += 1) {
      b = (b << 1) | bits[i + j];
    }
    dataBytes[byteIdx] = b;
    byteIdx += 1;
  }

  const padBytes = [0xec, 0x11];
  let padToggle = 0;
  while (byteIdx < spec.totalDataCodewords) {
    dataBytes[byteIdx] = padBytes[padToggle];
    padToggle ^= 1;
    byteIdx += 1;
  }

  // Split into RS blocks, compute ECC, and interleave per ISO/IEC 18004
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  for (let b = 0; b < spec.blocks; b += 1) {
    const slice = dataBytes.slice(b * spec.dataPerBlock, (b + 1) * spec.dataPerBlock);
    dataBlocks.push(slice);
    ecBlocks.push(computeRsEcc(slice, spec.ecPerBlock));
  }

  const finalCodewords = new Uint8Array(
    spec.totalDataCodewords + spec.blocks * spec.ecPerBlock,
  );
  let out = 0;
  for (let i = 0; i < spec.dataPerBlock; i += 1) {
    for (let b = 0; b < spec.blocks; b += 1) {
      finalCodewords[out] = dataBlocks[b][i];
      out += 1;
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i += 1) {
    for (let b = 0; b < spec.blocks; b += 1) {
      finalCodewords[out] = ecBlocks[b][i];
      out += 1;
    }
  }

  return finalCodewords;
}

function buildQrMatrix(text: string): boolean[][] {
  const bytes =
    typeof TextEncoder !== 'undefined'
      ? new TextEncoder().encode(text)
      : Uint8Array.from(Array.from(text).map((ch) => ch.charCodeAt(0) & 0xff));

  const spec = bytes.length <= QR_VERSION_4L.totalDataCodewords - 2 ? QR_VERSION_4L : QR_VERSION_6L;
  const codewords = encodeQrCodewords(bytes, spec);
  const size = spec.size;

  const isFunction: boolean[][] = Array.from({ length: size }, () =>
    Array<boolean>(size).fill(false),
  );
  const baseModules: boolean[][] = Array.from({ length: size }, () =>
    Array<boolean>(size).fill(false),
  );

  const setFn = (r: number, c: number, dark: boolean) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    isFunction[r][c] = true;
    baseModules[r][c] = dark;
  };

  // Finder patterns + 1-module white separators
  const drawFinder = (top: number, left: number) => {
    for (let dr = -1; dr <= 7; dr += 1) {
      for (let dc = -1; dc <= 7; dc += 1) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || c < 0 || r >= size || c >= size) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFn(r, c, inOuter && (onBorder || inCore));
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Alignment pattern (single bottom-right center for Version 4 & Version 6)
  const ac = spec.alignmentCenter;
  for (let dr = -2; dr <= 2; dr += 1) {
    for (let dc = -2; dc <= 2; dc += 1) {
      const dist = Math.max(Math.abs(dr), Math.abs(dc));
      setFn(ac + dr, ac + dc, dist !== 1);
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i += 1) {
    setFn(6, i, i % 2 === 0);
    setFn(i, 6, i % 2 === 0);
  }

  // Reserve format info cells + fixed dark module
  for (let i = 0; i <= 8; i += 1) {
    if (i !== 6) {
      setFn(8, i, false);
      setFn(i, 8, false);
    }
  }
  for (let i = size - 8; i < size; i += 1) {
    setFn(8, i, false);
  }
  for (let i = size - 7; i < size; i += 1) {
    setFn(i, 8, false);
  }
  setFn(size - 8, 8, true); // Dark module

  // Evaluate candidate masks (0..3) and pick the lowest penalty matrix
  let bestMatrix: boolean[][] | null = null;
  let bestPenalty = Number.POSITIVE_INFINITY;

  for (let mask = 0; mask < 4; mask += 1) {
    const matrix = baseModules.map((row) => [...row]);

    // Write 15-bit BCH format info for Level L + current mask
    const fmt = computeFormatBitsLevelL(mask);
    const tlCoords: Array<[number, number]> = [
      [8, 0],
      [8, 1],
      [8, 2],
      [8, 3],
      [8, 4],
      [8, 5],
      [8, 7],
      [8, 8],
      [7, 8],
      [5, 8],
      [4, 8],
      [3, 8],
      [2, 8],
      [1, 8],
      [0, 8],
    ];
    for (let i = 0; i < 15; i += 1) {
      const bit = ((fmt >> (14 - i)) & 1) === 1;
      const [r, c] = tlCoords[i];
      matrix[r][c] = bit;
    }
    for (let i = 0; i < 7; i += 1) {
      matrix[size - 1 - i][8] = ((fmt >> (14 - i)) & 1) === 1;
    }
    for (let i = 0; i < 8; i += 1) {
      matrix[8][size - 8 + i] = ((fmt >> (7 - i)) & 1) === 1;
    }

    // Place codewords in standard right-to-left zig-zag columns
    let bitIndex = 0;
    const totalBits = codewords.length * 8;
    let upward = true;

    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let step = 0; step < size; step += 1) {
        const r = upward ? size - 1 - step : step;
        for (let dx = 0; dx < 2; dx += 1) {
          const c = right - dx;
          if (isFunction[r][c]) continue;
          let dark = false;
          if (bitIndex < totalBits) {
            const byteVal = codewords[bitIndex >> 3];
            dark = ((byteVal >> (7 - (bitIndex & 7))) & 1) === 1;
            bitIndex += 1;
          }
          if (evaluateMaskCondition(mask, r, c)) {
            dark = !dark;
          }
          matrix[r][c] = dark;
        }
      }
      upward = !upward;
    }

    // Simple balance + run-length penalty score
    let darkCount = 0;
    let penalty = 0;
    for (let r = 0; r < size; r += 1) {
      let runLen = 1;
      for (let c = 0; c < size; c += 1) {
        if (matrix[r][c]) darkCount += 1;
        if (c > 0 && matrix[r][c] === matrix[r][c - 1]) {
          runLen += 1;
          if (runLen === 5) penalty += 3;
          else if (runLen > 5) penalty += 1;
        } else {
          runLen = 1;
        }
      }
    }
    const darkRatioPct = (darkCount * 100) / (size * size);
    penalty += Math.abs(Math.round(darkRatioPct - 50)) * 2;

    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestMatrix = matrix;
    }
  }

  return bestMatrix ?? baseModules;
}

/**
 * Generates a scannable ISO/IEC 18004 QR Code SVG data URL directly in browser memory.
 * Zero network calls; supports short clinical payloads up to 134 UTF-8 bytes.
 */
export function generateQrSvgDataUrl(text: string): string {
  const matrix = buildQrMatrix(text);
  const size = matrix.length;
  const quiet = 4;
  const full = size + quiet * 2;

  const pathSegments: string[] = [];
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (matrix[r][c]) {
        pathSegments.push(`M${c + quiet},${r + quiet}h1v1h-1z`);
      }
    }
  }

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${full} ${full}" width="220" height="220" shape-rendering="crispEdges">`,
    `<rect width="${full}" height="${full}" fill="#ffffff"/>`,
    `<path d="${pathSegments.join('')}" fill="#0f172a"/>`,
    '</svg>',
  ].join('');

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

// ============================================================================
// HL7 FHIR R4 Zero-PII Reconciliation Bundle Export
// ============================================================================

export interface FhirR4Coding {
  system: string;
  code: string;
  display: string;
}

export interface FhirR4MedicationStatement {
  resourceType: 'MedicationStatement';
  id: string;
  status: 'active' | 'on-hold';
  medicationCodeableConcept: {
    coding: FhirR4Coding[];
    text: string;
  };
  dosage: Array<{
    text: string;
  }>;
  note: Array<{
    text: string;
  }>;
}

export interface FhirR4DetectedIssue {
  resourceType: 'DetectedIssue';
  id: string;
  status: 'final';
  severity: 'high' | 'moderate' | 'low';
  code: {
    coding: FhirR4Coding[];
    text: string;
  };
  detail: string;
  reference?: string;
  implicated: Array<{
    reference: string;
  }>;
}

export interface FhirR4Bundle {
  resourceType: 'Bundle';
  id: string;
  type: 'collection';
  timestamp: string;
  meta: {
    profile: string[];
    security: FhirR4Coding[];
  };
  extension: Array<{
    url: string;
    valueString?: string;
    valueInteger?: number;
  }>;
  entry: Array<{
    fullUrl: string;
    resource: FhirR4MedicationStatement | FhirR4DetectedIssue;
  }>;
}

function resolveFallbackRxcui(item: MedicationItem): string {
  if (item.rxcui) return item.rxcui;
  const primary = item.genericIngredients[0]?.name.toLowerCase();
  if (primary) {
    const ing = DEFAULT_RXNORM_TABLE.ingredients.find(
      (entry) => entry.genericName.toLowerCase() === primary,
    );
    if (ing?.rxcui) return ing.rxcui;
  }
  return 'UNMAPPED';
}

function mapAlertSeverityToFhir(severity: ReconciliationAlert['severity']): 'high' | 'moderate' | 'low' {
  if (severity === 'CRITICAL') return 'high';
  if (severity === 'WARNING') return 'moderate';
  return 'low';
}

/**
 * Constructs a valid, Zero-PII HL7 FHIR R4 `Bundle` containing RxNorm-coded
 * `MedicationStatement` resources, `DetectedIssue` alerts, and the SHA-256
 * Audit Chain Root extension. Enforces `assertZeroPii()` before returning.
 */
export function buildFhirR4Bundle(
  items: MedicationItem[],
  alerts: ReconciliationAlert[],
  chainRootHash: string,
): FhirR4Bundle {
  const timestamp = new Date().toISOString();

  const medEntries = items.map((item) => {
    const rxcui = resolveFallbackRxcui(item);
    const ingredientsDesc = item.genericIngredients
      .map((ing) => `${ing.name} ${ing.strengthMg} mg`)
      .join(' + ');

    const resource: FhirR4MedicationStatement = {
      resourceType: 'MedicationStatement',
      id: item.id,
      status: item.held ? 'on-hold' : 'active',
      medicationCodeableConcept: {
        coding: [
          {
            system: 'http://www.nlm.nih.gov/research/umls/rxnorm',
            code: rxcui,
            display: item.brandName,
          },
        ],
        text: item.brandName,
      },
      dosage: [
        {
          text: `${item.sigRaw} (${item.dosesPerDay} doses/day; ${item.dailyTotalMg} mg/day total)`,
        },
      ],
      note: [
        {
          text: `Source: ${item.sourceType} | Active Ingredients: ${ingredientsDesc || 'unmapped'} | Inference: ${item.inferenceSource} | Redacted PII Categories: ${item.redactedPiiFields.join(', ') || 'none'}`,
        },
      ],
    };

    return {
      fullUrl: `urn:medledger:medication-statement:${item.id}`,
      resource,
    };
  });

  const issueEntries = alerts.map((alert) => {
    const resource: FhirR4DetectedIssue = {
      resourceType: 'DetectedIssue',
      id: alert.id,
      status: 'final',
      severity: mapAlertSeverityToFhir(alert.severity),
      code: {
        coding: [
          {
            system: 'https://medledger.hybrid/fhir/CodeSystem/rxnorm-deterministic-rules',
            code: alert.deterministicRuleId,
            display: alert.title,
          },
        ],
        text: alert.title,
      },
      detail: alert.description,
      ...(alert.fdaCitationUrls[0] ? { reference: alert.fdaCitationUrls[0] } : {}),
      implicated: alert.conflictingItemIds.map((id) => ({
        reference: `MedicationStatement/${id}`,
      })),
    };

    return {
      fullUrl: `urn:medledger:detected-issue:${alert.id}`,
      resource,
    };
  });

  const bundle: FhirR4Bundle = {
    resourceType: 'Bundle',
    id: `medledger-reconciliation-${Date.now().toString(36)}`,
    type: 'collection',
    timestamp,
    meta: {
      profile: ['http://hl7.org/fhir/StructureDefinition/Bundle'],
      security: [
        {
          system: 'http://terminology.hl7.org/CodeSystem/v3-Confidentiality',
          code: 'L',
          display: 'Zero-PII De-Identified Reconciliation Ledger (pii_bytes: 0)',
        },
      ],
    },
    extension: [
      {
        url: 'https://medledger.hybrid/fhir/StructureDefinition/audit-chain-root-sha256',
        valueString: chainRootHash,
      },
      {
        url: 'https://medledger.hybrid/fhir/StructureDefinition/pii-bytes-egressed',
        valueInteger: 0,
      },
    ],
    entry: [...medEntries, ...issueEntries],
  };

  // Security Commit Gate: strictly verify zero residual PII before export
  assertZeroPii(JSON.stringify(bundle));

  return bundle;
}

/**
 * Downloads the Zero-PII HL7 FHIR R4 Bundle JSON directly from browser memory.
 */
export function downloadFhirR4Bundle(
  items: MedicationItem[],
  alerts: ReconciliationAlert[],
  chainRootHash: string,
): FhirR4Bundle {
  const bundle = buildFhirR4Bundle(items, alerts, chainRootHash);

  if (typeof document !== 'undefined' && typeof Blob !== 'undefined') {
    const json = JSON.stringify(bundle, null, 2);
    const blob = new Blob([json], { type: 'application/fhir+json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `medledger-fhir-r4-zero-pii-${Date.now().toString(36)}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return bundle;
}

/**
 * Builds a compact (< 130 byte) Zero-PII Pharmacist Handoff QR payload string
 * encoding active counts, top cumulative ingredient ratio, alert count, and SHA-256 prefix.
 */
export function buildZeroPiiQrPayload(
  items: MedicationItem[],
  alerts: ReconciliationAlert[],
  chainRootHash: string,
): string {
  const activeItems = items.filter((i) => !i.held);
  const heldCount = items.length - activeItems.length;
  const criticalCount = alerts.filter((a) => a.severity === 'CRITICAL').length;
  const totals = getIngredientDailyTotals(items);
  const topTotal = totals[0];
  const topMetric = topTotal
    ? `${topTotal.ingredient.slice(0, 6).toUpperCase()}:${topTotal.cumulativeDailyMg}/${topTotal.ceilingMg}mg`
    : 'NONE';

  const shortHash = chainRootHash.slice(0, 12);
  const payload = `MEDLEDGER|PII:0B|ACT:${activeItems.length}|HELD:${heldCount}|CRIT:${criticalCount}|${topMetric}|SHA:${shortHash}`;
  assertZeroPii(payload);
  return payload;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Generates and opens a crisp, print-ready Zero-PII Pharmacist Reconciliation Handoff
 * Sheet formatted cleanly for Save as PDF, complete with Discharge vs. Home table,
 * deterministic RxNorm equations, FDA citations, SHA-256 Chain Root, and inline QR SVG.
 */
export function openPrintablePharmacistHandoff(
  items: MedicationItem[],
  alerts: ReconciliationAlert[],
  chainRootHash: string,
): boolean {
  const qrPayload = buildZeroPiiQrPayload(items, alerts, chainRootHash);
  const qrDataUrl = generateQrSvgDataUrl(qrPayload);
  const totals = getIngredientDailyTotals(items);
  const generatedLabel = new Date().toUTCString();

  const renderRows = (list: MedicationItem[]) => {
    if (list.length === 0) {
      return '<tr><td colspan="5" style="color:#64748b;font-style:italic;">No items recorded in this source group.</td></tr>';
    }
    return list
      .map((item) => {
        const rxcui = resolveFallbackRxcui(item);
        const ingredients = item.genericIngredients
          .map((ing) => `${escapeHtml(ing.name)} (${ing.strengthMg} mg)`)
          .join(', ');
        const statusBadge = item.held
          ? '<span style="background:#fef3c7;color:#92400e;padding:2px 6px;border-radius:4px;font-weight:600;font-size:11px;">HELD</span>'
          : '<span style="background:#d1fae5;color:#065f46;padding:2px 6px;border-radius:4px;font-weight:600;font-size:11px;">ACTIVE</span>';
        return `
          <tr style="${item.held ? 'opacity:0.65;text-decoration:line-through;' : ''}">
            <td><strong>${escapeHtml(item.brandName)}</strong><br/><span style="font-family:monospace;font-size:11px;color:#475569;">RxCUI: ${escapeHtml(rxcui)}</span></td>
            <td>${ingredients || 'Unmapped'}</td>
            <td>${escapeHtml(item.sigRaw)}</td>
            <td style="font-family:monospace;">${item.dosesPerDay}/day &bull; ${item.dailyTotalMg} mg</td>
            <td>${statusBadge}</td>
          </tr>`;
      })
      .join('');
  };

  const dischargeItems = items.filter((i) => i.sourceType === 'DISCHARGE');
  const bottleItems = items.filter((i) => i.sourceType === 'BOTTLE');

  const equationRows = totals
    .map(
      (t) =>
        `<li><strong>${escapeHtml(t.displayName)}</strong>: <code>${t.cumulativeDailyMg.toLocaleString()} mg/day</code> vs. adult reference ceiling <code>${t.ceilingMg.toLocaleString()} mg/day</code> (${t.percentOfCeiling}%)</li>`,
    )
    .join('');

  const alertCards =
    alerts.length === 0
      ? '<p style="color:#065f46;background:#ecfdf5;border:1px solid #a7f3d0;padding:10px 14px;border-radius:8px;">No active ceiling breaches or high-risk interaction flags across non-held medications.</p>'
      : alerts
          .map((alert) => {
            const borderColor = alert.severity === 'CRITICAL' ? '#dc2626' : '#d97706';
            const bgColor = alert.severity === 'CRITICAL' ? '#fef2f2' : '#fffbeb';
            const links = alert.fdaCitationUrls
              .map(
                (url) =>
                  `<a href="${escapeHtml(url)}" style="color:#0369a1;word-break:break-all;">${escapeHtml(url)}</a>`,
              )
              .join(' &bull; ');
            return `
              <div style="border-left:4px solid ${borderColor};background:${bgColor};padding:10px 14px;margin-bottom:10px;border-radius:6px;">
                <div style="font-weight:700;color:#0f172a;">[${escapeHtml(alert.severity)}] ${escapeHtml(alert.title)}</div>
                <div style="font-size:12px;font-family:monospace;color:#475569;margin:2px 0 6px;">Rule ID: ${escapeHtml(alert.deterministicRuleId)}</div>
                <p style="margin:0 0 6px;font-size:13px;color:#1e293b;">${escapeHtml(alert.description)}</p>
                ${links ? `<div style="font-size:11px;color:#334155;">FDA / DailyMed Reference: ${links}</div>` : ''}
              </div>`;
          })
          .join('');

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>MedLedger Hybrid — Zero-PII Pharmacist Handoff Sheet</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "IBM Plex Sans", Segoe UI, Roboto, sans-serif; color: #0f172a; margin: 28px; line-height: 1.45; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 14px; margin-bottom: 18px; }
    .badge { display: inline-block; background: #0f172a; color: #34d399; font-family: monospace; font-size: 11px; font-weight: 700; padding: 4px 8px; border-radius: 4px; margin-right: 6px; }
    table { width: 100%; border-collapse: collapse; margin: 10px 0 18px; font-size: 13px; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; vertical-align: top; }
    th { background: #f1f5f9; font-weight: 600; font-size: 12px; text-transform: uppercase; letter-spacing: 0.03em; }
    h2 { font-size: 15px; margin: 18px 0 8px; text-transform: uppercase; letter-spacing: 0.04em; color: #0f172a; }
    .qr-box { text-align: center; border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px; background: #ffffff; }
    .disclaimer { font-size: 11px; color: #475569; border-top: 1px solid #cbd5e1; padding-top: 10px; margin-top: 20px; }
    .no-print { margin-bottom: 14px; }
    @media print { .no-print { display: none; } body { margin: 12mm; } }
  </style>
</head>
<body>
  <div class="no-print">
    <button onclick="window.print()" style="background:#0f172a;color:#ffffff;border:none;padding:8px 16px;border-radius:6px;font-weight:600;cursor:pointer;">Print / Save as PDF</button>
  </div>
  <div class="header">
    <div>
      <h1 style="margin:0 0 6px;font-size:20px;">MedLedger Hybrid — Zero-PII Pharmacist Handoff</h1>
      <div style="margin-bottom:8px;">
        <span class="badge">PII_BYTES_SENT: 0</span>
        <span class="badge">FHIR R4 / RXNORM</span>
      </div>
      <div style="font-size:12px;color:#334155;">Generated (UTC): ${escapeHtml(generatedLabel)}</div>
      <div style="font-size:11px;font-family:monospace;color:#475569;margin-top:4px;word-break:break-all;">SHA-256 Audit Chain Root: ${escapeHtml(chainRootHash)}</div>
    </div>
    <div class="qr-box">
      <img src="${qrDataUrl}" alt="Zero-PII Pharmacist Verification QR" width="128" height="128" />
      <div style="font-size:9px;font-family:monospace;color:#475569;margin-top:4px;">Zero-PII Ledger QR</div>
    </div>
  </div>

  <h2>1. Deterministic Active-Ingredient Cumulative Equations</h2>
  <ul style="font-size:13px;margin:6px 0 14px;">${equationRows || '<li>No active medications.</li>'}</ul>

  <h2>2. Reconciled Discrepancy &amp; Ceiling Alerts</h2>
  ${alertCards}

  <h2>3. Hospital Discharge Medications (${dischargeItems.length})</h2>
  <table>
    <thead><tr><th>Product / RxCUI</th><th>Active Ingredients</th><th>Labeled Directions (Sig)</th><th>24h Exposure</th><th>Status</th></tr></thead>
    <tbody>${renderRows(dischargeItems)}</tbody>
  </table>

  <h2>4. Home Pill Bottles (${bottleItems.length})</h2>
  <table>
    <thead><tr><th>Product / RxCUI</th><th>Active Ingredients</th><th>Labeled Directions (Sig)</th><th>24h Exposure</th><th>Status</th></tr></thead>
    <tbody>${renderRows(bottleItems)}</tbody>
  </table>

  <div class="disclaimer">
    <strong>Informational Label Reconciliation Only (Non-Diagnostic):</strong> Patient names, dates of birth, street addresses, phone numbers, MRNs, prescriber identities, and Rx numbers were scrubbed locally prior to reconciliation (<code>pii_bytes: 0</code>). This sheet does not provide medical advice or dosing recommendations; verify all discrepancies with a licensed pharmacist or prescribing clinician.
  </div>
</body>
</html>`;

  if (typeof window === 'undefined') {
    return false;
  }

  const popup = window.open('', '_blank', 'noopener,noreferrer');
  if (!popup) {
    return false;
  }
  popup.document.open();
  popup.document.write(html);
  popup.document.close();
  return true;
}
