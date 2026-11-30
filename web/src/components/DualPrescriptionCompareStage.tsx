import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Camera,
  CheckCircle2,
  Globe2,
  Loader2,
  RotateCcw,
  ScanLine,
  ShieldAlert,
  Square,
  Upload,
  Volume2,
  Wifi,
  WifiOff,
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
  MedicationItem,
  PiiRegion,
  ReconciliationAlert,
  RemoteConfigState,
  SourceType,
} from '@/types/medledger';

export interface CapturedPrescriptionSlot {
  slotNumber: 1 | 2;
  label: string;
  imageUrl: string;
  brandTitle: string;
  activeSummary: string;
  dailyMg?: number;
  ingredientName?: string;
  region?: string;
  sourceType: SourceType;
  redactedFieldCount: number;
  isLiveCapture?: boolean;
}

export interface DualPrescriptionCompareStageProps {
  activeUseCase: UseCaseId;
  travelCountry: TravelCountry;
  slot1: CapturedPrescriptionSlot | null;
  slot2: CapturedPrescriptionSlot | null;
  activeSlot: 1 | 2;
  onSelectActiveSlot: (slot: 1 | 2) => void;
  onCaptureToSlot: (payload: {
    slot: 1 | 2;
    imageDataUrl: string;
    redactedImageUrl: string;
    rawOcrText: string;
    fileName: string;
    sourceType: SourceType;
    piiRegions: PiiRegion[];
    ocrTooBlurry: boolean;
  }) => Promise<void>;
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
  key: 'US' | 'IN' | 'UK' | 'EU' | 'CN' | 'BD' | 'SG';
  flag: string;
  label: string;
}> = [
  { key: 'US', flag: '🇺🇸', label: 'US' },
  { key: 'IN', flag: '🇮🇳', label: 'IN' },
  { key: 'UK', flag: '🇬🇧', label: 'UK' },
  { key: 'EU', flag: '🇪🇺', label: 'EU' },
  { key: 'CN', flag: '🇨🇳', label: 'CN' },
  { key: 'BD', flag: '🇧🇩', label: 'BD' },
  { key: 'SG', flag: '🇸🇬', label: 'SG' },
];

function slotRoleCopy(useCase: UseCaseId): {
  eyebrow: string;
  headline: string;
  slot1Title: string;
  slot1Hint: string;
  slot2Title: string;
  slot2Hint: string;
  sampleBtnLabel: string;
} {
  if (useCase === 'TRAVEL') {
    return {
      eyebrow: 'Cross-Border Camera Comparison',
      headline: 'Snap your home Rx beside any foreign pharmacy pack',
      slot1Title: 'Image 1 · Your Home Rx',
      slot1Hint: 'Existing prescription from home (e.g., Norco 5/325)',
      slot2Title: 'Image 2 · Foreign Pharmacy Pack',
      slot2Hint: 'Snap any foreign box to resolve all 7 country equivalents + dose',
      sampleBtnLabel: 'Load country pair',
    };
  }
  if (useCase === 'DISASTER') {
    return {
      eyebrow: 'Zero-Wi-Fi Blackout Shelter Check',
      headline: 'Compare chronic Rx against donated relief packs offline',
      slot1Title: 'Image 1 · Chronic Prescription',
      slot1Hint: 'Displaced patient’s daily medicine (e.g., Coumadin 5 mg)',
      slot2Title: 'Image 2 · Donated Relief Pack',
      slot2Hint: 'Snap donated EU/IN/SG relief boxes with Wi-Fi disabled (0 B)',
      sampleBtnLabel: 'Re-run shelter kit',
    };
  }
  return {
    eyebrow: 'Side-by-Side Prescription Juxtaposition',
    headline: 'Compare Image 1 (Existing Rx) against Image 2 (New / Home Bottle)',
    slot1Title: 'Image 1 · Existing / Discharge Rx',
    slot1Hint: 'Photograph or upload your hospital discharge sheet or current Rx',
    slot2Title: 'Image 2 · New / Home Bottle',
    slot2Hint: 'Photograph or upload the second bottle to check combined daily dosage',
    sampleBtnLabel: 'Run 2-bottle demo',
  };
}

