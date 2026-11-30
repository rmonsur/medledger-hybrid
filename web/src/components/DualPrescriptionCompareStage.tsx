import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Globe2,
  Loader2,
  Plus,
  RotateCcw,
  ScanLine,
  ShieldAlert,
  Sparkles,
  Square,
  Upload,
  Volume2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type { UseCaseId } from '@/components/OnboardingHub';
import type { TravelCountry } from '@/components/TravelEquivalenceBar';
import {
  countReadableOcrChars,
  MIN_READABLE_OCR_CHARS,
  runLocalOpticalOcr,
} from '@/lib/localOcr';
import { redactImageOnCanvas } from '@/lib/piiFirewall';
import { lookupOfflineInternationalBrand } from '@/lib/rxnormVerifier';
import type {
  CaregiverLanguage,
  InternationalEquivalents,
  MedicationItem,
  PiiRegion,
  ReconciliationAlert,
  RemoteConfigState,
  SourceType,
} from '@/types/medledger';

export interface CapturedPrescriptionPhoto {
  id: string;
  photoNumber: number;
  label: string;
  imageUrl: string;
  rawImageUrl?: string;
  brandTitle: string;
  activeSummary: string;
  extractedCount?: number;
  dailyMg?: number;
  ingredientName?: string;
  region?: string;
  sourceType: SourceType;
  redactedFieldCount: number;
  piiRegions?: PiiRegion[];
  isLiveCapture?: boolean;
  usedHandwritingAi?: boolean;
  needsHandwritingHelp?: boolean;
}

/** Backwards-compatible alias for any callers importing the prior name. */
export type CapturedPrescriptionSlot = CapturedPrescriptionPhoto;

export interface CapturePhotoPayload {
  photoId: string;
  photoNumber: number;
  imageDataUrl: string;
  redactedImageUrl: string;
  headerMaskedImageUrl: string;
  rawOcrText: string;
  fileName: string;
  sourceType: SourceType;
  piiRegions: PiiRegion[];
  ocrTooBlurry: boolean;
  preferHandwritingAi?: boolean;
}

export interface DualPrescriptionCompareStageProps {
  activeUseCase: UseCaseId;
  travelCountry: TravelCountry;
  photos: CapturedPrescriptionPhoto[];
  onAddCapturedPhoto: (payload: CapturePhotoPayload) => Promise<void>;
  onRemovePhoto: (photoId: string) => void;
  onRunHandwritingAiOnPhoto: (photoId: string) => Promise<void>;
  onRunSamplePair: () => void;
  items: MedicationItem[];
  alerts: ReconciliationAlert[];
  remoteConfig: RemoteConfigState;
  selectedLanguage: CaregiverLanguage;
  onChangeLanguage: (lang: CaregiverLanguage) => void;
  onPlayCaregiverTts: (alert: ReconciliationAlert, language: CaregiverLanguage) => void;
  onStopCaregiverTts: () => void;
  playingTtsAlertId: string | null;
  ttsLoadingAlertId: string | null;
  airplaneMode: boolean;
  isBrowserOffline: boolean;
  offlineQueueCount: number;
  onToggleAirplaneMode: () => void;
  isScanning: boolean;
}

const LANGUAGE_OPTIONS: ReadonlyArray<{ code: CaregiverLanguage; label: string; short: string }> = [
  { code: 'en-US', label: 'EN', short: 'EN' },
  { code: 'es-ES', label: 'ES', short: 'ES' },
  { code: 'zh-CN', label: '中文', short: 'ZH' },
  { code: 'bn-BD', label: 'বাংলা', short: 'BN' },
  { code: 'vi-VN', label: 'VI', short: 'VI' },
];

const REGION_BADGES: ReadonlyArray<{
  key: 'US' | 'BD' | 'IN' | 'UK' | 'EU' | 'CN' | 'SG';
  flag: string;
  label: string;
}> = [
  { key: 'US', flag: '🇺🇸', label: 'US' },
  { key: 'BD', flag: '🇧🇩', label: 'BD' },
  { key: 'IN', flag: '🇮🇳', label: 'IN' },
  { key: 'UK', flag: '🇬🇧', label: 'UK' },
  { key: 'EU', flag: '🇪🇺', label: 'EU' },
  { key: 'CN', flag: '🇨🇳', label: 'CN' },
  { key: 'SG', flag: '🇸🇬', label: 'SG' },
];

