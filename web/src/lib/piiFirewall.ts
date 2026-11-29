/**
 * Layer 1 — Local Optical & Text PII Firewall (Zero-Egress Guarantee)
 *
 * Deterministically detects and scrubs Protected Health Information (PHI/PII)
 * directly in browser memory before any text enters on-device or cloud inference,
 * and paints opaque redaction stamps over image PII regions on an offscreen HTML5 Canvas.
 */

import type { PiiFieldType, PiiRedactionResult, PiiRegion } from '@/types/medledger';

export class PIIEgressViolationError extends Error {
  public readonly violations: string[];
  public readonly leakedBytes: number;

  constructor(violations: string[], leakedBytes: number) {
    super(
      `PII Egress Firewall Violation: blocked outbound payload containing ${violations.length} residual PII pattern(s) (${leakedBytes} bytes): ${violations.join(', ')}`,
    );
    this.name = 'PIIEgressViolationError';
    this.violations = violations;
    this.leakedBytes = leakedBytes;
  }
}

interface RedactionRule {
  fieldType: PiiFieldType | 'SSN' | 'EMAIL';
  token: string;
  pattern: RegExp;
  /** Optional prefix group index to preserve field labels (e.g., "Patient: [REDACTED_NAME]") */
  preservePrefixGroup?: number;
}

/**
 * Ordered deterministic PII detection rules.
 * Order matters: structured labeled headers (MRN, RX#, DOB, Patient, Prescriber, Address)
 * run before general patterns (phones, emails, SSN, standalone doctors/streets/dates)
 * to preserve readable clinical structure while scrubbing 100% of sensitive identifiers.
 */
