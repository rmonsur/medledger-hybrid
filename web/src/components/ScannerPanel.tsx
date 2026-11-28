import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  ChevronDown,
  RefreshCw,
  RotateCw,
  ScanLine,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { Bottle3DUnwrapper } from '@/components/Bottle3DUnwrapper';
import { OpticalFirewallSlider } from '@/components/OpticalFirewallSlider';
import { CANDID_EDGE_FIXTURES } from '@/lib/hybridRouter';
import { runLocalOpticalOcr } from '@/lib/localOcr';
import { redactImageOnCanvas, redactTextPii } from '@/lib/piiFirewall';
import type { FixtureCase, PiiRegion, SourceType } from '@/types/medledger';

export type ScannerStageTab = 'CYLINDER_3D' | 'CURTAIN_SLIDER' | 'CAMERA_UPLOAD';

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
  onLoadAllFixtures: () => Promise<void>;
  onRunMultiFrameGlareMerge: (fixture: FixtureCase) => Promise<void>;
  onClearLedger: () => void;
  isScanning: boolean;
  scanSequenceKey: number;
  scannedFixtureIds: Set<string>;
  glareMerged: boolean;
  ledgerItemCount: number;
  activeTab: ScannerStageTab;
  onChangeActiveTab: (tab: ScannerStageTab) => void;
}

