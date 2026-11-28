import React, { useMemo, useState } from 'react';
import { PauseCircle, PlayCircle } from 'lucide-react';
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

  return (
    <div className="space-y-3">
      {/* Header Row */}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 className="font-display text-base font-bold text-[var(--color-ink)]">
            24-hour {activeOption.displayName} exposure
          </h3>
          <p className="text-xs text-[var(--color-ink-muted)]">
            Cumulative total across scheduled doses today
          </p>
        </div>

        <div className="flex items-baseline gap-2 tabular-mono">
          <span
            className={`text-base font-medium ${
              isBreach ? 'text-[var(--color-danger)]' : 'text-[var(--color-accent-deep)]'
            }`}
          >
            {timeline.peakDailyMg.toLocaleString()} / {timeline.ceilingMg.toLocaleString()} mg
          </span>
          <span
            className={`rounded-full px-2.5 py-0.5 font-sans text-xs font-medium ${
              isBreach
                ? 'bg-[var(--color-danger-soft)] text-[var(--color-danger)]'
                : 'bg-[var(--color-accent-soft)] text-[var(--color-accent-deep)]'
            }`}
          >
            {isBreach ? 'Over daily limit' : 'Within limit'}
          </span>
        </div>
      </div>

      {/* Ingredient Switcher Pills (when multiple ingredients are loaded) */}
      {ingredientOptions.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {ingredientOptions.slice(0, 5).map((opt) => {
            const selected = opt.ingredient === activeOption.ingredient;
            const optBreach = opt.activeDailyMg > opt.ceilingMg;
            return (
              <button
                key={opt.ingredient}
                type="button"
                onClick={() => setSelectedIngredient(opt.ingredient)}
                className={`cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                  selected
                    ? optBreach
                      ? 'bg-[var(--color-danger)] text-white'
                      : 'bg-[var(--color-ink)] text-white'
                    : optBreach
                      ? 'bg-[var(--color-danger-soft)] text-[var(--color-danger)]'
                      : 'bg-[var(--color-surface-tint)] text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                }`}
              >
                <span className="capitalize">{opt.ingredient}</span>{' '}
                <span className="tabular-mono">{opt.activeDailyMg.toLocaleString()} mg</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Clean SVG Pharmacokinetic Curve */}
      <div className="rounded-[14px] bg-[var(--color-paper)] p-3">
        <svg
          viewBox={`0 0 ${CHART_W} ${CHART_H}`}
          className="h-auto w-full select-none"
          role="img"
          aria-label={`24-hour cumulative exposure chart for ${activeOption.displayName}`}
        >
          <defs>
            <linearGradient id="dosePkTotalFill" x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0%"
                stopColor={isBreach ? '#C0292B' : '#0E7A5F'}
                stopOpacity={isBreach ? '0.22' : '0.20'}
              />
              <stop
                offset="100%"
                stopColor={isBreach ? '#C0292B' : '#0E7A5F'}
                stopOpacity="0.02"
              />
            </linearGradient>
            <linearGradient id="dosePkDischargeFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0E7A5F" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#0E7A5F" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Horizontal Gridlines */}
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
                  stroke="#E4E7E4"
                  strokeWidth="1"
                />
                <text
                  x={PAD_L - 8}
                  y={y + 3}
                  textAnchor="end"
                  fill="#52635D"
                  fontSize="9.5"
                  fontFamily="DM Mono, monospace"
                >
                  {val.toLocaleString()}
                </text>
              </g>
            );
          })}

          {/* 6-Hour Labels */}
          {[0, 6, 12, 18, 24].map((hr) => {
            const x = xForHour(hr);
            return (
              <g key={hr}>
                <line
                  x1={x}
                  y1={PAD_T}
                  x2={x}
                  y2={baselineY}
                  stroke="#EFECE6"
                  strokeWidth="1"
                />
                <text
                  x={x}
                  y={CHART_H - 8}
                  textAnchor="middle"
                  fill="#52635D"
                  fontSize="9.5"
                  fontFamily="DM Mono, monospace"
                >
                  {formatHourLabel(hr)}
                </text>
              </g>
            );
          })}

          {/* Over-Limit Soft Wash */}
          {ceilingY > PAD_T && (
            <rect
              x={PAD_L}
              y={PAD_T}
              width={PLOT_W}
              height={Math.max(0, ceilingY - PAD_T)}
              fill="#FDF2F2"
              fillOpacity="0.55"
            />
          )}

          <path d={totalAreaPath} fill="url(#dosePkTotalFill)" />
          <path d={dischargeAreaPath} fill="url(#dosePkDischargeFill)" />

          <path
            d={dischargeLinePath}
            fill="none"
            stroke="#0E7A5F"
            strokeWidth="1.5"
            strokeDasharray="3 3"
          />

          <path
            d={totalLinePath}
            fill="none"
            stroke={isBreach ? '#C0292B' : '#0E7A5F'}
            strokeWidth="2.4"
          />

          {/* Dynamic Dashed Daily Ceiling Line */}
          <line
            x1={PAD_L}
            y1={ceilingY}
            x2={CHART_W - PAD_R}
            y2={ceilingY}
            stroke="#C0292B"
            strokeWidth="1.5"
            strokeDasharray="6 4"
          />
          <rect
            x={PAD_L + 6}
            y={Math.max(PAD_T + 2, ceilingY - 17)}
            width="134"
            height="15"
            rx="7"
            fill="#15221E"
          />
          <text
            x={PAD_L + 14}
            y={Math.max(PAD_T + 12.5, ceilingY - 6.5)}
            fill="#FAF8F4"
            fontSize="8.5"
            fontWeight="500"
            fontFamily="DM Mono, monospace"
          >
            Daily limit {timeline.ceilingMg.toLocaleString()} mg
          </text>

          {/* Scheduled Dose Markers */}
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
                  fill={ev.sourceType === 'DISCHARGE' ? '#0E7A5F' : '#15221E'}
                  stroke="#FFFFFF"
                  strokeWidth="1.2"
                />
              );
            })}

          {/* Breach Callout Pin */}
          {breachPoint && timeline.breachHour !== null && (
            <g>
              <circle
                cx={xForHour(timeline.breachHour)}
                cy={yForMg(breachPoint.cumulativeMg)}
                r="8"
                fill="#C0292B"
                fillOpacity="0.22"
                className="animate-danger-ring"
              />
              <circle
                cx={xForHour(timeline.breachHour)}
                cy={yForMg(breachPoint.cumulativeMg)}
                r="4.5"
                fill="#C0292B"
                stroke="#FFFFFF"
                strokeWidth="1.5"
              />
              {(() => {
                const bx = xForHour(timeline.breachHour);
                const by = Math.max(PAD_T + 18, yForMg(breachPoint.cumulativeMg) - 10);
                const boxW = 122;
                const boxX = Math.min(
                  CHART_W - PAD_R - boxW,
                  Math.max(PAD_L + 4, bx - boxW * 0.65),
                );
                return (
                  <g>
                    <rect
                      x={boxX}
                      y={by - 15}
                      width={boxW}
                      height="17"
                      rx="8.5"
                      fill="#C0292B"
                    />
                    <text
                      x={boxX + boxW / 2}
                      y={by - 3.5}
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize="8.5"
                      fontWeight="500"
                      fontFamily="DM Mono, monospace"
                    >
                      Breach at {formatHourLabel(timeline.breachHour)}
                    </text>
                  </g>
                );
              })()}
            </g>
          )}

          {hoveredHour !== null && inspectedPoint && (
            <line
              x1={xForHour(hoveredHour)}
              y1={PAD_T}
              x2={xForHour(hoveredHour)}
              y2={baselineY}
              stroke="#52635D"
              strokeWidth="1"
              strokeDasharray="2 2"
            />
          )}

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

        {/* Quiet Hover Readout */}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-rule)] pt-2 text-xs text-[var(--color-ink-muted)]">
          <span>
            At{' '}
            <strong className="tabular-mono font-medium text-[var(--color-ink)]">
              {formatHourLabel(inspectedPoint.hour)}
            </strong>
            :{' '}
            <strong
              className={`tabular-mono font-medium ${
                inspectedPoint.exceedsCeiling
                  ? 'text-[var(--color-danger)]'
                  : 'text-[var(--color-ink)]'
              }`}
            >
              {inspectedPoint.cumulativeMg.toLocaleString()} mg total
            </strong>
          </span>
          <span className="tabular-mono text-[11px]">
            Discharge {inspectedPoint.dischargeMg.toLocaleString()} mg, Home{' '}
            {inspectedPoint.bottleMg.toLocaleString()} mg
          </span>
        </div>
      </div>

      {/* Interactive Sentence-Case Hold / Resume Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {contributingItems.map(({ item, dailyMg }) => {
          const isHeld = Boolean(item.held);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onToggleItemHeld(item.id)}
              className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors active:scale-[0.96] ${
                isHeld
                  ? 'border-[var(--color-accent)]/40 bg-[var(--color-accent-soft)] text-[var(--color-accent-deep)]'
                  : item.sourceType === 'BOTTLE' && isBreach
                    ? 'border-[var(--color-danger)]/35 bg-[var(--color-danger-soft)] text-[var(--color-danger)] hover:bg-[#FCE6E6]'
                    : 'border-[var(--color-rule)] bg-[var(--color-surface)] text-[var(--color-ink)] hover:bg-[var(--color-surface-tint)]'
              }`}
            >
              {isHeld ? (
                <PlayCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <PauseCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>{isHeld ? `Resume ${item.brandName}` : `Hold ${item.brandName}`}</span>
              <span className="tabular-mono opacity-80">
                {isHeld ? '(held)' : `${dailyMg.toLocaleString()} mg`}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