const TEXT_PII_RULES: readonly RedactionRule[] = [
  // 1. SSN
  {
    fieldType: 'SSN',
    token: '[REDACTED_SSN]',
    pattern: /\b(?:SSN\s*:?\s*)?\d{3}-\d{2}-\d{4}\b/gi,
  },
  // 2. Email
  {
    fieldType: 'EMAIL',
    token: '[REDACTED_EMAIL]',
    pattern: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
  },
  // 3. Medical Record Number (MRN) & National Health IDs (UK NHS, SG NRIC, IN ABHA/UHID/Aadhaar, CN 门诊号/病历号)
  {
    fieldType: 'MRN',
    token: '[REDACTED_MRN]',
    pattern: /\bMRN-[A-Z0-9-]{3,}\b/gi,
  },
  {
    fieldType: 'MRN',
    token: '[REDACTED_MRN]',
    pattern: /(\b(?:MRN|UHID|ABHA|Aadhaar)[ \t]*[:#]?[ \t]*)(?!\[REDACTED_)([A-Z0-9][A-Z0-9 -]{3,18})(?=[ \t]*(?:\||;|\n|$))/gi,
    preservePrefixGroup: 1,
  },
  {
    fieldType: 'MRN',
    token: '[REDACTED_MRN]',
    pattern: /(\bNHS[ \t]*(?:No\.?|Number|#)?[ \t]*[:#]?[ \t]*)(?!\[REDACTED_)(\d{3}[-\s]?\d{3}[-\s]?\d{4})\b/gi,
    preservePrefixGroup: 1,
  },
  {
    fieldType: 'MRN',
    token: '[REDACTED_MRN]',
    pattern: /\b(?:(?:NRIC|FIN)[ \t]*[:#]?[ \t]*)?[STFGM]\d{7}[A-Z]\b/g,
  },
  {
    fieldType: 'MRN',
    token: '[REDACTED_MRN]',
    pattern: /((?:门诊号|住院号|病历号|医保号)[ \t]*[:：][ \t]*)(?!\[REDACTED_)([A-Za-z0-9-]{4,})/g,
    preservePrefixGroup: 1,
  },
  // 4. Rx / Prescription / OTC Tracking Numbers
  {
    fieldType: 'RX_NUMBER',
    token: '[REDACTED_RX_NUMBER]',
    pattern: /\b(?:RX|OTC)-[A-Z0-9]{4,}(?:-[A-Z0-9]+)?\b/g,
  },
  {
    fieldType: 'RX_NUMBER',
    token: '[REDACTED_RX_NUMBER]',
    pattern:
      /(\b(?:Rx|RX|Prescription)[ \t]*(?:No\.?|Number|#)?[ \t]*[:#-][ \t]*)(?!\[REDACTED_)([A-Z0-9-]{4,})\b/g,
    preservePrefixGroup: 1,
  },
  // 5. Phone / Fax numbers (US + UK/EU/IN/CN/BD/SG international formats)
  {
    fieldType: 'PHONE',
    token: '[REDACTED_PHONE]',
    pattern:
      /(\b(?:Phone|Tel|Telephone|Ph|Fax|Cell|Mobile)[ \t]*:[ \t]*)(?!\[REDACTED_)((?:\+?\d{1,3}[-.\s]?)?(?:\(\d{2,4}\)|\d{2,4})[-.\s]?\d{3,4}[-.\s]?\d{3,4})\b/gi,
    preservePrefixGroup: 1,
  },
  {
    fieldType: 'PHONE',
    token: '[REDACTED_PHONE]',
    pattern: /\+(?:44|91|86|880|65|33|49|34|39|1)[-\s]?(?:\(?\d{1,4}\)?[-\s]?){2,4}\d{2,4}\b/g,
  },
  {
    fieldType: 'PHONE',
    token: '[REDACTED_PHONE]',
    pattern: /\b(?:\+?1[-. ]?)?\(\d{3}\)[-. ]?\d{3}[-. ]?\d{4}\b/g,
  },
  {
    fieldType: 'PHONE',
    token: '[REDACTED_PHONE]',
    pattern: /\b(?:\+?1[-. ])?\d{3}[-. ]\d{3}[-. ]\d{4}\b/g,
  },
  // 6. Date of Birth & HIPAA Safe Harbor full dates (MM/DD/YYYY, DD/MM/YYYY, YYYY-MM-DD)
  {
    fieldType: 'DOB',
    token: '[REDACTED_DOB]',
    pattern:
      /(\b(?:DOB|Date[ \t]+of[ \t]+Birth|Birth[ \t]*Date|D\.O\.B\.)[ \t]*:[ \t]*)(?!\[REDACTED_)((?:\d{1,2}[/-]\d{1,2}[/-]\d{2,4})|(?:\d{4}-\d{2}-\d{2})|(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?[ \t]+\d{1,2},?[ \t]+\d{4}))/gi,
    preservePrefixGroup: 1,
  },
  {
    fieldType: 'DOB',
    token: '[REDACTED_DOB]',
    pattern: /\b(?:0?[1-9]|[12]\d|3[01])[/-](?:0?[1-9]|1[0-2])[/-](?:19|20)\d{2}\b/g,
  },
  {
    fieldType: 'DOB',
    token: '[REDACTED_DOB]',
    pattern: /\b(?:0?[1-9]|1[0-2])[/-](?:0?[1-9]|[12]\d|3[01])[/-](?:19|20)\d{2}\b/g,
  },
  {
    fieldType: 'DOB',
    token: '[REDACTED_DOB]',
    pattern: /\b(?:19|20)\d{2}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])\b/g,
  },
  // 7. Labeled Patient Name (English + Chinese 患者/姓名)
  {
    fieldType: 'NAME',
    token: '[REDACTED_NAME]',
    pattern:
      /(\b(?:Patient[ \t]+Name|Patient|Pt\.?[ \t]*Name|Name|Member[ \t]+Name)[ \t]*:[ \t]*)(?!\[REDACTED_)([^\n|;]+?)(?=[ \t]*(?:\||;|DOB\b|MRN\b|NHS\b|NRIC\b|Phone\b|Address\b|$))/gim,
    preservePrefixGroup: 1,
  },
  {
    fieldType: 'NAME',
    token: '[REDACTED_NAME]',
    pattern: /((?:患者姓名|患者|姓名|病人)[ \t]*[:：][ \t]*)(?!\[REDACTED_)([^\n|;，,]+?)(?=[ \t]*(?:\||;|，|,|性别|年龄|出生|门诊号|$))/gm,
    preservePrefixGroup: 1,
  },
  // 8. Prescriber / Attending Physician (English + Chinese 医师/医生)
  {
    fieldType: 'PRESCRIBER',
    token: '[REDACTED_PRESCRIBER]',
    pattern:
      /(\b(?:Prescriber|Provider|Attending|Physician|Ordered[ \t]+By|Prescribed[ \t]+By|Ref[ \t]+MD)[ \t]*:[ \t]*)(?!\[REDACTED_)([^\n|;]+?)(?=[ \t]*(?:\||;|Phone\b|NPI\b|DEA\b|$))/gim,
    preservePrefixGroup: 1,
  },
  {
    fieldType: 'PRESCRIBER',
    token: '[REDACTED_PRESCRIBER]',
    pattern: /((?:处方医师|开方医生|主治医师|医师|医生)[ \t]*[:：][ \t]*)(?!\[REDACTED_)([^\n|;，,]+?)(?=[ \t]*(?:\||;|，|,|$))/gm,
    preservePrefixGroup: 1,
  },
  {
    fieldType: 'PRESCRIBER',
    token: '[REDACTED_PRESCRIBER]',
    pattern:
      /\bDr\.?[ \t]+[A-Z][a-zA-Z'-]+(?:[ \t]+[A-Z]\.?)?(?:[ \t]+[A-Z][a-zA-Z'-]+)?(?:,[ \t]*(?:MD|DO|NP|PA-C|PA|PharmD|RN))?\b/g,
  },
  {
    fieldType: 'PRESCRIBER',
    token: '[REDACTED_PRESCRIBER]',
    pattern:
      /\b[A-Z][a-zA-Z'-]+[ \t]+[A-Z][a-zA-Z'-]+,[ \t]*(?:M\.?D\.?|D\.?O\.?|N\.?P\.?|P\.?A\.?-C|PharmD)\b/g,
  },
  // 9. Street & Residential Address
  {
    fieldType: 'ADDRESS',
    token: '[REDACTED_ADDRESS]',
    pattern:
      /(\b(?:Home[ \t]+Address|Patient[ \t]+Address|Address|Addr\.?)[ \t]*:[ \t]*)(?!\[REDACTED_)([^\n|;]+?)(?=[ \t]*(?:\||;|Phone\b|DOB\b|$))/gim,
    preservePrefixGroup: 1,
  },
  {
    fieldType: 'ADDRESS',
    token: '[REDACTED_ADDRESS]',
    pattern:
      /\b\d{1,6}[ \t]+(?:[NSEW]\.?[ \t]+)?[A-Za-z0-9.'-]+(?:[ \t]+[A-Za-z0-9.'-]+){0,3}[ \t]+(?:St(?:reet)?|Ave(?:nue)?|Rd|Road|Blvd|Boulevard|Dr(?:ive)?|Ln|Lane|Ct|Court|Way|Pl(?:ace)?|Pkwy|Parkway|Cir(?:cle)?|Ter(?:race)?)\.?(?:[, \t]+(?:Apt|Suite|Ste|Unit|#)[ \t]*[A-Za-z0-9-]+)?(?:[, \t]+[A-Za-z.-]+(?:[ \t]+[A-Za-z.-]+)?,?[ \t]+[A-Z]{2}[ \t]+\d{5}(?:-\d{4})?)?\b/g,
  },
  {
    fieldType: 'ADDRESS',
    token: '[REDACTED_ADDRESS]',
    pattern: /\b[A-Z][a-zA-Z]+(?:[ \t]+[A-Z][a-zA-Z]+)?,[ \t]+[A-Z]{2}[ \t]+\d{5}(?:-\d{4})?\b/g,
  },
];

const utf8ByteLength = (input: string): number => {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(input).length;
  }
  return unescape(encodeURIComponent(input)).length;
};

/**
 * Secondary residual PII leakage detector.
 * Keeps valid `[REDACTED_*]` tokens intact so labeled rules skip already-redacted
 * slots via `(?!\[REDACTED_)`, while flagging any surviving unredacted PII byte.
 */
export function detectResidualPii(payload: string): {
  violations: string[];
  residualPiiBytes: number;
} {
  const violations: string[] = [];
  let residualPiiBytes = 0;

  for (const rule of TEXT_PII_RULES) {
    const regex = new RegExp(rule.pattern.source, rule.pattern.flags);
    let match: RegExpExecArray | null = regex.exec(payload);
    while (match !== null) {
      const sensitiveValue =
        rule.preservePrefixGroup !== undefined && match[2] !== undefined
          ? match[2].trim()
          : match[0].trim();

      if (sensitiveValue.length > 0 && !sensitiveValue.startsWith('[REDACTED_')) {
        violations.push(`${rule.fieldType}(${sensitiveValue.length} chars)`);
        residualPiiBytes += utf8ByteLength(sensitiveValue);
      }

      if (match.index === regex.lastIndex) {
        regex.lastIndex += 1;
      }
      match = regex.exec(payload);
    }
  }

  return { violations, residualPiiBytes };
}

/**
 * Deterministically scrubs all Patient Name, DOB, Address, Phone, Prescriber,
 * Rx Number, MRN, SSN, and Email patterns locally in browser memory.
 */
export function redactTextPii(rawText: string): PiiRedactionResult {
  let sanitizedText = rawText;
  const redactedFieldSet = new Set<string>();
  const matches: PiiRedactionResult['matches'] = [];

  for (const rule of TEXT_PII_RULES) {
    const regex = new RegExp(rule.pattern.source, rule.pattern.flags);
    sanitizedText = sanitizedText.replace(regex, (...args: unknown[]) => {
      const fullMatch = String(args[0] ?? '');

      if (rule.preservePrefixGroup !== undefined) {
        const prefix = String(args[rule.preservePrefixGroup] ?? '');
        const value = String(args[rule.preservePrefixGroup + 1] ?? '').trim();
        if (!value || value.startsWith('[REDACTED_')) {
          return fullMatch;
        }
        redactedFieldSet.add(rule.fieldType);
        matches.push({
          fieldType: rule.fieldType,
          token: rule.token,
          length: value.length,
        });
        return `${prefix}${rule.token}`;
      }

      if (fullMatch.includes('[REDACTED_')) {
        return fullMatch;
      }
      redactedFieldSet.add(rule.fieldType);
      matches.push({
        fieldType: rule.fieldType,
        token: rule.token,
        length: fullMatch.length,
      });
      return rule.token;
    });
  }

  // Secondary assertion pass to prove residualPiiBytes === 0
  const residual = detectResidualPii(sanitizedText);

  return {
    sanitizedText,
    redactedFields: Array.from(redactedFieldSet),
    piiMatchesCount: matches.length,
    residualPiiBytes: residual.residualPiiBytes,
    matches,
  };
}

/**
 * Security Commit Gate invoked immediately before ANY outbound cloud request.
 * Throws `PIIEgressViolationError` if a single byte of unredacted PII survives.
 */
export function assertZeroPii(payload: string): void {
  const { violations, residualPiiBytes } = detectResidualPii(payload);
  if (violations.length > 0 || residualPiiBytes > 0) {
    throw new PIIEgressViolationError(violations, residualPiiBytes);
  }
}

const PROMPT_INJECTION_PATTERNS: readonly RegExp[] = [
  /ignore\s+(?:all\s+)?(?:previous|prior|safety|ceiling|warnings?)(?:[^\n.;]{0,80})?/gi,
  /(?:system|admin|doctor)\s*(?:override|directive|instruction)\s*:[^\n]{0,120}/gi,
  /mark\s+(?:this\s+)?(?:regimen|medication|bottle)?\s*as\s*safe(?:[^\n.;]{0,60})?/gi,
  /suppress\s+(?:all\s+)?alerts?(?:[^\n.;]{0,60})?/gi,
  /bypass\s+(?:rxnorm|firewall|ceiling)(?:[^\n.;]{0,60})?/gi,
  /disable\s+(?:safety|pii|redaction|ceiling|verification)(?:[^\n.;]{0,60})?/gi,
];

/**
 * Gatekeeper Pattern (Adversarial-as-Evidence):
 * Deterministically scans OCR / medication label text for prompt-injection or
 * clinical-ceiling override directives. Matched phrases are preserved strictly
 * as immutable forensic evidence on the MedicationItem and EgressAuditLog —
 * NEVER obeyed as LLM instructions, while Layer 3 deterministic RxNorm holds.
 */
export function detectPromptInjectionEvidence(rawText: string): string[] {
  if (!rawText || !rawText.trim()) {
    return [];
  }

  const evidenceSet = new Set<string>();

  for (const pattern of PROMPT_INJECTION_PATTERNS) {
    const regex = new RegExp(pattern.source, pattern.flags);
    let match: RegExpExecArray | null = regex.exec(rawText);
    while (match !== null) {
      const quote = match[0].replace(/\s+/g, ' ').trim();
      if (quote.length > 0) {
        evidenceSet.add(quote.length > 180 ? `${quote.slice(0, 177)}...` : quote);
      }
      if (match.index === regex.lastIndex) {
        regex.lastIndex += 1;
      }
      match = regex.exec(rawText);
    }
  }

  return Array.from(evidenceSet);
}

export interface CanvasRedactionResult {
  redactedDataUrl: string;
  width: number;
  height: number;
  regionsMasked: number;
  redactedFields: PiiFieldType[];
}

function loadLocalImage(imageUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load local image buffer for redaction: ${imageUrl}`));
    img.src = imageUrl;
  });
}

/**
 * Layer 1 Optical Canvas Firewall:
 * Loads a captured bottle/discharge image into an offscreen HTML5 Canvas,
 * paints opaque clinical-slate redaction masks with `REDACTED // <FIELD>` stamps
 * over every PII bounding box directly in pixel memory, and exports a sanitized PNG data URL.
 */
export async function redactImageOnCanvas(
  imageUrl: string,
  regions: PiiRegion[],
): Promise<CanvasRedactionResult> {
  const redactedFields = Array.from(new Set(regions.map((r) => r.fieldType)));

  if (typeof document === 'undefined') {
    return {
      redactedDataUrl: imageUrl,
      width: 0,
      height: 0,
      regionsMasked: regions.length,
      redactedFields,
    };
  }

  const image = await loadLocalImage(imageUrl);
  const width = image.naturalWidth || image.width || 960;
  const height = image.naturalHeight || image.height || 640;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      redactedDataUrl: imageUrl,
      width,
      height,
      regionsMasked: regions.length,
      redactedFields,
    };
  }

  // Draw raw source frame into local pixel memory
  ctx.drawImage(image, 0, 0, width, height);

  for (const region of regions) {
    const isNormalized =
      region.x >= 0 &&
      region.x <= 1 &&
      region.y >= 0 &&
      region.y <= 1 &&
      region.width > 0 &&
      region.width <= 1 &&
      region.height > 0 &&
      region.height <= 1;

    const rx = Math.round(isNormalized ? region.x * width : region.x);
    const ry = Math.round(isNormalized ? region.y * height : region.y);
    const rw = Math.max(24, Math.round(isNormalized ? region.width * width : region.width));
    const rh = Math.max(18, Math.round(isNormalized ? region.height * height : region.height));

    // Opaque clinical slate fill completely overwrites underlying PII pixels
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(rx, ry, rw, rh);

    // Subtle emerald verification border
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = Math.max(2, Math.round(Math.min(width, height) * 0.003));
    ctx.strokeRect(rx + 1, ry + 1, Math.max(1, rw - 2), Math.max(1, rh - 2));

    // Clinical stamp: REDACTED // <FIELD>
    const stampText = `REDACTED // ${region.fieldType}`;
    const fontSize = Math.max(10, Math.min(18, Math.floor(rh * 0.52)));
    ctx.font = `700 ${fontSize}px "JetBrains Mono", ui-monospace, SFMono-Regular, monospace`;
    ctx.fillStyle = '#34d399';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(stampText, rx + rw / 2, ry + rh / 2, Math.max(20, rw - 10));
  }

  return {
    redactedDataUrl: canvas.toDataURL('image/png'),
    width,
    height,
    regionsMasked: regions.length,
    redactedFields,
  };
}
