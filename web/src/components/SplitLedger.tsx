import React, { useMemo } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Cloud,
  CloudOff,
  Cpu,
  ExternalLink,
  FileText,
  Globe,
  Info,
  Lock,
  Pill,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Square,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import { getBrandRxCui, getIngredientRxCui } from '@/lib/fixtures';
import { getIngredientDailyTotals, type IngredientDailySummary } from '@/lib/rxnormVerifier';
import type {
  MedicationItem,
  ReconciliationAlert,
  RemoteConfigState,
} from '@/types/medledger';

export interface SplitLedgerProps {
  items: MedicationItem[];
  alerts: ReconciliationAlert[];
  remoteConfig: RemoteConfigState;
  airplaneMode: boolean;
  onRemoveItem: (itemId: string) => void;
  onEscalateFdaGrounding: (alert: ReconciliationAlert) => Promise<void>;
  escalatingAlertId: string | null;
  onPlayCaregiverTts: (alert: ReconciliationAlert) => Promise<void>;
  onStopCaregiverTts: () => void;
  playingTtsAlertId: string | null;
  ttsLoadingAlertId: string | null;
  ttsPlaybackModeByAlertId: Record<
    string,
    'CLOUD_GEMINI_TTS' | 'BROWSER_SPEECH_SYNTHESIS' | 'UNAVAILABLE'
  >;
  onRunFlagshipDemo: () => void;
  onScanDischargeFixture: () => void;
}

function extractAnonymizedPairs(alert: ReconciliationAlert): string[] {
  return alert.activeIngredient
    .split(/\s*\+\s*|\s*,\s*/)
    .map((token) => token.trim().toLowerCase())
    .filter((token) => token.length > 0);
}

