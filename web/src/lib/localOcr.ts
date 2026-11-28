/**
 * Layer 1 — Real Client-Side WebAssembly Optical OCR (`tesseract.js`)
 *
 * Performs 100% local in-browser optical character recognition on uploaded
 * prescription bottle photos, discharge sheets, or webcam frames using
 * dynamically lazy-loaded `tesseract.js` WebAssembly workers.
 *
 * Extracts real line-level text and pixel bounding boxes, normalizes
 * coordinates to `0.0–1.0`, classifies sensitive PII lines via Layer 1
 * `redactTextPii`, and emits dynamic `PiiRegion[]` masks with zero image
 * egress off-device.
 */

import { redactTextPii } from '@/lib/piiFirewall';
import type { PiiFieldType, PiiRegion } from '@/types/medledger';

export interface LocalOpticalOcrResult {
  rawText: string;
  /** Overall OCR confidence normalized to [0, 1] */
  confidence: number;
  /** Dynamically classified normalized (0.0–1.0) PII bounding regions */
  piiRegions: PiiRegion[];
  lineCount: number;
  durationMs: number;
  /** Count of readable alphanumeric characters extracted locally */
  readableCharCount: number;
  /** True when fewer than 15 readable characters were extracted (refuse to commit) */
  tooBlurryToRead: boolean;
}

export const MIN_READABLE_OCR_CHARS = 15;

export function countReadableOcrChars(text: string): number {
  return text.replace(/[^a-zA-Z0-9]/g, '').length;
}

interface ExtractedOcrLine {
  text: string;
  confidence: number;
  bbox: {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
  };
}

