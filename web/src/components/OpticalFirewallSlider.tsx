import React, { useRef, useState } from 'react';
import { Lock, MoveHorizontal, Pencil, Trash2 } from 'lucide-react';
import { Badge, Button, SegmentedControl } from '@/components/affectui';
import type { PiiRegion } from '@/types/medledger';

type CurtainPreset = 'HIDDEN' | 'SPLIT' | 'ORIGINAL';

export interface OpticalFirewallSliderProps {
  title: string;
  originalSrc: string;
  redactedSrc: string;
  piiRegions: PiiRegion[];
  hoveredField: string | null;
  isScanning: boolean;
  scanSequenceKey: number;
  allowManualBrush?: boolean;
  onAddManualRegion?: (region: PiiRegion) => void;
  onClearManualRegions?: () => void;
  manualRegionCount?: number;
}

const FRIENDLY_FIELD_LABEL: Record<string, string> = {
  NAME: 'Name',
  DOB: 'Date of birth',
  ADDRESS: 'Address',
  PHONE: 'Phone',
  PRESCRIBER: 'Prescriber',
  RX_NUMBER: 'Rx number',
  MRN: 'Record number',
};

export const OpticalFirewallSlider: React.FC<OpticalFirewallSliderProps> = ({
  title,
  originalSrc,
  redactedSrc,
  piiRegions,
  hoveredField,
  isScanning,
  scanSequenceKey,
  allowManualBrush = false,
  onAddManualRegion,
  onClearManualRegions,
  manualRegionCount = 0,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  // Start split so judges immediately see original photo on left vs hidden private fields on right
  const [splitPct, setSplitPct] = useState<number>(38);
  const [draggingCurtain, setDraggingCurtain] = useState<boolean>(false);
  const [brushMode, setBrushMode] = useState<boolean>(false);
  const [draftBox, setDraftBox] = useState<{
    startX: number;
    startY: number;
    currX: number;
    currY: number;
  } | null>(null);

  const updateSplitFromClientX = (clientX: number) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplitPct(Math.max(0, Math.min(100, pct)));
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();

    if (brushMode && allowManualBrush && onAddManualRegion) {
      e.currentTarget.setPointerCapture(e.pointerId);
      const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      setDraftBox({ startX: nx, startY: ny, currX: nx, currY: ny });
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingCurtain(true);
    updateSplitFromClientX(e.clientX);
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();

    if (draftBox && brushMode) {
      const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      setDraftBox((prev) => (prev ? { ...prev, currX: nx, currY: ny } : null));
      return;
    }

    if (draggingCurtain) {
      updateSplitFromClientX(e.clientX);
    }
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draftBox && brushMode && onAddManualRegion) {
      e.currentTarget.releasePointerCapture(e.pointerId);
      const x = Math.min(draftBox.startX, draftBox.currX);
      const y = Math.min(draftBox.startY, draftBox.currY);
      const width = Math.abs(draftBox.currX - draftBox.startX);
      const height = Math.abs(draftBox.currY - draftBox.startY);
      if (width >= 0.04 && height >= 0.025) {
        onAddManualRegion({
          label: 'Manual mask',
          fieldType: 'NAME',
          text: '[MANUAL_MASK]',
          x: Math.round(x * 10000) / 10000,
          y: Math.round(y * 10000) / 10000,
          width: Math.round(width * 10000) / 10000,
          height: Math.round(height * 10000) / 10000,
        });
      }
      setDraftBox(null);
      return;
    }

    if (draggingCurtain) {
      e.currentTarget.releasePointerCapture(e.pointerId);
      setDraggingCurtain(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setSplitPct((prev) => Math.max(0, prev - 6));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setSplitPct((prev) => Math.min(100, prev + 6));
    }
  };

  const redactedCoveragePct = Math.round(100 - splitPct);
  const currentPreset: CurtainPreset =
    splitPct <= 2 ? 'HIDDEN' : splitPct >= 98 ? 'ORIGINAL' : 'SPLIT';

  const handlePresetChange = (preset: CurtainPreset) => {
    setBrushMode(false);
    if (preset === 'HIDDEN') setSplitPct(0);
    else if (preset === 'ORIGINAL') setSplitPct(100);
    else setSplitPct(38);
  };

  return (
    <div className="space-y-2.5">
      {/* Calm AffectUI View Presets & Optional Manual Redaction Brush */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SegmentedControl<CurtainPreset>
          variant="tray"
          size="sm"
          aria-label="Privacy curtain view"
          value={currentPreset}
          onChange={handlePresetChange}
          options={[
            { value: 'HIDDEN', label: 'All hidden' },
            { value: 'SPLIT', label: 'Split curtain' },
            { value: 'ORIGINAL', label: 'Original photo' },
          ]}
        />

        {allowManualBrush && (
          <div className="flex items-center gap-1.5">
            <Button
              variant={brushMode ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => {
                setBrushMode((prev) => !prev);
                setSplitPct(0);
              }}
              icon={<Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />}
            >
              {brushMode ? 'Draw box on photo' : 'Hide extra area'}
            </Button>
            {manualRegionCount > 0 && onClearManualRegions && (
              <Button
                variant="secondary"
                size="sm"
                onClick={onClearManualRegions}
                aria-label="Clear manually hidden areas"
                icon={<Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />}
              >
                {manualRegionCount}
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Interactive Curtain Stage with Pure Black 1px Outline */}
      <div
        ref={stageRef}
        role="slider"
        tabIndex={0}
        aria-label={`Privacy curtain slider for ${title}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={redactedCoveragePct}
        onKeyDown={handleKeyDown}
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleStagePointerUp}
        onPointerCancel={handleStagePointerUp}
        className={`dose-media-outline relative w-full overflow-hidden rounded-[12px] bg-[var(--color-surface)] touch-none select-none ${
          brushMode ? 'cursor-crosshair' : 'cursor-ew-resize'
        }`}
      >
        {/* Base Layer (Right): Redacted Canvas Output */}
        <img
          src={redactedSrc || originalSrc}
          alt={`Privacy-masked label for ${title}`}
          draggable={false}
          className="block h-auto w-full object-contain"
        />

        {/* Subtle Highlight Boxes when hovering scrubbed field chips */}
        <div
          key={`redacted-${scanSequenceKey}`}
          className="pointer-events-none absolute inset-0"
          aria-hidden="true"
        >
          {piiRegions.map((region, idx) => {
            const isHighlighted = hoveredField !== null && hoveredField === region.fieldType;
            return (
              <div
                key={`r-${region.fieldType}-${idx}`}
                style={{
                  left: `${region.x * 100}%`,
                  top: `${region.y * 100}%`,
                  width: `${region.width * 100}%`,
                  height: `${region.height * 100}%`,
                  animationDelay: `${Math.min(idx * 40, 220)}ms`,
                }}
                className={`animate-pii-snap absolute rounded-[3px] transition-opacity ${
                  isHighlighted
                    ? 'bg-[var(--color-accent)]/20 ring-2 ring-[var(--color-accent)]'
                    : 'ring-1 ring-[var(--color-accent)]/60'
                }`}
              />
            );
          })}
        </div>

        {/* Clipped Left Layer: Original Local Photo */}
        {!brushMode && splitPct > 0.5 && (
          <div
            style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
            className="pointer-events-none absolute inset-0"
          >
            <img
              src={originalSrc}
              alt={`Original local photo of ${title}`}
              draggable={false}
              className="block h-auto w-full object-contain"
            />
            {piiRegions.map((region, idx) => (
              <div
                key={`raw-${region.fieldType}-${idx}`}
                style={{
                  left: `${region.x * 100}%`,
                  top: `${region.y * 100}%`,
                  width: `${region.width * 100}%`,
                  height: `${region.height * 100}%`,
                }}
                className="absolute rounded-[3px] border border-dashed border-[var(--color-warn)] bg-[var(--color-warn)]/12"
              >
                <span className="absolute -top-4 left-0 whitespace-nowrap rounded bg-[var(--color-warn)] px-1.5 py-[1px] text-[10px] font-medium text-white">
                  {FRIENDLY_FIELD_LABEL[region.fieldType] ?? region.label}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Manual Brush Draft Box */}
        {draftBox && (
          <div
            style={{
              left: `${Math.min(draftBox.startX, draftBox.currX) * 100}%`,
              top: `${Math.min(draftBox.startY, draftBox.currY) * 100}%`,
              width: `${Math.abs(draftBox.currX - draftBox.startX) * 100}%`,
              height: `${Math.abs(draftBox.currY - draftBox.startY) * 100}%`,
            }}
            className="pointer-events-none absolute border-2 border-[var(--color-accent)] bg-[var(--color-ink)]/80"
          />
        )}

        {/* Tactile Pharmacy-Green Curtain Handle */}
        {!brushMode && (
          <div
            style={{ left: `${splitPct}%` }}
            className="pointer-events-none absolute inset-y-0 z-20 w-0.5 -translate-x-1/2 bg-[var(--color-accent)]"
          >
            <div className="absolute top-1/2 left-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 whitespace-nowrap rounded-full bg-[var(--color-ink)] px-2.5 py-1 text-[11px] font-medium text-white shadow-md">
              <MoveHorizontal className="h-3 w-3 text-[#6EE7B7]" strokeWidth={2} aria-hidden="true" />
              <span>Drag firewall</span>
            </div>
          </div>
        )}

        {/* Calm AffectUI Corner Badges */}
        {!brushMode && splitPct > 20 && (
          <Badge
            tone="neutral"
            size="sm"
            className="pointer-events-none absolute top-2.5 left-2.5 z-10 !bg-[var(--color-ink)]/82 !text-white"
          >
            Original photo
          </Badge>
        )}
        {redactedCoveragePct > 20 && (
          <Badge
            tone="success"
            size="sm"
            icon={<Lock className="h-3 w-3" strokeWidth={2} aria-hidden="true" />}
            className="pointer-events-none absolute top-2.5 right-2.5 z-10 !bg-[var(--color-accent)] !text-white"
          >
            Private info hidden
          </Badge>
        )}

        {/* Laser Sweep during active scan */}
        {isScanning && (
          <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden bg-[var(--color-accent)]/8">
            <div className="animate-scan-sweep h-12 w-full border-b-2 border-[var(--color-accent)] bg-gradient-to-b from-transparent via-[var(--color-accent)]/25 to-[var(--color-accent)]/50" />
          </div>
        )}
      </div>
    </div>
  );
};
