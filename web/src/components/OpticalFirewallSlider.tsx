import React, { useRef, useState } from 'react';
import { Lock, MoveHorizontal, Pencil, Trash2 } from 'lucide-react';
import type { PiiRegion } from '@/types/medledger';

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
  // Start at 38% split so judges immediately see Raw Local on left vs Redacted Firewall on right!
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
          label: 'MANUAL REDACTION',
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

  // splitPct = width of RAW LOCAL reveal on the left. 0% = 100% Redacted, 100% = 100% Raw Local.
  const redactedCoveragePct = Math.round(100 - splitPct);

  return (
    <div className="space-y-2">
      {/* Quick Curtain Presets & Optional Manual Redaction Brush */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-md border border-[#DDE4EC] bg-[#F7F9FB] p-0.5 text-[10px] font-semibold">
          <button
            type="button"
            onClick={() => {
              setBrushMode(false);
              setSplitPct(0);
            }}
            className={`cursor-pointer rounded px-2 py-0.5 transition-colors ${
              !brushMode && splitPct <= 2
                ? 'bg-[#047857] text-white'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            100% Redacted
          </button>
          <button
            type="button"
            onClick={() => {
              setBrushMode(false);
              setSplitPct(38);
            }}
            className={`cursor-pointer rounded px-2 py-0.5 transition-colors ${
              !brushMode && splitPct > 2 && splitPct < 98
                ? 'bg-[#0F172A] text-white'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            Split Firewall
          </button>
          <button
            type="button"
            onClick={() => {
              setBrushMode(false);
              setSplitPct(100);
            }}
            className={`cursor-pointer rounded px-2 py-0.5 transition-colors ${
              !brushMode && splitPct >= 98
                ? 'bg-amber-600 text-white'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            Raw Local Only
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {allowManualBrush && (
            <>
              <button
                type="button"
                onClick={() => {
                  setBrushMode((prev) => !prev);
                  setSplitPct(0);
                }}
                className={`inline-flex cursor-pointer items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                  brushMode
                    ? 'border-emerald-500 bg-[#047857] text-white'
                    : 'border-[#CBD5E1] bg-white text-[#334155] hover:bg-slate-50'
                }`}
              >
                <Pencil className="h-2.5 w-2.5" aria-hidden="true" />
                {brushMode ? 'Drawing Mask Box...' : 'Draw Redaction Box'}
              </button>
              {manualRegionCount > 0 && onClearManualRegions && (
                <button
                  type="button"
                  onClick={onClearManualRegions}
                  title="Clear manually drawn redaction boxes"
                  className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#DDE4EC] bg-white px-1.5 py-0.5 text-[10px] font-semibold text-[#64748B] hover:text-[#B91C1C]"
                >
                  <Trash2 className="h-2.5 w-2.5" aria-hidden="true" />
                  {manualRegionCount}
                </button>
              )}
            </>
          )}
          <span className="tabular-mono text-[10px] font-bold text-[#047857]">
            SHIELD: {redactedCoveragePct}%
          </span>
        </div>
      </div>

      {/* Interactive Curtain Comparison Stage */}
      <div className="clinical-grid-bg relative overflow-hidden rounded-lg border border-[#CBD5E1] p-1.5">
        <div
          ref={stageRef}
          role="slider"
          tabIndex={0}
          aria-label={`Optical PII Firewall curtain slider for ${title}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={redactedCoveragePct}
          onKeyDown={handleKeyDown}
          onPointerDown={handleStagePointerDown}
          onPointerMove={handleStagePointerMove}
          onPointerUp={handleStagePointerUp}
          onPointerCancel={handleStagePointerUp}
          className={`relative w-full overflow-hidden rounded border border-slate-300/80 bg-white shadow-xs touch-none select-none ${
            brushMode ? 'cursor-crosshair' : 'cursor-ew-resize'
          }`}
        >
          {/* Base Layer (Right Side): Canvas-Painted Zero-PII Redacted PNG */}
          <img
            src={redactedSrc || originalSrc}
            alt={`Canvas-redacted zero-PII view of ${title}`}
            draggable={false}
            className="block h-auto w-full object-contain"
          />

          {/* Hover-Highlighted Redaction Boxes on Redacted Layer */}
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
                    animationDelay: `${Math.min(idx * 45, 250)}ms`,
                  }}
                  className={`animate-pii-snap absolute rounded-[2px] border transition-all ${
                    isHighlighted
                      ? 'border-emerald-300 bg-emerald-500/20 ring-2 ring-emerald-400'
                      : 'border-emerald-400/75 bg-transparent'
                  }`}
                />
              );
            })}
          </div>

          {/* Clipped Overlay (Left Side): Raw Local Pixels Only */}
          {!brushMode && splitPct > 0.5 && (
            <div
              style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
              className="pointer-events-none absolute inset-0"
            >
              <img
                src={originalSrc}
                alt={`Local unredacted view of ${title}`}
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
                  className="absolute rounded-[2px] border-2 border-dashed border-amber-500 bg-amber-400/15"
                >
                  <span className="absolute -top-4 left-0 whitespace-nowrap rounded bg-amber-600 px-1 py-[1px] tabular-mono text-[8px] font-bold text-white">
                    PHI: {region.fieldType}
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
              className="pointer-events-none absolute border-2 border-emerald-400 bg-[#0F172A]/80"
            />
          )}

          {/* Tactile Emerald Curtain Handle */}
          {!brushMode && (
            <div
              style={{ left: `${splitPct}%` }}
              className="pointer-events-none absolute inset-y-0 z-20 w-0.5 -translate-x-1/2 bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.8)]"
            >
              <div className="absolute top-1/2 left-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 whitespace-nowrap rounded-full border border-emerald-300 bg-[#0F172A] px-2 py-1 tabular-mono text-[9px] font-bold text-emerald-300 shadow-md">
                <MoveHorizontal className="h-3 w-3" aria-hidden="true" />
                <span>Drag Firewall</span>
              </div>
            </div>
          )}

          {/* Top Corner Zone Tags */}
          {!brushMode && splitPct > 16 && (
            <span className="pointer-events-none absolute top-2 left-2 z-10 rounded bg-amber-600/90 px-1.5 py-0.5 tabular-mono text-[9px] font-bold text-white shadow-xs">
              RAW LOCAL RAM
            </span>
          )}
          {redactedCoveragePct > 16 && (
            <span className="pointer-events-none absolute top-2 right-2 z-10 inline-flex items-center gap-1 rounded bg-[#047857]/95 px-1.5 py-0.5 tabular-mono text-[9px] font-bold text-white shadow-xs">
              <Lock className="h-2.5 w-2.5" aria-hidden="true" />
              ZERO-PII CANVAS
            </span>
          )}

          {/* Crisp Laser Sweep Overlay during active scan / 2-Beat Demo */}
          {isScanning && (
            <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden bg-emerald-950/10">
              <div className="animate-scan-sweep h-12 w-full border-b-2 border-emerald-400 bg-gradient-to-b from-transparent via-emerald-400/35 to-emerald-500/65" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
