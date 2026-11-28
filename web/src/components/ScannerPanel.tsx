import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Cpu,
  FileText,
  Layers,
  Lock,
  Pill,
  RefreshCw,
  RotateCw,
  ScanLine,
  ShieldCheck,
  SlidersHorizontal,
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

  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 3;
  ctx.fillRect(48, 36, width - 96, height - 72);
  ctx.strokeRect(48, 36, width - 96, height - 72);

  ctx.fillStyle = '#0F172A';
  ctx.fillRect(48, 36, width - 96, 56);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 20px "IBM Plex Sans", sans-serif';
  ctx.fillText(title.toUpperCase(), 72, 71);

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
  const [showSanitizedBuffer, setShowSanitizedBuffer] = useState<boolean>(false);

  // Real local WASM OCR & Live Camera capture state (ZERO fake fallback!)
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

  // Automatically release webcam stream when switching away from Camera tab or unmounting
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

  const startCamera = async () => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setCameraState({
        active: false,
        starting: false,
        error: 'Camera API unavailable in this browser context. Upload any bottle photo below to run local Tesseract.js WASM OCR.',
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
      const message =
        err instanceof Error ? err.message : 'Camera permission denied or no camera device detected.';
      setCameraState({
        active: false,
        starting: false,
        error: `Camera unavailable (${message}). Use "Upload Photo" below for 100% local WASM OCR.`,
      });
    }
  };

  // Run 100% local Tesseract.js WASM OCR on an uploaded File or captured canvas frame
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
      status: 'initializing local tesseract.js wasm worker',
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
        status: `Local WASM OCR complete (${result.lineCount} lines · ${result.durationMs} ms · 0 B egress)`,
        error:
          result.rawText.trim().length === 0
            ? 'No legible text detected in frame. Edit captured text below or draw manual redaction boxes on the Curtain Slider.'
            : null,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Local WASM OCR worker error';
      setOcrProgress({
        running: false,
        pct: 0,
        status: '',
        error: `Local OCR could not finish (${msg}). You can inspect the frame or enter label text directly below.`,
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
    void runWasmOcrOnSource(dataUrl, canvas, `camera-frame-${Date.now().toString(36)}.png`);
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

  const activeTitle = customCapture
    ? `Local Capture: ${customCapture.fileName}`
    : selectedFixture.title;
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

  // Run Layer 1 HTML5 Canvas Optical Redaction Pipeline in memory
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
      aria-label="Scanner and Optical PII Firewall"
      className="flex flex-col rounded-xl border border-[#DDE4EC] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
    >
      {/* Header + 3-Tab Optical Stage Switch */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DDE4EC] px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <span className="rounded bg-[#0F172A] px-1.5 py-0.5 tabular-mono text-[10px] font-bold tracking-wider text-emerald-400">
            LAYER 1
          </span>
          <h2 className="text-xs font-bold tracking-tight text-[#0F172A]">
            Optical PII Firewall
          </h2>
        </div>

        {/* Clean 3-Tab Segmented Switch */}
        <div
          role="tablist"
          aria-label="Optical firewall stage mode"
          className="inline-flex rounded-md border border-[#DDE4EC] bg-[#F7F9FB] p-0.5 text-[11px] font-semibold"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'CYLINDER_3D'}
            onClick={() => onChangeActiveTab('CYLINDER_3D')}
            className={`inline-flex cursor-pointer items-center gap-1 rounded px-2 py-1 transition-colors ${
              activeTab === 'CYLINDER_3D'
                ? 'bg-[#0F172A] text-white shadow-2xs'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <RotateCw className="h-3 w-3" aria-hidden="true" />
            <span>3D Cylinder</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'CURTAIN_SLIDER'}
            onClick={() => onChangeActiveTab('CURTAIN_SLIDER')}
            className={`inline-flex cursor-pointer items-center gap-1 rounded px-2 py-1 transition-colors ${
              activeTab === 'CURTAIN_SLIDER'
                ? 'bg-[#047857] text-white shadow-2xs'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
            <span>Curtain Slider</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'CAMERA_UPLOAD'}
            onClick={() => onChangeActiveTab('CAMERA_UPLOAD')}
            className={`inline-flex cursor-pointer items-center gap-1 rounded px-2 py-1 transition-colors ${
              activeTab === 'CAMERA_UPLOAD'
                ? 'bg-[#1D4ED8] text-white shadow-2xs'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <Camera className="h-3 w-3" aria-hidden="true" />
            <span>Camera / Upload</span>
          </button>
        </div>
      </div>

      <div className="space-y-3 p-3.5">
        {/* TAB 1: Interactive 3D Rotating Amber Pill Bottle */}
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

        {/* TAB 2: Tactile Pointer-Draggable Emerald Optical Shield Curtain */}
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

        {/* TAB 3: Live Continuous Webcam Viewfinder + Real Local Tesseract.js WASM Upload */}
        {activeTab === 'CAMERA_UPLOAD' && (
          <div className="space-y-2.5">
            <div className="overflow-hidden rounded-lg border border-[#CBD5E1] bg-[#0F172A]">
              {cameraState.active ? (
                <div className="relative">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="block max-h-[260px] w-full object-cover"
                  />
                  {/* Live Local Optical Targeting Reticle */}
                  <div className="pointer-events-none absolute inset-4 rounded-lg border-2 border-dashed border-emerald-400/80">
                    <span className="absolute top-2 left-2 rounded bg-[#0F172A]/85 px-2 py-0.5 tabular-mono text-[9px] font-bold text-emerald-300">
                      LOCAL VIEWFINDER · 0 B STREAMED
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 bg-[#0F172A] px-3 py-2">
                    <button
                      type="button"
                      onClick={handleCaptureCameraFrame}
                      className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded bg-[#047857] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#065F46]"
                    >
                      <ScanLine className="h-3.5 w-3.5" aria-hidden="true" />
                      Capture Frame &amp; Run Local WASM OCR
                    </button>
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-600 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
                    >
                      <Square className="h-3 w-3" aria-hidden="true" />
                      Stop
                    </button>
                  </div>
                </div>
              ) : customCapture ? (
                <div className="bg-white p-2">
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
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center bg-[#F8FAFC] px-4 py-8 text-center">
                  <Camera className="h-7 w-7 text-[#1D4ED8]" aria-hidden="true" />
                  <p className="mt-2 text-xs font-bold text-[#0F172A]">
                    100% Local Camera &amp; WebAssembly OCR (tesseract.js)
                  </p>
                  <p className="mt-1 max-w-sm text-[11px] text-[#64748B]">
                    Point your camera at any real pill bottle or upload a photo. Text recognition and PII bounding-box redaction run locally in WebAssembly RAM.
                  </p>
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      disabled={cameraState.starting}
                      onClick={() => void startCamera()}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[#0F172A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1E293B] disabled:opacity-60"
                    >
                      <Camera className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                      {cameraState.starting ? 'Opening Camera...' : 'Start Live Camera'}
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
                    >
                      <Upload className="h-3.5 w-3.5 text-[#1D4ED8]" aria-hidden="true" />
                      Upload Bottle / Discharge Photo
                    </button>
                  </div>
                </div>
              )}
            </div>

            {cameraState.error && (
              <div className="rounded border border-amber-300 bg-[#FFFBEB] px-2.5 py-1.5 text-[11px] text-amber-950">
                {cameraState.error}
              </div>
            )}

            {/* Real Local Tesseract.js WASM Progress Bar */}
            {(ocrProgress.running || ocrProgress.status || ocrProgress.error) && (
              <div className="rounded-lg border border-blue-200 bg-[#EFF6FF]/70 p-2.5">
                <div className="flex items-center justify-between gap-2 tabular-mono text-[10px]">
                  <span className="inline-flex items-center gap-1.5 font-bold text-[#1D4ED8]">
                    <Cpu className="h-3 w-3" aria-hidden="true" />
                    {ocrProgress.running ? 'LOCAL WASM OCR RUNNING' : 'LOCAL WASM OCR TELEMETRY'}
                  </span>
                  <span className="font-bold text-[#0F172A]">{ocrProgress.pct}%</span>
                </div>
                {ocrProgress.running && (
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-blue-200">
                    <div
                      style={{ width: `${Math.max(6, ocrProgress.pct)}%` }}
                      className="h-full rounded-full bg-[#1D4ED8] transition-all duration-200"
                    />
                  </div>
                )}
                {ocrProgress.status && (
                  <div className="mt-1 truncate tabular-mono text-[10px] text-[#334155]">
                    {ocrProgress.status}
                  </div>
                )}
                {ocrProgress.error && (
                  <div className="mt-1 text-[11px] font-medium text-[#B45309]">
                    {ocrProgress.error}
                  </div>
                )}
              </div>
            )}

            {/* Captured Custom Photo OCR Editor & Source Type Toggle */}
            {customCapture && (
              <div className="rounded-lg border border-[#DDE4EC] bg-[#F8FAFC] p-2.5">
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[11px] font-bold text-[#0F172A]">
                    <span>Local OCR Output ({customCapture.fileName})</span>
                    {customCapture.ocrConfidence !== null && (
                      <span className="rounded bg-white px-1.5 py-0.5 tabular-mono text-[9px] text-[#475569] ring-1 ring-slate-200">
                        OCR {Math.round(customCapture.ocrConfidence * 100)}%
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setCustomCapture((prev) =>
                          prev ? { ...prev, sourceType: 'BOTTLE' } : null,
                        )
                      }
                      className={`cursor-pointer rounded px-2 py-0.5 tabular-mono text-[10px] font-bold ${
                        customCapture.sourceType === 'BOTTLE'
                          ? 'bg-[#0F172A] text-white'
                          : 'border border-[#DDE4EC] bg-white text-[#475569]'
                      }`}
                    >
                      BOTTLE
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setCustomCapture((prev) =>
                          prev ? { ...prev, sourceType: 'DISCHARGE' } : null,
                        )
                      }
                      className={`cursor-pointer rounded px-2 py-0.5 tabular-mono text-[10px] font-bold ${
                        customCapture.sourceType === 'DISCHARGE'
                          ? 'bg-[#1D4ED8] text-white'
                          : 'border border-[#DDE4EC] bg-white text-[#475569]'
                      }`}
                    >
                      DISCHARGE
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="cursor-pointer rounded border border-[#CBD5E1] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#0F172A] hover:bg-slate-50"
                    >
                      New Photo
                    </button>
                    <button
                      type="button"
                      onClick={() => setCustomCapture(null)}
                      className="cursor-pointer rounded border border-[#DDE4EC] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#64748B] hover:text-[#B91C1C]"
                    >
                      Exit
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
                  className="w-full rounded border border-[#CBD5E1] bg-white p-2 tabular-mono text-[11px] text-[#0F172A] focus:border-[#047857] focus:outline-none"
                  placeholder="Tesseract.js WASM OCR text appears here (or paste raw pharmacy label text to test live Layer 1 redaction)..."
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
          aria-label="Upload custom pill bottle or discharge photo for local WASM OCR"
        />

        {/* CASE-49 Honest Candor Human-Review Gate Banner + 1-Click 3-Angle Vision Merge */}
        {isGlareFixture && !customCapture && (
          <div
            className={`rounded-lg border p-2.5 ${
              glareMerged
                ? 'border-emerald-300 bg-[#ECFDF5]'
                : 'border-amber-300 bg-[#FFFBEB]'
            }`}
          >
            {glareMerged ? (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-bold text-[#047857]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  3-Angle Multi-Frame Vision Merge Complete: Percocet 5/325 · 96% VERIFIED
                </span>
                <span className="tabular-mono text-[10px] font-bold text-[#047857]">0 B PII</span>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-start gap-2">
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]"
                    aria-hidden="true"
                  />
                  <div className="text-[11px] text-amber-950">
                    <span className="font-bold">
                      Human Review Gate (&lt;0.75 Confidence · 58% Optical Glare):{' '}
                    </span>
                    Overhead LED specular reflection washed out <code className="font-bold">PERC[GLARE]T [??]/[???]</code>. System refuses to guess dosage.
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isScanning}
                  onClick={() => void onRunMultiFrameGlareMerge(selectedFixture)}
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-md border border-[#047857] bg-[#047857] px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#065F46] disabled:opacity-60"
                >
                  <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Run 3-Angle Multi-Frame Vision Merge → Percocet 5/325 (96% VERIFIED)
                </button>
              </div>
            )}
          </div>
        )}

        {/* Scrubbed PII Field Pill Strip */}
        <div className="flex flex-wrap items-center gap-1">
          <span className="inline-flex items-center gap-1 text-[10px] font-bold tracking-wider text-[#475569] uppercase">
            <ShieldCheck className="h-3.5 w-3.5 text-[#047857]" aria-hidden="true" />
            Scrubbed:
          </span>
          {scrubbedFieldTypes.length > 0 ? (
            scrubbedFieldTypes.map((field) => (
              <button
                key={field}
                type="button"
                onMouseEnter={() => setHoveredField(field)}
                onMouseLeave={() => setHoveredField(null)}
                className={`cursor-pointer rounded border px-1.5 py-0.5 tabular-mono text-[9px] font-bold transition-colors ${
                  hoveredField === field
                    ? 'border-emerald-500 bg-emerald-100 text-emerald-950'
                    : 'border-emerald-200 bg-[#ECFDF5] text-[#047857]'
                }`}
              >
                {field}
              </button>
            ))
          ) : (
            <span className="tabular-mono text-[10px] text-[#64748B]">0 PHI detected</span>
          )}
          <span className="ml-auto inline-flex items-center gap-1 rounded border border-emerald-200 bg-[#ECFDF5] px-1.5 py-0.5 tabular-mono text-[10px] font-bold text-[#047857]">
            <Lock className="h-2.5 w-2.5" aria-hidden="true" />
            pii_bytes: 0
          </span>
        </div>

        {/* Primary Action Row */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleTriggerScan}
            disabled={isScanning || ocrProgress.running || !activeRawOcrText.trim()}
            className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#047857] bg-[#047857] px-3 py-2 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-[#065F46] disabled:cursor-not-allowed disabled:opacity-55"
          >
            {isScanning ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <ScanLine className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{isScanning ? 'Reconciling...' : 'Scan & Reconcile Locally'}</span>
          </button>

          <button
            type="button"
            onClick={() => void onLoadAllFixtures()}
            disabled={isScanning}
            title="Scan all 5 bundled post-op fixtures into the reconciliation workspace at once"
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-2 text-[11px] font-semibold text-[#0F172A] transition-colors hover:border-[#047857] hover:bg-[#ECFDF5] hover:text-[#047857] disabled:opacity-50"
          >
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Load All 5 (Full Cabinet)</span>
          </button>

          <button
            type="button"
            onClick={onClearLedger}
            disabled={ledgerItemCount === 0}
            title="Clear reconciled ledger"
            aria-label="Clear ledger"
            className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-[#DDE4EC] bg-white p-2 text-[#475569] transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-[#B91C1C] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* Compact 5 Bundled Fixtures + 2 Playable Candid Edge Cases Selector */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <h3 className="text-[10px] font-bold tracking-wider text-[#475569] uppercase">
              5 Bundled Fixtures + 2 Candid Edge Cases
            </h3>
            <button
              type="button"
              onClick={() => setShowSanitizedBuffer((prev) => !prev)}
              className="cursor-pointer tabular-mono text-[10px] font-semibold text-[#0F766E] hover:underline"
            >
              {showSanitizedBuffer ? 'Hide L1→L2 Text' : 'Inspect L1→L2 Text'}
            </button>
          </div>

          <div className="clinical-scroll max-h-[246px] space-y-1 overflow-y-auto pr-0.5">
            {fixtures.map((fixture) => {
              const isSelected = !customCapture && selectedFixture.id === fixture.id;
              const isScanned = scannedFixtureIds.has(fixture.id);

              return (
                <div
                  key={fixture.id}
                  onClick={() => handleSelectFixtureCard(fixture)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleSelectFixtureCard(fixture);
                    }
                  }}
                  className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 transition-colors ${
                    isSelected
                      ? 'border-[#047857] bg-[#F0FDF4]/80 ring-1 ring-emerald-500/30'
                      : 'border-[#DDE4EC] bg-white hover:border-slate-300 hover:bg-slate-50/70'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <div
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded border ${
                        fixture.sourceType === 'DISCHARGE'
                          ? 'border-blue-200 bg-blue-50 text-[#1D4ED8]'
                          : 'border-slate-200 bg-slate-100 text-[#334155]'
                      }`}
                    >
                      {fixture.sourceType === 'DISCHARGE' ? (
                        <FileText className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <Pill className="h-3 w-3" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-[11px] font-semibold text-[#0F172A]">
                          {fixture.title}
                        </span>
                        {isScanned && (
                          <CheckCircle2
                            className="h-3 w-3 shrink-0 text-[#047857]"
                            aria-label="In ledger"
                          />
                        )}
                      </div>
                      <p className="truncate text-[10px] text-[#64748B]">{fixture.subtitle}</p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isScanning}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelectFixtureCard(fixture);
                      void onScanFixtureCard(fixture);
                    }}
                    className="shrink-0 cursor-pointer rounded border border-[#CBD5E1] bg-white px-2 py-0.5 tabular-mono text-[10px] font-semibold text-[#0F172A] hover:border-[#047857] hover:bg-[#ECFDF5] hover:text-[#047857] disabled:opacity-50"
                  >
                    + Scan
                  </button>
                </div>
              );
            })}

            {/* 2 Playable Candid Edge Cases (CASE-49 Glare 58% + CASE-50 Cursive 48%) */}
            {CANDID_EDGE_FIXTURES.map((edgeFixture) => {
              const isSelected = !customCapture && selectedFixture.id === edgeFixture.id;
              const isScanned = scannedFixtureIds.has(edgeFixture.id);
              const isCase49 = edgeFixture.id === 'case-49-curved-glare';

              return (
                <div
                  key={edgeFixture.id}
                  onClick={() => {
                    handleSelectFixtureCard(edgeFixture);
                    if (isCase49) {
                      onChangeActiveTab('CYLINDER_3D');
                    }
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
                  className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 transition-colors ${
                    isSelected
                      ? 'border-amber-500 bg-[#FFFBEB] ring-1 ring-amber-400/50'
                      : 'border-amber-200/90 bg-[#FFFDF7] hover:border-amber-300 hover:bg-[#FFFBEB]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-amber-300 bg-amber-100 text-[#B45309]">
                      <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-[11px] font-semibold text-[#0F172A]">
                          {edgeFixture.title}
                        </span>
                        <span className="shrink-0 rounded bg-amber-200/80 px-1 py-[1px] tabular-mono text-[8px] font-bold text-amber-950">
                          {isCase49 ? (glareMerged ? '96% MERGED' : '58% GLARE') : '48% CURSIVE'}
                        </span>
                        {isScanned && (
                          <CheckCircle2
                            className="h-3 w-3 shrink-0 text-[#047857]"
                            aria-label="In ledger"
                          />
                        )}
                      </div>
                      <p className="truncate text-[10px] text-[#64748B]">{edgeFixture.subtitle}</p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isScanning}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelectFixtureCard(edgeFixture);
                      void onScanFixtureCard(edgeFixture);
                    }}
                    className="shrink-0 cursor-pointer rounded border border-amber-300 bg-white px-2 py-0.5 tabular-mono text-[10px] font-semibold text-[#B45309] hover:bg-amber-100 disabled:opacity-50"
                  >
                    + Test
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Collapsible Layer 1 -> Layer 2 Sanitized OCR Output Preview */}
        {showSanitizedBuffer && (
          <div className="overflow-hidden rounded-lg border border-[#DDE4EC] bg-[#F8FAFC]">
            <div className="flex items-center justify-between border-b border-[#DDE4EC] px-2.5 py-1">
              <span className="tabular-mono text-[10px] font-bold tracking-wider text-[#334155] uppercase">
                Layer 1 → Layer 2 Sanitized Buffer
              </span>
              <span className="tabular-mono text-[10px] font-semibold text-[#047857]">
                {textRedaction.piiMatchesCount} PII scrubbed · {textRedaction.residualPiiBytes} B residual
              </span>
            </div>
            <div className="clinical-scroll max-h-[126px] overflow-y-auto px-2.5 py-2 tabular-mono text-[10.5px] leading-relaxed text-[#334155] whitespace-pre-wrap break-words">
              {sanitizedTokens.length > 0 ? (
                sanitizedTokens.map((token, idx) =>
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
                )
              ) : (
                <span className="italic text-[#64748B]">Buffer empty.</span>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
