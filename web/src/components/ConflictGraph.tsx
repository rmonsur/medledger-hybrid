import React, { useMemo, useState } from 'react';
import { AlertOctagon, CheckCircle2, FileText, Network, Pill } from 'lucide-react';
import { getIngredientDailyTotals } from '@/lib/rxnormVerifier';
import type {
  MedicationItem,
  ReconciliationAlert,
  RemoteConfigState,
} from '@/types/medledger';

export interface ConflictGraphProps {
  items: MedicationItem[];
  alerts: ReconciliationAlert[];
  remoteConfig: RemoteConfigState;
  selectedIngredient: string | null;
  onSelectIngredientHub: (ingredient: string | null) => void;
}

const SVG_W = 700;

export const ConflictGraph: React.FC<ConflictGraphProps> = ({
  items,
  alerts,
  remoteConfig,
  selectedIngredient,
  onSelectIngredientHub,
}) => {
  const [hoveredHub, setHoveredHub] = useState<string | null>(null);

  const dischargeItems = useMemo(
    () => items.filter((i) => i.sourceType === 'DISCHARGE'),
    [items],
  );
  const bottleItems = useMemo(
    () => items.filter((i) => i.sourceType === 'BOTTLE'),
    [items],
  );

  const dailyTotals = useMemo(
    () =>
      getIngredientDailyTotals(items, {
        acetaminophenCeilingMg: remoteConfig.acetaminophenCeilingMg,
        ibuprofenCeilingMg: remoteConfig.ibuprofenCeilingMg,
      }),
    [items, remoteConfig.acetaminophenCeilingMg, remoteConfig.ibuprofenCeilingMg],
  );

  // Build unique central ingredient hubs across all loaded items
  const hubs = useMemo(() => {
    const map = new Map<
      string,
      {
        ingredient: string;
        displayName: string;
        cumulativeDailyMg: number;
        ceilingMg: number;
        severity: 'CRITICAL' | 'WARNING' | 'SAFE';
        itemIds: string[];
      }
    >();

    for (const item of items) {
      for (const ing of item.genericIngredients) {
        const key = ing.name.toLowerCase().trim();
        if (map.has(key)) {
          const existing = map.get(key)!;
          if (!existing.itemIds.includes(item.id)) {
            existing.itemIds.push(item.id);
          }
          continue;
        }
        const summary = dailyTotals.find((d) => d.ingredient === key);
        const matchingAlerts = alerts.filter(
          (a) =>
            a.activeIngredient.toLowerCase().includes(key) ||
            a.conflictingItemIds.some((id) =>
              items
                .find((it) => it.id === id)
                ?.genericIngredients.some((g) => g.name.toLowerCase() === key),
            ),
        );
        const hasCritical = matchingAlerts.some((a) => a.severity === 'CRITICAL');
        const hasWarning = matchingAlerts.some((a) => a.severity === 'WARNING');

        map.set(key, {
          ingredient: key,
          displayName: summary?.displayName ?? ing.name,
          cumulativeDailyMg: summary?.cumulativeDailyMg ?? 0,
          ceilingMg: summary?.ceilingMg ?? 4000,
          severity: hasCritical ? 'CRITICAL' : hasWarning ? 'WARNING' : 'SAFE',
          itemIds: [item.id],
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      const rank = { CRITICAL: 0, WARNING: 1, SAFE: 2 } as const;
      return rank[a.severity] - rank[b.severity] || b.itemIds.length - a.itemIds.length;
    });
  }, [alerts, dailyTotals, items]);

  const maxRows = Math.max(dischargeItems.length, hubs.length, bottleItems.length, 1);
  const svgH = Math.max(248, maxRows * 68 + 56);

  const rowY = (index: number, count: number): number => {
    const usableH = svgH - 58;
    const step = usableH / Math.max(count, 1);
    return 40 + step * index + step / 2;
  };

  const leftX = 16;
  const nodeW = 178;
  const centerX = SVG_W / 2;
  const rightX = SVG_W - nodeW - 16;

  const dischargePos = new Map<string, { x: number; y: number }>();
  dischargeItems.forEach((item, idx) => {
    dischargePos.set(item.id, { x: leftX + nodeW, y: rowY(idx, dischargeItems.length) });
  });

  const bottlePos = new Map<string, { x: number; y: number }>();
  bottleItems.forEach((item, idx) => {
    bottlePos.set(item.id, { x: rightX, y: rowY(idx, bottleItems.length) });
  });

  const hubPos = new Map<string, { x: number; y: number }>();
  hubs.forEach((hub, idx) => {
    hubPos.set(hub.ingredient, { x: centerX, y: rowY(idx, hubs.length) });
  });

  const focusedIngredient = hoveredHub ?? selectedIngredient;
  const inspectedHub = hubs.find((h) => h.ingredient === focusedIngredient) ?? hubs[0] ?? null;

  return (
    <div className="rounded-lg border border-[#DDE4EC] bg-white p-3.5">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Network className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
          <div>
            <h3 className="text-xs font-bold tracking-tight text-[#0F172A]">
              Polypharmacy Conflict Network (Discharge ↔ Active Ingredients ↔ Home Bottles)
            </h3>
            <p className="text-[10px] text-[#64748B]">
              Click any central generic ingredient hub to filter and highlight conflicting labels below.
            </p>
          </div>
        </div>
        {selectedIngredient && (
          <button
            type="button"
            onClick={() => onSelectIngredientHub(null)}
            className="cursor-pointer rounded border border-[#CBD5E1] bg-[#F8FAFC] px-2 py-0.5 tabular-mono text-[10px] font-semibold text-[#334155] hover:bg-slate-100"
          >
            Clear Focus ({selectedIngredient})
          </button>
        )}
      </div>

      {/* Column Legend Strip */}
      <div className="mb-2 grid grid-cols-3 text-center tabular-mono text-[9px] font-bold tracking-wider text-[#64748B] uppercase">
        <div className="inline-flex items-center justify-center gap-1 text-[#1D4ED8]">
          <FileText className="h-3 w-3" aria-hidden="true" />
          Hospital Discharge ({dischargeItems.length})
        </div>
        <div className="text-[#0F172A]">Shared Active Ingredients ({hubs.length})</div>
        <div className="inline-flex items-center justify-center gap-1 text-[#334155]">
          <Pill className="h-3 w-3" aria-hidden="true" />
          Home Pill Bottles ({bottleItems.length})
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-[#EEF2F6] bg-[#F8FAFC]">
        <svg
          viewBox={`0 0 ${SVG_W} ${svgH}`}
          className="h-auto min-w-[540px] w-full select-none"
          role="img"
          aria-label="Interactive bipartite polypharmacy conflict graph"
        >
          {/* Cubic Bezier Edges connecting Discharge & Home Bottles to Shared Ingredient Hubs */}
          {items.map((item) => {
            const isDischarge = item.sourceType === 'DISCHARGE';
            const srcPos = isDischarge ? dischargePos.get(item.id) : bottlePos.get(item.id);
            if (!srcPos) return null;

            return item.genericIngredients.map((ing) => {
              const key = ing.name.toLowerCase().trim();
              const target = hubPos.get(key);
              const hub = hubs.find((h) => h.ingredient === key);
              if (!target || !hub) return null;

              const endX = isDischarge ? target.x - 58 : target.x + 58;
              const midX = (srcPos.x + endX) / 2;
              const d = `M ${srcPos.x} ${srcPos.y} C ${midX} ${srcPos.y}, ${midX} ${target.y}, ${endX} ${target.y}`;

              const isFocused = focusedIngredient === null || focusedIngredient === key;
              const dailyContribution = Math.round(ing.strengthMg * item.dosesPerDay);

              const strokeColor = item.held
                ? '#94A3B8'
                : hub.severity === 'CRITICAL'
                  ? '#DC2626'
                  : hub.severity === 'WARNING'
                    ? '#D97706'
                    : isDischarge
                      ? '#2563EB'
                      : '#059669';

              return (
                <g key={`${item.id}-${key}`} opacity={isFocused ? (item.held ? 0.42 : 0.92) : 0.16}>
                  <path
                    d={d}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={hub.severity === 'CRITICAL' && !item.held ? 2.4 : 1.7}
                    strokeDasharray={item.held ? '5 4' : undefined}
                  />
                  {/* Edge Weight Label Pill */}
                  <rect
                    x={midX - 28}
                    y={(srcPos.y + target.y) / 2 - 8}
                    width="56"
                    height="15"
                    rx="4"
                    fill="#FFFFFF"
                    stroke={strokeColor}
                    strokeWidth="0.9"
                  />
                  <text
                    x={midX}
                    y={(srcPos.y + target.y) / 2 + 2.5}
                    textAnchor="middle"
                    fill={item.held ? '#64748B' : strokeColor}
                    fontSize="8.5"
                    fontWeight="700"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {item.held ? 'HELD' : `${dailyContribution.toLocaleString()}mg`}
                  </text>
                </g>
              );
            });
          })}

          {/* Left Column Nodes: Hospital Discharge Orders */}
          {dischargeItems.map((item, idx) => {
            const y = rowY(idx, dischargeItems.length);
            const isHeld = Boolean(item.held);
            return (
              <g key={item.id} opacity={isHeld ? 0.55 : 1}>
                <rect
                  x={leftX}
                  y={y - 22}
                  width={nodeW}
                  height={44}
                  rx="7"
                  fill="#FFFFFF"
                  stroke={isHeld ? '#94A3B8' : '#2563EB'}
                  strokeWidth="1.5"
                  strokeDasharray={isHeld ? '4 3' : undefined}
                />
                <text
                  x={leftX + 10}
                  y={y - 4}
                  fill="#0F172A"
                  fontSize="10.5"
                  fontWeight="700"
                  fontFamily="IBM Plex Sans, sans-serif"
                >
                  {item.brandName.slice(0, 22)}
                </text>
                <text
                  x={leftX + 10}
                  y={y + 12}
                  fill={isHeld ? '#B45309' : '#1D4ED8'}
                  fontSize="8.5"
                  fontWeight="600"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {isHeld ? 'HELD · EXCLUDED' : `DISCHARGE · ${item.dosesPerDay}×/day`}
                </text>
              </g>
            );
          })}

          {/* Center Column Hubs: Shared Active Ingredients */}
          {hubs.map((hub, idx) => {
            const y = rowY(idx, hubs.length);
            const isSelected = selectedIngredient === hub.ingredient;
            const isCrit = hub.severity === 'CRITICAL';
            const isWarn = hub.severity === 'WARNING';

            const fill = isCrit ? '#FEF2F2' : isWarn ? '#FFFBEB' : '#ECFDF5';
            const stroke = isCrit ? '#B91C1C' : isWarn ? '#B45309' : '#047857';

            return (
              <g
                key={hub.ingredient}
                onClick={() =>
                  onSelectIngredientHub(isSelected ? null : hub.ingredient)
                }
                onMouseEnter={() => setHoveredHub(hub.ingredient)}
                onMouseLeave={() => setHoveredHub(null)}
                className="cursor-pointer"
              >
                {isCrit && (
                  <rect
                    x={centerX - 64}
                    y={y - 27}
                    width="128"
                    height="54"
                    rx="10"
                    fill="none"
                    stroke="#DC2626"
                    strokeWidth="2"
                    className="animate-danger-ring"
                  />
                )}
                <rect
                  x={centerX - 58}
                  y={y - 23}
                  width="116"
                  height="46"
                  rx="8"
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={isSelected ? 2.6 : 1.7}
                />
                <text
                  x={centerX}
                  y={y - 4}
                  textAnchor="middle"
                  fill="#0F172A"
                  fontSize="10"
                  fontWeight="700"
                  fontFamily="IBM Plex Sans, sans-serif"
                >
                  {hub.ingredient.toUpperCase().slice(0, 15)}
                </text>
                <text
                  x={centerX}
                  y={y + 12}
                  textAnchor="middle"
                  fill={stroke}
                  fontSize="8.5"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {hub.cumulativeDailyMg.toLocaleString()} / {hub.ceilingMg.toLocaleString()} mg
                </text>
              </g>
            );
          })}

          {/* Right Column Nodes: Home Pill Bottles */}
          {bottleItems.map((item, idx) => {
            const y = rowY(idx, bottleItems.length);
            const isHeld = Boolean(item.held);
            return (
              <g key={item.id} opacity={isHeld ? 0.55 : 1}>
                <rect
                  x={rightX}
                  y={y - 22}
                  width={nodeW}
                  height={44}
                  rx="7"
                  fill="#FFFFFF"
                  stroke={isHeld ? '#94A3B8' : '#334155'}
                  strokeWidth="1.5"
                  strokeDasharray={isHeld ? '4 3' : undefined}
                />
                <text
                  x={rightX + 10}
                  y={y - 4}
                  fill="#0F172A"
                  fontSize="10.5"
                  fontWeight="700"
                  fontFamily="IBM Plex Sans, sans-serif"
                >
                  {item.brandName.slice(0, 22)}
                </text>
                <text
                  x={rightX + 10}
                  y={y + 12}
                  fill={isHeld ? '#B45309' : '#475569'}
                  fontSize="8.5"
                  fontWeight="600"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {isHeld ? 'HELD · EXCLUDED' : `HOME BOTTLE · ${item.dosesPerDay}×/day`}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Selected Ingredient Hub Deterministic Math Footer */}
      {inspectedHub && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#DDE4EC] bg-[#F8FAFC] px-3 py-2 text-[11px]">
          <div className="flex items-center gap-2">
            {inspectedHub.severity === 'CRITICAL' ? (
              <AlertOctagon className="h-3.5 w-3.5 shrink-0 text-[#B91C1C]" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#047857]" aria-hidden="true" />
            )}
            <span className="font-semibold text-[#0F172A]">
              Hub Focus: <span className="capitalize">{inspectedHub.displayName}</span>
            </span>
          </div>
          <span className="tabular-mono text-[10px] font-bold text-[#334155]">
            {inspectedHub.cumulativeDailyMg.toLocaleString()} mg/day active across{' '}
            {inspectedHub.itemIds.length} label{inspectedHub.itemIds.length === 1 ? '' : 's'} (Max{' '}
            {inspectedHub.ceilingMg.toLocaleString()} mg/day)
          </span>
        </div>
      )}
    </div>
  );
};
