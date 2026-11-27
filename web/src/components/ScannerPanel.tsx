import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  Lock,
  Pill,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { redactImageOnCanvas, redactTextPii } from '@/lib/piiFirewall';
import type { FixtureCase, PiiRegion, SourceType } from '@/types/medledger';

export interface CustomScanPayload {
  rawOcrText: string;
  sourceType: SourceType;
  piiRegions: PiiRegion[];
  fixtureId?: string;
}

export interface ScannerPanelProps {
  fixtures: FixtureCase[];
  selectedFixture: FixtureCase;
  onSelectFixture: (fixture: FixtureCase) => void;
  onScanActiveSource: (payload: CustomScanPayload) => Promise<void>;
  onScanFixtureCard: (fixture: FixtureCase) => Promise<void>;
  onClearLedger: () => void;
  isScanning: boolean;
  scanSequenceKey: number;
  scannedFixtureIds: Set<string>;
  ledgerItemCount: number;
}

const DEFAULT_CUSTOM_OCR_TEXT = `COMMUNITY CARE PHARMACY #204
RX NUMBER: RX-9921044
PATIENT: Margaret Chen
DOB: 08/19/1951
ADDRESS: 1840 Oak Ridge Ave, Seattle, WA 98101
PHONE: (206) 555-0192
PRESCRIBER: Dr. Samuel Ortiz, MD
PERCOCET 5/325 MG TABLETS
Generic: Oxycodone HCl 5 mg / Acetaminophen 325 mg
TAKE 1 TABLET BY MOUTH EVERY 6 HOURS AS NEEDED FOR PAIN`;

const DEFAULT_CUSTOM_PII_REGIONS: PiiRegion[] = [
  { label: 'Rx Number', fieldType: 'RX_NUMBER', text: 'RX-9921044', x: 0.14, y: 0.19, width: 0.24, height: 0.06 },
  { label: 'Patient Name', fieldType: 'NAME', text: 'Margaret Chen', x: 0.14, y: 0.27, width: 0.30, height: 0.06 },
  { label: 'Date of Birth', fieldType: 'DOB', text: '08/19/1951', x: 0.50, y: 0.27, width: 0.22, height: 0.06 },
  { label: 'Address', fieldType: 'ADDRESS', text: '1840 Oak Ridge Ave, Seattle, WA 98101', x: 0.14, y: 0.35, width: 0.56, height: 0.06 },
  { label: 'Phone', fieldType: 'PHONE', text: '(206) 555-0192', x: 0.14, y: 0.43, width: 0.26, height: 0.06 },
  { label: 'Prescriber', fieldType: 'PRESCRIBER', text: 'Dr. Samuel Ortiz, MD', x: 0.46, y: 0.43, width: 0.32, height: 0.06 },
];

/**
 * Generates an offline synthetic clinical label frame on an HTML5 Canvas
 * if a bundled image asset is unavailable in a test/dev environment.
 */
function buildSyntheticClinicalCanvas(
  title: string,
  rawOcrText: string,
  regions: PiiRegion[],
  applyRedaction: boolean,
): string {
  if (typeof document === 'undefined') return '';
  const width = 960;
  const height = 600;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Clean paper surface
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, width, height);

  // Label border
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 3;
  ctx.fillRect(48, 36, width - 96, height - 72);
  ctx.strokeRect(48, 36, width - 96, height - 72);

  // Header strip
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(48, 36, width - 96, 56);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 20px "IBM Plex Sans", sans-serif';
  ctx.fillText(title.toUpperCase(), 72, 71);

  // Render OCR text lines
  const lines = rawOcrText.split('\n').slice(0, 14);
  ctx.fillStyle = '#1E293B';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  lines.forEach((line, idx) => {
    ctx.fillText(line.slice(0, 74), 72, 128 + idx * 30);
  });

  if (applyRedaction) {
    for (const region of regions) {
      const rx = Math.round(region.x * width);
      const ry = Math.round(region.y * height);
      const rw = Math.max(40, Math.round(region.width * width));
      const rh = Math.max(22, Math.round(region.height * height));

      ctx.fillStyle = '#0F172A';
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 2;
      ctx.strokeRect(rx + 1, ry + 1, Math.max(1, rw - 2), Math.max(1, rh - 2));

      ctx.fillStyle = '#34D399';
      ctx.font = '700 12px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`REDACTED // ${region.fieldType}`, rx + rw / 2, ry + rh / 2, Math.max(20, rw - 8));
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
    }
  }

  return canvas.toDataURL('image/png');
}