export const DualPrescriptionCompareStage: React.FC<DualPrescriptionCompareStageProps> = ({
  activeUseCase,
  travelCountry,
  slot1,
  slot2,
  activeSlot,
  onSelectActiveSlot,
  onCaptureToSlot,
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
  const [ocrState, setOcrState] = useState<{
    running: boolean;
    pct: number;
    message: string | null;
    warning: string | null;
  }>({ running: false, pct: 0, message: null, warning: null });

  const copy = slotRoleCopy(activeUseCase);
  const isOfflineActive = airplaneMode || isBrowserOffline;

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
      setCameraError(`Camera unavailable (${msg}). Use Upload / Screenshot to scan Image ${activeSlot} locally.`);
    }
  };

  const processCapturedImage = async (
    targetSlot: 1 | 2,
    imageDataUrl: string,
    ocrSource: File | HTMLCanvasElement | string,
    fileName: string,
  ) => {
    setOcrState({
      running: true,
      pct: 12,
      message: `Reading Image ${targetSlot} locally on-device (0 B uploaded)...`,
      warning: null,
    });
    try {
      const result = await runLocalOpticalOcr(ocrSource, (pctValue) => {
        setOcrState({
          running: true,
          pct: Math.max(15, Math.min(96, Math.round(pctValue * 100))),
          message: `Reading Image ${targetSlot} locally...`,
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

      const sourceType: SourceType = targetSlot === 1 ? 'DISCHARGE' : 'BOTTLE';
      await onCaptureToSlot({
        slot: targetSlot,
        imageDataUrl,
        redactedImageUrl: redactedUrl,
        rawOcrText: result.rawText,
        fileName,
        sourceType,
        piiRegions: result.piiRegions,
        ocrTooBlurry: tooBlurry,
      });

      setOcrState({
        running: false,
        pct: 100,
        message: tooBlurry
          ? null
          : `Image ${targetSlot} read locally in ${result.durationMs} ms (${result.piiRegions.length} personal field${result.piiRegions.length === 1 ? '' : 's'} hidden).`,
        warning: tooBlurry
          ? `Image ${targetSlot} had too little readable text (${readableChars} chars) — retake closer in brighter light.`
          : null,
      });

      // Automatically advance from Image 1 -> Image 2 so user uses the SAME camera button twice!
      if (!tooBlurry && targetSlot === 1) {
        onSelectActiveSlot(2);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Local OCR failed';
      setOcrState({
        running: false,
        pct: 0,
        message: null,
        warning: `Could not read Image ${targetSlot} locally (${msg}). Try a clearer photo.`,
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
      activeSlot,
      dataUrl,
      canvas,
      `camera-image-${activeSlot}-${Date.now()}.png`,
    );
  };

  const handleFilePicked = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ''));
      reader.onerror = () => reject(new Error('Failed to read image file'));
      reader.readAsDataURL(file);
    });
    await processCapturedImage(activeSlot, dataUrl, file, file.name);
  };

  // Compute live combined acetaminophen + primary critical alert for the instant juxtaposition verdict
  const activeItems = useMemo(() => items.filter((item) => !item.held), [items]);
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

  const primaryAlert = useMemo(() => {
    const critical = alerts.find((a) => a.severity === 'CRITICAL');
    return critical ?? alerts[0] ?? null;
  }, [alerts]);

  // Resolve 7-jurisdiction equivalents for Travel mode from Slot 2 or the newest international item
  const travelEquivalents = useMemo(() => {
    if (activeUseCase !== 'TRAVEL') return null;
    const candidateQuery =
      slot2?.brandTitle ||
      activeItems.find((i) => i.sourceType === 'BOTTLE')?.brandName ||
      '';
    if (!candidateQuery) return null;
    return lookupOfflineInternationalBrand(candidateQuery);
  }, [activeItems, activeUseCase, slot2?.brandTitle]);

  const isPlayingPrimaryTts = Boolean(primaryAlert && playingTtsAlertId === primaryAlert.id);
  const isLoadingPrimaryTts = Boolean(primaryAlert && ttsLoadingAlertId === primaryAlert.id);

  const renderSlotCard = (
    slotNumber: 1 | 2,
    slotData: CapturedPrescriptionSlot | null,
    title: string,
    hint: string,
  ) => {
    const isSelected = activeSlot === slotNumber;
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={() => onSelectActiveSlot(slotNumber)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelectActiveSlot(slotNumber);
          }
        }}
        className={`flex flex-col rounded-[14px] bg-[var(--color-paper)] p-3.5 transition-shadow duration-150 cursor-pointer ${
          isSelected
            ? 'ring-2 ring-[var(--color-accent)] bg-[var(--color-surface)]'
            : 'ring-1 ring-[var(--color-rule)] hover:ring-[var(--color-ink-muted)]/40'
        }`}
      >
        {/* Slot Header */}
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums ${
                slotData
                  ? 'bg-[var(--color-accent)] text-white'
                  : isSelected
                    ? 'bg-[var(--color-ink)] text-white'
                    : 'bg-[var(--color-rule)] text-[var(--color-ink)]'
              }`}
            >
              {slotNumber}
            </span>
            <span className="truncate text-[14px] font-bold text-[var(--color-ink)]">
              {title}
            </span>
          </div>
          {slotData ? (
            <span className="shrink-0 rounded-full bg-[var(--color-accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--color-accent-deep)]">
              {slotData.redactedFieldCount > 0
                ? `${slotData.redactedFieldCount} PII hidden`
                : '0 B PII'}
            </span>
          ) : (
            <span className="shrink-0 rounded-full bg-[var(--color-surface)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--color-ink-muted)]">
              {isSelected ? 'Next capture' : 'Waiting'}
            </span>
          )}
        </div>

        {/* Image Preview Frame (Concentric radius 10px = 14px - 4px padding/inset, pure black 0.1 outline) */}
        {slotData ? (
          <div className="space-y-2.5">
            <div className="dose-media-outline relative overflow-hidden rounded-[10px] bg-[var(--color-surface)]">
              <img
                src={slotData.imageUrl}
                alt={`${title}: ${slotData.brandTitle}`}
                className="h-[156px] w-full object-cover"
              />
              {slotData.region && (
                <span className="absolute top-2 left-2 rounded-full bg-[var(--color-ink)]/85 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-white">
                  {slotData.region}
                </span>
              )}
              <span className="absolute right-2 bottom-2 rounded-full bg-[var(--color-accent)]/92 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                Image {slotNumber} · Masked locally
              </span>
            </div>

            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-[15px] font-bold text-[var(--color-ink)]">
                  {slotData.brandTitle}
                </p>
                <p className="mt-0.5 font-mono text-[13px] font-semibold text-[var(--color-accent-deep)] tabular-nums">
                  {slotData.activeSummary}
                </p>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectActiveSlot(slotNumber);
                  fileInputRef.current?.click();
                }}
                className="inline-flex min-h-[36px] shrink-0 cursor-pointer items-center gap-1 rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-surface)] px-2.5 text-[12px] font-semibold text-[var(--color-ink-muted)] transition-transform active:scale-[0.96] hover:text-[var(--color-ink)]"
              >
                <Camera className="h-3.5 w-3.5" strokeWidth={1.85} aria-hidden="true" />
                <span>Retake</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex h-[196px] flex-col items-center justify-center rounded-[10px] border border-dashed border-[var(--color-rule)] bg-[var(--color-surface)] px-4 text-center">
            <Camera
              className="h-6 w-6 text-[var(--color-accent)]"
              strokeWidth={1.65}
              aria-hidden="true"
            />
            <p className="mt-2 text-[14px] font-semibold text-[var(--color-ink)]">
              Tap Camera below for Image {slotNumber}
            </p>
            <p className="mt-1 max-w-[230px] text-[12px] leading-relaxed text-[var(--color-ink-muted)]">
              {hint}
            </p>
          </div>
        )}
      </div>
    );
  };

  return (
    <section
      aria-label="Side-by-side two-photo dosage comparison"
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
                <ArrowLeftRight className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              )}
              <span>{copy.eyebrow}</span>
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

        {/* Unified Single Camera Button (captures Image 1 -> auto-advances to Image 2) + Upload + Sample Pair */}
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
                  : `Capture Image ${activeSlot}`}
            </span>
          </button>

          <button
            type="button"
            disabled={isScanning || ocrState.running}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[10px] border border-[var(--color-rule)] bg-[var(--color-surface)] py-2 pr-4 pl-3.5 text-[14px] font-semibold text-[var(--color-ink)] transition-transform active:scale-[0.96] hover:border-[var(--color-ink-muted)] disabled:opacity-55"
          >
            <Upload className="h-4 w-4 shrink-0" strokeWidth={1.85} aria-hidden="true" />
            <span>Photo / Screenshot {activeSlot}</span>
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

      {/* Live Inline Webcam Viewfinder (appears when user opens Camera for Image 1 or Image 2) */}
      {cameraOpen && (
        <div className="dose-media-outline mt-4 overflow-hidden rounded-[14px] bg-[var(--color-ink)]">
          <div className="relative">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="block max-h-[260px] w-full object-cover"
            />
            <div className="pointer-events-none absolute inset-4 rounded-[10px] border border-dashed border-white/75" />
            <span className="absolute top-3 left-3 rounded-full bg-[var(--color-ink)]/85 px-3 py-1 text-xs font-semibold text-white">
              Framing Image {activeSlot} · {activeSlot === 1 ? copy.slot1Title : copy.slot2Title}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 p-3">
            <button
              type="button"
              onClick={() => void handleSnapVideoFrame()}
              className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-[var(--color-accent)] px-4 py-2 text-[14px] font-semibold text-white transition-transform active:scale-[0.96]"
            >
              <ScanLine className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              <span>Snap Image {activeSlot} &amp; mask locally</span>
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

      {/* Side-by-Side Juxtaposed Prescription Cards: IMAGE 1  vs  IMAGE 2 */}
      <div className="mt-5 grid grid-cols-1 items-stretch gap-3 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        {renderSlotCard(1, slot1, copy.slot1Title, copy.slot1Hint)}

        <div className="flex items-center justify-center py-0.5 md:px-1">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--color-ink)] font-mono text-[12px] font-bold tracking-wider text-white">
            VS
          </div>
        </div>

        {renderSlotCard(2, slot2, copy.slot2Title, copy.slot2Hint)}
      </div>

      {/* Travel Mode Money Shot: Instant 7-Jurisdiction Equivalent Grid for Image 2 */}
      {activeUseCase === 'TRAVEL' && travelEquivalents && (
        <div className="mt-4 rounded-[14px] bg-[var(--color-surface-tint)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Globe2 className="h-4 w-4 text-[var(--color-accent)]" strokeWidth={2} aria-hidden="true" />
              <span className="text-[14px] font-bold text-[var(--color-ink)]">
                Global equivalents for {slot2?.brandTitle ?? travelEquivalents.brandName}
              </span>
              <span className="rounded-full bg-[var(--color-surface)] px-2.5 py-0.5 font-mono text-[12px] font-semibold text-[var(--color-accent-deep)]">
                WHO INN: {travelEquivalents.whoInnName}
              </span>
            </div>
            <span className="font-mono text-[12px] text-[var(--color-ink-muted)]">
              Active region: {travelCountry} · &lt; 1 ms offline
            </span>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
            {REGION_BADGES.map((reg) => {
              const name = travelEquivalents.equivalents[reg.key];
              const isSelectedCountry = reg.key === travelCountry;
              return (
                <div
                  key={reg.key}
                  className={`rounded-[10px] px-2.5 py-2 ${
                    isSelectedCountry
                      ? 'bg-[var(--color-accent)] text-white'
                      : 'bg-[var(--color-surface)] text-[var(--color-ink)] ring-1 ring-[var(--color-rule)]'
                  }`}
                >
                  <div className="flex items-center gap-1 text-[11px] font-bold opacity-85">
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
      )}

      {/* Immediate Juxtaposed Dosage Comparison & 5-Language TTS Instruction Bar */}
      {(activeItems.length > 0 || primaryAlert) && (
        <div
          className={`mt-4 rounded-[14px] p-4 ${
            primaryAlert?.severity === 'CRITICAL' || apapExceeded
              ? 'bg-[var(--color-danger-soft)] ring-1 ring-[var(--color-danger)]/25'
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
                      : 'text-[var(--color-accent-deep)]'
                  }`}
                >
                  {primaryAlert
                    ? primaryAlert.title
                    : 'No conflicting active ingredients across Image 1 and Image 2'}
                </span>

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

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => void handleFilePicked(e)}
        className="hidden"
        aria-label={`Upload photo or screenshot for Image ${activeSlot}`}
      />
    </section>
  );
};