const FIELD_LABELS: Record<PiiFieldType, string> = {
  NAME: 'PATIENT NAME',
  DOB: 'DATE OF BIRTH',
  ADDRESS: 'HOME ADDRESS',
  PHONE: 'PHONE NUMBER',
  PRESCRIBER: 'PRESCRIBER',
  RX_NUMBER: 'RX NUMBER',
  MRN: 'MEDICAL RECORD #',
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function mapToCanonicalFieldType(
  rawType: PiiFieldType | 'SSN' | 'EMAIL',
): PiiFieldType {
  if (rawType === 'SSN') return 'MRN';
  if (rawType === 'EMAIL') return 'PHONE';
  return rawType;
}

/**
 * Resolves intrinsic pixel dimensions of a browser image input locally
 * so Tesseract pixel bounding boxes can be normalized to `0.0–1.0`.
 */
async function resolveImageDimensions(
  imageSource: string | File | Blob | HTMLCanvasElement,
): Promise<{ width: number; height: number } | null> {
  if (typeof HTMLCanvasElement !== 'undefined' && imageSource instanceof HTMLCanvasElement) {
    return imageSource.width > 0 && imageSource.height > 0
      ? { width: imageSource.width, height: imageSource.height }
      : null;
  }

  if (typeof Image === 'undefined') {
    return null;
  }

  let objectUrl: string | null = null;
  let src: string;
  if (typeof imageSource === 'string') {
    src = imageSource;
  } else if (typeof Blob !== 'undefined' && imageSource instanceof Blob) {
    objectUrl = URL.createObjectURL(imageSource);
    src = objectUrl;
  } else {
    return null;
  }

  try {
    return await new Promise<{ width: number; height: number } | null>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        resolve(w > 0 && h > 0 ? { width: w, height: h } : null);
      };
      img.onerror = () => resolve(null);
      img.src = src;
    });
  } finally {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

/**
 * Classifies extracted OCR lines against the Layer 1 PII Firewall and emits
 * normalized `PiiRegion[]` boxes ready for local HTML5 Canvas redaction.
 */
export function classifyOcrLinesToPiiRegions(
  lines: ExtractedOcrLine[],
  imageWidth: number,
  imageHeight: number,
): PiiRegion[] {
  const safeWidth = Math.max(1, imageWidth);
  const safeHeight = Math.max(1, imageHeight);
  const regions: PiiRegion[] = [];

  for (const line of lines) {
    const trimmed = line.text.trim();
    if (!trimmed) continue;

    const redaction = redactTextPii(trimmed);
    if (redaction.piiMatchesCount === 0 || redaction.matches.length === 0) {
      continue;
    }

    const fieldType = mapToCanonicalFieldType(redaction.matches[0].fieldType);
    const padX = Math.max(4, Math.round(safeWidth * 0.008));
    const padY = Math.max(2, Math.round(safeHeight * 0.005));

    const x = clamp((line.bbox.x0 - padX) / safeWidth, 0, 0.96);
    const y = clamp((line.bbox.y0 - padY) / safeHeight, 0, 0.96);
    const rawW = (line.bbox.x1 - line.bbox.x0 + padX * 2) / safeWidth;
    const rawH = (line.bbox.y1 - line.bbox.y0 + padY * 2) / safeHeight;

    regions.push({
      label: FIELD_LABELS[fieldType],
      fieldType,
      text: trimmed,
      x: Math.round(x * 10000) / 10000,
      y: Math.round(y * 10000) / 10000,
      width: Math.round(clamp(rawW, 0.06, 1 - x) * 10000) / 10000,
      height: Math.round(clamp(rawH, 0.03, 1 - y) * 10000) / 10000,
    });
  }

  return regions;
}

/**
 * Runs 100% client-side WebAssembly OCR via lazy-loaded `tesseract.js`.
 * Extracts raw text, line-level bounding boxes, and normalized PII regions
 * directly in browser memory — zero image bytes leave the device.
 */
export async function runLocalOpticalOcr(
  imageSource: string | File | Blob | HTMLCanvasElement,
  onProgress?: (pct: number, status: string) => void,
): Promise<LocalOpticalOcrResult> {
  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  onProgress?.(5, 'loading local wasm ocr engine');

  const [dimensions, tesseractMod] = await Promise.all([
    resolveImageDimensions(imageSource),
    import('tesseract.js'),
  ]);

  const createWorkerFn =
    tesseractMod.createWorker ??
    (tesseractMod as unknown as { default?: typeof tesseractMod }).default?.createWorker;

  if (typeof createWorkerFn !== 'function') {
    throw new Error('Local Tesseract.js WebAssembly worker could not be initialized.');
  }

  const worker = await createWorkerFn('eng', undefined, {
    logger: (message) => {
      if (!onProgress) return;
      const pct = clamp(Math.round((message.progress ?? 0) * 100), 0, 100);
      onProgress(pct, message.status || 'recognizing text locally');
    },
  });

  try {
    const result = await worker.recognize(imageSource, undefined, {
      text: true,
      blocks: true,
    });

    const extractedLines: ExtractedOcrLine[] = [];
    const blocks = result.data.blocks ?? [];
    for (const block of blocks) {
      for (const paragraph of block.paragraphs ?? []) {
        for (const line of paragraph.lines ?? []) {
          if (line.text && line.text.trim().length > 0) {
            extractedLines.push({
              text: line.text.trim(),
              confidence: line.confidence,
              bbox: line.bbox,
            });
          }
        }
      }
    }

    // Fallback bounds estimation if image dimensions could not be probed in headless env
    const inferredWidth =
      dimensions?.width ??
      Math.max(1, ...extractedLines.map((l) => l.bbox.x1), 960);
    const inferredHeight =
      dimensions?.height ??
      Math.max(1, ...extractedLines.map((l) => l.bbox.y1), 640);

    const piiRegions = classifyOcrLinesToPiiRegions(
      extractedLines,
      inferredWidth,
      inferredHeight,
    );

    const rawText =
      result.data.text?.trim() || extractedLines.map((l) => l.text).join('\n');
    const normalizedConfidence = clamp(
      Math.round(((result.data.confidence ?? 0) / 100) * 100) / 100,
      0,
      1,
    );

    const durationMs = Math.max(
      1,
      Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt),
    );

    const readableCharCount = countReadableOcrChars(rawText);
    const tooBlurryToRead = readableCharCount < MIN_READABLE_OCR_CHARS;

    onProgress?.(
      100,
      tooBlurryToRead
        ? 'image too blurry to read safely'
        : 'local optical ocr complete',
    );

    return {
      rawText,
      confidence: normalizedConfidence,
      piiRegions,
      lineCount:
        extractedLines.length > 0
          ? extractedLines.length
          : rawText
              .split(/\r?\n/)
              .map((l) => l.trim())
              .filter(Boolean).length,
      durationMs,
      readableCharCount,
      tooBlurryToRead,
    };
  } finally {
    await worker.terminate();
  }
}
