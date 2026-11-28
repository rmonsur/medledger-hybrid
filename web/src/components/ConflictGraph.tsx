import React, { useMemo, useState } from 'react';
import { Badge, Button } from '@/components/affectui';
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
    <div className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 className="font-display text-base font-bold text-[var(--color-ink)]">
            Shared ingredient map
          </h3>
          <p className="text-xs text-[var(--color-ink-muted)]">
            Select any ingredient in the middle to highlight overlapping bottles below.
          </p>
        </div>
        {selectedIngredient && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onSelectIngredientHub(null)}
            className="rounded-full"
          >
            Show all
          </Button>
        )}
      </div>

      {/* Sentence-Case Column Titles */}
      <div className="grid grid-cols-3 text-center text-xs font-medium text-[var(--color-ink-muted)]">
        <div>Hospital discharge ({dischargeItems.length})</div>
        <div>Shared ingredients ({hubs.length})</div>
        <div>Home bottles ({bottleItems.length})</div>
      </div>

      <div className="overflow-x-auto rounded-[14px] bg-[var(--color-paper)] p-2">
        <svg
          viewBox={`0 0 ${SVG_W} ${svgH}`}
          className="h-auto min-w-[540px] w-full select-none"
          role="img"
          aria-label="Shared medication ingredients map"
        >
          {/* Curved Bezier Connectors */}
          {items.map((item) => {
            const isDischarge = item.sourceType === 'DISCHARGE';
            const srcPos = isDischarge ? dischargePos.get(item.id) : bottlePos.get(item.id);
            if (!srcPos) return null;

            return item.genericIngredients.map((ing) => {
              const key = ing.name.toLowerCase().trim();
              const target = hubPos.get(key);
              const hub = hubs.find((h) => h.ingredient === key);
              if (!target || !hub) return null;

              const endX = isDischarge ? target.x - 62 : target.x + 62;
              const midX = (srcPos.x + endX) / 2;
              const d = `M ${srcPos.x} ${srcPos.y} C ${midX} ${srcPos.y}, ${midX} ${target.y}, ${endX} ${target.y}`;

              const isFocused = focusedIngredient === null || focusedIngredient === key;
              const dailyContribution = Math.round(ing.strengthMg * item.dosesPerDay);

              const strokeColor = item.held
                ? '#9CA7A2'
                : hub.severity === 'CRITICAL'
                  ? '#C0292B'
                  : hub.severity === 'WARNING'
                    ? '#B45309'
                    : '#0E7A5F';

              return (
                <g key={`${item.id}-${key}`} opacity={isFocused ? (item.held ? 0.42 : 0.9) : 0.16}>
                  <path
                    d={d}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={hub.severity === 'CRITICAL' && !item.held ? 2.2 : 1.6}
                    strokeDasharray={item.held ? '5 4' : undefined}
                  />
                  <rect
                    x={midX - 28}
                    y={(srcPos.y + target.y) / 2 - 8}
                    width="56"
                    height="16"
                    rx="8"
                    fill="#FFFFFF"
                    stroke={strokeColor}
                    strokeWidth="0.9"
                  />
                  <text
                    x={midX}
                    y={(srcPos.y + target.y) / 2 + 2.8}
                    textAnchor="middle"
                    fill={item.held ? '#52635D' : strokeColor}
                    fontSize="8.5"
                    fontWeight="500"
                    fontFamily="DM Mono, monospace"
                  >
                    {item.held ? 'Held' : `${dailyContribution.toLocaleString()} mg`}
                  </text>
                </g>
              );
            });
          })}

          {/* Left Column: Hospital Discharge */}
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
                  rx="10"
                  fill="#FFFFFF"
                  stroke={isHeld ? '#C5C9C5' : '#0E7A5F'}
                  strokeWidth="1.4"
                  strokeDasharray={isHeld ? '4 3' : undefined}
                />
                <text
                  x={leftX + 12}
                  y={y - 3}
                  fill="#15221E"
                  fontSize="11"
                  fontWeight="600"
                  fontFamily="Instrument Sans, sans-serif"
                >
                  {item.brandName.slice(0, 22)}
                </text>
                <text
                  x={leftX + 12}
                  y={y + 12}
                  fill={isHeld ? '#B45309' : '#52635D'}
                  fontSize="9"
                  fontFamily="DM Mono, monospace"
                >
                  {isHeld ? 'On hold' : `${item.dosesPerDay} doses/day`}
                </text>
              </g>
            );
          })}

          {/* Center Column: Shared Active Ingredients */}
          {hubs.map((hub, idx) => {
            const y = rowY(idx, hubs.length);
            const isSelected = selectedIngredient === hub.ingredient;
            const isCrit = hub.severity === 'CRITICAL';
            const isWarn = hub.severity === 'WARNING';

            const fill = isCrit ? '#FDF2F2' : isWarn ? '#FEF9EC' : '#E6F4EF';
            const stroke = isCrit ? '#C0292B' : isWarn ? '#B45309' : '#0E7A5F';
            const displayLabel =
              hub.ingredient.charAt(0).toUpperCase() + hub.ingredient.slice(1, 16);

            return (
              <g
                key={hub.ingredient}
                onClick={() => onSelectIngredientHub(isSelected ? null : hub.ingredient)}
                onMouseEnter={() => setHoveredHub(hub.ingredient)}
                onMouseLeave={() => setHoveredHub(null)}
                className="cursor-pointer"
              >
                {isCrit && (
                  <rect
                    x={centerX - 66}
                    y={y - 27}
                    width="132"
                    height="54"
                    rx="14"
                    fill="none"
                    stroke="#C0292B"
                    strokeWidth="1.8"
                    className="animate-danger-ring"
                  />
                )}
                <rect
                  x={centerX - 62}
                  y={y - 23}
                  width="124"
                  height="46"
                  rx="12"
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={isSelected ? 2.4 : 1.5}
                />
                <text
                  x={centerX}
                  y={y - 3}
                  textAnchor="middle"
                  fill="#15221E"
                  fontSize="11"
                  fontWeight="600"
                  fontFamily="Instrument Sans, sans-serif"
                >
                  {displayLabel}
                </text>
                <text
                  x={centerX}
                  y={y + 12}
                  textAnchor="middle"
                  fill={stroke}
                  fontSize="9"
                  fontWeight="500"
                  fontFamily="DM Mono, monospace"
                >
                  {hub.cumulativeDailyMg.toLocaleString()} / {hub.ceilingMg.toLocaleString()} mg
                </text>
              </g>
            );
          })}

          {/* Right Column: Home Bottles */}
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
                  rx="10"
                  fill="#FFFFFF"
                  stroke={isHeld ? '#C5C9C5' : '#15221E'}
                  strokeWidth="1.4"
                  strokeDasharray={isHeld ? '4 3' : undefined}
                />
                <text
                  x={rightX + 12}
                  y={y - 3}
                  fill="#15221E"
                  fontSize="11"
                  fontWeight="600"
                  fontFamily="Instrument Sans, sans-serif"
                >
                  {item.brandName.slice(0, 22)}
                </text>
                <text
                  x={rightX + 12}
                  y={y + 12}
                  fill={isHeld ? '#B45309' : '#52635D'}
                  fontSize="9"
                  fontFamily="DM Mono, monospace"
                >
                  {isHeld ? 'On hold' : `${item.dosesPerDay} doses/day`}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Focused Hub Quiet Footnote */}
      {inspectedHub && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] bg-[var(--color-paper)] px-3.5 py-2 text-xs text-[var(--color-ink)]">
          <div className="flex items-center gap-2">
            <span className="font-medium capitalize">{inspectedHub.displayName}</span>
            <Badge
              tone={
                inspectedHub.severity === 'CRITICAL'
                  ? 'danger'
                  : inspectedHub.severity === 'WARNING'
                    ? 'warning'
                    : 'success'
              }
              size="sm"
            >
              {inspectedHub.severity === 'CRITICAL'
                ? 'Conflict'
                : inspectedHub.severity === 'WARNING'
                  ? 'Watch'
                  : 'Within limit'}
            </Badge>
          </div>
          <span className="tabular-mono text-[var(--color-ink-muted)]">
            {inspectedHub.cumulativeDailyMg.toLocaleString()} mg across {inspectedHub.itemIds.length}{' '}
            {inspectedHub.itemIds.length === 1 ? 'label' : 'labels'} (limit{' '}
            {inspectedHub.ceilingMg.toLocaleString()} mg)
          </span>
        </div>
      )}
    </div>
  );
};