const HEADER_PII_MASK_REGION: PiiRegion = {
  label: 'PATIENT HEADER MASKED',
  fieldType: 'NAME',
  text: '[PATIENT HEADER MASKED LOCALLY]',
  x: 0.0,
  y: 0.0,
  width: 1.0,
  height: 0.11,
};

function stageRoleCopy(useCase: UseCaseId): {
  eyebrow: string;
  headline: string;
  emptyPrompt: string;
  sampleBtnLabel: string;
} {
  if (useCase === 'TRAVEL') {
    return {
      eyebrow: 'Flexible Cross-Border Prescription Check',
      headline: 'Snap 1 prescription or multiple packs to find global equivalents & double doses',
      emptyPrompt:
        'Upload 1 doctor prescription or photograph multiple bottles/boxes. Every extracted medication shows 7-country equivalents and checks daily overlap.',
      sampleBtnLabel: 'Load country pair',
    };
  }
  if (useCase === 'DISASTER') {
    return {
      eyebrow: 'Zero-Wi-Fi Blackout Shelter Check',
      headline: 'Scan 1 or more chronic prescriptions & donated relief packs offline (0 B)',
      emptyPrompt:
        'Works with Wi-Fi completely disabled. Capture 1 sheet or add as many donated relief boxes as needed — all checks run locally on-device.',
      sampleBtnLabel: 'Re-run shelter kit',
    };
  }
  return {
    eyebrow: 'Flexible Prescription & Bottle Check',
    headline: 'Scan 1 prescription sheet — or add multiple bottles to compare',
    emptyPrompt:
      'No 2-photo minimum: a single doctor’s prescription sheet checks every drug on the page for double dosage, interactions, and 7-country equivalents. Add more photos anytime.',
    sampleBtnLabel: 'Run 2-bottle demo',
  };
}