const FRIENDLY_PII_NAME: Record<string, string> = {
  NAME: 'Name',
  DOB: 'DOB',
  ADDRESS: 'Address',
  PHONE: 'Phone',
  PRESCRIBER: 'Prescriber',
  RX_NUMBER: 'Rx #',
  MRN: 'Record #',
};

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

  ctx.fillStyle = '#FAF8F4';
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#E4E7E4';
  ctx.lineWidth = 3;
  ctx.fillRect(48, 36, width - 96, height - 72);
  ctx.strokeRect(48, 36, width - 96, height - 72);

  ctx.fillStyle = '#15221E';
  ctx.fillRect(48, 36, width - 96, 56);
  ctx.fillStyle = '#FAF8F4';
  ctx.font = '700 20px "Schibsted Grotesk", sans-serif';
  ctx.fillText(title, 72, 71);

  const lines = rawOcrText.split('\n').slice(0, 14);
  ctx.fillStyle = '#15221E';
  ctx.font = '500 15px "DM Mono", monospace';
  lines.forEach((line, idx) => {
    ctx.fillText(line.slice(0, 74), 72, 128 + idx * 30);
  });

  if (applyRedaction) {
    for (const region of regions) {
      const rx = Math.round(region.x * width);
      const ry = Math.round(region.y * height);
      const rw = Math.max(40, Math.round(region.width * width));
      const rh = Math.max(22, Math.round(region.height * height));

      ctx.fillStyle = '#15221E';
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = '#0E7A5F';
      ctx.lineWidth = 2;
      ctx.strokeRect(rx + 1, ry + 1, Math.max(1, rw - 2), Math.max(1, rh - 2));

      ctx.fillStyle = '#E6F4EF';
      ctx.font = '500 12px "DM Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        `Hidden: ${FRIENDLY_PII_NAME[region.fieldType] ?? region.fieldType}`,
        rx + rw / 2,
        ry + rh / 2,
        Math.max(20, rw - 8),
      );
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
    }
  }

  return canvas.toDataURL('image/png');
}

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
  onLoadAllFixtures,
  onRunMultiFrameGlareMerge,
  onClearLedger,
  isScanning,
  scanSequenceKey,
  scannedFixtureIds,
  glareMerged,
  ledgerItemCount,
  activeTab,
  onChangeActiveTab,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  const [hoveredField, setHoveredField] = useState<string | null>(null);
  const [showEdgeCases, setShowEdgeCases] = useState<boolean>(false);
  const [showSanitizedBuffer, setShowSanitizedBuffer] = useState<boolean>(false);

  // Real local WASM OCR & Live Camera capture state (zero fake fallback)
  const [customCapture, setCustomCapture] = useState<{
    fileName: string;
    imageDataUrl: string;
    rawOcrText: string;
    sourceType: SourceType;
    ocrRegions: PiiRegion[];
    manualRegions: PiiRegion[];
    ocrConfidence: number | null;
    ocrDurationMs: number | null;
  } | null>(null);

  const [ocrProgress, setOcrProgress] = useState<{
    running: boolean;
    pct: number;
    status: string;
    error: string | null;
  }>({
    running: false,
    pct: 0,
    status: '',
    error: null,
  });

  const [cameraState, setCameraState] = useState<{
    active: boolean;
    starting: boolean;
    error: string | null;
  }>({
    active: false,
    starting: false,
    error: null,
  });

  const [redactedCanvasUrl, setRedactedCanvasUrl] = useState<string>('');
  const [originalFallbackUrl, setOriginalFallbackUrl] = useState<string>('');

  const stopCamera = useCallback(() => {
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraState({ active: false, starting: false, error: null });
  }, []);

  useEffect(() => {
    if (activeTab !== 'CAMERA_UPLOAD' && cameraState.active) {
      stopCamera();
    }
  }, [activeTab, cameraState.active, stopCamera]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  // Auto-expand difficult labels disclosure if one of the edge cases is selected
  useEffect(() => {
    if (
      selectedFixture.id === 'case-49-curved-glare' ||
      selectedFixture.id === 'case-50-handwritten-sig'
    ) {
      setShowEdgeCases(true);
    }
  }, [selectedFixture.id]);

  const startCamera = async () => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setCameraState({
        active: false,
        starting: false,
        error: 'Camera is unavailable in this browser. Upload a bottle photo below instead.',
      });
      return;
    }

    setCameraState({ active: false, starting: true, error: null });
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      mediaStreamRef.current = stream;
      setCameraState({ active: true, starting: false, error: null });
      window.requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {
            // Autoplay blocked cleanly
          });
        }
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Camera access was denied.';
      setCameraState({
        active: false,
        starting: false,
        error: `Camera unavailable (${message}). Upload a photo below to scan locally.`,
      });
    }
  };

  const runWasmOcrOnSource = async (
    imageDataUrl: string,
    ocrSource: File | HTMLCanvasElement | string,
    fileName: string,
  ) => {
    setCustomCapture({
      fileName,
      imageDataUrl,
      rawOcrText: '',
      sourceType: 'BOTTLE',
      ocrRegions: [],
      manualRegions: [],
      ocrConfidence: null,
      ocrDurationMs: null,
    });

    setOcrProgress({
      running: true,
      pct: 6,
      status: 'Starting local text reader...',
      error: null,
    });

    try {
      const result = await runLocalOpticalOcr(ocrSource, (pct, status) => {
        setOcrProgress({
          running: true,
          pct,
          status,
          error: null,
        });
      });

      setCustomCapture((prev) =>
        prev
          ? {
              ...prev,
              rawOcrText: result.rawText,
              ocrRegions: result.piiRegions,
              ocrConfidence: result.confidence,
              ocrDurationMs: result.durationMs,
            }
          : null,
      );

      setOcrProgress({
        running: false,
        pct: 100,
        status: `Read ${result.lineCount} lines on your device in ${result.durationMs} ms`,
        error:
          result.rawText.trim().length === 0
            ? 'No legible text found in photo. You can type or edit the label below.'
            : null,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Local reader error';
      setOcrProgress({
        running: false,
        pct: 0,
        status: '',
        error: `Could not read photo locally (${msg}). You can enter label text below.`,
      });
    }
  };

  const handleCaptureCameraFrame = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) return;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/png');
    stopCamera();
    void runWasmOcrOnSource(dataUrl, canvas, `camera-${Date.now().toString(36)}.png`);
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      void runWasmOcrOnSource(dataUrl, file, file.name);
    };
    reader.readAsDataURL(file);
    event.target.value = '';
  };

  const isGlareFixture = selectedFixture.id === 'case-49-curved-glare';
  const effectiveFixtureOcr =
    isGlareFixture && glareMerged && selectedFixture.multiFrameCleanOcrText
      ? selectedFixture.multiFrameCleanOcrText
      : selectedFixture.rawOcrText;

  const activeTitle = customCapture ? customCapture.fileName : selectedFixture.title;
  const activeImageUrl = customCapture ? customCapture.imageDataUrl : selectedFixture.imageUrl;
  const activeRawOcrText = customCapture ? customCapture.rawOcrText : effectiveFixtureOcr;
  const activeSourceType: SourceType = customCapture
    ? customCapture.sourceType
    : selectedFixture.sourceType;
  const activePiiRegions = useMemo(
    () =>
      customCapture
        ? [...customCapture.ocrRegions, ...customCapture.manualRegions]
        : selectedFixture.piiRegions,
    [customCapture, selectedFixture.piiRegions],
  );
  const activeFixtureId = customCapture ? undefined : selectedFixture.id;

  const textRedaction = useMemo(() => redactTextPii(activeRawOcrText), [activeRawOcrText]);
  const sanitizedTokens = useMemo(
    () => tokenizeSanitizedText(textRedaction.sanitizedText),
    [textRedaction.sanitizedText],
  );

  const scrubbedFieldTypes = useMemo(() => {
    const set = new Set<string>([
      ...activePiiRegions.map((r) => r.fieldType),
      ...textRedaction.redactedFields,
    ]);
    return Array.from(set);
  }, [activePiiRegions, textRedaction.redactedFields]);

  useEffect(() => {
    let cancelled = false;

    const runCanvasFirewall = async () => {
      try {
        const result = await redactImageOnCanvas(activeImageUrl, activePiiRegions);
        if (cancelled) return;
        setRedactedCanvasUrl(result.redactedDataUrl);
        setOriginalFallbackUrl('');
      } catch {
        if (cancelled) return;
        setRedactedCanvasUrl(
          buildSyntheticClinicalCanvas(activeTitle, activeRawOcrText, activePiiRegions, true),
        );
        setOriginalFallbackUrl(
          buildSyntheticClinicalCanvas(activeTitle, activeRawOcrText, activePiiRegions, false),
        );
      }
    };

    void runCanvasFirewall();

    return () => {
      cancelled = true;
    };
  }, [activeImageUrl, activePiiRegions, activeRawOcrText, activeTitle]);

  const handleSelectFixtureCard = (fixture: FixtureCase) => {
    setCustomCapture(null);
    onSelectFixture(fixture);
  };

  const handleTriggerScan = () => {
    if (!activeRawOcrText.trim()) return;
    void onScanActiveSource({
      rawOcrText: activeRawOcrText,
      sourceType: activeSourceType,
      piiRegions: activePiiRegions,
      fixtureId: activeFixtureId,
    });
  };

  return (
    <section
      aria-label="Scan medication"
      className="dose-card flex min-w-0 flex-col p-5"
    >
      {/* Calm Header + 3-Tab Segmented Switch */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-[18px] font-bold text-[var(--color-ink)]">
          Scan medication
        </h2>

        <div
          role="tablist"
          aria-label="Scanner view"
          className="inline-flex rounded-[12px] bg-[var(--color-surface-tint)] p-1 text-xs font-medium"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'CYLINDER_3D'}
            onClick={() => onChangeActiveTab('CYLINDER_3D')}
            className={`cursor-pointer rounded-[8px] px-2.5 py-1.5 transition-colors ${
              activeTab === 'CYLINDER_3D'
                ? 'bg-[var(--color-surface)] text-[var(--color-ink)] shadow-2xs'
                : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
            }`}
          >
            3D Bottle
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'CURTAIN_SLIDER'}
            onClick={() => onChangeActiveTab('CURTAIN_SLIDER')}
            className={`cursor-pointer rounded-[8px] px-2.5 py-1.5 transition-colors ${
              activeTab === 'CURTAIN_SLIDER'
                ? 'bg-[var(--color-surface)] text-[var(--color-ink)] shadow-2xs'
                : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
            }`}
          >
            Privacy Curtain
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'CAMERA_UPLOAD'}
            onClick={() => onChangeActiveTab('CAMERA_UPLOAD')}
            className={`cursor-pointer rounded-[8px] px-2.5 py-1.5 transition-colors ${
              activeTab === 'CAMERA_UPLOAD'
                ? 'bg-[var(--color-surface)] text-[var(--color-ink)] shadow-2xs'
                : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
            }`}
          >
            Camera
          </button>
        </div>
      </div>

      {/* Stage Viewport */}
      <div className="mt-4">
        {activeTab === 'CYLINDER_3D' && (
          <Bottle3DUnwrapper
            title={activeTitle}
            imageUrl={originalFallbackUrl || activeImageUrl}
            redactedImageUrl={redactedCanvasUrl || activeImageUrl}
            piiRegions={activePiiRegions}
            isGlareCase={isGlareFixture && !glareMerged}
            isScanning={isScanning}
            onCompleteMultiFrameUnwrap={
              isGlareFixture && !glareMerged
                ? () => void onRunMultiFrameGlareMerge(selectedFixture)
                : undefined
            }
          />
        )}

        {activeTab === 'CURTAIN_SLIDER' && (
          <OpticalFirewallSlider
            title={activeTitle}
            originalSrc={originalFallbackUrl || activeImageUrl}
            redactedSrc={redactedCanvasUrl || activeImageUrl}
            piiRegions={activePiiRegions}
            hoveredField={hoveredField}
            isScanning={isScanning}
            scanSequenceKey={scanSequenceKey}
            allowManualBrush={Boolean(customCapture)}
            manualRegionCount={customCapture?.manualRegions.length ?? 0}
            onAddManualRegion={(region) =>
              setCustomCapture((prev) =>
                prev ? { ...prev, manualRegions: [...prev.manualRegions, region] } : null,
              )
            }
            onClearManualRegions={() =>
              setCustomCapture((prev) => (prev ? { ...prev, manualRegions: [] } : null))
            }
          />
        )}

        {activeTab === 'CAMERA_UPLOAD' && (
          <div className="space-y-3">
            {cameraState.active ? (
              <div className="dose-media-outline overflow-hidden rounded-[12px] bg-[var(--color-ink)]">
                <div className="relative">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="block max-h-[260px] w-full object-cover"
                  />
                  <div className="pointer-events-none absolute inset-4 rounded-[10px] border border-dashed border-white/70" />
                </div>
                <div className="flex items-center gap-2 p-2.5">
                  <button
                    type="button"
                    onClick={handleCaptureCameraFrame}
                    className="inline-flex min-h-[40px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-[var(--color-accent)] px-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--color-accent-deep)] active:scale-[0.96]"
                  >
                    <ScanLine className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>Capture &amp; read locally</span>
                  </button>
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-[10px] border border-white/25 px-3 text-sm font-medium text-white transition-colors hover:bg-white/10"
                  >
                    <Square className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>Stop</span>
                  </button>
                </div>
              </div>
            ) : customCapture ? (
              <OpticalFirewallSlider
                title={customCapture.fileName}
                originalSrc={customCapture.imageDataUrl}
                redactedSrc={redactedCanvasUrl || customCapture.imageDataUrl}
                piiRegions={activePiiRegions}
                hoveredField={hoveredField}
                isScanning={isScanning || ocrProgress.running}
                scanSequenceKey={scanSequenceKey}
                allowManualBrush
                manualRegionCount={customCapture.manualRegions.length}
                onAddManualRegion={(region) =>
                  setCustomCapture((prev) =>
                    prev ? { ...prev, manualRegions: [...prev.manualRegions, region] } : null,
                  )
                }
                onClearManualRegions={() =>
                  setCustomCapture((prev) => (prev ? { ...prev, manualRegions: [] } : null))
                }
              />
            ) : (
              <div className="flex flex-col items-center justify-center rounded-[12px] bg-[var(--color-surface-tint)] px-5 py-9 text-center">
                <Camera
                  className="h-7 w-7 text-[var(--color-accent)]"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <p className="mt-2.5 text-sm font-semibold text-[var(--color-ink)]">
                  Scan with your camera or upload a photo
                </p>
                <p className="mt-1 max-w-xs text-xs text-[var(--color-ink-muted)]">
                  Text reading and privacy hiding happen directly inside your browser. No photo is uploaded.
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    disabled={cameraState.starting}
                    onClick={() => void startCamera()}
                    className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-[12px] bg-[var(--color-accent)] px-4 text-sm font-semibold text-white transition-colors hover:bg-[var(--color-accent-deep)] active:scale-[0.96] disabled:opacity-60"
                  >
                    <Camera className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>{cameraState.starting ? 'Opening...' : 'Open camera'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-[12px] border border-[var(--color-rule)] bg-[var(--color-surface)] px-4 text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-paper)] active:scale-[0.96]"
                  >
                    <Upload className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>Upload photo</span>
                  </button>
                </div>
              </div>
            )}

            {cameraState.error && (
              <p className="rounded-[12px] bg-[var(--color-warn-soft)] px-3 py-2 text-xs text-[var(--color-warn)]">
                {cameraState.error}
              </p>
            )}

            {(ocrProgress.running || ocrProgress.status || ocrProgress.error) && (
              <div className="rounded-[12px] bg-[var(--color-surface-tint)] p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--color-ink)]">
                    {ocrProgress.running ? 'Reading label locally...' : ocrProgress.status}
                  </span>
                  {ocrProgress.running && (
                    <span className="tabular-mono font-medium text-[var(--color-accent-deep)]">
                      {ocrProgress.pct}%
                    </span>
                  )}
                </div>
                {ocrProgress.running && (
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-rule)]">
                    <div
                      style={{ transform: `scaleX(${Math.max(0.06, ocrProgress.pct / 100)})` }}
                      className="h-full origin-left rounded-full bg-[var(--color-accent)] transition-transform duration-200"
                    />
                  </div>
                )}
                {ocrProgress.error && (
                  <p className="mt-1.5 text-xs text-[var(--color-warn)]">{ocrProgress.error}</p>
                )}
              </div>
            )}

            {customCapture && (
              <div className="space-y-2 rounded-[12px] bg-[var(--color-surface-tint)] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="truncate text-xs font-medium text-[var(--color-ink)]">
                    {customCapture.fileName}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setCustomCapture((prev) =>
                          prev ? { ...prev, sourceType: 'BOTTLE' } : null,
                        )
                      }
                      className={`cursor-pointer rounded-[8px] px-2 py-1 text-xs font-medium transition-colors ${
                        customCapture.sourceType === 'BOTTLE'
                          ? 'bg-[var(--color-ink)] text-white'
                          : 'bg-[var(--color-surface)] text-[var(--color-ink-muted)]'
                      }`}
                    >
                      Home bottle
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setCustomCapture((prev) =>
                          prev ? { ...prev, sourceType: 'DISCHARGE' } : null,
                        )
                      }
                      className={`cursor-pointer rounded-[8px] px-2 py-1 text-xs font-medium transition-colors ${
                        customCapture.sourceType === 'DISCHARGE'
                          ? 'bg-[var(--color-accent)] text-white'
                          : 'bg-[var(--color-surface)] text-[var(--color-ink-muted)]'
                      }`}
                    >
                      Discharge sheet
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="cursor-pointer rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-surface)] px-2 py-1 text-xs font-medium text-[var(--color-ink)]"
                    >
                      Replace
                    </button>
                    <button
                      type="button"
                      onClick={() => setCustomCapture(null)}
                      className="cursor-pointer px-1.5 py-1 text-xs text-[var(--color-ink-muted)] hover:text-[var(--color-danger)]"
                    >
                      Close
                    </button>
                  </div>
                </div>
                <textarea
                  value={customCapture.rawOcrText}
                  onChange={(e) =>
                    setCustomCapture((prev) =>
                      prev ? { ...prev, rawOcrText: e.target.value } : null,
                    )
                  }
                  rows={3}
                  className="w-full rounded-[10px] border border-[var(--color-rule)] bg-[var(--color-surface)] p-2.5 tabular-mono text-xs text-[var(--color-ink)]"
                  placeholder="Text read locally from your photo appears here..."
                />
              </div>
            )}
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
          aria-label="Upload bottle or discharge sheet photo"
        />
      </div>

      {/* Inline Calm Privacy Proof Strip */}
      <div className="mt-3.5 flex flex-wrap items-center gap-1.5 text-xs">
        <span className="font-medium text-[var(--color-ink-muted)]">Hidden locally:</span>
        {scrubbedFieldTypes.length > 0 ? (
          scrubbedFieldTypes.map((field) => (
            <button
              key={field}
              type="button"
              onMouseEnter={() => setHoveredField(field)}
              onMouseLeave={() => setHoveredField(null)}
              onFocus={() => setHoveredField(field)}
              onBlur={() => setHoveredField(null)}
              className={`cursor-pointer rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors ${
                hoveredField === field
                  ? 'bg-[var(--color-accent)] text-white'
                  : 'bg-[var(--color-accent-soft)] text-[var(--color-accent-deep)]'
              }`}
            >
              {FRIENDLY_PII_NAME[field] ?? field}
            </button>
          ))
        ) : (
          <span className="text-[var(--color-ink-muted)]">No personal details found</span>
        )}
      </div>

      {/* CASE-49 Honest Glare Recovery Banner (only when CASE-49 is active) */}
      {isGlareFixture && !customCapture && (
        <div
          className={`mt-3.5 rounded-[12px] p-3.5 ${
            glareMerged ? 'bg-[var(--color-accent-soft)]' : 'bg-[var(--color-warn-soft)]'
          }`}
        >
          {glareMerged ? (
            <p className="text-xs font-medium text-[var(--color-accent-deep)]">
              Verified across 3 angles: Percocet 5/325 mg (96% confidence).
            </p>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-start gap-2 text-xs text-[var(--color-warn)]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <p>
                  Overhead glare hid the dose strength (58% confidence). MedLedger will not guess—rotate the bottle across 3 angles to verify.
                </p>
              </div>
              <button
                type="button"
                disabled={isScanning}
                onClick={() => void onRunMultiFrameGlareMerge(selectedFixture)}
                className="inline-flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-[var(--color-accent)] px-3 text-xs font-semibold text-white transition-colors hover:bg-[var(--color-accent-deep)] active:scale-[0.96] disabled:opacity-60"
              >
                <RotateCw className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                <span>Unwrap 3 angles to verify Percocet 5/325</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Clean 2-Button Action Row + Subtle Clear */}
      <div className="mt-4 flex items-center gap-2">
        <button
          type="button"
          onClick={handleTriggerScan}
          disabled={isScanning || ocrProgress.running || !activeRawOcrText.trim()}
          className="inline-flex min-h-[42px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-[12px] bg-[var(--color-accent)] px-4 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[var(--color-accent-deep)] active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-55"
        >
          {isScanning ? (
            <RefreshCw className="h-4 w-4 animate-spin" strokeWidth={2} aria-hidden="true" />
          ) : (
            <ScanLine className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          )}
          <span>{isScanning ? 'Scanning...' : 'Scan label'}</span>
        </button>

        <button
          type="button"
          onClick={() => void onLoadAllFixtures()}
          disabled={isScanning}
          className="inline-flex min-h-[42px] cursor-pointer items-center justify-center rounded-[12px] border border-[var(--color-rule)] bg-[var(--color-surface)] px-3.5 text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-surface-tint)] active:scale-[0.96] disabled:opacity-50"
        >
          Load all 5
        </button>

        <button
          type="button"
          onClick={onClearLedger}
          disabled={ledgerItemCount === 0}
          aria-label="Clear medication list"
          title="Clear medication list"
          className="inline-flex min-h-[42px] min-w-[42px] cursor-pointer items-center justify-center rounded-[12px] border border-[var(--color-rule)] bg-[var(--color-surface)] text-[var(--color-ink-muted)] transition-colors hover:text-[var(--color-danger)] active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-35"
        >
          <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>

      {/* Calm Hairline-Divided Sample List */}
      <div className="mt-5 border-t border-[var(--color-rule)] pt-4">
        <h3 className="text-xs font-medium text-[var(--color-ink-muted)]">
          Sample labels
        </h3>

        <ul className="mt-2 divide-y divide-[var(--color-rule)]">
          {fixtures.map((fixture) => {
            const isSelected = !customCapture && selectedFixture.id === fixture.id;
            const isScanned = scannedFixtureIds.has(fixture.id);

            return (
              <li key={fixture.id} className="py-1.5">
                <div
                  onClick={() => handleSelectFixtureCard(fixture)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleSelectFixtureCard(fixture);
                    }
                  }}
                  className={`flex cursor-pointer items-center justify-between gap-3 rounded-[12px] px-2.5 py-2 transition-colors ${
                    isSelected
                      ? 'bg-[var(--color-accent-soft)]/70'
                      : 'hover:bg-[var(--color-surface-tint)]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-medium text-[var(--color-ink)]">
                        {fixture.title}
                      </span>
                      {isScanned && (
                        <Check
                          className="h-3.5 w-3.5 shrink-0 text-[var(--color-accent)]"
                          strokeWidth={2.25}
                          aria-label="Added"
                        />
                      )}
                    </div>
                    <p className="truncate text-xs text-[var(--color-ink-muted)]">
                      {fixture.subtitle}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={isScanning}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelectFixtureCard(fixture);
                      void onScanFixtureCard(fixture);
                    }}
                    className="shrink-0 cursor-pointer rounded-[8px] px-2.5 py-1.5 text-xs font-semibold text-[var(--color-accent)] transition-colors hover:bg-[var(--color-accent-soft)] disabled:opacity-50"
                  >
                    Scan
                  </button>
                </div>
              </li>
            );
          })}
        </ul>

        {/* Quiet Collapsible Disclosure for Difficult Labels (CASE-49 & CASE-50) */}
        <div className="mt-2 border-t border-[var(--color-rule)] pt-2">
          <button
            type="button"
            onClick={() => setShowEdgeCases((prev) => !prev)}
            aria-expanded={showEdgeCases}
            className="flex min-h-[36px] w-full cursor-pointer items-center justify-between rounded-[10px] px-2 text-xs font-medium text-[var(--color-ink-muted)] transition-colors hover:bg-[var(--color-surface-tint)] hover:text-[var(--color-ink)]"
          >
            <span>Test difficult labels (glare &amp; cursive)</span>
            <ChevronDown
              className={`h-4 w-4 transition-transform duration-150 ${
                showEdgeCases ? 'rotate-180' : ''
              }`}
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </button>

          {showEdgeCases && (
            <ul className="mt-1 divide-y divide-[var(--color-rule)]">
              {CANDID_EDGE_FIXTURES.map((edgeFixture) => {
                const isSelected = !customCapture && selectedFixture.id === edgeFixture.id;
                const isCase49 = edgeFixture.id === 'case-49-curved-glare';

                return (
                  <li key={edgeFixture.id} className="py-1.5">
                    <div
                      onClick={() => {
                        handleSelectFixtureCard(edgeFixture);
                        if (isCase49) onChangeActiveTab('CYLINDER_3D');
                      }}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleSelectFixtureCard(edgeFixture);
                          if (isCase49) onChangeActiveTab('CYLINDER_3D');
                        }
                      }}
                      className={`flex cursor-pointer items-center justify-between gap-3 rounded-[12px] px-2.5 py-2 transition-colors ${
                        isSelected
                          ? 'bg-[var(--color-warn-soft)]'
                          : 'hover:bg-[var(--color-surface-tint)]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-[var(--color-ink)]">
                          {isCase49 ? 'Curved amber bottle glare' : 'Handwritten cursive directions'}
                        </div>
                        <p className="truncate text-xs text-[var(--color-ink-muted)]">
                          {isCase49
                            ? glareMerged
                              ? 'Verified across 3 angles (96%)'
                              : '58% confidence — triggers human review'
                            : '48% confidence — refuses to guess interval'}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={isScanning}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectFixtureCard(edgeFixture);
                          void onScanFixtureCard(edgeFixture);
                        }}
                        className="shrink-0 cursor-pointer rounded-[8px] px-2.5 py-1.5 text-xs font-semibold text-[var(--color-warn)] transition-colors hover:bg-[var(--color-warn-soft)] disabled:opacity-50"
                      >
                        Test
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Quiet Disclosure for Sanitized Text */}
        <div className="mt-1">
          <button
            type="button"
            onClick={() => setShowSanitizedBuffer((prev) => !prev)}
            aria-expanded={showSanitizedBuffer}
            className="flex min-h-[34px] w-full cursor-pointer items-center justify-between rounded-[10px] px-2 text-xs font-medium text-[var(--color-ink-muted)] transition-colors hover:bg-[var(--color-surface-tint)] hover:text-[var(--color-ink)]"
          >
            <span>Inspect sanitized label text</span>
            <ChevronDown
              className={`h-4 w-4 transition-transform duration-150 ${
                showSanitizedBuffer ? 'rotate-180' : ''
              }`}
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </button>

          {showSanitizedBuffer && (
            <div className="clinical-scroll mt-2 max-h-[140px] overflow-y-auto rounded-[12px] bg-[var(--color-surface-tint)] p-3 tabular-mono text-xs leading-relaxed text-[var(--color-ink)] whitespace-pre-wrap break-words">
              {sanitizedTokens.length > 0 ? (
                sanitizedTokens.map((token, idx) =>
                  token.isRedacted ? (
                    <span
                      key={idx}
                      className="mx-0.5 inline-block rounded bg-[var(--color-accent-soft)] px-1.5 py-0.5 font-medium text-[var(--color-accent-deep)]"
                    >
                      {token.value}
                    </span>
                  ) : (
                    <React.Fragment key={idx}>{token.value}</React.Fragment>
                  ),
                )
              ) : (
                <span className="text-[var(--color-ink-muted)]">No label text loaded.</span>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