function formatHostname(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

interface CeilingGaugeProps {
  summary: IngredientDailySummary;
  items: MedicationItem[];
}

const CumulativeCeilingGauge: React.FC<CeilingGaugeProps> = ({ summary, items }) => {
  const isBreach = summary.cumulativeDailyMg > summary.ceilingMg;
  const isWarning = !isBreach && summary.cumulativeDailyMg >= summary.warningThresholdMg;
  const excessMg = Math.round((summary.cumulativeDailyMg - summary.ceilingMg) * 100) / 100;
  const exactPercent =
    summary.ceilingMg > 0
      ? Math.round((summary.cumulativeDailyMg / summary.ceilingMg) * 1000) / 10
      : 0;

  // Scale bar so the FDA ceiling marker sits prominently around ~70% width when breached
  const barScaleMax = Math.max(summary.ceilingMg * 1.4, summary.cumulativeDailyMg * 1.06, 1);
  const ceilingMarkerPct = Math.min(96, (summary.ceilingMg / barScaleMax) * 100);
  const safeFillPct = Math.min(ceilingMarkerPct, (summary.cumulativeDailyMg / barScaleMax) * 100);
  const overflowFillPct = isBreach
    ? Math.min(100 - ceilingMarkerPct, ((summary.cumulativeDailyMg - summary.ceilingMg) / barScaleMax) * 100)
    : 0;

  const contributors = items
    .filter((item) => summary.itemIds.includes(item.id))
    .map((item) => {
      const ing = item.genericIngredients.find(
        (g) => g.name.toLowerCase() === summary.ingredient.toLowerCase(),
      );
      const dailyMg = ing ? Math.round(ing.strengthMg * item.dosesPerDay * 100) / 100 : 0;
      return {
        id: item.id,
        brandName: item.brandName,
        sourceType: item.sourceType,
        dailyMg,
      };
    });

  return (
    <div
      className={`rounded-lg border p-3.5 ${
        isBreach
          ? 'border-rose-300 bg-[#FEF2F2]'
          : isWarning
            ? 'border-amber-300 bg-[#FFFBEB]'
            : 'border-[#DDE4EC] bg-[#F8FAFC]'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {isBreach ? (
            <AlertOctagon className="h-4 w-4 shrink-0 text-[#B91C1C]" aria-hidden="true" />
          ) : isWarning ? (
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#B45309]" aria-hidden="true" />
          ) : (
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#047857]" aria-hidden="true" />
          )}
          <span className="text-xs font-bold tracking-tight text-[#0F172A]">
            Cumulative 24-Hour Active Ingredient Ceiling — {summary.displayName}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 tabular-mono">
          <span
            className={`text-sm font-bold ${
              isBreach
                ? 'text-[#B91C1C]'
                : isWarning
                  ? 'text-[#B45309]'
                  : 'text-[#047857]'
            }`}
          >
            {summary.cumulativeDailyMg.toLocaleString()} / {summary.ceilingMg.toLocaleString()} mg/day
          </span>
          <span
            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
              isBreach
                ? 'bg-[#B91C1C] text-white'
                : isWarning
                  ? 'bg-amber-200 text-amber-950'
                  : 'bg-emerald-100 text-[#047857]'
            }`}
          >
            {isBreach
              ? `+${excessMg.toLocaleString()} mg OVER FDA CEILING (${exactPercent}%)`
              : `${exactPercent}% OF CEILING`}
          </span>
        </div>
      </div>

      {/* Segmented Clinical Bar with Dashed FDA Ceiling Marker */}
      <div className="relative mt-3 h-5 w-full overflow-visible rounded bg-slate-200/90 ring-1 ring-inset ring-slate-300/80">
        <div className="flex h-full w-full overflow-hidden rounded">
          <div
            style={{ width: `${safeFillPct}%` }}
            className={`h-full transition-all duration-300 ${
              isBreach
                ? 'bg-rose-400'
                : isWarning
                  ? 'bg-amber-500'
                  : 'bg-emerald-600'
            }`}
          />
          {overflowFillPct > 0 && (
            <div
              style={{ width: `${overflowFillPct}%` }}
              className="h-full bg-[#B91C1C] transition-all duration-300"
            />
          )}
        </div>

        {/* Dashed Vertical FDA Ceiling Threshold Marker */}
        <div
          style={{ left: `${ceilingMarkerPct}%` }}
          className="pointer-events-none absolute -top-1 -bottom-1 z-10 border-l-2 border-dashed border-[#0F172A]"
        >
          <span className="absolute -top-4 -translate-x-1/2 whitespace-nowrap rounded bg-[#0F172A] px-1.5 py-[1px] tabular-mono text-[9px] font-semibold text-white">
            FDA MAX {summary.ceilingMg.toLocaleString()} mg
          </span>
        </div>
      </div>

      {/* Source Breakdown Pills */}
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <span className="text-[10px] font-semibold tracking-wider text-[#64748B] uppercase">
          Sources:
        </span>
        {contributors.map((src) => (
          <span
            key={src.id}
            className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2 py-0.5 tabular-mono text-[10px] font-medium text-[#0F172A]"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                src.sourceType === 'DISCHARGE' ? 'bg-[#1D4ED8]' : 'bg-[#475569]'
              }`}
            />
            <span>{src.brandName}:</span>
            <strong className={isBreach ? 'text-[#B91C1C]' : 'text-[#0F172A]'}>
              {src.dailyMg.toLocaleString()} mg/d
            </strong>
          </span>
        ))}
      </div>
    </div>
  );
};

interface MedicationCardProps {
  item: MedicationItem;
  conflictSeverity?: 'CRITICAL' | 'WARNING' | 'INFO';
  onRemove: (id: string) => void;
}

const MedicationLedgerCard: React.FC<MedicationCardProps> = ({
  item,
  conflictSeverity,
  onRemove,
}) => {
  const brandRxCui = getBrandRxCui(item.brandName);
  const confidencePct = Math.round(item.confidence * 100);
  const lowConfidence = item.confidence < 0.75 || Boolean(item.needsHumanReview);

  const borderAccentClass =
    conflictSeverity === 'CRITICAL'
      ? 'border-l-4 border-l-[#B91C1C] border-rose-200 bg-white'
      : lowConfidence || conflictSeverity === 'WARNING'
        ? 'border-l-4 border-l-[#B45309] border-amber-200 bg-white'
        : 'border-l-4 border-l-[#047857] border-[#DDE4EC] bg-white';

  return (
    <article
      className={`rounded-lg border p-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-shadow hover:shadow-xs ${borderAccentClass}`}
    >
      {/* Top Row: Brand Name + ON_DEVICE / IN_CLOUD Receipt Pill + Remove */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <h4 className="text-sm font-bold tracking-tight text-[#0F172A]">{item.brandName}</h4>
            {brandRxCui && (
              <span className="rounded bg-slate-100 px-1.5 py-0.5 tabular-mono text-[9px] font-medium text-[#475569]">
                RxCUI {brandRxCui}
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {/* Mandatory ON_DEVICE / IN_CLOUD Receipt Pill */}
          <span
            className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 tabular-mono text-[10px] font-bold ${
              item.inferenceSource === 'IN_CLOUD'
                ? 'border-amber-200 bg-[#FFFBEB] text-[#B45309]'
                : 'border-emerald-200 bg-[#ECFDF5] text-[#047857]'
            }`}
          >
            {item.inferenceSource === 'IN_CLOUD' ? (
              <Cloud className="h-3 w-3" aria-hidden="true" />
            ) : (
              <Cpu className="h-3 w-3" aria-hidden="true" />
            )}
            {item.inferenceSource}
          </span>

          <button
            type="button"
            onClick={() => onRemove(item.id)}
            aria-label={`Remove ${item.brandName} from ledger`}
            className="cursor-pointer rounded p-0.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-[#B91C1C]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Parsed Generic Active Ingredients + Strength Chips */}
      <div className="mt-2 flex flex-wrap gap-1.5">
        {item.genericIngredients.length > 0 ? (
          item.genericIngredients.map((ing, idx) => {
            const ingRxCui = getIngredientRxCui(ing.name);
            const perDay = Math.round(ing.strengthMg * item.dosesPerDay * 100) / 100;
            return (
              <span
                key={`${ing.name}-${idx}`}
                className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-[#F8FAFC] px-2 py-0.5 tabular-mono text-[10px] text-[#0F172A]"
              >
                <strong className="font-semibold capitalize">{ing.name}</strong>
                <span>{ing.strengthMg} mg</span>
                <span className="text-[#64748B]">({perDay.toLocaleString()} mg/d)</span>
                {ingRxCui && <span className="text-[9px] text-[#64748B]">#{ingRxCui}</span>}
              </span>
            );
          })
        ) : (
          <span className="rounded border border-amber-200 bg-amber-50 px-2 py-0.5 tabular-mono text-[10px] font-semibold text-[#B45309]">
            Unresolved generic ingredient — pharmacist check required
          </span>
        )}
      </div>

      {/* Sig Clinical Directions */}
      <div className="mt-2 rounded border border-[#EEF2F6] bg-[#F8FAFC] px-2.5 py-1.5 text-[11px] leading-snug text-[#334155]">
        <span className="mr-1 tabular-mono text-[10px] font-semibold text-[#64748B] uppercase">
          SIG:
        </span>
        {item.sigRaw}
      </div>

      {/* Computed Doses/Day, Daily Total, and Confidence Telemetry Bar */}
      <div className="mt-2.5 grid grid-cols-3 gap-2 border-t border-[#EEF2F6] pt-2 tabular-mono">
        <div>
          <div className="text-[9px] font-semibold text-[#64748B] uppercase">Doses / Day</div>
          <div className="text-xs font-bold text-[#0F172A]">{item.dosesPerDay}×</div>
        </div>
        <div>
          <div className="text-[9px] font-semibold text-[#64748B] uppercase">Daily Total</div>
          <div className="text-xs font-bold text-[#0F172A]">
            {item.dailyTotalMg.toLocaleString()} mg
          </div>
        </div>
        <div>
          <div className="flex items-center justify-between text-[9px] font-semibold text-[#64748B] uppercase">
            <span>Conf</span>
            <span className={lowConfidence ? 'text-[#B45309]' : 'text-[#047857]'}>
              {confidencePct}%
            </span>
          </div>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              style={{ width: `${Math.min(100, Math.max(8, confidencePct))}%` }}
              className={`h-full rounded-full ${
                lowConfidence ? 'bg-amber-500' : 'bg-[#047857]'
              }`}
            />
          </div>
        </div>
      </div>

      {/* Low-Confidence Human Verification Gate Callout */}
      {lowConfidence && (
        <div className="mt-2 flex items-start gap-1.5 rounded border border-amber-300 bg-[#FFFBEB] px-2.5 py-1.5 text-[11px] text-amber-950">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B45309]" aria-hidden="true" />
          <div>
            <span className="font-bold">Human Review Required (&lt;75% Confidence): </span>
            <span>
              {item.reviewReason ??
                'Label quality or ambiguous sig notation requires caregiver or pharmacist confirmation.'}
            </span>
          </div>
        </div>
      )}

      {/* Scrubbed PII Footer Proof */}
      <div className="mt-2 flex items-center justify-between border-t border-[#F1F5F9] pt-1.5 tabular-mono text-[10px]">
        <span className="inline-flex items-center gap-1 text-[#047857]">
          <Lock className="h-2.5 w-2.5" aria-hidden="true" />
          {item.redactedPiiFields.length} PII scrubbed · 0 B sent
        </span>
        {conflictSeverity === 'CRITICAL' && (
          <span className="font-bold text-[#B91C1C]">CONFLICT FLAGGED</span>
        )}
      </div>
    </article>
  );
};

export const SplitLedger: React.FC<SplitLedgerProps> = ({
  items,
  alerts,
  remoteConfig,
  airplaneMode,
  onRemoveItem,
  onEscalateFdaGrounding,
  escalatingAlertId,
  onPlayCaregiverTts,
  onStopCaregiverTts,
  playingTtsAlertId,
  ttsLoadingAlertId,
  ttsPlaybackModeByAlertId,
  onRunFlagshipDemo,
  onScanDischargeFixture,
}) => {
  const dischargeItems = useMemo(
    () => items.filter((item) => item.sourceType === 'DISCHARGE'),
    [items],
  );
  const bottleItems = useMemo(
    () => items.filter((item) => item.sourceType === 'BOTTLE'),
    [items],
  );

  // Map each medication ID to its highest alert severity for surgical visual highlighting
  const severityByItemId = useMemo(() => {
    const map = new Map<string, 'CRITICAL' | 'WARNING' | 'INFO'>();
    const rank = { CRITICAL: 0, WARNING: 1, INFO: 2 } as const;
    for (const alert of alerts) {
      for (const itemId of alert.conflictingItemIds) {
        const existing = map.get(itemId);
        if (!existing || rank[alert.severity] < rank[existing]) {
          map.set(itemId, alert.severity);
        }
      }
    }
    return map;
  }, [alerts]);

  const dailySummaries = useMemo(
    () =>
      getIngredientDailyTotals(items, {
        acetaminophenCeilingMg: remoteConfig.acetaminophenCeilingMg,
        ibuprofenCeilingMg: remoteConfig.ibuprofenCeilingMg,
      }),
    [items, remoteConfig.acetaminophenCeilingMg, remoteConfig.ibuprofenCeilingMg],
  );

  // Highlight ceiling gauges for any breached, warning, duplicate, or primary analgesic ingredient
  const featuredCeilingGauges = useMemo(
    () =>
      dailySummaries.filter(
        (s) =>
          s.cumulativeDailyMg > s.ceilingMg ||
          s.cumulativeDailyMg >= s.warningThresholdMg ||
          s.itemIds.length >= 2 ||
          s.ingredient === 'acetaminophen' ||
          s.ingredient === 'ibuprofen',
      ),
    [dailySummaries],
  );

  const criticalCount = alerts.filter((a) => a.severity === 'CRITICAL').length;
  const warningCount = alerts.filter((a) => a.severity === 'WARNING').length;

  return (
    <section
      aria-label="Split-Pane Reconciliation Ledger"
      className="flex flex-col rounded-xl border border-[#DDE4EC] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
    >
      {/* Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DDE4EC] px-4 py-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded bg-[#0F766E] px-1.5 py-0.5 tabular-mono text-[10px] font-bold tracking-wider text-white">
              LAYERS 2–4
            </span>
            <h2 className="text-sm font-bold tracking-tight text-[#0F172A]">
              Split-Pane Reconciliation Ledger
            </h2>
          </div>
          <p className="mt-0.5 text-[11px] text-[#64748B]">
            Deterministic RxNorm daily-ceiling math runs 100% locally; only anonymized generic pairs escalate to FDA Cloud Grounding.
          </p>
        </div>

        {/* Summary Clinical Status Counters */}
        <div className="flex flex-wrap items-center gap-1.5 tabular-mono text-[11px]">
          <span className="rounded border border-[#DDE4EC] bg-[#F7F9FB] px-2 py-0.5 font-semibold text-[#334155]">
            {items.length} Meds
          </span>
          {criticalCount > 0 ? (
            <span className="inline-flex items-center gap-1 rounded border border-rose-300 bg-[#FEF2F2] px-2 py-0.5 font-bold text-[#B91C1C]">
              <AlertOctagon className="h-3 w-3" aria-hidden="true" />
              {criticalCount} CRITICAL
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-[#ECFDF5] px-2 py-0.5 font-semibold text-[#047857]">
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              0 Critical
            </span>
          )}
          {warningCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded border border-amber-300 bg-[#FFFBEB] px-2 py-0.5 font-bold text-[#B45309]">
              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
              {warningCount} Warning
            </span>
          )}
        </div>
      </div>

      <div className="space-y-4 p-4">
        {/* 1. Cumulative Active-Ingredient Ceiling Bars */}
        {featuredCeilingGauges.length > 0 && (
          <div className="space-y-2.5">
            {featuredCeilingGauges.map((summary) => (
              <CumulativeCeilingGauge
                key={summary.ingredient}
                summary={summary}
                items={items}
              />
            ))}
          </div>
        )}

        {/* 2. Deterministic Reconciliation Alerts Stack */}
        {alerts.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-bold tracking-wider text-[#475569] uppercase">
                Active Deterministic Discrepancy &amp; Toxicity Alerts ({alerts.length})
              </h3>
              <span className="tabular-mono text-[10px] text-[#64748B]">
                Non-LLM Commit Gate · RxNorm v2.0
              </span>
            </div>

            {alerts.map((alert) => {
              const isCritical = alert.severity === 'CRITICAL';
              const isWarning = alert.severity === 'WARNING';
              const conflictingItems = items.filter((i) =>
                alert.conflictingItemIds.includes(i.id),
              );
              const anonymizedPairs = extractAnonymizedPairs(alert);
              const isEscalating = escalatingAlertId === alert.id;
              const isPlayingTts = playingTtsAlertId === alert.id;
              const isLoadingTts = ttsLoadingAlertId === alert.id;
              const ttsPlaybackMode = ttsPlaybackModeByAlertId[alert.id];

              return (
                <div
                  key={alert.id}
                  className={`overflow-hidden rounded-lg border ${
                    isCritical
                      ? 'border-rose-300 bg-white ring-1 ring-rose-200/70'
                      : isWarning
                        ? 'border-amber-300 bg-white'
                        : 'border-blue-200 bg-white'
                  }`}
                >
                  {/* Alert Top Banner */}
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 border-b px-3.5 py-2 ${
                      isCritical
                        ? 'border-rose-200 bg-[#FEF2F2]'
                        : isWarning
                          ? 'border-amber-200 bg-[#FFFBEB]'
                          : 'border-blue-100 bg-blue-50/70'
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 tabular-mono text-[10px] font-bold tracking-wider uppercase ${
                          isCritical
                            ? 'bg-[#B91C1C] text-white'
                            : isWarning
                              ? 'bg-[#B45309] text-white'
                              : 'bg-[#1D4ED8] text-white'
                        }`}
                      >
                        {isCritical ? (
                          <AlertOctagon className="h-3 w-3" aria-hidden="true" />
                        ) : isWarning ? (
                          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <Info className="h-3 w-3" aria-hidden="true" />
                        )}
                        {alert.severity}
                      </span>

                      <span className="rounded border border-[#CBD5E1] bg-white px-1.5 py-0.5 tabular-mono text-[10px] font-bold text-[#0F172A]">
                        {alert.deterministicRuleId}
                      </span>

                      <span className="text-xs font-bold text-[#0F172A]">{alert.title}</span>
                    </div>

                    {alert.cumulativeDailyMg > 0 && alert.ceilingMg > 0 && (
                      <span
                        className={`tabular-mono text-[11px] font-bold ${
                          isCritical ? 'text-[#B91C1C]' : 'text-[#B45309]'
                        }`}
                      >
                        {alert.cumulativeDailyMg.toLocaleString()} /{' '}
                        {alert.ceilingMg.toLocaleString()} mg/d
                      </span>
                    )}
                  </div>

                  {/* Alert Clinical Body */}
                  <div className="space-y-3 p-3.5">
                    <p className="text-xs leading-relaxed text-[#334155]">{alert.description}</p>

                    {/* Conflicting Medication Chips */}
                    {conflictingItems.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-semibold tracking-wider text-[#64748B] uppercase">
                          Conflicting Labels:
                        </span>
                        {conflictingItems.map((cItem) => (
                          <span
                            key={cItem.id}
                            className="inline-flex items-center gap-1 rounded border border-[#DDE4EC] bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-semibold text-[#0F172A]"
                          >
                            <span
                              className={`tabular-mono text-[9px] font-bold ${
                                cItem.sourceType === 'DISCHARGE'
                                  ? 'text-[#1D4ED8]'
                                  : 'text-[#475569]'
                              }`}
                            >
                              {cItem.sourceType}
                            </span>
                            <span>{cItem.brandName}</span>
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Layer 4 FDA Search Grounding Summary & Clickable Citations */}
                    {(alert.fdaGroundingSummary || alert.fdaCitationUrls.length > 0) && (
                      <div className="rounded-lg border border-blue-200/80 bg-[#F8FBFF] p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#1D4ED8]">
                            <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>FDA / DailyMed Reference Grounding</span>
                          </div>
                          <span
                            className={`rounded px-1.5 py-0.5 tabular-mono text-[9px] font-bold uppercase ${
                              alert.groundingSource === 'LIVE_CLOUD_SEARCH'
                                ? 'border border-blue-300 bg-blue-100 text-[#1D4ED8]'
                                : 'border border-slate-200 bg-white text-[#475569]'
                            }`}
                          >
                            {alert.groundingSource === 'LIVE_CLOUD_SEARCH'
                              ? 'LIVE CLOUD SEARCH · ONLY_IN_CLOUD'
                              : 'OFFLINE FDA REFERENCE CACHE'}
                          </span>
                        </div>

                        {alert.fdaGroundingSummary && (
                          <p className="mt-1.5 text-xs leading-relaxed text-[#1E293B]">
                            {alert.fdaGroundingSummary}
                          </p>
                        )}

                        {alert.fdaCitationUrls.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {alert.fdaCitationUrls.map((url, idx) => (
                              <a
                                key={`${url}-${idx}`}
                                href={url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded border border-blue-200 bg-white px-2 py-1 tabular-mono text-[10px] font-semibold text-[#1D4ED8] transition-colors hover:border-blue-400 hover:bg-blue-50"
                              >
                                <span>{formatHostname(url)}</span>
                                <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Layer 4 Cloud Escalation & Gemini TTS Caregiver Audio Action Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EEF2F6] pt-2.5">
                      <button
                        type="button"
                        disabled={airplaneMode || isEscalating}
                        onClick={() => void onEscalateFdaGrounding(alert)}
                        title={
                          airplaneMode
                            ? 'Disabled in Airplane Mode — Local deterministic RxNorm checks and offline FDA reference links remain active.'
                            : `Escalate ONLY anonymized generic compounds (${JSON.stringify(anonymizedPairs)}) to ONLY_IN_CLOUD Gemini Google Search Grounding (0 B PII).`
                        }
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                          airplaneMode
                            ? 'cursor-not-allowed border-[#DDE4EC] bg-slate-100 text-slate-400'
                            : 'cursor-pointer border-blue-300 bg-[#EFF6FF] text-[#1D4ED8] hover:border-blue-400 hover:bg-blue-100/80'
                        }`}
                      >
                        {isEscalating ? (
                          <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : airplaneMode ? (
                          <CloudOff className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>
                          {isEscalating
                            ? 'Grounding via FDA Search...'
                            : 'Escalate Anonymized Pairs for Live FDA Grounding (ONLY_IN_CLOUD)'}
                        </span>
                        <span className="hidden rounded bg-white/80 px-1 py-[1px] tabular-mono text-[9px] text-[#047857] sm:inline">
                          0 B PII
                        </span>
                      </button>

                      <div className="flex items-center gap-2">
                        {ttsPlaybackMode && (isPlayingTts || isLoadingTts) && (
                          <span className="rounded border border-teal-200 bg-teal-50 px-1.5 py-0.5 tabular-mono text-[9px] font-semibold text-[#0F766E]">
                            {ttsPlaybackMode === 'CLOUD_GEMINI_TTS'
                              ? 'Gemini TTS · Kore'
                              : 'Web Speech · 0 B'}
                          </span>
                        )}

                        {isPlayingTts ? (
                          <button
                            type="button"
                            onClick={onStopCaregiverTts}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-rose-300 bg-[#FEF2F2] px-2.5 py-1.5 text-[11px] font-semibold text-[#B91C1C] transition-colors hover:bg-rose-100"
                          >
                            <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                            <span>Stop Caregiver Audio</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isLoadingTts}
                            onClick={() => void onPlayCaregiverTts(alert)}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-teal-300 bg-teal-50/80 px-2.5 py-1.5 text-[11px] font-semibold text-[#0F766E] transition-colors hover:border-teal-400 hover:bg-teal-100/70 disabled:cursor-wait disabled:opacity-70"
                          >
                            {isLoadingTts ? (
                              <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            <span>
                              {isLoadingTts
                                ? 'Synthesizing Audio...'
                                : 'Play Caregiver Audio (Gemini TTS)'}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* 3. Side-by-Side Split-Pane Workspace: Hospital Discharge vs. Home Pill Bottles */}
        {items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-6 py-10 text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-[#DDE4EC] bg-white text-[#047857] shadow-xs">
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="mt-3 text-sm font-bold text-[#0F172A]">
              Reconciliation Ledger Ready — 0 Medications Loaded
            </h3>
            <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[#64748B]">
              Scan a Hospital Discharge Sheet alongside Home Pill Bottles to detect hidden duplicate
              active ingredients, cumulative daily ceiling breaches, and anticoagulation conflicts offline at{' '}
              <span className="tabular-mono font-semibold text-[#047857]">0 B PII egress</span>.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={onRunFlagshipDemo}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#0F172A] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#1E293B]"
              >
                <Zap className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                Run Flagship Norco + Tylenol Demo (5,300 mg/d)
              </button>
              <button
                type="button"
                onClick={onScanDischargeFixture}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-slate-50"
              >
                <FileText className="h-3.5 w-3.5 text-[#1D4ED8]" aria-hidden="true" />
                Scan Post-Op Discharge Sheet
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {/* Left Pane: Hospital Discharge Sheet */}
            <div className="flex flex-col rounded-lg border border-[#DDE4EC] bg-[#F8FAFC]">
              <div className="flex items-center justify-between border-b border-[#DDE4EC] bg-white px-3.5 py-2.5 rounded-t-lg">
                <div className="flex items-center gap-2">
                  <div className="flex h-6 w-6 items-center justify-center rounded border border-blue-200 bg-blue-50 text-[#1D4ED8]">
                    <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-[#0F172A]">Hospital Discharge Sheet</h3>
                    <p className="text-[10px] text-[#64748B]">Active post-op discharge orders</p>
                  </div>
                </div>
                <span className="rounded border border-blue-200 bg-blue-50 px-2 py-0.5 tabular-mono text-[11px] font-bold text-[#1D4ED8]">
                  {dischargeItems.length}
                </span>
              </div>

              <div className="flex-1 space-y-2.5 p-3">
                {dischargeItems.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[#CBD5E1] bg-white/80 p-5 text-center">
                    <p className="text-xs font-medium text-[#475569]">
                      No Hospital Discharge orders scanned yet.
                    </p>
                    <button
                      type="button"
                      onClick={onScanDischargeFixture}
                      className="mt-2.5 inline-flex cursor-pointer items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-[#1D4ED8] hover:bg-blue-100"
                    >
                      <FileText className="h-3 w-3" aria-hidden="true" />
                      Scan Discharge Summary Fixture
                    </button>
                  </div>
                ) : (
                  dischargeItems.map((item) => (
                    <MedicationLedgerCard
                      key={item.id}
                      item={item}
                      conflictSeverity={severityByItemId.get(item.id)}
                      onRemove={onRemoveItem}
                    />
                  ))
                )}
              </div>
            </div>

            {/* Right Pane: Home Pill Bottles */}
            <div className="flex flex-col rounded-lg border border-[#DDE4EC] bg-[#F8FAFC]">
              <div className="flex items-center justify-between border-b border-[#DDE4EC] bg-white px-3.5 py-2.5 rounded-t-lg">
                <div className="flex items-center gap-2">
                  <div className="flex h-6 w-6 items-center justify-center rounded border border-slate-200 bg-slate-100 text-[#334155]">
                    <Pill className="h-3.5 w-3.5" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-[#0F172A]">Home Pill Bottles</h3>
                    <p className="text-[10px] text-[#64748B]">Cabinet Rx &amp; OTC bottle captures</p>
                  </div>
                </div>
                <span className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 tabular-mono text-[11px] font-bold text-[#334155]">
                  {bottleItems.length}
                </span>
              </div>

              <div className="flex-1 space-y-2.5 p-3">
                {bottleItems.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[#CBD5E1] bg-white/80 p-5 text-center">
                    <p className="text-xs font-medium text-[#475569]">
                      No Home Pill Bottles scanned yet.
                    </p>
                    <p className="mt-1 text-[11px] text-[#64748B]">
                      Scan Tylenol 500 mg, Advil 200 mg, or Aspirin &amp; Lipitor from the Scanner
                      panel to cross-check against discharge orders.
                    </p>
                  </div>
                ) : (
                  bottleItems.map((item) => (
                    <MedicationLedgerCard
                      key={item.id}
                      item={item}
                      conflictSeverity={severityByItemId.get(item.id)}
                      onRemove={onRemoveItem}
                    />
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