export const DualPrescriptionCompareStage: React.FC<DualPrescriptionCompareStageProps> = ({
  activeUseCase,
  travelCountry,
  photos,
  onAddCapturedPhoto,
  onRemovePhoto,
  onRunHandwritingAiOnPhoto,
  onRunSamplePair,
  items,
  alerts,
  remoteConfig,
  selectedLanguage,
  onChangeLanguage,
  onPlayCaregiverTts,
  onStopCaregiverTts,
  playingTtsAlertId,
  ttsLoadingAlertId,
  airplaneMode,
  isBrowserOffline,
  offlineQueueCount,
  onToggleAirplaneMode,
  isScanning,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [handwritingBusyId, setHandwritingBusyId] = useState<string | null>(null);
  const [ocrState, setOcrState] = useState<{
    running: boolean;
    pct: number;
    message: string | null;
    warning: string | null;
  }>({ running: false, pct: 0, message: null, warning: null });

  const copy = stageRoleCopy(activeUseCase);
  const isOfflineActive = airplaneMode || isBrowserOffline;
  const nextPhotoNumber = photos.length + 1;

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraOpen(false);
    setCameraStarting(false);
  }, []);

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  const startCamera = async () => {
    setCameraError(null);
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setCameraError('Live webcam unavailable here — use Upload / Screenshot right beside it.');
      fileInputRef.current?.click();
      return;
    }
    setCameraStarting(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      setCameraStarting(false);
      window.requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {
            // Autoplay handled safely
          });
        }
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Camera permission declined';
      setCameraStarting(false);
      setCameraError(
        `Camera unavailable (${msg}). Use Upload / Screenshot to scan Photo ${nextPhotoNumber} locally.`,
      );
    }
  };

  const processCapturedImage = async (
    photoNumber: number,
    imageDataUrl: string,
    ocrSource: File | HTMLCanvasElement | string,
    fileName: string,
  ) => {
    const photoId = `photo-${Date.now().toString(36)}-${photoNumber}`;
    setOcrState({
      running: true,
      pct: 12,
      message: `Reading Photo ${photoNumber} locally on-device (0 B uploaded)...`,
      warning: null,
    });
    try {
      const result = await runLocalOpticalOcr(ocrSource, (pctValue) => {
        setOcrState({
          running: true,
          pct: Math.max(15, Math.min(96, Math.round(pctValue * 100))),
          message: `Reading Photo ${photoNumber} locally...`,
          warning: null,
        });
      });

      const readableChars = countReadableOcrChars(result.rawText);
      const tooBlurry = result.tooBlurryToRead || readableChars < MIN_READABLE_OCR_CHARS;

      let redactedUrl = imageDataUrl;
      if (result.piiRegions.length > 0) {
        try {
          const canvasRes = await redactImageOnCanvas(imageDataUrl, result.piiRegions);
          redactedUrl = canvasRes.redactedDataUrl || imageDataUrl;
        } catch {
          redactedUrl = imageDataUrl;
        }
      }

      // Always prepare a header-masked copy locally on-device for handwritten prescriptions
      // so patient name/age/DOB/phone at the top of an Rx pad NEVER leave the device.
      let headerMaskedUrl = redactedUrl;
      try {
        const maskedRes = await redactImageOnCanvas(imageDataUrl, [
          HEADER_PII_MASK_REGION,
          ...result.piiRegions,
        ]);
        headerMaskedUrl = maskedRes.redactedDataUrl || redactedUrl;
      } catch {
        headerMaskedUrl = redactedUrl;
      }

      const sourceType: SourceType = photoNumber === 1 ? 'DISCHARGE' : 'BOTTLE';
      await onAddCapturedPhoto({
        photoId,
        photoNumber,
        imageDataUrl,
        redactedImageUrl: redactedUrl,
        headerMaskedImageUrl: headerMaskedUrl,
        rawOcrText: result.rawText,
        fileName,
        sourceType,
        piiRegions: result.piiRegions,
        ocrTooBlurry: tooBlurry,
        preferHandwritingAi: tooBlurry && !isOfflineActive,
      });

      setOcrState({
        running: false,
        pct: 100,
        message: tooBlurry
          ? isOfflineActive
            ? null
            : `Photo ${photoNumber}: low printed text (${readableChars} chars) — masked patient header locally & checked handwriting via Hybrid AI.`
          : `Photo ${photoNumber} read locally in ${result.durationMs} ms (${result.piiRegions.length} personal field${result.piiRegions.length === 1 ? '' : 's'} hidden).`,
        warning:
          tooBlurry && isOfflineActive
            ? `Photo ${photoNumber} looks handwritten or low-contrast (${readableChars} printed chars) while Offline (0 B). Go online to use Redacted Handwriting AI, or retake closer.`
            : null,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Local OCR failed';
      setOcrState({
        running: false,
        pct: 0,
        message: null,
        warning: `Could not read Photo ${photoNumber} locally (${msg}). Try a clearer photo.`,
      });
    }
  };

  const handleSnapVideoFrame = async () => {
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
    await processCapturedImage(
      nextPhotoNumber,
      dataUrl,
      canvas,
      `camera-photo-${nextPhotoNumber}-${Date.now()}.png`,
    );
  };

  const handleFilesPicked = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (files.length === 0) return;

    let runningNum = photos.length + 1;
    for (const file of files) {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ''));
        reader.onerror = () => reject(new Error('Failed to read image file'));
        reader.readAsDataURL(file);
      });
      await processCapturedImage(runningNum, dataUrl, file, file.name);
      runningNum += 1;
    }
  };

  const activeItems = useMemo(() => items.filter((item) => !item.held), [items]);

  const primaryAlert = useMemo(() => {
    const critical = alerts.find((a) => a.severity === 'CRITICAL');
    return critical ?? alerts[0] ?? null;
  }, [alerts]);

  const totalApapMg = useMemo(
    () =>
      activeItems.reduce((sum, item) => {
        const apapIng = item.genericIngredients.find(
          (g) => g.name.toLowerCase() === 'acetaminophen',
        );
        return sum + (apapIng ? apapIng.strengthMg * item.dosesPerDay : 0);
      }, 0),
    [activeItems],
  );
  const apapCeiling = remoteConfig.acetaminophenCeilingMg;
  const apapExceeded = totalApapMg > apapCeiling;

  // Build Per-Medication 7-Jurisdiction International Equivalents across EVERY active drug on the prescription(s)
  const medicationEquivalentsRows = useMemo(() => {
    const seen = new Set<string>();
    const rows: Array<{
      id: string;
      brandName: string;
      whoInnName: string;
      dailySummary: string;
      equivalents: InternationalEquivalents;
      originRegion?: string;
    }> = [];

    for (const item of activeItems) {
      let eq = item.internationalEquivalents;
      let inn = item.whoInnName;
      if (!eq) {
        const byBrand = lookupOfflineInternationalBrand(item.brandName);
        if (byBrand) {
          eq = byBrand.equivalents;
          inn = inn ?? byBrand.whoInnName;
        } else if (item.genericIngredients[0]) {
          const byIng = lookupOfflineInternationalBrand(item.genericIngredients[0].name);
          if (byIng) {
            eq = byIng.equivalents;
            inn = inn ?? byIng.whoInnName;
          }
        }
      }
      if (!eq) continue;

      const dedupKey = `${item.brandName.toLowerCase()}|${item.dailyTotalMg}`;
      if (seen.has(dedupKey)) continue;
      seen.add(dedupKey);

      const dailySummary =
        item.genericIngredients
          .map((g) => {
            const total = Math.round(g.strengthMg * item.dosesPerDay * 100) / 100;
            return `${g.name.charAt(0).toUpperCase() + g.name.slice(1)} ${total.toLocaleString()} mg/day`;
          })
          .join(' + ') || `${item.dailyTotalMg.toLocaleString()} mg/day`;

      rows.push({
        id: item.id,
        brandName: item.brandName,
        whoInnName: inn ?? item.genericIngredients.map((g) => g.name).join(' / '),
        dailySummary,
        equivalents: eq,
        originRegion: item.originRegion,
      });
    }
    return rows;
  }, [activeItems]);

  const isPlayingPrimaryTts = Boolean(primaryAlert && playingTtsAlertId === primaryAlert.id);
  const isLoadingPrimaryTts = Boolean(primaryAlert && ttsLoadingAlertId === primaryAlert.id);

  return (
    <section
      aria-label="Flexible multi-photo prescription check and global equivalents"
      className="dose-card mb-7 p-5 sm:p-6"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold ${
                activeUseCase === 'DISASTER' || isOfflineActive
                  ? 'bg-[var(--color-warn-soft)] text-[var(--color-warn)]'
                  : 'bg-[var(--color-accent-soft)] text-[var(--color-accent-deep)]'
              }`}
            >
              {activeUseCase === 'DISASTER' || isOfflineActive ? (
                <WifiOff className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              ) : activeUseCase === 'TRAVEL' ? (
                <Globe2 className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              ) : (
                <ScanLine className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              )}
              <span>{copy.eyebrow}</span>
            </span>

            <span className="inline-flex items-center rounded-full bg-[var(--color-paper)] px-2.5 py-1 font-mono text-[12px] font-semibold text-[var(--color-ink-muted)] tabular-nums">
              {photos.length === 0
                ? '0 photos · 1+ supported'
                : `${photos.length} photo${photos.length === 1 ? '' : 's'} · ${activeItems.length} med${activeItems.length === 1 ? '' : 's'}`}
            </span>

            {isOfflineActive && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-warn-soft)] px-3 py-1 font-mono text-[12px] font-semibold text-[var(--color-warn)] tabular-nums">
                {isBrowserOffline
                  ? 'Wi-Fi Disconnected · 0 B Network'
                  : `Offline · 0 B Network · ${offlineQueueCount} queued`}
              </span>
            )}
          </div>

          <h2 className="mt-2 font-display text-[20px] font-bold tracking-tight text-[var(--color-ink)] sm:text-[22px]">
            {copy.headline}
          </h2>
        </div>

        {/* Flexible Camera + Multi-Upload Controls (works for 1 single Rx sheet OR 2, 3, 4+ bottles!) */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isScanning || ocrState.running || cameraStarting}
            onClick={() => (cameraOpen ? stopCamera() : void startCamera())}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[10px] bg-[var(--color-accent)] py-2 pr-4 pl-3.5 text-[14px] font-semibold text-white transition-transform active:scale-[0.96] hover:bg-[var(--color-accent-deep)] disabled:opacity-55"
          >
            <Camera className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />
            <span>
              {cameraOpen
                ? 'Close camera'
                : cameraStarting
                  ? 'Opening camera...'
                  : photos.length === 0
                    ? 'Take photo'
                    : `Add photo ${nextPhotoNumber}`}
            </span>
          </button>

          <button
            type="button"
            disabled={isScanning || ocrState.running}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[10px] border border-[var(--color-rule)] bg-[var(--color-surface)] py-2 pr-4 pl-3.5 text-[14px] font-semibold text-[var(--color-ink)] transition-transform active:scale-[0.96] hover:border-[var(--color-ink-muted)] disabled:opacity-55"
          >
            <Upload className="h-4 w-4 shrink-0" strokeWidth={1.85} aria-hidden="true" />
            <span>{photos.length === 0 ? 'Upload Rx / Photo' : 'Add photo(s)'}</span>
          </button>

          {activeUseCase === 'DISASTER' ? (
            <button
              type="button"
              onClick={onToggleAirplaneMode}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[10px] border border-[var(--color-rule)] bg-[var(--color-surface)] py-2 pr-3.5 pl-3 text-[13px] font-semibold text-[var(--color-ink)] transition-transform active:scale-[0.96]"
            >
              {isOfflineActive ? (
                <>
                  <Wifi className="h-4 w-4 text-[var(--color-accent)]" strokeWidth={2} aria-hidden="true" />
                  <span>Simulate signal restored</span>
                </>
              ) : (
                <>
                  <WifiOff className="h-4 w-4 text-[var(--color-warn)]" strokeWidth={2} aria-hidden="true" />
                  <span>Go offline</span>
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              disabled={isScanning}
              onClick={onRunSamplePair}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[10px] bg-[var(--color-paper)] py-2 pr-3.5 pl-3 text-[13px] font-semibold text-[var(--color-ink)] transition-transform active:scale-[0.96] hover:bg-[var(--color-accent-soft)] hover:text-[var(--color-accent-deep)] disabled:opacity-55"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
              <span>{copy.sampleBtnLabel}</span>
            </button>
          )}
        </div>
      </div>

      {/* Live Inline Webcam Viewfinder */}
      {cameraOpen && (
        <div className="dose-media-outline mt-4 overflow-hidden rounded-[14px] bg-[var(--color-ink)]">
          <div className="relative">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="block max-h-[280px] w-full object-cover"
            />
            <div className="pointer-events-none absolute inset-4 rounded-[10px] border border-dashed border-white/75" />
            <span className="absolute top-3 left-3 rounded-full bg-[var(--color-ink)]/85 px-3 py-1 text-xs font-semibold text-white">
              Framing Photo {nextPhotoNumber} · Personal info masked locally
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 p-3">
            <button
              type="button"
              onClick={() => void handleSnapVideoFrame()}
              className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-[var(--color-accent)] px-4 py-2 text-[14px] font-semibold text-white transition-transform active:scale-[0.96]"
            >
              <ScanLine className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              <span>Snap Photo {nextPhotoNumber} &amp; check locally</span>
            </button>
            <button
              type="button"
              onClick={stopCamera}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[10px] bg-white/15 px-4 py-2 text-[14px] font-semibold text-white transition-transform active:scale-[0.96]"
            >
              <Square className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              <span>Cancel</span>
            </button>
          </div>
        </div>
      )}

      {/* OCR / Camera inline feedback */}
      {(cameraError || ocrState.running || ocrState.message || ocrState.warning) && (
        <div className="mt-3.5 space-y-2">
          {ocrState.running && (
            <div className="rounded-[12px] bg-[var(--color-accent-soft)] px-4 py-2.5">
              <div className="flex items-center justify-between text-[13px] font-semibold text-[var(--color-accent-deep)]">
                <span>{ocrState.message}</span>
                <span className="font-mono tabular-nums">{ocrState.pct}%</span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-surface)]">
                <div
                  style={{ transform: `scaleX(${Math.max(0.08, ocrState.pct / 100)})` }}
                  className="h-full origin-left rounded-full bg-[var(--color-accent)] transition-transform duration-150"
                />
              </div>
            </div>
          )}
          {!ocrState.running && ocrState.message && (
            <p className="rounded-[10px] bg-[var(--color-accent-soft)] px-3.5 py-2 text-[13px] font-medium text-[var(--color-accent-deep)]">
              {ocrState.message}
            </p>
          )}
          {(ocrState.warning || cameraError) && (
            <p className="rounded-[10px] bg-[var(--color-warn-soft)] px-3.5 py-2 text-[13px] font-medium text-[var(--color-warn)]">
              {ocrState.warning ?? cameraError}
            </p>
          )}
        </div>
      )}

      {/* Flexible 0..N Photo Strip (Single Prescription Sheet OR Multiple Bottles — NO forced 2-photo lock!) */}
      {photos.length === 0 ? (
        <div className="mt-5 flex flex-col items-center justify-center rounded-[14px] border border-dashed border-[var(--color-rule)] bg-[var(--color-paper)] px-6 py-8 text-center">
          <Camera className="h-7 w-7 text-[var(--color-accent)]" strokeWidth={1.65} aria-hidden="true" />
          <p className="mt-2.5 text-[15px] font-bold text-[var(--color-ink)]">
            Snap or upload 1 prescription sheet — or add multiple bottles
          </p>
          <p className="mt-1 max-w-[540px] text-[13px] leading-relaxed text-[var(--color-ink-muted)]">
            {copy.emptyPrompt}
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-[10px] bg-[var(--color-accent)] px-4 py-2 text-[13px] font-semibold text-white transition-transform active:scale-[0.96] hover:bg-[var(--color-accent-deep)]"
            >
              <Upload className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              <span>Upload Rx / Screenshot</span>
            </button>
            <button
              type="button"
              onClick={() => void startCamera()}
              className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-[10px] border border-[var(--color-rule)] bg-[var(--color-surface)] px-4 py-2 text-[13px] font-semibold text-[var(--color-ink)] transition-transform active:scale-[0.96]"
            >
              <Camera className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              <span>Use camera</span>
            </button>
          </div>
        </div>
      ) : (
        <div
          className={`mt-5 grid grid-cols-1 gap-3 ${
            photos.length === 1
              ? 'md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]'
              : 'sm:grid-cols-2 lg:grid-cols-3'
          }`}
        >
          {photos.map((photo, index) => {
            const isBusyAi = handwritingBusyId === photo.id;
            return (
              <div
                key={photo.id}
                className="flex flex-col rounded-[14px] bg-[var(--color-paper)] p-3.5 ring-1 ring-[var(--color-rule)]"
              >
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--color-accent)] text-xs font-bold text-white tabular-nums">
                      {index + 1}
                    </span>
                    <span className="truncate text-[14px] font-bold text-[var(--color-ink)]">
                      {photo.label}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="rounded-full bg-[var(--color-accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--color-accent-deep)]">
                      {photo.redactedFieldCount > 0
                        ? `${photo.redactedFieldCount} PII hidden`
                        : '0 B PII'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onRemovePhoto(photo.id)}
                      aria-label={`Remove Photo ${index + 1}`}
                      className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[var(--color-ink-muted)] transition-transform active:scale-[0.92] hover:bg-[var(--color-surface)] hover:text-[var(--color-danger)]"
                    >
                      <X className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Image Preview Frame (Concentric radius 10px, subtle pure-black 1px outline) */}
                <div className="dose-media-outline relative overflow-hidden rounded-[10px] bg-[var(--color-surface)]">
                  <img
                    src={photo.imageUrl}
                    alt={`${photo.label}: ${photo.brandTitle}`}
                    className="h-[164px] w-full object-cover"
                  />
                  {photo.region && (
                    <span className="absolute top-2 left-2 rounded-full bg-[var(--color-ink)]/85 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-white">
                      {photo.region}
                    </span>
                  )}
                  <span className="absolute right-2 bottom-2 rounded-full bg-[var(--color-accent)]/92 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                    {photo.usedHandwritingAi
                      ? 'Header masked · Hybrid AI'
                      : `Photo ${index + 1} · Masked locally`}
                  </span>
                </div>

                <div className="mt-2.5 flex flex-1 flex-col justify-between gap-2">
                  <div>
                    <p className="truncate text-[15px] font-bold text-[var(--color-ink)]">
                      {photo.brandTitle}
                    </p>
                    <p className="mt-0.5 font-mono text-[13px] font-semibold text-[var(--color-accent-deep)] tabular-nums">
                      {photo.activeSummary}
                    </p>
                  </div>

                  {/* 1-Tap Redacted Handwriting AI button for live uploaded/captured prescriptions */}
                  {photo.isLiveCapture && !isOfflineActive && (
                    <button
                      type="button"
                      disabled={isBusyAi || isScanning}
                      onClick={async () => {
                        setHandwritingBusyId(photo.id);
                        try {
                          await onRunHandwritingAiOnPhoto(photo.id);
                        } finally {
                          setHandwritingBusyId(null);
                        }
                      }}
                      className={`inline-flex min-h-[38px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-[9px] px-3 py-1.5 text-[12px] font-semibold transition-transform active:scale-[0.96] disabled:opacity-55 ${
                        photo.needsHandwritingHelp
                          ? 'bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-deep)]'
                          : 'border border-[var(--color-rule)] bg-[var(--color-surface)] text-[var(--color-ink)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent-deep)]'
                      }`}
                    >
                      {isBusyAi ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                      )}
                      <span>
                        {isBusyAi
                          ? 'Reading handwriting (header masked)...'
                          : photo.usedHandwritingAi
                            ? 'Re-read handwriting (Redacted AI)'
                            : 'Read handwriting (Redacted AI)'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {/* Optional "+ Add another photo" card — never mandatory! */}
          <button
            type="button"
            disabled={isScanning || ocrState.running}
            onClick={() => fileInputRef.current?.click()}
            className="flex min-h-[210px] cursor-pointer flex-col items-center justify-center rounded-[14px] border border-dashed border-[var(--color-rule)] bg-[var(--color-surface)] px-4 py-6 text-center transition-transform active:scale-[0.98] hover:border-[var(--color-accent)] hover:bg-[var(--color-surface-tint)] disabled:opacity-55"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent-deep)]">
              <Plus className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" />
            </span>
            <span className="mt-2.5 text-[14px] font-bold text-[var(--color-ink)]">
              Add another photo (optional)
            </span>
            <span className="mt-1 max-w-[210px] text-[12px] leading-relaxed text-[var(--color-ink-muted)]">
              Compare an extra bottle, second page, or foreign pack alongside Photo 1
            </span>
          </button>
        </div>
      )}

      {/* OUTCOME 1: Immediate Double-Dosage & Interaction Verdict + 5-Language TTS */}
      {(activeItems.length > 0 || primaryAlert) && (
        <div
          className={`mt-4 rounded-[14px] p-4 ${
            primaryAlert?.severity === 'CRITICAL' || apapExceeded
              ? 'bg-[var(--color-danger-soft)] ring-1 ring-[var(--color-danger)]/25'
              : primaryAlert
                ? 'bg-[var(--color-warn-soft)] ring-1 ring-[var(--color-warn)]/25'
                : 'bg-[var(--color-accent-soft)] ring-1 ring-[var(--color-accent)]/25'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                {primaryAlert?.severity === 'CRITICAL' || apapExceeded ? (
                  <ShieldAlert
                    className="h-5 w-5 shrink-0 text-[var(--color-danger)]"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                ) : primaryAlert ? (
                  <AlertTriangle
                    className="h-5 w-5 shrink-0 text-[var(--color-warn)]"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                ) : (
                  <CheckCircle2
                    className="h-5 w-5 shrink-0 text-[var(--color-accent)]"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                )}

                <span
                  className={`text-[15px] font-bold ${
                    primaryAlert?.severity === 'CRITICAL' || apapExceeded
                      ? 'text-[var(--color-danger)]'
                      : primaryAlert
                        ? 'text-[var(--color-warn)]'
                        : 'text-[var(--color-accent-deep)]'
                  }`}
                >
                  {primaryAlert
                    ? primaryAlert.title
                    : `All ${activeItems.length} scanned medication${activeItems.length === 1 ? '' : 's'} checked — no double dosage detected`}
                </span>

                {alerts.length > 1 && (
                  <span className="rounded-full bg-[var(--color-danger)] px-2.5 py-0.5 font-mono text-[11px] font-bold text-white tabular-nums">
                    {alerts.length} findings
                  </span>
                )}

                {totalApapMg > 0 && (
                  <span
                    className={`rounded-full px-2.5 py-0.5 font-mono text-[12px] font-bold tabular-nums ${
                      apapExceeded
                        ? 'bg-[var(--color-danger)] text-white'
                        : 'bg-[var(--color-surface)] text-[var(--color-accent-deep)]'
                    }`}
                  >
                    {totalApapMg.toLocaleString()} / {apapCeiling.toLocaleString()} mg/day
                  </span>
                )}
              </div>

              {primaryAlert && (
                <p className="text-[14px] leading-relaxed text-[var(--color-ink)]">
                  {primaryAlert.description}
                </p>
              )}
            </div>

            {/* Inline 5-Language TTS Instruction Controls (EN · ES · 中文 · বাংলা · VI + Listen) */}
            {primaryAlert && (
              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="radiogroup"
                  aria-label="Voice instruction language"
                  className="inline-flex items-center rounded-[10px] bg-[var(--color-surface)] p-1 ring-1 ring-[var(--color-rule)]"
                >
                  {LANGUAGE_OPTIONS.map((lang) => {
                    const active = selectedLanguage === lang.code;
                    return (
                      <button
                        key={lang.code}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => onChangeLanguage(lang.code)}
                        className={`min-h-[34px] cursor-pointer rounded-[7px] px-2.5 text-[12px] font-bold transition-colors ${
                          active
                            ? 'bg-[var(--color-accent)] text-white'
                            : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                        }`}
                      >
                        {lang.label}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  disabled={isLoadingPrimaryTts}
                  onClick={() =>
                    isPlayingPrimaryTts
                      ? onStopCaregiverTts()
                      : onPlayCaregiverTts(primaryAlert, selectedLanguage)
                  }
                  className={`inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-[10px] py-2 pr-4 pl-3.5 text-[14px] font-semibold text-white transition-transform active:scale-[0.96] disabled:opacity-60 ${
                    isPlayingPrimaryTts
                      ? 'bg-[var(--color-ink)]'
                      : 'bg-[var(--color-accent)] hover:bg-[var(--color-accent-deep)]'
                  }`}
                >
                  {isLoadingPrimaryTts ? (
                    <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} aria-hidden="true" />
                  ) : isPlayingPrimaryTts ? (
                    <Square className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                  ) : (
                    <Volume2 className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                  )}
                  <span>
                    {isLoadingPrimaryTts
                      ? 'Preparing audio...'
                      : isPlayingPrimaryTts
                        ? 'Stop'
                        : `Listen (${LANGUAGE_OPTIONS.find((l) => l.code === selectedLanguage)?.short ?? 'EN'})`}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* OUTCOME 2: Per-Medication 7-Jurisdiction International Equivalents Matrix (ALWAYS shown for every extracted drug!) */}
      {medicationEquivalentsRows.length > 0 && (
        <div className="mt-4 rounded-[14px] bg-[var(--color-surface-tint)] p-4 ring-1 ring-[var(--color-rule)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Globe2 className="h-4 w-4 text-[var(--color-accent)]" strokeWidth={2} aria-hidden="true" />
              <span className="text-[14px] font-bold text-[var(--color-ink)]">
                International equivalents across 7 jurisdictions ({medicationEquivalentsRows.length}{' '}
                medication{medicationEquivalentsRows.length === 1 ? '' : 's'})
              </span>
            </div>
            <span className="font-mono text-[12px] text-[var(--color-ink-muted)]">
              WHO INN · US · BD · IN · UK · EU · CN · SG · offline
            </span>
          </div>

          <div className="mt-3 space-y-2.5">
            {medicationEquivalentsRows.map((row) => (
              <div
                key={row.id}
                className="rounded-[12px] bg-[var(--color-surface)] p-3 ring-1 ring-[var(--color-rule)]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[14px] font-bold text-[var(--color-ink)]">
                      {row.brandName}
                    </span>
                    <span className="rounded-full bg-[var(--color-accent-soft)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--color-accent-deep)]">
                      WHO INN: {row.whoInnName}
                    </span>
                  </div>
                  <span className="font-mono text-[12px] font-semibold text-[var(--color-ink-muted)] tabular-nums">
                    {row.dailySummary}
                  </span>
                </div>

                <div className="mt-2.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-7">
                  {REGION_BADGES.map((reg) => {
                    const name = row.equivalents[reg.key];
                    const isHighlighted = activeUseCase === 'TRAVEL' && reg.key === travelCountry;
                    return (
                      <div
                        key={reg.key}
                        className={`rounded-[8px] px-2.5 py-1.5 ${
                          isHighlighted
                            ? 'bg-[var(--color-accent)] text-white'
                            : 'bg-[var(--color-paper)] text-[var(--color-ink)]'
                        }`}
                      >
                        <div className="flex items-center gap-1 text-[10px] font-bold opacity-80">
                          <span aria-hidden="true">{reg.flag}</span>
                          <span>{reg.label}</span>
                        </div>
                        <p className="mt-0.5 truncate text-[12px] font-semibold" title={name ?? '—'}>
                          {name ?? '—'}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={(e) => void handleFilesPicked(e)}
        className="hidden"
        aria-label="Upload one or more prescription or bottle photos"
      />
    </section>
  );
};
