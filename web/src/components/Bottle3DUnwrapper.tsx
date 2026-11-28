import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  MoveHorizontal,
  RotateCw,
  ScanLine,
  ShieldAlert,
} from 'lucide-react';
import type { PiiRegion } from '@/types/medledger';

export interface Bottle3DUnwrapperProps {
  title: string;
  imageUrl: string;
  redactedImageUrl: string;
  piiRegions: PiiRegion[];
  isGlareCase: boolean;
  isScanning: boolean;
  onCompleteMultiFrameUnwrap?: () => void;
}

interface CapturedAngleFrame {
  angleDeg: number;
  status: 'CLEAN' | 'GLARE_WASHOUT';
  note: string;
}

const CANVAS_W = 540;
const CANVAS_H = 304;

export const Bottle3DUnwrapper: React.FC<Bottle3DUnwrapperProps> = ({
  title,
  imageUrl,
  redactedImageUrl,
  piiRegions,
  isGlareCase,
  isScanning,
  onCompleteMultiFrameUnwrap,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textureImgRef = useRef<HTMLImageElement | null>(null);
  const rawImgRef = useRef<HTMLImageElement | null>(null);
  const dragStartXRef = useRef<number | null>(null);
  const dragStartAngleRef = useRef<number>(0);
  const spinRafRef = useRef<number | null>(null);

  const [rotationDeg, setRotationDeg] = useState<number>(isGlareCase ? 0 : -14);
  const [showRedactedShields, setShowRedactedShields] = useState<boolean>(true);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isAutoSpinning, setIsAutoSpinning] = useState<boolean>(false);
  const [textureReadyKey, setTextureReadyKey] = useState<number>(0);
  const [capturedAngles, setCapturedAngles] = useState<CapturedAngleFrame[]>([]);
  const [unwrapComplete, setUnwrapComplete] = useState<boolean>(false);

  useEffect(() => {
    setRotationDeg(isGlareCase ? 0 : -14);
    setCapturedAngles([]);
    setUnwrapComplete(false);
    setIsAutoSpinning(false);
    if (spinRafRef.current !== null) {
      cancelAnimationFrame(spinRafRef.current);
      spinRafRef.current = null;
    }
  }, [imageUrl, isGlareCase]);

  useEffect(() => {
    let cancelled = false;
    const loadImg = (src: string, target: React.MutableRefObject<HTMLImageElement | null>) => {
      if (!src) return;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (cancelled) return;
        target.current = img;
        setTextureReadyKey((k) => k + 1);
      };
      img.onerror = () => {
        if (cancelled) return;
        target.current = null;
        setTextureReadyKey((k) => k + 1);
      };
      img.src = src;
    };

    loadImg(redactedImageUrl || imageUrl, textureImgRef);
    loadImg(imageUrl, rawImgRef);

    return () => {
      cancelled = true;
    };
  }, [imageUrl, redactedImageUrl]);

  const drawCylinder = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = CANVAS_W;
    const h = CANVAS_H;

    ctx.clearRect(0, 0, w, h);

    // Warm morning tabletop surface
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, '#FAF8F4');
    bgGrad.addColorStop(1, '#F1EFEA');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const radius = 102;
    const bottleTop = 58;
    const bottleBottom = 272;
    const bottleH = bottleBottom - bottleTop;

    // Ground contact shadow
    const shadowGrad = ctx.createRadialGradient(
      cx,
      bottleBottom + 10,
      10,
      cx,
      bottleBottom + 10,
      radius * 1.25,
    );
    shadowGrad.addColorStop(0, 'rgba(21, 34, 30, 0.22)');
    shadowGrad.addColorStop(1, 'rgba(21, 34, 30, 0)');
    ctx.fillStyle = shadowGrad;
    ctx.beginPath();
    ctx.ellipse(cx, bottleBottom + 10, radius * 1.18, 15, 0, 0, Math.PI * 2);
    ctx.fill();

    // Child-resistant fluted white cap
    const capW = radius * 1.82;
    const capH = 38;
    const capX = cx - capW / 2;
    const capY = 16;

    const capGrad = ctx.createLinearGradient(capX, capY, capX + capW, capY);
    capGrad.addColorStop(0, '#D6D8D4');
    capGrad.addColorStop(0.24, '#FAF8F4');
    capGrad.addColorStop(0.48, '#FFFFFF');
    capGrad.addColorStop(0.78, '#E6E8E4');
    capGrad.addColorStop(1, '#AEB5B0');
    ctx.fillStyle = capGrad;
    ctx.beginPath();
    ctx.roundRect(capX, capY, capW, capH, [8, 8, 3, 3]);
    ctx.fill();
    ctx.strokeStyle = '#C5C9C5';
    ctx.lineWidth = 1;
    ctx.stroke();

    const ridgePhase = ((rotationDeg % 12) / 12) * 8;
    ctx.strokeStyle = 'rgba(82, 99, 93, 0.22)';
    ctx.lineWidth = 1.2;
    for (let rx = capX + 8 + ridgePhase; rx < capX + capW - 6; rx += 8) {
      ctx.beginPath();
      ctx.moveTo(rx, capY + 4);
      ctx.lineTo(rx, capY + capH - 4);
      ctx.stroke();
    }

    ctx.fillStyle = '#E4E7E4';
    ctx.fillRect(cx - radius * 0.84, capY + capH, radius * 1.68, 6);

    // Translucent amber prescription vial
    const amberGrad = ctx.createLinearGradient(cx - radius, bottleTop, cx + radius, bottleTop);
    amberGrad.addColorStop(0, '#451A03');
    amberGrad.addColorStop(0.16, '#78350F');
    amberGrad.addColorStop(0.35, '#B45309');
    amberGrad.addColorStop(0.56, '#D97706');
    amberGrad.addColorStop(0.78, '#92400E');
    amberGrad.addColorStop(1, '#3B1402');

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(cx - radius, bottleTop, radius * 2, bottleH, [12, 12, 16, 16]);
    ctx.clip();

    ctx.fillStyle = amberGrad;
    ctx.fillRect(cx - radius, bottleTop, radius * 2, bottleH);

    const shoulderGrad = ctx.createLinearGradient(0, bottleTop, 0, bottleTop + 26);
    shoulderGrad.addColorStop(0, 'rgba(255, 251, 235, 0.42)');
    shoulderGrad.addColorStop(1, 'rgba(255, 251, 235, 0)');
    ctx.fillStyle = shoulderGrad;
    ctx.fillRect(cx - radius, bottleTop, radius * 2, 26);

    const labelTop = bottleTop + 18;
    const labelH = bottleH - 36;
    const activeImg = showRedactedShields
      ? textureImgRef.current ?? rawImgRef.current
      : rawImgRef.current ?? textureImgRef.current;

    const slices = 96;
    const rotRad = (rotationDeg * Math.PI) / 180;
    const visibleHalfArc = Math.PI * 0.47;

    for (let i = 0; i < slices; i += 1) {
      const t0 = i / slices;
      const t1 = (i + 1) / slices;
      const theta0 = -visibleHalfArc + t0 * visibleHalfArc * 2;
      const theta1 = -visibleHalfArc + t1 * visibleHalfArc * 2;
      const thetaMid = (theta0 + theta1) * 0.5;

      const x0 = cx + radius * Math.sin(theta0);
      const x1 = cx + radius * Math.sin(theta1);
      const sliceW = Math.max(1, x1 - x0 + 0.65);

      const texU = 0.5 + (thetaMid - rotRad) / (Math.PI * 0.96);

      if (texU >= 0.02 && texU <= 0.98) {
        if (activeImg && activeImg.naturalWidth > 0) {
          const sx = Math.max(
            0,
            Math.min(activeImg.naturalWidth - 2, texU * activeImg.naturalWidth),
          );
          const sw = Math.max(1.5, activeImg.naturalWidth / slices);
          ctx.drawImage(
            activeImg,
            sx,
            0,
            sw,
            activeImg.naturalHeight,
            x0,
            labelTop,
            sliceW,
            labelH,
          );
        } else {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(x0, labelTop, sliceW, labelH);
        }

        const cosShade = Math.cos(thetaMid);
        const shadowAlpha = Math.max(0, (1 - cosShade) * 0.54);
        if (shadowAlpha > 0.01) {
          ctx.fillStyle = `rgba(21, 34, 30, ${shadowAlpha.toFixed(3)})`;
          ctx.fillRect(x0, labelTop, sliceW, labelH);
        }
      }
    }

    // Curved-surface private shields rotating with bottle
    for (const region of piiRegions) {
      const regionCenterU = region.x + region.width * 0.5;
      const regionThetaStart = (region.x - 0.5) * Math.PI * 0.96 + rotRad;
      const regionThetaEnd = (region.x + region.width - 0.5) * Math.PI * 0.96 + rotRad;
      const clampedStart = Math.max(-visibleHalfArc, regionThetaStart);
      const clampedEnd = Math.min(visibleHalfArc, regionThetaEnd);
      if (clampedEnd <= clampedStart + 0.03) continue;

      const rx0 = cx + radius * Math.sin(clampedStart);
      const rx1 = cx + radius * Math.sin(clampedEnd);
      const rw = rx1 - rx0;
      const ry = labelTop + region.y * labelH;
      const rh = Math.max(13, region.height * labelH);

      if (showRedactedShields) {
        ctx.fillStyle = 'rgba(21, 34, 30, 0.95)';
        ctx.fillRect(rx0, ry, rw, rh);
        ctx.strokeStyle = '#0E7A5F';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(rx0 + 0.5, ry + 0.5, Math.max(1, rw - 1), Math.max(1, rh - 1));

        if (rw > 34) {
          const midTheta = (regionCenterU - 0.5) * Math.PI * 0.96 + rotRad;
          const scaleX = Math.max(0.35, Math.cos(midTheta));
          ctx.save();
          ctx.translate(rx0 + rw / 2, ry + rh / 2);
          ctx.scale(scaleX, 1);
          ctx.fillStyle = '#E6F4EF';
          ctx.font = '500 8px "DM Mono", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`Hidden`, 0, 0, Math.max(16, (rw - 4) / scaleX));
          ctx.restore();
        }
      } else {
        ctx.strokeStyle = '#B45309';
        ctx.lineWidth = 1.3;
        ctx.setLineDash([4, 2]);
        ctx.strokeRect(rx0, ry, rw, rh);
        ctx.setLineDash([]);
      }
    }

    // Moving overhead window/LED specular glare band
    const glareIntensity = isGlareCase
      ? Math.max(0.28, 0.92 - Math.abs(rotationDeg) / 52)
      : 0.34;
    const glareCenterX = cx + 10 - rotationDeg * 0.28;
    const glareWidth = isGlareCase ? 46 : 28;
    const glareGrad = ctx.createLinearGradient(
      glareCenterX - glareWidth,
      0,
      glareCenterX + glareWidth,
      0,
    );
    glareGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    glareGrad.addColorStop(0.35, `rgba(255, 255, 255, ${(glareIntensity * 0.55).toFixed(2)})`);
    glareGrad.addColorStop(0.5, `rgba(255, 255, 255, ${glareIntensity.toFixed(2)})`);
    glareGrad.addColorStop(0.65, `rgba(255, 255, 255, ${(glareIntensity * 0.55).toFixed(2)})`);
    glareGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');

    ctx.fillStyle = glareGrad;
    ctx.fillRect(cx - radius, bottleTop, radius * 2, bottleH);

    if (isGlareCase && Math.abs(rotationDeg) <= 14) {
      ctx.fillStyle = 'rgba(180, 83, 9, 0.92)';
      ctx.beginPath();
      ctx.roundRect(cx - 62, labelTop + labelH * 0.44, 124, 22, 11);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '500 10px "Instrument Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Glare blocks strength', cx, labelTop + labelH * 0.44 + 11);
    }

    ctx.strokeStyle = 'rgba(69, 26, 3, 0.4)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(cx - radius + 1, bottleTop + 1, radius * 2 - 2, bottleH - 2, [12, 12, 16, 16]);
    ctx.stroke();

    ctx.restore();
  }, [isGlareCase, piiRegions, rotationDeg, showRedactedShields]);

  useEffect(() => {
    drawCylinder();
  }, [drawCylinder, textureReadyKey]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isAutoSpinning) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartXRef.current = e.clientX;
    dragStartAngleRef.current = rotationDeg;
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDragging || dragStartXRef.current === null) return;
    const dx = e.clientX - dragStartXRef.current;
    const nextAngle = Math.max(-60, Math.min(60, dragStartAngleRef.current + dx * 0.48));
    setRotationDeg(nextAngle);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isDragging) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragStartXRef.current = null;
    setIsDragging(false);
  };

  const handleAutoSpinUnwrap = () => {
    if (isAutoSpinning) return;
    setIsAutoSpinning(true);
    setUnwrapComplete(false);
    setCapturedAngles([]);

    const durationMs = 2100;
    const startTs = performance.now();
    let capturedLeft = false;
    let capturedCenter = false;
    let capturedRight = false;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTs) / durationMs);
      const angle = -50 + progress * 100;
      setRotationDeg(angle);

      if (!capturedLeft && angle >= -42) {
        capturedLeft = true;
        setCapturedAngles((prev) => [
          ...prev,
          { angleDeg: -42, status: 'CLEAN', note: 'Brand clear' },
        ]);
      }
      if (!capturedCenter && angle >= 0) {
        capturedCenter = true;
        setCapturedAngles((prev) => [
          ...prev,
          {
            angleDeg: 0,
            status: isGlareCase ? 'GLARE_WASHOUT' : 'CLEAN',
            note: isGlareCase ? 'Glare skipped' : 'Center clear',
          },
        ]);
      }
      if (!capturedRight && angle >= 42) {
        capturedRight = true;
        setCapturedAngles((prev) => [
          ...prev,
          { angleDeg: 42, status: 'CLEAN', note: 'Strength clear' },
        ]);
      }

      if (progress < 1) {
        spinRafRef.current = requestAnimationFrame(tick);
      } else {
        setRotationDeg(28);
        setIsAutoSpinning(false);
        setUnwrapComplete(true);
        spinRafRef.current = null;
        if (isGlareCase && onCompleteMultiFrameUnwrap) {
          onCompleteMultiFrameUnwrap();
        }
      }
    };

    spinRafRef.current = requestAnimationFrame(tick);
  };

  useEffect(() => {
    return () => {
      if (spinRafRef.current !== null) {
        cancelAnimationFrame(spinRafRef.current);
      }
    };
  }, []);

  const glareOccluded = isGlareCase && Math.abs(rotationDeg) <= 14;

  return (
    <div className="space-y-2.5">
      <div className="dose-media-outline relative overflow-hidden rounded-[12px] bg-[var(--color-paper)]">
        <canvas
          ref={canvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`block h-auto w-full touch-none select-none ${
            isDragging ? 'cursor-grabbing' : 'cursor-grab'
          }`}
          aria-label={`Interactive 3D prescription bottle for ${title}. Drag horizontally to rotate.`}
        />

        {isScanning && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden bg-[var(--color-accent)]/8">
            <div className="animate-scan-sweep h-10 w-full border-b-2 border-[var(--color-accent)] bg-gradient-to-b from-transparent via-[var(--color-accent)]/25 to-[var(--color-accent)]/50" />
          </div>
        )}

        {/* Calm Sentence-Case Corner Pills */}
        <span className="pointer-events-none absolute top-2.5 left-2.5 rounded-full bg-[var(--color-surface)]/92 px-2.5 py-0.5 tabular-mono text-[11px] font-medium text-[var(--color-ink)] shadow-2xs">
          {rotationDeg > 0 ? `+${Math.round(rotationDeg)}°` : `${Math.round(rotationDeg)}°`}
        </span>
        <span
          className={`pointer-events-none absolute top-2.5 right-2.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
            glareOccluded
              ? 'bg-[var(--color-warn-soft)] text-[var(--color-warn)]'
              : 'bg-[var(--color-accent-soft)] text-[var(--color-accent-deep)]'
          }`}
        >
          {glareOccluded ? 'Glare at center' : 'Clear angle'}
        </span>

        <span className="pointer-events-none absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-[var(--color-ink)]/82 px-2.5 py-0.5 text-[11px] font-medium text-white">
          <MoveHorizontal className="h-3 w-3 text-[#6EE7B7]" strokeWidth={2} aria-hidden="true" />
          Drag to rotate
        </span>
      </div>

      {/* Tactile Controls Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] bg-[var(--color-surface-tint)] px-3 py-2">
        <div className="flex min-w-[120px] flex-1 items-center gap-2.5">
          <label
            htmlFor="bottle-yaw-slider"
            className="shrink-0 text-xs font-medium text-[var(--color-ink-muted)]"
          >
            Rotate
          </label>
          <input
            id="bottle-yaw-slider"
            type="range"
            min={-60}
            max={60}
            step={1}
            value={Math.round(rotationDeg)}
            onChange={(e) => setRotationDeg(Number(e.target.value))}
            disabled={isAutoSpinning}
            className="h-1.5 flex-1 cursor-pointer accent-[var(--color-accent)]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowRedactedShields((prev) => !prev)}
            className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-[10px] border border-[var(--color-rule)] bg-[var(--color-surface)] px-2.5 text-xs font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-paper)]"
          >
            {showRedactedShields ? (
              <>
                <EyeOff className="h-3.5 w-3.5 text-[var(--color-accent)]" strokeWidth={1.75} aria-hidden="true" />
                <span>Private hidden</span>
              </>
            ) : (
              <>
                <Eye className="h-3.5 w-3.5 text-[var(--color-warn)]" strokeWidth={1.75} aria-hidden="true" />
                <span>Original</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleAutoSpinUnwrap}
            disabled={isAutoSpinning}
            className="pressable inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-[10px] bg-[var(--color-ink)] px-3 text-xs font-medium text-white hover:bg-[#22352F] active:scale-[0.96] disabled:opacity-60"
          >
            <RotateCw
              className={`h-3.5 w-3.5 text-[#6EE7B7] ${isAutoSpinning ? 'animate-spin' : ''}`}
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span>{isAutoSpinning ? 'Unwrapping...' : 'Unwrap 3 angles'}</span>
          </button>
        </div>
      </div>

      {/* Captured Multi-Angle Summary Strip */}
      {(capturedAngles.length > 0 || unwrapComplete) && (
        <div className="rounded-[12px] bg-[var(--color-accent-soft)]/70 p-3">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--color-accent-deep)]">
            <span className="inline-flex items-center gap-1.5">
              {unwrapComplete ? (
                <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <ScanLine className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>
                {unwrapComplete
                  ? 'Clean label unwrapped across 3 angles'
                  : 'Capturing off-axis angles...'}
              </span>
            </span>
          </div>

          <div className="mt-2 grid grid-cols-3 gap-2">
            {capturedAngles.map((frame) => (
              <div
                key={frame.angleDeg}
                className={`rounded-[10px] px-2.5 py-1.5 text-xs ${
                  frame.status === 'GLARE_WASHOUT'
                    ? 'bg-[var(--color-warn-soft)] text-[var(--color-warn)]'
                    : 'bg-[var(--color-surface)] text-[var(--color-ink)]'
                }`}
              >
                <div className="flex items-center justify-between tabular-mono font-medium">
                  <span>{frame.angleDeg > 0 ? `+${frame.angleDeg}°` : `${frame.angleDeg}°`}</span>
                  {frame.status === 'GLARE_WASHOUT' ? (
                    <ShieldAlert className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <CheckCircle2
                      className="h-3.5 w-3.5 text-[var(--color-accent)]"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  )}
                </div>
                <div className="mt-0.5 truncate text-[11px] text-[var(--color-ink-muted)]">
                  {frame.note}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
