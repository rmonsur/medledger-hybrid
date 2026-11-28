import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  ChevronDown,
  RotateCw,
  ScanLine,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  SegmentedControl,
  ThinkingLoader,
} from '@/components/affectui';
import { Bottle3DUnwrapper } from '@/components/Bottle3DUnwrapper';
import type { UseCaseId } from '@/components/OnboardingHub';
import { OpticalFirewallSlider } from '@/components/OpticalFirewallSlider';
import { CANDID_EDGE_FIXTURES } from '@/lib/hybridRouter';
import {
  countReadableOcrChars,
  MIN_READABLE_OCR_CHARS,
  runLocalOpticalOcr,
} from '@/lib/localOcr';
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
  activeUseCase?: UseCaseId | null;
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

const SCAN_PHASES = [
  'Hiding personal details locally',
  'Checking WHO INN & RxNorm rules',
  'Computing 24h daily limits',
];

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
  activeUseCase = 'DISCHARGE',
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

  const [customCapture, setCustomCapture] = useState<{
    fileName: string;
    imageDataUrl: string;
    rawOcrText: string;
    sourceType: SourceType;
    ocrRegions: PiiRegion[];
    manualRegions: PiiRegion[];
    ocrConfidence: number | null;
    ocrDurationMs: number | null;
    initialOcrSnippet: string;
    ocrTooBlurry: boolean;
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

  useEffect(() => {
    if (
      selectedFixture.id === 'case-49-curved-glare' ||
      selectedFixture.id === 'case-50-handwritten-sig'
    ) {
      setShowEdgeCases(true);
    }
  }, [selectedFixture.id]);

  // Filter sample labels thoughtfully by activeUseCase for zero clutter
  const visibleFixtures = useMemo(() => {
    if (activeUseCase === 'TRAVEL') {
      const preferredOrder = [
        'fixture-bd-napa-extend',
        'fixture-sg-panadol-cardiprin',
        'fixture-norco-5-325',
        'fixture-discharge-sheet',
      ];
      const byId = new Map(fixtures.map((f) => [f.id, f]));
      const ordered = preferredOrder
        .map((id) => byId.get(id))
        .filter((f): f is FixtureCase => Boolean(f));
      return ordered.length > 0 ? ordered : fixtures;
    }

    if (activeUseCase === 'AUDIT') {
      return fixtures.filter(
        (f) => f.id === 'fixture-norco-5-325' || f.id === 'fixture-tylenol-500',
      );
    }

    // DISCHARGE & CABINET: clean US hospital discharge + home bottle samples only
    return fixtures.filter((f) => f.region !== 'BD' && f.region !== 'SG');
  }, [activeUseCase, fixtures]);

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
      initialOcrSnippet: '',
      ocrTooBlurry: false,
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

      const readableCount = result.readableCharCount ?? countReadableOcrChars(result.rawText);
      const tooBlurry = readableCount < MIN_READABLE_OCR_CHARS;

      setCustomCapture((prev) =>
        prev
          ? {
              ...prev,
              rawOcrText: result.rawText,
              ocrRegions: result.piiRegions,
              ocrConfidence: result.confidence,
              ocrDurationMs: result.durationMs,
              initialOcrSnippet: result.rawText.slice(0, 120),
              ocrTooBlurry: tooBlurry,
            }
          : null,
      );

      setOcrProgress({
        running: false,
        pct: 100,
        status: tooBlurry
          ? `Read only ${readableCount} readable character${readableCount === 1 ? '' : 's'} locally in ${result.durationMs} ms`
          : `Read ${result.lineCount} lines on your device in ${result.durationMs} ms`,
        error: tooBlurry
          ? `Image too blurry to read safely (0 medications committed). Raw local OCR: "${result.rawText.trim() || '(no legible text)'}". Retake in clear lighting or edit the label text manually below.`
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

  const customReadableCharCount = customCapture
    ? countReadableOcrChars(customCapture.rawOcrText)
    : MIN_READABLE_OCR_CHARS;
  const customCaptureTooBlurry =
    Boolean(customCapture) &&
    !ocrProgress.running &&
    customReadableCharCount < MIN_READABLE_OCR_CHARS;

  const handleTriggerScan = () => {
    if (!activeRawOcrText.trim() || customCaptureTooBlurry) return;
    void onScanActiveSource({
      rawOcrText: activeRawOcrText,
      sourceType: activeSourceType,
      piiRegions: activePiiRegions,
      fixtureId: activeFixtureId,
    });
  };

  const renderEdgeCaseItems = () => (
    <ul className="mt-1.5 divide-y divide-[var(--color-rule)]">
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
                isSelected ? 'bg-[var(--color-warn-soft)]' : 'hover:bg-[var(--color-surface-tint)]'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <Badge tone="warning" size="sm">
                    {isCase49 ? 'CASE-49' : 'CASE-50'}
                  </Badge>
                  <span className="truncate text-sm font-medium text-[var(--color-ink)]">
                    {isCase49 ? 'Curved amber bottle glare' : 'Handwritten cursive directions'}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-xs text-[var(--color-ink-muted)]">
                  {isCase49
                    ? glareMerged
                      ? 'Verified across 3 angles (96%)'
                      : '58% confidence — triggers human review'
                    : '48% confidence — refuses to guess interval'}
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                disabled={isScanning}
                onClick={(e) => {
                  e.stopPropagation();
                  handleSelectFixtureCard(edgeFixture);
                  void onScanFixtureCard(edgeFixture);
                }}
                className="font-semibold text-[var(--color-warn)]"
              >
                Test
              </Button>
            </div>
          </li>
        );
      })}
    </ul>
  );

  return (
    <Card as="section" aria-label="Scan medication" className="p-5">
      {/* Calm Header + AffectUI Segmented Control */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-[18px] font-bold text-[var(--color-ink)]">
          Scan medication
        </h2>

        <SegmentedControl<ScannerStageTab>
          variant="tray"
          size="sm"
          kind="tabs"
          aria-label="Scanner view"
          value={activeTab}
          onChange={onChangeActiveTab}
          options={[
            { value: 'CYLINDER_3D', label: '3D Bottle' },
            { value: 'CURTAIN_SLIDER', label: 'Privacy Curtain' },
            { value: 'CAMERA_UPLOAD', label: 'Camera' },
          ]}
        />
      </div>

      {/* Stage Viewport */}
      <div>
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
                  <Button
                    variant="primary"
                    size="md"
                    onClick={handleCaptureCameraFrame}
                    icon={<ScanLine className="h-4 w-4" strokeWidth={1.75} />}
                    className="flex-1"
                  >
                    Capture &amp; read locally
                  </Button>
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={stopCamera}
                    icon={<Square className="h-3.5 w-3.5" strokeWidth={1.75} />}
                  >
                    Stop
                  </Button>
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
              <div className="flex flex-col items-center justify-center rounded-[12px] bg-[var(--color-paper)] px-5 py-9 text-center">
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
                  <Button
                    variant="primary"
                    size="md"
                    loading={cameraState.starting}
                    disabled={cameraState.starting}
                    onClick={() => void startCamera()}
                    icon={<Camera className="h-4 w-4" strokeWidth={1.75} />}
                  >
                    {cameraState.starting ? 'Opening...' : 'Open camera'}
                  </Button>
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() => fileInputRef.current?.click()}
                    icon={<Upload className="h-4 w-4" strokeWidth={1.75} />}
                  >
                    Upload photo
                  </Button>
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
                  <div className="mt-2 rounded-[10px] border border-[var(--color-warn)]/30 bg-[var(--color-warn-soft)] p-2.5 text-xs text-[var(--color-warn)]">
                    <div className="flex items-start gap-2 font-semibold">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
                      <span>
                        {customCaptureTooBlurry
                          ? 'Image too blurry to read safely (0 medications committed)'
                          : 'Optical text warning'}
                      </span>
                    </div>
                    <p className="mt-1 leading-relaxed">{ocrProgress.error}</p>
                  </div>
                )}
              </div>
            )}

            {customCapture && (
              <div className="space-y-2 rounded-[12px] bg-[var(--color-surface-tint)] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="truncate text-xs font-medium text-[var(--color-ink)]">
                    {customCapture.fileName}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <SegmentedControl<SourceType>
                      variant="tray"
                      size="sm"
                      aria-label="Capture source type"
                      value={customCapture.sourceType}
                      onChange={(nextType) =>
                        setCustomCapture((prev) => (prev ? { ...prev, sourceType: nextType } : null))
                      }
                      options={[
                        { value: 'BOTTLE', label: 'Home bottle' },
                        { value: 'DISCHARGE', label: 'Discharge sheet' },
                      ]}
                    />
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      Replace
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setCustomCapture(null)}
                    >
                      Close
                    </Button>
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

      {/* AffectUI Thinking Loader while scanning */}
      {isScanning && (
        <div>
          <ThinkingLoader
            size="sm"
            variant="pill"
            interval={850}
            loop
            phases={SCAN_PHASES}
          />
        </div>
      )}

      {/* Inline Calm Privacy Proof Strip */}
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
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
              className="cursor-pointer rounded-full border-0 bg-transparent p-0"
            >
              <Badge
                tone={hoveredField === field ? 'info' : 'success'}
                size="sm"
                className={
                  hoveredField === field
                    ? '!bg-[var(--color-accent)] !text-white'
                    : undefined
                }
              >
                {FRIENDLY_PII_NAME[field] ?? field}
              </Badge>
            </button>
          ))
        ) : (
          <span className="text-[var(--color-ink-muted)]">No personal details found</span>
        )}
      </div>

      {/* CASE-49 Honest Glare Recovery Banner */}
      {isGlareFixture && !customCapture && (
        <div
          className={`rounded-[12px] p-3.5 ${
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
              <Button
                variant="primary"
                size="md"
                disabled={isScanning}
                onClick={() => void onRunMultiFrameGlareMerge(selectedFixture)}
                icon={<RotateCw className="h-3.5 w-3.5" strokeWidth={2} />}
                className="w-full"
              >
                Unwrap 3 angles to verify Percocet 5/325
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Clean Action Row */}
      <div className="flex items-center gap-2">
        <Button
          variant="primary"
          size="lg"
          loading={isScanning}
          onClick={handleTriggerScan}
          disabled={
            isScanning ||
            ocrProgress.running ||
            !activeRawOcrText.trim() ||
            customCaptureTooBlurry
          }
          icon={<ScanLine className="h-4 w-4" strokeWidth={2} />}
          className="flex-1"
        >
          {isScanning
            ? 'Scanning...'
            : customCaptureTooBlurry
              ? 'Too blurry to commit'
              : 'Scan label'}
        </Button>

        {activeUseCase !== 'TRAVEL' && activeUseCase !== 'AUDIT' && (
          <Button
            variant="secondary"
            size="lg"
            onClick={() => void onLoadAllFixtures()}
            disabled={isScanning}
          >
            Load all 5
          </Button>
        )}

        <Button
          variant="secondary"
          size="lg"
          onClick={onClearLedger}
          disabled={ledgerItemCount === 0}
          aria-label="Clear medication list"
          title="Clear medication list"
          icon={<Trash2 className="h-4 w-4" strokeWidth={1.75} />}
        />
      </div>

      {/* Filtered Sample List (Tailored per Use Case) */}
      <div className="border-t border-[var(--color-rule)] pt-4">
        {activeUseCase === 'AUDIT' && (
          <div className="mb-3">
            <h3 className="text-xs font-medium text-[var(--color-ink-muted)]">
              Refusal &amp; glare edge cases
            </h3>
            {renderEdgeCaseItems()}
          </div>
        )}

        <h3 className="text-xs font-medium text-[var(--color-ink-muted)]">
          {activeUseCase === 'TRAVEL'
            ? 'Cross-border sample labels'
            : activeUseCase === 'AUDIT'
              ? 'Baseline labels'
              : 'Sample labels'}
        </h3>

        <ul className="mt-2 divide-y divide-[var(--color-rule)]">
          {visibleFixtures.map((fixture) => {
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
                      {activeUseCase === 'TRAVEL' && fixture.region && (
                        <Badge
                          tone={fixture.region === 'US' ? 'neutral' : 'success'}
                          size="sm"
                        >
                          {fixture.region}
                        </Badge>
                      )}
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

                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={isScanning}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelectFixtureCard(fixture);
                      void onScanFixtureCard(fixture);
                    }}
                    className="font-semibold text-[var(--color-accent)]"
                  >
                    Scan
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>

        {/* Quiet Collapsible Disclosure for Difficult Labels (non-AUDIT modes) */}
        {activeUseCase !== 'AUDIT' && (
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

            {showEdgeCases && renderEdgeCaseItems()}
          </div>
        )}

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
            <div className="clinical-scroll mt-2 max-h-[140px] overflow-y-auto rounded-[12px] bg-[var(--color-paper)] p-3 tabular-mono text-xs leading-relaxed text-[var(--color-ink)] whitespace-pre-wrap break-words">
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
    </Card>
  );
};