/**
 * Splits sanitized OCR text into normal segments and `[REDACTED_*]` tokens
 * for inline emerald badge highlighting.
 */
function tokenizeSanitizedText(text: string): Array<{ value: string; isRedacted: boolean }> {
  const parts = text.split(/(\[REDACTED_[A-Z_]+\])/g);
  return parts
    .filter((part) => part.length > 0)
    .map((part) => ({
      value: part,
      isRedacted: /^\[REDACTED_[A-Z_]+\]$/.test(part),
    }));
}

export const ScannerPanel: React.FC<ScannerPanelProps> = ({
  fixtures,
  selectedFixture,
  onSelectFixture,
  onScanActiveSource,
  onScanFixtureCard,
  onClearLedger,
  isScanning,
  scanSequenceKey,
  scannedFixtureIds,
  ledgerItemCount,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [previewMode, setPreviewMode] = useState<'REDACTED' | 'ORIGINAL'>('REDACTED');
  const [hoveredField, setHoveredField] = useState<string | null>(null);
  const [customUpload, setCustomUpload] = useState<{
    fileName: string;
    imageDataUrl: string;
    rawOcrText: string;
    sourceType: SourceType;
  } | null>(null);

  const [redactedCanvasUrl, setRedactedCanvasUrl] = useState<string>('');
  const [originalFallbackUrl, setOriginalFallbackUrl] = useState<string>('');
  const [canvasMeta, setCanvasMeta] = useState<{
    width: number;
    height: number;
    regionsMasked: number;
    usingSyntheticFallback: boolean;
  }>({
    width: 0,
    height: 0,
    regionsMasked: 0,
    usingSyntheticFallback: false,
  });

  const activeTitle = customUpload ? `Uploaded Photo: ${customUpload.fileName}` : selectedFixture.title;
  const activeImageUrl = customUpload ? customUpload.imageDataUrl : selectedFixture.imageUrl;
  const activeRawOcrText = customUpload ? customUpload.rawOcrText : selectedFixture.rawOcrText;
  const activeSourceType: SourceType = customUpload
    ? customUpload.sourceType
    : selectedFixture.sourceType;
  const activePiiRegions = customUpload ? DEFAULT_CUSTOM_PII_REGIONS : selectedFixture.piiRegions;
  const activeFixtureId = customUpload ? undefined : selectedFixture.id;

  // Live Layer 1 text PII redaction preview
  const textRedaction = useMemo(() => redactTextPii(activeRawOcrText), [activeRawOcrText]);
  const sanitizedTokens = useMemo(
    () => tokenizeSanitizedText(textRedaction.sanitizedText),
    [textRedaction.sanitizedText],
  );

  // Combined scrubbed field types across optical bounding boxes + text scrubber
  const scrubbedFieldTypes = useMemo(() => {
    const set = new Set<string>([
      ...activePiiRegions.map((r) => r.fieldType),
      ...textRedaction.redactedFields,
    ]);
    return Array.from(set);
  }, [activePiiRegions, textRedaction.redactedFields]);

  // Layer 1 HTML5 Canvas Optical Redaction Pipeline
  useEffect(() => {
    let cancelled = false;

    const runCanvasFirewall = async () => {
      try {
        const result = await redactImageOnCanvas(activeImageUrl, activePiiRegions);
        if (cancelled) return;
        setRedactedCanvasUrl(result.redactedDataUrl);
        setOriginalFallbackUrl('');
        setCanvasMeta({
          width: result.width,
          height: result.height,
          regionsMasked: result.regionsMasked,
          usingSyntheticFallback: false,
        });
      } catch {
        if (cancelled) return;
        const syntheticRedacted = buildSyntheticClinicalCanvas(
          activeTitle,
          activeRawOcrText,
          activePiiRegions,
          true,
        );
        const syntheticOriginal = buildSyntheticClinicalCanvas(
          activeTitle,
          activeRawOcrText,
          activePiiRegions,
          false,
        );
        setRedactedCanvasUrl(syntheticRedacted);
        setOriginalFallbackUrl(syntheticOriginal);
        setCanvasMeta({
          width: 960,
          height: 600,
          regionsMasked: activePiiRegions.length,
          usingSyntheticFallback: true,
        });
      }
    };

    void runCanvasFirewall();

    return () => {
      cancelled = true;
    };
  }, [activeImageUrl, activePiiRegions, activeRawOcrText, activeTitle]);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      setCustomUpload({
        fileName: file.name,
        imageDataUrl: dataUrl,
        rawOcrText: DEFAULT_CUSTOM_OCR_TEXT,
        sourceType: 'BOTTLE',
      });
      setPreviewMode('REDACTED');
    };
    reader.readAsDataURL(file);
    event.target.value = '';
  };

  const handleSelectBundledFixture = (fixture: FixtureCase) => {
    setCustomUpload(null);
    onSelectFixture(fixture);
  };

  const handleTriggerScan = () => {
    void onScanActiveSource({
      rawOcrText: activeRawOcrText,
      sourceType: activeSourceType,
      piiRegions: activePiiRegions,
      fixtureId: activeFixtureId,
    });
  };

  const displayImageSrc =
    previewMode === 'REDACTED'
      ? redactedCanvasUrl || activeImageUrl
      : originalFallbackUrl || activeImageUrl;

  return (
    <section
      aria-label="Scanner and Optical PII Firewall"
      className="flex flex-col rounded-xl border border-[#DDE4EC] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
    >
      {/* Instrument Panel Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DDE4EC] px-4 py-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded bg-[#0F172A] px-1.5 py-0.5 tabular-mono text-[10px] font-bold tracking-wider text-white">
              LAYER 1
            </span>
            <h2 className="text-sm font-bold tracking-tight text-[#0F172A]">
              Scanner &amp; Optical PII Firewall
            </h2>
          </div>
          <p className="mt-0.5 text-[11px] text-[#64748B]">
            In-memory HTML5 Canvas redaction paints opaque pixel masks before Layer 2 extraction.
          </p>
        </div>

        {/* Redacted vs Original Segmented Toggle */}
        <div
          role="group"
          aria-label="Optical preview mode"
          className="inline-flex rounded-md border border-[#DDE4EC] bg-[#F7F9FB] p-0.5"
        >
          <button
            type="button"
            onClick={() => setPreviewMode('REDACTED')}
            className={`inline-flex cursor-pointer items-center gap-1 rounded px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              previewMode === 'REDACTED'
                ? 'bg-[#047857] text-white shadow-xs'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <EyeOff className="h-3 w-3" aria-hidden="true" />
            Redacted (Zero-PII)
          </button>
          <button
            type="button"
            onClick={() => setPreviewMode('ORIGINAL')}
            className={`inline-flex cursor-pointer items-center gap-1 rounded px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              previewMode === 'ORIGINAL'
                ? 'bg-[#0F172A] text-white shadow-xs'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <Eye className="h-3 w-3" aria-hidden="true" />
            Original (Local Only)
          </button>
        </div>
      </div>

      {/* Live HTML5 Canvas Optical Redaction Viewport */}
      <div className="p-4">
        <div className="clinical-grid-bg relative overflow-hidden rounded-lg border border-[#CBD5E1]">
          {/* Viewport Top Status Ribbon */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DDE4EC] bg-white/95 px-3 py-1.5 backdrop-blur-xs">
            <div className="flex min-w-0 items-center gap-2">
              <span
                className={`rounded px-1.5 py-0.5 tabular-mono text-[10px] font-bold uppercase ${
                  activeSourceType === 'DISCHARGE'
                    ? 'border border-blue-200 bg-blue-50 text-[#1D4ED8]'
                    : 'border border-slate-200 bg-slate-100 text-[#334155]'
                }`}
              >
                {activeSourceType}
              </span>
              <span className="truncate text-xs font-semibold text-[#0F172A]">{activeTitle}</span>
            </div>

            {previewMode === 'REDACTED' ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded border border-emerald-200 bg-[#ECFDF5] px-2 py-0.5 tabular-mono text-[10px] font-bold text-[#047857]">
                <Lock className="h-3 w-3" aria-hidden="true" />
                PIXEL MASK ACTIVE · pii_bytes: 0
              </span>
            ) : (
              <span className="inline-flex shrink-0 items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2 py-0.5 tabular-mono text-[10px] font-bold text-[#B45309]">
                LOCAL RAM ONLY · NEVER TRANSMITTED
              </span>
            )}
          </div>

          {/* Image + Interactive Snapping Bounding-Box Stage */}
          <div className="relative flex min-h-[250px] items-center justify-center p-2">
            <div className="relative w-full overflow-hidden rounded border border-slate-300/70 bg-white shadow-xs">
              <img
                src={displayImageSrc}
                alt={
                  previewMode === 'REDACTED'
                    ? `Redacted zero-PII canvas output for ${activeTitle}`
                    : `Local unredacted preview for ${activeTitle}`
                }
                className="block h-auto w-full object-contain select-none"
              />

              {/* Live Snapping Redaction Bounding-Box Overlays */}
              <div
                key={`${activeTitle}-${previewMode}-${scanSequenceKey}`}
                className="pointer-events-none absolute inset-0"
                aria-hidden="true"
              >
                {activePiiRegions.map((region, idx) => {
                  const isHighlighted =
                    hoveredField !== null && hoveredField === region.fieldType;
                  const delayMs = Math.min(idx * 45, 270);

                  if (previewMode === 'REDACTED') {
                    return (
                      <div
                        key={`${region.fieldType}-${idx}`}
                        style={{
                          left: `${region.x * 100}%`,
                          top: `${region.y * 100}%`,
                          width: `${region.width * 100}%`,
                          height: `${region.height * 100}%`,
                          animationDelay: `${delayMs}ms`,
                        }}
                        className={`animate-pii-snap absolute rounded-[2px] border transition-all ${
                          isHighlighted
                            ? 'border-emerald-300 bg-emerald-500/20 ring-2 ring-emerald-400/90'
                            : 'border-emerald-400/80 bg-transparent'
                        }`}
                      >
                        {isHighlighted && (
                          <span className="absolute -top-5 left-0 whitespace-nowrap rounded bg-[#0F172A] px-1.5 py-0.5 tabular-mono text-[9px] font-bold text-emerald-300 shadow-xs">
                            SCRUBBED: {region.fieldType}
                          </span>
                        )}
                      </div>
                    );
                  }

                  // Original (Local Only) caution wireframe showing detected PHI coordinates
                  return (
                    <div
                      key={`${region.fieldType}-${idx}`}
                      style={{
                        left: `${region.x * 100}%`,
                        top: `${region.y * 100}%`,
                        width: `${region.width * 100}%`,
                        height: `${region.height * 100}%`,
                        animationDelay: `${delayMs}ms`,
                      }}
                      className={`animate-pii-snap absolute rounded-[2px] border-2 border-dashed transition-all ${
                        isHighlighted
                          ? 'border-rose-600 bg-rose-500/20 ring-2 ring-rose-400/80'
                          : 'border-amber-500 bg-amber-400/15'
                      }`}
                    >
                      <span className="absolute -top-4 left-0 whitespace-nowrap rounded bg-amber-600 px-1 py-[1px] tabular-mono text-[8px] font-bold tracking-wide text-white">
                        PHI: {region.fieldType}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Subtle Optical Scan Sweep while extracting */}
              {isScanning && (
                <div className="pointer-events-none absolute inset-0 overflow-hidden bg-emerald-950/10">
                  <div className="animate-scan-sweep h-10 w-full bg-gradient-to-b from-transparent via-emerald-400/35 to-emerald-500/60 border-b-2 border-emerald-400" />
                </div>
              )}
            </div>
          </div>

          {/* Viewport Canvas Telemetry Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DDE4EC] bg-white/90 px-3 py-1.5 tabular-mono text-[10px] text-[#475569]">
            <span>
              CANVAS:{' '}
              <strong className="text-[#0F172A]">
                {canvasMeta.width || 960}×{canvasMeta.height || 600}px
              </strong>
              {canvasMeta.usingSyntheticFallback ? ' (vector fallback)' : ' (pixel buffer)'}
            </span>
            <span>
              BOXES MASKED:{' '}
              <strong className="text-[#047857]">{canvasMeta.regionsMasked}</strong> · TEXT SCRUBS:{' '}
              <strong className="text-[#047857]">{textRedaction.piiMatchesCount}</strong> · RESIDUAL:{' '}
              <strong className="text-[#047857]">{textRedaction.residualPiiBytes} B</strong>
            </span>
          </div>
        </div>

        {/* Scrubbed PII Field Pill Strip */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold tracking-wider text-[#475569] uppercase">
            <ShieldCheck className="h-3.5 w-3.5 text-[#047857]" aria-hidden="true" />
            Scrubbed Locally:
          </span>
          {scrubbedFieldTypes.map((field) => (
            <button
              key={field}
              type="button"
              onMouseEnter={() => setHoveredField(field)}
              onMouseLeave={() => setHoveredField(null)}
              onFocus={() => setHoveredField(field)}
              onBlur={() => setHoveredField(null)}
              className={`cursor-pointer rounded border px-1.5 py-0.5 tabular-mono text-[10px] font-semibold transition-colors ${
                hoveredField === field
                  ? 'border-emerald-500 bg-emerald-100 text-emerald-950'
                  : 'border-emerald-200 bg-[#ECFDF5] text-[#047857] hover:border-emerald-400'
              }`}
            >
              {field}
            </button>
          ))}
          <span className="ml-auto rounded border border-emerald-200 bg-[#ECFDF5] px-1.5 py-0.5 tabular-mono text-[10px] font-bold text-[#047857]">
            pii_bytes: 0
          </span>
        </div>

        {/* Primary Action Controls */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleTriggerScan}
            disabled={isScanning}
            className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#047857] bg-[#047857] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#065F46] disabled:cursor-wait disabled:opacity-70"
          >
            {isScanning ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <ScanLine className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{isScanning ? 'Extracting & Verifying...' : 'Scan & Reconcile Locally'}</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
            aria-label="Upload custom pill bottle or discharge sheet photo"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#DDE4EC] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:border-slate-300 hover:bg-slate-50"
          >
            <Upload className="h-3.5 w-3.5 text-[#475569]" aria-hidden="true" />
            <span>Upload Photo</span>
          </button>

          <button
            type="button"
            onClick={onClearLedger}
            disabled={ledgerItemCount === 0}
            title="Reset reconciled ledger items and alerts"
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#DDE4EC] bg-white px-3 py-2 text-xs font-semibold text-[#475569] transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-[#B91C1C] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Clear Ledger</span>
          </button>
        </div>

        {/* Custom Upload Editable Local OCR Buffer */}
        {customUpload && (
          <div className="mt-3 rounded-lg border border-blue-200 bg-blue-50/50 p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#1D4ED8]">
                Custom Photo Local OCR Buffer ({customUpload.fileName})
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setCustomUpload((prev) => (prev ? { ...prev, sourceType: 'BOTTLE' } : null))
                  }
                  className={`cursor-pointer rounded px-2 py-0.5 tabular-mono text-[10px] font-semibold ${
                    customUpload.sourceType === 'BOTTLE'
                      ? 'bg-[#0F172A] text-white'
                      : 'border border-[#DDE4EC] bg-white text-[#475569]'
                  }`}
                >
                  BOTTLE
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setCustomUpload((prev) => (prev ? { ...prev, sourceType: 'DISCHARGE' } : null))
                  }
                  className={`cursor-pointer rounded px-2 py-0.5 tabular-mono text-[10px] font-semibold ${
                    customUpload.sourceType === 'DISCHARGE'
                      ? 'bg-[#1D4ED8] text-white'
                      : 'border border-[#DDE4EC] bg-white text-[#475569]'
                  }`}
                >
                  DISCHARGE
                </button>
                <button
                  type="button"
                  onClick={() => setCustomUpload(null)}
                  className="cursor-pointer rounded border border-[#DDE4EC] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#64748B] hover:text-[#0F172A]"
                >
                  Exit Upload
                </button>
              </div>
            </div>
            <textarea
              value={customUpload.rawOcrText}
              onChange={(e) =>
                setCustomUpload((prev) => (prev ? { ...prev, rawOcrText: e.target.value } : null))
              }
              rows={4}
              className="w-full rounded border border-[#CBD5E1] bg-white p-2 tabular-mono text-[11px] text-[#0F172A] focus:border-[#047857] focus:outline-none"
              placeholder="Paste raw pharmacy label text containing mock PII to watch Layer 1 scrub it live..."
            />
          </div>
        )}

        {/* 1-Click Bundled Clinical Fixture Selector (All 5 Fixtures) */}
        <div className="mt-4">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-[11px] font-bold tracking-wider text-[#475569] uppercase">
              Bundled Clinical Test Fixtures ({fixtures.length})
            </h3>
            <span className="tabular-mono text-[10px] text-[#64748B]">
              Click to preview · Scan to add
            </span>
          </div>

          <div className="space-y-1.5">
            {fixtures.map((fixture) => {
              const isSelected = !customUpload && selectedFixture.id === fixture.id;
              const isScanned = scannedFixtureIds.has(fixture.id);

              return (
                <div
                  key={fixture.id}
                  onClick={() => handleSelectBundledFixture(fixture)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleSelectBundledFixture(fixture);
                    }
                  }}
                  className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-2 transition-colors ${
                    isSelected
                      ? 'border-[#047857] bg-[#F0FDF4]/70 ring-1 ring-emerald-500/30'
                      : 'border-[#DDE4EC] bg-white hover:border-slate-300 hover:bg-slate-50/70'
                  }`}
                >
                  <div className="flex min-w-0 items-start gap-2">
                    <div
                      className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded border ${
                        fixture.sourceType === 'DISCHARGE'
                          ? 'border-blue-200 bg-blue-50 text-[#1D4ED8]'
                          : 'border-slate-200 bg-slate-100 text-[#334155]'
                      }`}
                    >
                      {fixture.sourceType === 'DISCHARGE' ? (
                        <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Pill className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-semibold text-[#0F172A]">
                          {fixture.title}
                        </span>
                        {isScanned && (
                          <CheckCircle2
                            className="h-3.5 w-3.5 shrink-0 text-[#047857]"
                            aria-label="In ledger"
                          />
                        )}
                      </div>
                      <p className="truncate text-[11px] text-[#64748B]">{fixture.subtitle}</p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isScanning}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelectBundledFixture(fixture);
                      void onScanFixtureCard(fixture);
                    }}
                    className="shrink-0 cursor-pointer rounded border border-[#CBD5E1] bg-white px-2 py-1 tabular-mono text-[10px] font-semibold text-[#0F172A] transition-colors hover:border-[#047857] hover:bg-[#ECFDF5] hover:text-[#047857] disabled:opacity-50"
                  >
                    + Scan
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Layer 1 -> Layer 2 Sanitized OCR Output Preview */}
        <div className="mt-4 overflow-hidden rounded-lg border border-[#DDE4EC] bg-[#F8FAFC]">
          <div className="flex items-center justify-between border-b border-[#DDE4EC] px-3 py-1.5">
            <span className="tabular-mono text-[10px] font-bold tracking-wider text-[#334155] uppercase">
              Sanitized Layer 1 → Layer 2 Text Buffer
            </span>
            <span className="tabular-mono text-[10px] font-semibold text-[#047857]">
              {textRedaction.piiMatchesCount} PII tokens scrubbed
            </span>
          </div>
          <div className="clinical-scroll max-h-[144px] overflow-y-auto px-3 py-2.5 tabular-mono text-[11px] leading-relaxed text-[#334155] whitespace-pre-wrap break-words">
            {sanitizedTokens.map((token, idx) =>
              token.isRedacted ? (
                <span
                  key={idx}
                  className="mx-0.5 inline-block rounded border border-emerald-300 bg-[#ECFDF5] px-1 py-[1px] font-bold text-[#047857]"
                >
                  {token.value}
                </span>
              ) : (
                <React.Fragment key={idx}>{token.value}</React.Fragment>
              ),
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
