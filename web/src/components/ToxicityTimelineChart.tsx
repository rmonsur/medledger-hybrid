import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  CheckCircle2,
  PauseCircle,
  PlayCircle,
  ShieldCheck,
} from 'lucide-react';
import {
  buildPharmacokineticTimeline,
  DEFAULT_RXNORM_TABLE,
} from '@/lib/rxnormVerifier';
import type { MedicationItem, RemoteConfigState } from '@/types/medledger';

export interface ToxicityTimelineChartProps {
  items: MedicationItem[];
  remoteConfig: RemoteConfigState;
  onToggleItemHeld: (itemId: string) => void;
}

const CHART_W = 640;
const CHART_H = 196;
const PAD_L = 52;
const PAD_R = 20;
const PAD_T = 22;
const PAD_B = 28;
const PLOT_W = CHART_W - PAD_L - PAD_R;
const PLOT_H = CHART_H - PAD_T - PAD_B;

function formatHourLabel(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`;
}

export const ToxicityTimelineChart: React.FC<ToxicityTimelineChartProps> = ({
  items,
  remoteConfig,
  onToggleItemHeld,
}) => {
  const [selectedIngredient, setSelectedIngredient] = useState<string>('');
  const [hoveredHour, setHoveredHour] = useState<number | null>(null);

  // Build list of unique active ingredients present across all items (including held ones so user can un-hold!)
  const ingredientOptions = useMemo(() => {
    const map = new Map<
      string,
      {
        ingredient: string;
        displayName: string;
        ceilingMg: number;
        activeDailyMg: number;
        totalItemsCount: number;
      }
    >();

    for (const item of items) {
      for (const ing of item.genericIngredients) {
        const key = ing.name.toLowerCase().trim();
        const rule = DEFAULT_RXNORM_TABLE.ingredients.find(
          (entry) => entry.genericName.toLowerCase() === key,
        );
        const ceilingMg =
          key === 'acetaminophen'
            ? remoteConfig.acetaminophenCeilingMg
            : key === 'ibuprofen'
              ? remoteConfig.ibuprofenCeilingMg
              : rule?.dailyCeilingMg ?? 4000;

        const existing = map.get(key) ?? {
          ingredient: key,
          displayName: rule?.displayName ?? ing.name,
          ceilingMg,
          activeDailyMg: 0,
          totalItemsCount: 0,
        };
        if (!item.held) {
          existing.activeDailyMg += ing.strengthMg * item.dosesPerDay;
        }
        existing.totalItemsCount += 1;
        map.set(key, existing);
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      const pctA = a.ceilingMg > 0 ? a.activeDailyMg / a.ceilingMg : 0;
      const pctB = b.ceilingMg > 0 ? b.activeDailyMg / b.ceilingMg : 0;
      if (pctB !== pctA) return pctB - pctA;
      return b.totalItemsCount - a.totalItemsCount;
    });
  }, [items, remoteConfig.acetaminophenCeilingMg, remoteConfig.ibuprofenCeilingMg]);

  const activeOption = useMemo(() => {
    if (selectedIngredient) {
      const found = ingredientOptions.find((o) => o.ingredient === selectedIngredient);
      if (found) return found;
    }
    return ingredientOptions[0] ?? null;
  }, [ingredientOptions, selectedIngredient]);

  const timeline = useMemo(() => {
    if (!activeOption) return null;
    return buildPharmacokineticTimeline(
      items,
      activeOption.ingredient,
      activeOption.ceilingMg,
    );
  }, [activeOption, items]);

  // Unique medication bottles contributing to this ingredient (for 1-click Hold/Resume chips)
  const contributingItems = useMemo(() => {
    if (!activeOption) return [];
    return items
      .filter((item) =>
        item.genericIngredients.some(
          (ing) => ing.name.toLowerCase().trim() === activeOption.ingredient,
        ),
      )
      .map((item) => {
        const ing = item.genericIngredients.find(
          (g) => g.name.toLowerCase().trim() === activeOption.ingredient,
        );
        const dailyMg = ing ? Math.round(ing.strengthMg * item.dosesPerDay * 100) / 100 : 0;
        return { item, dailyMg };
      });
  }, [activeOption, items]);

  if (!activeOption || !timeline) {
    return null;
  }

  const maxY = Math.max(timeline.ceilingMg * 1.35, timeline.peakDailyMg * 1.12, 100);
  const xForHour = (hour: number) => PAD_L + (hour / 24) * PLOT_W;
  const yForMg = (mg: number) => PAD_T + PLOT_H - Math.min(1, mg / maxY) * PLOT_H;

  // Build step-function SVG paths for cumulative exposure and discharge-only baseline
  const pts = timeline.points;
  const buildStepPath = (selector: (pt: (typeof pts)[number]) => number): string => {
    if (pts.length === 0) return '';
    let d = `M ${xForHour(pts[0].hour).toFixed(1)} ${yForMg(selector(pts[0])).toFixed(1)}`;
    for (let i = 1; i < pts.length; i += 1) {
      const xCurr = xForHour(pts[i].hour);
      const yPrev = yForMg(selector(pts[i - 1]));
      const yCurr = yForMg(selector(pts[i]));
      d += ` L ${xCurr.toFixed(1)} ${yPrev.toFixed(1)} L ${xCurr.toFixed(1)} ${yCurr.toFixed(1)}`;
    }
    return d;
  };

  const totalLinePath = buildStepPath((p) => p.cumulativeMg);
  const dischargeLinePath = buildStepPath((p) => p.dischargeMg);
  const baselineY = yForMg(0);
  const totalAreaPath = `${totalLinePath} L ${xForHour(24).toFixed(1)} ${baselineY.toFixed(1)} L ${xForHour(0).toFixed(1)} ${baselineY.toFixed(1)} Z`;
  const dischargeAreaPath = `${dischargeLinePath} L ${xForHour(24).toFixed(1)} ${baselineY.toFixed(1)} L ${xForHour(0).toFixed(1)} ${baselineY.toFixed(1)} Z`;

  const ceilingY = yForMg(timeline.ceilingMg);
  const isBreach = timeline.breachHour !== null;
  const breachPoint =
    timeline.breachHour !== null ? timeline.points[timeline.breachHour] : null;
  const inspectedPoint =
    hoveredHour !== null ? timeline.points[hoveredHour] : timeline.points[24];

  const exactPct =
    timeline.ceilingMg > 0
      ? Math.round((timeline.peakDailyMg / timeline.ceilingMg) * 1000) / 10
      : 0;
  const excessMg = Math.round((timeline.peakDailyMg - timeline.ceilingMg) * 100) / 100;

  return (
    <div
      className={`rounded-lg border p-3.5 transition-colors ${
        isBreach
          ? 'border-rose-300 bg-[#FEF2F2]/75'
          : 'border-emerald-200 bg-[#F8FAFC]'
      }`}
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {isBreach ? (
            <AlertOctagon className="h-4 w-4 shrink-0 text-[#B91C1C]" aria-hidden="true" />
          ) : (
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#047857]" aria-hidden="true" />
          )}
          <div>
            <h3 className="text-xs font-bold tracking-tight text-[#0F172A]">
              24-Hour Cumulative Exposure Curve — {activeOption.displayName}
            </h3>
            <p className="text-[10px] text-[#64748B]">
              Deterministic pharmacokinetic dose stacking (00:00 → 24:00) vs. live Remote Config ceiling
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 tabular-mono">
          <span
            className={`text-sm font-bold ${isBreach ? 'text-[#B91C1C]' : 'text-[#047857]'}`}
          >
            {timeline.peakDailyMg.toLocaleString()} / {timeline.ceilingMg.toLocaleString()} mg/d
          </span>
          <span
            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
              isBreach
                ? 'bg-[#B91C1C] text-white'
                : 'border border-emerald-200 bg-[#ECFDF5] text-[#047857]'
            }`}
          >
            {isBreach
              ? `+${excessMg.toLocaleString()} mg OVER (${exactPct}%)`
              : `WITHIN CEILING (${exactPct}%)`}
          </span>
        </div>
      </div>

      {/* Ingredient Switcher Pills (when multiple ingredients are active) */}
      {ingredientOptions.length > 1 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {ingredientOptions.slice(0, 5).map((opt) => {
            const selected = opt.ingredient === activeOption.ingredient;
            const optBreach = opt.activeDailyMg > opt.ceilingMg;
            return (
              <button
                key={opt.ingredient}
                type="button"
                onClick={() => setSelectedIngredient(opt.ingredient)}
                className={`cursor-pointer rounded border px-2 py-0.5 tabular-mono text-[10px] font-semibold transition-colors ${
                  selected
                    ? optBreach
                      ? 'border-[#B91C1C] bg-[#B91C1C] text-white'
                      : 'border-[#0F172A] bg-[#0F172A] text-white'
                    : optBreach
                      ? 'border-rose-300 bg-white text-[#B91C1C] hover:bg-rose-50'
                      : 'border-[#DDE4EC] bg-white text-[#475569] hover:border-slate-300'
                }`}
              >
                {opt.ingredient}: {opt.activeDailyMg.toLocaleString()} mg
              </button>
            );
          })}
        </div>
      )}

      {/* Interactive SVG Pharmacokinetic Curve */}
      <div className="mt-2.5 overflow-hidden rounded-md border border-[#DDE4EC] bg-white p-1.5">
        <svg
          viewBox={`0 0 ${CHART_W} ${CHART_H}`}
          className="h-auto w-full select-none"
          role="img"
          aria-label={`24-hour cumulative exposure chart for ${activeOption.displayName}`}
        >
          <defs>
            <linearGradient id="pkTotalFill" x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0%"
                stopColor={isBreach ? '#DC2626' : '#059669'}
                stopOpacity={isBreach ? '0.26' : '0.22'}
              />
              <stop
                offset="100%"
                stopColor={isBreach ? '#DC2626' : '#059669'}
                stopOpacity="0.03"
              />
            </linearGradient>
            <linearGradient id="pkDischargeFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1D4ED8" stopOpacity="0.20" />
              <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0.03" />
            </linearGradient>
          </defs>

          {/* Horizontal Y-Axis Gridlines */}
          {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
            const val = Math.round(maxY * frac);
            const y = yForMg(val);
            return (
              <g key={frac}>
                <line
                  x1={PAD_L}
                  y1={y}
                  x2={CHART_W - PAD_R}
                  y2={y}
                  stroke="#E2E8F0"
                  strokeWidth="1"
                />
                <text
                  x={PAD_L - 6}
                  y={y + 3}
                  textAnchor="end"
                  fill="#64748B"
                  fontSize="9"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {val.toLocaleString()}
                </text>
              </g>
            );
          })}

          {/* Vertical 6-Hour X-Axis Gridlines */}
          {[0, 6, 12, 18, 24].map((hr) => {
            const x = xForHour(hr);
            return (
              <g key={hr}>
                <line
                  x1={x}
                  y1={PAD_T}
                  x2={x}
                  y2={baselineY}
                  stroke="#F1F5F9"
                  strokeWidth="1"
                />
                <text
                  x={x}
                  y={CHART_H - 8}
                  textAnchor="middle"
                  fill="#64748B"
                  fontSize="9"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {formatHourLabel(hr)}
                </text>
              </g>
            );
          })}

          {/* Danger Zone Tint Above Ceiling */}
          {ceilingY > PAD_T && (
            <rect
              x={PAD_L}
              y={PAD_T}
              width={PLOT_W}
              height={Math.max(0, ceilingY - PAD_T)}
              fill="#FEE2E2"
              fillOpacity="0.32"
            />
          )}

          {/* Stacked Step Areas: Combined Total + Discharge Baseline */}
          <path d={totalAreaPath} fill="url(#pkTotalFill)" />
          <path d={dischargeAreaPath} fill="url(#pkDischargeFill)" />

          {/* Discharge-Only Step Curve */}
          <path
            d={dischargeLinePath}
            fill="none"
            stroke="#1D4ED8"
            strokeWidth="1.6"
            strokeDasharray="3 2"
          />

          {/* Total Combined Cumulative Curve */}
          <path
            d={totalLinePath}
            fill="none"
            stroke={isBreach ? '#B91C1C' : '#047857'}
            strokeWidth="2.4"
          />

          {/* Dynamic Dashed FDA Ceiling Line */}
          <line
            x1={PAD_L}
            y1={ceilingY}
            x2={CHART_W - PAD_R}
            y2={ceilingY}
            stroke="#B91C1C"
            strokeWidth="1.6"
            strokeDasharray="6 4"
          />
          <rect
            x={PAD_L + 6}
            y={Math.max(PAD_T + 2, ceilingY - 16)}
            width="148"
            height="14"
            rx="3"
            fill="#0F172A"
          />
          <text
            x={PAD_L + 12}
            y={Math.max(PAD_T + 12, ceilingY - 6)}
            fill="#FFFFFF"
            fontSize="8.5"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
          >
            CEILING: {timeline.ceilingMg.toLocaleString()} mg/24h
          </text>

          {/* Dose Administration Dots along Curve */}
          {timeline.events
            .filter((ev) => !ev.held)
            .map((ev, idx) => {
              const pt = timeline.points[ev.hour];
              if (!pt) return null;
              return (
                <circle
                  key={`${ev.itemId}-${ev.hour}-${idx}`}
                  cx={xForHour(ev.hour)}
                  cy={yForMg(pt.cumulativeMg)}
                  r="3.2"
                  fill={ev.sourceType === 'DISCHARGE' ? '#1D4ED8' : '#0F172A'}
                  stroke="#FFFFFF"
                  strokeWidth="1.2"
                />
              );
            })}

          {/* Glowing CEILING BREACH Pin */}
          {breachPoint && timeline.breachHour !== null && (
            <g>
              <circle
                cx={xForHour(timeline.breachHour)}
                cy={yForMg(breachPoint.cumulativeMg)}
                r="8"
                fill="#DC2626"
                fillOpacity="0.25"
                className="animate-danger-ring"
              />
              <circle
                cx={xForHour(timeline.breachHour)}
                cy={yForMg(breachPoint.cumulativeMg)}
                r="4.5"
                fill="#B91C1C"
                stroke="#FFFFFF"
                strokeWidth="1.5"
              />
              {(() => {
                const bx = xForHour(timeline.breachHour);
                const by = Math.max(PAD_T + 18, yForMg(breachPoint.cumulativeMg) - 10);
                const boxW = 158;
                const boxX = Math.min(CHART_W - PAD_R - boxW, Math.max(PAD_L + 4, bx - boxW * 0.65));
                return (
                  <g>
                    <rect
                      x={boxX}
                      y={by - 15}
                      width={boxW}
                      height="17"
                      rx="4"
                      fill="#B91C1C"
                    />
                    <text
                      x={boxX + boxW / 2}
                      y={by - 3.5}
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize="8.5"
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      CEILING BREACH @ {formatHourLabel(timeline.breachHour)}
                    </text>
                  </g>
                );
              })()}
            </g>
          )}

          {/* Hover Scrubber Column */}
          {hoveredHour !== null && inspectedPoint && (
            <line
              x1={xForHour(hoveredHour)}
              y1={PAD_T}
              x2={xForHour(hoveredHour)}
              y2={baselineY}
              stroke="#475569"
              strokeWidth="1"
              strokeDasharray="2 2"
            />
          )}

          {/* Invisible Interactive Hit Targets for Every Hour (0..24) */}
          {timeline.points.map((pt) => (
            <rect
              key={`hit-${pt.hour}`}
              x={xForHour(pt.hour) - PLOT_W / 48}
              y={PAD_T}
              width={PLOT_W / 24}
              height={PLOT_H}
              fill="transparent"
              className="cursor-crosshair"
              onMouseEnter={() => setHoveredHour(pt.hour)}
              onMouseLeave={() => setHoveredHour(null)}
            />
          ))}
        </svg>

        {/* Live Inspected Hour Readout Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EEF2F6] bg-[#F8FAFC] px-2.5 py-1 tabular-mono text-[10px] text-[#475569]">
          <span className="inline-flex items-center gap-1.5">
            <Activity className="h-3 w-3 text-[#0F766E]" aria-hidden="true" />
            <strong>@{formatHourLabel(inspectedPoint.hour)}</strong>: Total{' '}
            <strong className={inspectedPoint.exceedsCeiling ? 'text-[#B91C1C]' : 'text-[#0F172A]'}>
              {inspectedPoint.cumulativeMg.toLocaleString()} mg
            </strong>
          </span>
          <div className="flex items-center gap-3">
            <span className="text-[#1D4ED8]">
              Discharge: <strong>{inspectedPoint.dischargeMg.toLocaleString()} mg</strong>
            </span>
            <span className="text-[#334155]">
              Home Bottles: <strong>{inspectedPoint.bottleMg.toLocaleString()} mg</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Interactive 1-Click Hold / Resume Resolution Chips */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-bold tracking-wider text-[#475569] uppercase">
            Live Caregiver Hold Test:
          </span>
          {contributingItems.map(({ item, dailyMg }) => {
            const isHeld = Boolean(item.held);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onToggleItemHeld(item.id)}
                title={
                  isHeld
                    ? `Resume ${item.brandName} in 24h cumulative exposure calculation`
                    : `Hold ${item.brandName} to watch 24h cumulative exposure drop below FDA ceiling live`
                }
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2 py-1 text-[10px] font-semibold transition-colors ${
                  isHeld
                    ? 'border-emerald-300 bg-[#ECFDF5] text-[#047857] hover:bg-emerald-100'
                    : item.sourceType === 'BOTTLE' && isBreach
                      ? 'border-rose-300 bg-white text-[#B91C1C] hover:bg-rose-50'
                      : 'border-[#CBD5E1] bg-white text-[#0F172A] hover:bg-slate-50'
                }`}
              >
                {isHeld ? (
                  <PlayCircle className="h-3 w-3 shrink-0 text-[#047857]" aria-hidden="true" />
                ) : (
                  <PauseCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
                )}
                <span>
                  {isHeld ? `Resume ${item.brandName}` : `Hold ${item.brandName}`}
                </span>
                <span className="tabular-mono opacity-80">
                  ({isHeld ? 'HELD' : `${dailyMg.toLocaleString()} mg/d`})
                </span>
              </button>
            );
          })}
        </div>

        {!isBreach && contributingItems.some((c) => c.item.held) && (
          <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-[#ECFDF5] px-2 py-0.5 tabular-mono text-[10px] font-bold text-[#047857]">
            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
            SAFE BELOW CEILING
          </span>
        )}
      </div>
    </div>
  );
};
