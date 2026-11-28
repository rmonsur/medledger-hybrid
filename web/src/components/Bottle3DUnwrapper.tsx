import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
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
const CANVAS_H = 310;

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

  // Reset angle and captured strip whenever the active fixture switches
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

  // Load both redacted and raw image textures locally into memory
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

  // Pure HTML5 Canvas 3D Cylinder Renderer
  const drawCylinder = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = CANVAS_W;
    const h = CANVAS_H;

    ctx.clearRect(0, 0, w, h);

    // Subtle clinical workbench backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, '#F8FAFC');
    bgGrad.addColorStop(1, '#E2E8F0');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Precision grid hairline
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
    ctx.lineWidth = 1;
    for (let gx = 20; gx < w; gx += 24) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, h);
      ctx.stroke();
    }
    for (let gy = 20; gy < h; gy += 24) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
      ctx.stroke();
    }

    const cx = w * 0.5;
    const radius = 104;
    const bottleTop = 58;
    const bottleBottom = 278;
    const bottleH = bottleBottom - bottleTop;

    // Ground soft contact shadow
    const shadowGrad = ctx.createRadialGradient(cx, bottleBottom + 10, 12, cx, bottleBottom + 10, radius * 1.25);
    shadowGrad.addColorStop(0, 'rgba(15, 23, 42, 0.28)');
    shadowGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = shadowGrad;
    ctx.beginPath();
    ctx.ellipse(cx, bottleBottom + 10, radius * 1.18, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    // Child-resistant fluted white pharmacy cap
    const capW = radius * 1.82;
    const capH = 38;
    const capX = cx - capW / 2;
    const capY = 16;

    const capGrad = ctx.createLinearGradient(capX, capY, capX + capW, capY);
    capGrad.addColorStop(0, '#CBD5E1');
    capGrad.addColorStop(0.22, '#F8FAFC');
    capGrad.addColorStop(0.48, '#FFFFFF');
    capGrad.addColorStop(0.78, '#E2E8F0');
    capGrad.addColorStop(1, '#94A3B8');
    ctx.fillStyle = capGrad;
    ctx.beginPath();
    ctx.roundRect(capX, capY, capW, capH, [8, 8, 3, 3]);
    ctx.fill();
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Cap ridges moving slightly with rotation for tactile 3D illusion
    const ridgePhase = ((rotationDeg % 12) / 12) * 8;
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.25)';
    ctx.lineWidth = 1.2;
    for (let rx = capX + 8 + ridgePhase; rx < capX + capW - 6; rx += 8) {
      ctx.beginPath();
      ctx.moveTo(rx, capY + 4);
      ctx.lineTo(rx, capY + capH - 4);
      ctx.stroke();
    }

    // Neck collar ring
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(cx - radius * 0.84, capY + capH, radius * 1.68, 7);

    // Translucent Amber Prescription Vial Body
    const amberGrad = ctx.createLinearGradient(cx - radius, bottleTop, cx + radius, bottleTop);
    amberGrad.addColorStop(0, '#451A03');
    amberGrad.addColorStop(0.14, '#78350F');
    amberGrad.addColorStop(0.32, '#B45309');
    amberGrad.addColorStop(0.55, '#D97706');
    amberGrad.addColorStop(0.78, '#92400E');
    amberGrad.addColorStop(1, '#3B1402');

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(cx - radius, bottleTop, radius * 2, bottleH, [12, 12, 16, 16]);
    ctx.clip();

    ctx.fillStyle = amberGrad;
    ctx.fillRect(cx - radius, bottleTop, radius * 2, bottleH);

    // Subtle glass rim reflection along top shoulder
    const shoulderGrad = ctx.createLinearGradient(0, bottleTop, 0, bottleTop + 26);
    shoulderGrad.addColorStop(0, 'rgba(255, 251, 235, 0.42)');
    shoulderGrad.addColorStop(1, 'rgba(255, 251, 235, 0)');
    ctx.fillStyle = shoulderGrad;
    ctx.fillRect(cx - radius, bottleTop, radius * 2, 26);

    // Project real pharmacy label PNG texture onto the curved cylindrical surface!
    const labelTop = bottleTop + 18;
    const labelH = bottleH - 36;
    const activeImg = showRedactedShields
      ? textureImgRef.current ?? rawImgRef.current
      : rawImgRef.current ?? textureImgRef.current;

    const slices = 96;
    const rotRad = (rotationDeg * Math.PI) / 180;
    const visibleHalfArc = Math.PI * 0.47; // ~85 deg each side

    for (let i = 0; i < slices; i += 1) {
      const t0 = i / slices;
      const t1 = (i + 1) / slices;
      const theta0 = -visibleHalfArc + t0 * visibleHalfArc * 2;
      const theta1 = -visibleHalfArc + t1 * visibleHalfArc * 2;
      const thetaMid = (theta0 + theta1) * 0.5;

      const x0 = cx + radius * Math.sin(theta0);
      const x1 = cx + radius * Math.sin(theta1);
      const sliceW = Math.max(1, x1 - x0 + 0.65);

      // Map cylinder angle + rotation into normalized texture U coordinate [0..1]
      const texU = 0.5 + (thetaMid - rotRad) / (Math.PI * 0.96);

      if (texU >= 0.02 && texU <= 0.98) {
        if (activeImg && activeImg.naturalWidth > 0) {
          const sx = Math.max(0, Math.min(activeImg.naturalWidth - 2, texU * activeImg.naturalWidth));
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
          // Crisp paper label fallback
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(x0, labelTop, sliceW, labelH);
        }

        // Cylindrical limb darkening for authentic curved depth
        const cosShade = Math.cos(thetaMid);
        const shadowAlpha = Math.max(0, (1 - cosShade) * 0.56);
        if (shadowAlpha > 0.01) {
          ctx.fillStyle = `rgba(15, 23, 42, ${shadowAlpha.toFixed(3)})`;
          ctx.fillRect(x0, labelTop, sliceW, labelH);
        }
      }
    }

    // Project curved-surface opaque REDACTED PII shields directly on the rotating bottle!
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
        ctx.fillStyle = 'rgba(15, 23, 42, 0.95)';
        ctx.fillRect(rx0, ry, rw, rh);
        ctx.strokeStyle = '#10B981';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(rx0 + 0.5, ry + 0.5, Math.max(1, rw - 1), Math.max(1, rh - 1));

        if (rw > 34) {
          const midTheta = (regionCenterU - 0.5) * Math.PI * 0.96 + rotRad;
          const scaleX = Math.max(0.35, Math.cos(midTheta));
          ctx.save();
          ctx.translate(rx0 + rw / 2, ry + rh / 2);
          ctx.scale(scaleX, 1);
          ctx.fillStyle = '#34D399';
          ctx.font = '700 8px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`REDACTED // ${region.fieldType}`, 0, 0, Math.max(16, (rw - 4) / scaleX));
          ctx.restore();
        }
      } else {
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 1.3;
        ctx.setLineDash([4, 2]);
        ctx.strokeRect(rx0, ry, rw, rh);
        ctx.setLineDash([]);
      }
    }

    // Moving overhead LED specular glare band across the curved cylinder
    // Glare stays anchored near overhead light axis so rotating bottle moves text OUT of glare!
    const glareIntensity = isGlareCase
      ? Math.max(0.28, 0.92 - Math.abs(rotationDeg) / 52)
      : 0.36;
    const glareCenterX = cx + 10 - rotationDeg * 0.28;
    const glareWidth = isGlareCase ? 48 : 30;
    const glareGrad = ctx.createLinearGradient(
      glareCenterX - glareWidth,
      0,
      glareCenterX + glareWidth,
      0,
    );
    glareGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    glareGrad.addColorStop(0.35, `rgba(255, 255, 255, ${(glareIntensity * 0.55).toFixed(2)})`);
    glareGrad.addColorStop(0.5, `rgba(255, 255, 255, ${glareIntensity.toFixed(2)})`);
    glareGrad.addColorStop(0.65, `rgba(255, 255, 255, ${(glareIntensity * 0.5).toFixed(2)})`);
    glareGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');

    ctx.fillStyle = glareGrad;
    ctx.fillRect(cx - radius, bottleTop, radius * 2, bottleH);

    // If CASE-49 is dead-center (within +-14 deg), annotate specular washout live
    if (isGlareCase && Math.abs(rotationDeg) <= 14) {
      ctx.fillStyle = 'rgba(180, 83, 9, 0.92)';
      ctx.beginPath();
      ctx.roundRect(cx - 72, labelTop + labelH * 0.44, 144, 22, 4);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('GLARE WASHOUT @ 0°', cx, labelTop + labelH * 0.44 + 11);
    }

    // Subtle glass outer rim stroke
    ctx.strokeStyle = 'rgba(69, 26, 3, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(cx - radius + 1, bottleTop + 1, radius * 2 - 2, bottleH - 2, [12, 12, 16, 16]);
    ctx.stroke();

    ctx.restore();

    // Left / Right Angle HUD Telemetry inside canvas
    ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
    ctx.beginPath();
    ctx.roundRect(12, 12, 114, 24, 5);
    ctx.fill();
    ctx.fillStyle = '#34D399';
    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const anglePrefix = rotationDeg > 0 ? '+' : '';
    ctx.fillText(`YAW: ${anglePrefix}${Math.round(rotationDeg)}°`, 22, 24);

    // Glare telemetry pill on right side
    const glareOccluded = isGlareCase && Math.abs(rotationDeg) <= 14;
    ctx.fillStyle = glareOccluded ? 'rgba(185, 28, 28, 0.92)' : 'rgba(4, 120, 87, 0.92)';
    ctx.beginPath();
    ctx.roundRect(w - 154, 12, 142, 24, 5);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.fillText(
      glareOccluded ? 'SPECULAR GLARE: HIGH' : 'OFF-AXIS OPTICS: CLEAR',
      w - 83,
      24,
    );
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

  // Smooth multi-frame 360/arc unwrap animation (-50° -> 0° glare -> +50°)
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
          { angleDeg: -42, status: 'CLEAN', note: 'Brand + Prefix Clear' },
        ]);
      }
      if (!capturedCenter && angle >= 0) {
        capturedCenter = true;
        setCapturedAngles((prev) => [
          ...prev,
          {
            angleDeg: 0,
            status: isGlareCase ? 'GLARE_WASHOUT' : 'CLEAN',
            note: isGlareCase ? 'LED Specular Washout Skipped' : 'Center Frame Clear',
          },
        ]);
      }
      if (!capturedRight && angle >= 42) {
        capturedRight = true;
        setCapturedAngles((prev) => [
          ...prev,
          { angleDeg: 42, status: 'CLEAN', note: 'Strength 5/325 + Sig Clear' },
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

  return (
    <div className="space-y-2.5">
      {/* Interactive 3D Cylinder Canvas Stage */}
      <div className="relative overflow-hidden rounded-lg border border-[#CBD5E1] bg-slate-100">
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
          aria-label={`Interactive 3D amber prescription bottle view for ${title}. Drag horizontally to rotate and inspect curved PII shields.`}
        />

        {/* Laser sweep overlay during active scan */}
        {isScanning && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden bg-emerald-950/10">
            <div className="animate-scan-sweep h-10 w-full border-b-2 border-emerald-400 bg-gradient-to-b from-transparent via-emerald-400/35 to-emerald-500/60" />
          </div>
        )}

        {/* Bottom Overlay Drag Hint */}
        <div className="pointer-events-none absolute inset-x-0 bottom-2 flex items-center justify-between px-3">
          <span className="inline-flex items-center gap-1 rounded bg-[#0F172A]/85 px-2 py-0.5 tabular-mono text-[10px] font-semibold text-white">
            <MoveHorizontal className="h-3 w-3 text-emerald-400" aria-hidden="true" />
            Drag Bottle (-60° to +60°)
          </span>
          <span className="inline-flex items-center gap-1 rounded bg-[#0F172A]/85 px-2 py-0.5 tabular-mono text-[10px] font-semibold text-emerald-300">
            <Lock className="h-2.5 w-2.5" aria-hidden="true" />
            {piiRegions.length} Curved PII Shields · 0 B Egress
          </span>
        </div>
      </div>

      {/* Tactile Controls Row: Angle Slider + Shield Toggle + Auto-Spin Multi-Frame Unwrap */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#DDE4EC] bg-[#F8FAFC] px-3 py-2">
        <div className="flex min-w-[140px] flex-1 items-center gap-2">
          <label
            htmlFor="bottle-yaw-slider"
            className="shrink-0 tabular-mono text-[10px] font-bold text-[#475569] uppercase"
          >
            Angle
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
            className="h-1.5 flex-1 cursor-pointer accent-[#047857]"
          />
          <span className="w-9 text-right tabular-mono text-[10px] font-bold text-[#0F172A]">
            {Math.round(rotationDeg)}°
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowRedactedShields((prev) => !prev)}
            className={`inline-flex cursor-pointer items-center gap-1 rounded border px-2 py-1 text-[10px] font-semibold transition-colors ${
              showRedactedShields
                ? 'border-emerald-300 bg-[#ECFDF5] text-[#047857]'
                : 'border-amber-300 bg-amber-50 text-[#B45309]'
            }`}
          >
            {showRedactedShields ? (
              <>
                <EyeOff className="h-3 w-3" aria-hidden="true" />
                Shields ON
              </>
            ) : (
              <>
                <Eye className="h-3 w-3" aria-hidden="true" />
                Raw Local
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleAutoSpinUnwrap}
            disabled={isAutoSpinning}
            className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#0F172A] bg-[#0F172A] px-2.5 py-1 text-[10px] font-semibold text-white transition-colors hover:bg-[#1E293B] disabled:opacity-60"
          >
            <RotateCw
              className={`h-3 w-3 text-emerald-400 ${isAutoSpinning ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>
              {isAutoSpinning ? 'Unwrapping 3 Angles...' : 'Auto-Spin 360° Multi-Frame Unwrap'}
            </span>
          </button>
        </div>
      </div>

      {/* Multi-Frame Captured Off-Axis Strip Telemetry */}
      {(capturedAngles.length > 0 || unwrapComplete) && (
        <div className="rounded-lg border border-emerald-200 bg-[#F0FDF4] p-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#047857]">
              {unwrapComplete ? (
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ScanLine className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {unwrapComplete
                  ? 'Flattened Zero-PII Multi-Frame Strip Verified'
                  : 'Capturing Off-Axis Vision Frames...'}
              </span>
            </span>
            <span className="tabular-mono text-[10px] font-bold text-[#047857]">
              pii_bytes: 0
            </span>
          </div>

          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {capturedAngles.map((frame) => (
              <div
                key={frame.angleDeg}
                className={`rounded border px-2 py-1.5 tabular-mono text-[10px] ${
                  frame.status === 'GLARE_WASHOUT'
                    ? 'border-amber-300 bg-amber-50 text-[#B45309]'
                    : 'border-emerald-200 bg-white text-[#0F172A]'
                }`}
              >
                <div className="flex items-center justify-between font-bold">
                  <span>{frame.angleDeg > 0 ? `+${frame.angleDeg}°` : `${frame.angleDeg}°`}</span>
                  {frame.status === 'GLARE_WASHOUT' ? (
                    <ShieldAlert className="h-3 w-3 text-amber-600" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="h-3 w-3 text-[#047857]" aria-hidden="true" />
                  )}
                </div>
                <div className="mt-0.5 truncate font-sans text-[9px] text-[#475569]">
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
