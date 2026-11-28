import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  CloudOff,
  Download,
  ExternalLink,
  Globe,
  PauseCircle,
  PlayCircle,
  Printer,
  RefreshCw,
  Share2,
  ShieldAlert,
  Smartphone,
  X,
  Zap,
} from 'lucide-react';
import { CaregiverAudioPlayer } from '@/components/CaregiverAudioPlayer';
import { ConflictGraph } from '@/components/ConflictGraph';
import { ToxicityTimelineChart } from '@/components/ToxicityTimelineChart';
import type {
  CaregiverLanguage,
  MedicationItem,
  ReconciliationAlert,
  RemoteConfigState,
} from '@/types/medledger';

export interface SplitLedgerProps {
  items: MedicationItem[];
  alerts: ReconciliationAlert[];
  remoteConfig: RemoteConfigState;
  airplaneMode: boolean;
  isScanning: boolean;
  scanningLabel?: string;
  selectedLanguage: CaregiverLanguage;
  onChangeLanguage: (lang: CaregiverLanguage) => void;
  onToggleItemHeld: (itemId: string) => void;
  onRemoveItem: (itemId: string) => void;
  onEscalateFdaGrounding: (alert: ReconciliationAlert) => Promise<void>;
  escalatingAlertId: string | null;
  onPlayCaregiverTts: (alert: ReconciliationAlert, language: CaregiverLanguage) => Promise<void>;
  onStopCaregiverTts: () => void;
  playingTtsAlertId: string | null;
  ttsLoadingAlertId: string | null;
  ttsPlaybackModeByAlertId: Record<
    string,
    'CLOUD_GEMINI_TTS' | 'BROWSER_SPEECH_SYNTHESIS' | 'UNAVAILABLE'
  >;
  onRunFlagshipDemo: () => void;
  onLoadAllFixtures: () => void;
  onRunCandidEdgeCases: () => void;
  onScanDischargeFixture: () => void;
  onExportPrintableHandoff: () => void;
  onExportFhirBundle: () => void;
}

function formatHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

function formatPlainAlertHeading(alert: ReconciliationAlert): string {
  if (alert.deterministicRuleId.startsWith('RXN-CEIL-')) {
    const name =
      alert.activeIngredient.charAt(0).toUpperCase() + alert.activeIngredient.slice(1);
    return `${name} exceeds daily safe limit`;
  }
  return alert.title.replace(/^Critical Daily Ceiling Breach:\s*/i, '');
}

function formatIngredientsLine(item: MedicationItem): string {
  if (item.genericIngredients.length === 0) {
    return 'Ingredient needs pharmacist check';
  }
  return item.genericIngredients
    .map((ing) => {
      const capName = ing.name.charAt(0).toUpperCase() + ing.name.slice(1);
      const daily = Math.round(ing.strengthMg * item.dosesPerDay * 100) / 100;
      return `${capName} ${daily.toLocaleString()} mg/day`;
    })
    .join(', ');
}

interface MedicationRowProps {
  item: MedicationItem;
  conflictSeverity?: 'CRITICAL' | 'WARNING' | 'INFO';
  highlighted?: boolean;
  onToggleHeld: (id: string) => void;
  onRemove: (id: string) => void;
}

const MedicationRow: React.FC<MedicationRowProps> = ({
  item,
  conflictSeverity,
  highlighted = false,
  onToggleHeld,
  onRemove,
}) => {
  const isHeld = Boolean(item.held);
  const lowConfidence = item.confidence < 0.75 || Boolean(item.needsHumanReview);
  const hasAdversarial = Boolean(item.adversarialEvidence && item.adversarialEvidence.length > 0);

  return (
    <li
      className={`rounded-[12px] px-2.5 py-3 transition-colors ${
        highlighted
          ? 'bg-[var(--color-accent-soft)]/60'
          : isHeld
            ? 'opacity-65'
            : ''
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h4
              className={`text-[15px] font-semibold text-[var(--color-ink)] ${
                isHeld ? 'line-through text-[var(--color-ink-muted)]' : ''
              }`}
            >
              {item.brandName}
            </h4>

            {isHeld && (
              <span className="rounded-full bg-[var(--color-surface-tint)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-ink-muted)]">
                On hold
              </span>
            )}

            {!isHeld && conflictSeverity === 'CRITICAL' && (
              <span className="rounded-full bg-[var(--color-danger-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-danger)]">
                Overlap
              </span>
            )}

            {lowConfidence && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-warn-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-warn)]">
                <AlertTriangle className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                Needs review
              </span>
            )}

            {hasAdversarial && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-danger-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-danger)]">
                <ShieldAlert className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                Override ignored
              </span>
            )}

            {item.platform === 'iOS' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-accent-deep)]">
                <Smartphone className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                iPhone
              </span>
            )}
          </div>

          {/* Active Ingredient & Daily Total (DM Mono) */}
          <p className="mt-1 tabular-mono text-xs text-[var(--color-ink)]">
            {isHeld ? 'Excluded from today’s total' : formatIngredientsLine(item)}
          </p>

          {/* Plain Schedule */}
          <p className="mt-1 text-xs leading-relaxed text-[var(--color-ink-muted)]">
            {item.sigRaw}
          </p>

          {lowConfidence && item.reviewReason && (
            <p className="mt-1.5 rounded-[10px] bg-[var(--color-warn-soft)] px-2.5 py-1.5 text-xs text-[var(--color-warn)]">
              {item.reviewReason}
            </p>
          )}
        </div>

        {/* Clean Hold/Resume + Subtle Remove */}
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => onToggleHeld(item.id)}
            className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-[10px] border px-2.5 text-xs font-medium transition-colors active:scale-[0.96] ${
              isHeld
                ? 'border-[var(--color-accent)]/35 bg-[var(--color-accent-soft)] text-[var(--color-accent-deep)]'
                : 'border-[var(--color-rule)] bg-[var(--color-surface)] text-[var(--color-ink)] hover:bg-[var(--color-surface-tint)]'
            }`}
          >
            {isHeld ? (
              <>
                <PlayCircle className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Resume</span>
              </>
            ) : (
              <>
                <PauseCircle className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Hold</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => onRemove(item.id)}
            aria-label={`Remove ${item.brandName}`}
            className="inline-flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-[10px] text-[var(--color-ink-muted)] transition-colors hover:bg-[var(--color-danger-soft)] hover:text-[var(--color-danger)]"
          >
            <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </div>
    </li>
  );
};

export const SplitLedger: React.FC<SplitLedgerProps> = ({
  items,
  alerts,
  remoteConfig,
  airplaneMode,
  isScanning,
  scanningLabel,
  selectedLanguage,
  onChangeLanguage,
  onToggleItemHeld,
  onRemoveItem,
  onEscalateFdaGrounding,
  escalatingAlertId,
  onPlayCaregiverTts,
  onStopCaregiverTts,
  playingTtsAlertId,
  ttsLoadingAlertId,
  ttsPlaybackModeByAlertId,
  onRunFlagshipDemo,
  onLoadAllFixtures,
  onRunCandidEdgeCases,
  onScanDischargeFixture,
  onExportPrintableHandoff,
  onExportFhirBundle,
}) => {
  const [workspaceTab, setWorkspaceTab] = useState<'OVERVIEW' | 'CONFLICT_MAP'>('OVERVIEW');
  const [focusedIngredient, setFocusedIngredient] = useState<string | null>(null);
  const [shareMenuOpen, setShareMenuOpen] = useState(false);
  const shareRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!shareMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (shareRef.current && !shareRef.current.contains(e.target as Node)) {
        setShareMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShareMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [shareMenuOpen]);

  const dischargeItems = useMemo(
    () => items.filter((item) => item.sourceType === 'DISCHARGE'),
    [items],
  );
  const bottleItems = useMemo(
    () => items.filter((item) => item.sourceType === 'BOTTLE'),
    [items],
  );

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

  const itemMatchesFocus = (item: MedicationItem): boolean => {
    if (!focusedIngredient) return false;
    return item.genericIngredients.some(
      (g) => g.name.toLowerCase() === focusedIngredient.toLowerCase(),
    );
  };

  // Warm, Unhurried Empty State — Hallmark "One Idea Per Screen"
  if (items.length === 0) {
    return (
      <section
        aria-label="Medication safety check"
        className="dose-card flex min-w-0 flex-col justify-center p-8 sm:p-10"
      >
        {isScanning && (
          <div className="mb-5 inline-flex items-center gap-2 self-start rounded-full bg-[var(--color-accent-soft)] px-3.5 py-1.5 text-xs font-medium text-[var(--color-accent-deep)]">
            <RefreshCw className="h-3.5 w-3.5 animate-spin" strokeWidth={2} aria-hidden="true" />
            <span>{scanningLabel || 'Hiding personal details and checking ingredients locally...'}</span>
          </div>
        )}

        <div className="max-w-lg">
          <h2 className="font-display text-2xl font-bold leading-tight text-[var(--color-ink)] sm:text-[28px]">
            Check home bottles against hospital discharge
          </h2>
          <p className="mt-3 text-[15px] leading-relaxed text-[var(--color-ink-muted)]">
            Names and birthdates stay on your device. Dangerous overlaps appear in under a second.
          </p>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <button
              type="button"
              onClick={onRunFlagshipDemo}
              disabled={isScanning}
              className="inline-flex min-h-[46px] cursor-pointer items-center justify-center gap-2 rounded-[12px] bg-[var(--color-accent)] px-5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[var(--color-accent-deep)] active:scale-[0.96] disabled:opacity-65"
            >
              <Zap className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              <span>Run the Norco + Tylenol demo</span>
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onLoadAllFixtures}
              disabled={isScanning}
              className="inline-flex min-h-[40px] cursor-pointer items-center rounded-[12px] border border-[var(--color-rule)] bg-[var(--color-surface)] px-4 text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-surface-tint)] active:scale-[0.96] disabled:opacity-60"
            >
              Load full 5-bottle cabinet
            </button>

            <button
              type="button"
              onClick={onRunCandidEdgeCases}
              disabled={isScanning}
              className="inline-flex min-h-[40px] cursor-pointer items-center rounded-[12px] border border-[var(--color-rule)] bg-[var(--color-surface)] px-4 text-sm font-medium text-[var(--color-ink-muted)] transition-colors hover:bg-[var(--color-surface-tint)] hover:text-[var(--color-ink)] active:scale-[0.96] disabled:opacity-60"
            >
              Test glare &amp; cursive refusal
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Medication safety summary"
      className="dose-card flex min-w-0 flex-col p-5"
    >
      {/* Clean Top Bar: Segmented View Switch + Share with Pharmacist Popover */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Safety view"
          className="inline-flex rounded-[12px] bg-[var(--color-surface-tint)] p-1 text-xs font-medium"
        >
          <button
            type="button"
            role="tab"
            aria-selected={workspaceTab === 'OVERVIEW'}
            onClick={() => setWorkspaceTab('OVERVIEW')}
            className={`cursor-pointer rounded-[8px] px-3 py-1.5 transition-colors ${
              workspaceTab === 'OVERVIEW'
                ? 'bg-[var(--color-surface)] text-[var(--color-ink)] shadow-2xs'
                : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
            }`}
          >
            Overview
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={workspaceTab === 'CONFLICT_MAP'}
            onClick={() => setWorkspaceTab('CONFLICT_MAP')}
            className={`cursor-pointer rounded-[8px] px-3 py-1.5 transition-colors ${
              workspaceTab === 'CONFLICT_MAP'
                ? 'bg-[var(--color-surface)] text-[var(--color-ink)] shadow-2xs'
                : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
            }`}
          >
            Conflict map
          </button>
        </div>

        {/* Share with Pharmacist Menu */}
        <div ref={shareRef} className="relative">
          <button
            type="button"
            onClick={() => setShareMenuOpen((prev) => !prev)}
            aria-expanded={shareMenuOpen}
            aria-haspopup="menu"
            className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-[12px] border border-[var(--color-rule)] bg-[var(--color-surface)] px-3.5 text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-surface-tint)] active:scale-[0.96]"
          >
            <Share2 className="h-4 w-4 text-[var(--color-accent)]" strokeWidth={1.75} aria-hidden="true" />
            <span>Share with pharmacist</span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform duration-150 ${
                shareMenuOpen ? 'rotate-180' : ''
              }`}
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </button>

          {shareMenuOpen && (
            <div
              role="menu"
              className="dose-lift absolute right-0 z-20 mt-2 w-64 border border-[var(--color-rule)] p-2"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setShareMenuOpen(false);
                  onExportPrintableHandoff();
                }}
                className="flex min-h-[40px] w-full cursor-pointer items-center gap-2.5 rounded-[12px] px-3 text-left text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-surface-tint)]"
              >
                <Printer className="h-4 w-4 text-[var(--color-accent)]" strokeWidth={1.75} aria-hidden="true" />
                <span>Print / PDF sheet with QR</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setShareMenuOpen(false);
                  onExportFhirBundle();
                }}
                className="flex min-h-[40px] w-full cursor-pointer items-center gap-2.5 rounded-[12px] px-3 text-left text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-surface-tint)]"
              >
                <Download className="h-4 w-4 text-[var(--color-accent)]" strokeWidth={1.75} aria-hidden="true" />
                <span>Download FHIR R4 JSON</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Transient Single-Line Scanning Status (shown ONLY while scanning) */}
      {isScanning && (
        <div className="mt-3 flex items-center gap-2 rounded-[12px] bg-[var(--color-accent-soft)] px-3.5 py-2 text-xs font-medium text-[var(--color-accent-deep)]">
          <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin" strokeWidth={2} aria-hidden="true" />
          <span>{scanningLabel || 'Hiding personal details and checking ingredients locally...'}</span>
        </div>
      )}

      <div className="mt-4 space-y-6">
        {workspaceTab === 'CONFLICT_MAP' ? (
          <>
            {/* Interactive Polypharmacy Conflict Graph Hero when Conflict Map tab is active */}
            {alerts.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[var(--color-danger)]/25 bg-[var(--color-danger-soft)] px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-2 font-semibold text-[var(--color-danger)]">
                  <AlertOctagon className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>
                    {alerts.length} active conflict{alerts.length === 1 ? '' : 's'} detected across{' '}
                    {items.filter((i) => !i.held).length} medications
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setWorkspaceTab('OVERVIEW')}
                  className="cursor-pointer font-semibold text-[var(--color-danger)] underline-offset-4 hover:underline"
                >
                  View alert actions
                </button>
              </div>
            )}

            <ConflictGraph
              items={items}
              alerts={alerts}
              remoteConfig={remoteConfig}
              selectedIngredient={focusedIngredient}
              onSelectIngredientHub={setFocusedIngredient}
            />
          </>
        ) : (
          <>
            {/* 1. CRITICAL ALERT HERO — First & Most Prominent Thing */}
            {alerts.length > 0 ? (
              <div className="space-y-3">
                {alerts.map((alert) => {
                  const isCritical = alert.severity === 'CRITICAL';
                  const isWarning = alert.severity === 'WARNING';
                  const conflictingItems = items.filter((i) =>
                    alert.conflictingItemIds.includes(i.id),
                  );

                  // Find the primary non-held home bottle involved so we can offer a 1-click Hold button right inside the alert!
                  const holdCandidate = conflictingItems.find(
                    (i) => i.sourceType === 'BOTTLE' && !i.held,
                  );
                  const remainingAfterHoldMg =
                    holdCandidate && alert.cumulativeDailyMg > 0
                      ? Math.max(
                          0,
                          Math.round(
                            (alert.cumulativeDailyMg -
                              holdCandidate.genericIngredients
                                .filter((g) =>
                                  alert.activeIngredient
                                    .toLowerCase()
                                    .includes(g.name.toLowerCase()),
                                )
                                .reduce((s, g) => s + g.strengthMg * holdCandidate.dosesPerDay, 0)) *
                              100,
                          ) / 100,
                        )
                      : null;

                  const excessMg =
                    alert.ceilingMg > 0 && alert.cumulativeDailyMg > alert.ceilingMg
                      ? Math.round((alert.cumulativeDailyMg - alert.ceilingMg) * 100) / 100
                      : 0;
                  const isEscalating = escalatingAlertId === alert.id;
                  const adversarialQuotes = conflictingItems.flatMap(
                    (i) => i.adversarialEvidence ?? [],
                  );

                  return (
                    <div
                      key={alert.id}
                      className={`rounded-[16px] border p-4 sm:p-5 ${
                        isCritical
                          ? 'border-[var(--color-danger)]/25 bg-[var(--color-danger-soft)]'
                          : isWarning
                            ? 'border-[var(--color-warn)]/25 bg-[var(--color-warn-soft)]'
                            : 'border-[var(--color-rule)] bg-[var(--color-surface-tint)]'
                      }`}
                    >
                      {/* Alert Headline + Clear Tabular Metric */}
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0">
                          {isCritical ? (
                            <AlertOctagon
                              className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-danger)]"
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                          ) : (
                            <AlertTriangle
                              className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-warn)]"
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                          )}
                          <h3 className="font-display text-lg font-bold leading-snug text-[var(--color-ink)]">
                            {formatPlainAlertHeading(alert)}
                          </h3>
                        </div>

                        {alert.cumulativeDailyMg > 0 && alert.ceilingMg > 0 && (
                          <div className="shrink-0 text-right tabular-mono">
                            <div
                              className={`text-lg font-medium ${
                                isCritical ? 'text-[var(--color-danger)]' : 'text-[var(--color-warn)]'
                              }`}
                            >
                              {alert.cumulativeDailyMg.toLocaleString()} /{' '}
                              {alert.ceilingMg.toLocaleString()} mg
                            </div>
                            {excessMg > 0 && (
                              <div className="text-xs font-medium text-[var(--color-danger)]">
                                +{excessMg.toLocaleString()} mg over daily limit
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Plain-English 1-Sentence Explanation */}
                      <p className="mt-2.5 text-sm leading-relaxed text-[var(--color-ink)]">
                        {alert.description}
                      </p>

                      {adversarialQuotes.length > 0 && (
                        <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[var(--color-surface)] px-3 py-1 text-xs font-medium text-[var(--color-danger)]">
                          <ShieldAlert className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                          <span>Suspicious override text inside label was ignored.</span>
                        </p>
                      )}

                      {/* Immediate Action Row: Quick Hold + Check FDA Guidance */}
                      <div className="mt-4 flex flex-wrap items-center gap-2">
                        {holdCandidate && (
                          <button
                            type="button"
                            onClick={() => onToggleItemHeld(holdCandidate.id)}
                            className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-[12px] bg-[var(--color-ink)] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#22352F] active:scale-[0.96]"
                          >
                            <PauseCircle className="h-4 w-4 text-[#6EE7B7]" strokeWidth={1.75} aria-hidden="true" />
                            <span>
                              Hold {holdCandidate.brandName.split(' ')[0]}
                              {remainingAfterHoldMg !== null
                                ? ` (drops to ${remainingAfterHoldMg.toLocaleString()} mg)`
                                : ''}
                            </span>
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={airplaneMode || isEscalating}
                          onClick={() => void onEscalateFdaGrounding(alert)}
                          title={
                            airplaneMode
                              ? 'Turn off offline mode to fetch live FDA guidance.'
                              : 'Checks official FDA guidance using only generic ingredient names (0 B personal data).'
                          }
                          className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-[12px] border border-[var(--color-rule)] bg-[var(--color-surface)] px-3.5 text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-surface-tint)] active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {isEscalating ? (
                            <RefreshCw
                              className="h-4 w-4 animate-spin text-[var(--color-accent)]"
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                          ) : airplaneMode ? (
                            <CloudOff className="h-4 w-4 text-[var(--color-ink-muted)]" strokeWidth={1.75} aria-hidden="true" />
                          ) : (
                            <Globe className="h-4 w-4 text-[var(--color-accent)]" strokeWidth={1.75} aria-hidden="true" />
                          )}
                          <span>
                            {isEscalating ? 'Checking FDA...' : 'Check FDA guidance'}
                          </span>
                        </button>
                      </div>

                      {/* Caregiver Audio Row (5 languages + live waveform) */}
                      <div className="mt-3 border-t border-[var(--color-rule)]/70 pt-3">
                        <CaregiverAudioPlayer
                          alert={alert}
                          selectedLanguage={selectedLanguage}
                          onChangeLanguage={onChangeLanguage}
                          isPlaying={playingTtsAlertId === alert.id}
                          isLoading={ttsLoadingAlertId === alert.id}
                          playbackMode={ttsPlaybackModeByAlertId[alert.id]}
                          onPlay={onPlayCaregiverTts}
                          onStop={onStopCaregiverTts}
                        />
                      </div>

                      {/* Clean Cited FDA Guidance Paragraph (shown once fetched or cached) */}
                      {(alert.fdaGroundingSummary || alert.fdaCitationUrls.length > 0) && (
                        <div className="mt-3 border-t border-[var(--color-rule)]/70 pt-3">
                          {alert.fdaGroundingSummary && (
                            <p className="text-xs leading-relaxed text-[var(--color-ink)]">
                              <strong className="font-semibold text-[var(--color-accent-deep)]">
                                {alert.groundingSource === 'LIVE_CLOUD_SEARCH'
                                  ? 'Live FDA guidance: '
                                  : 'FDA reference: '}
                              </strong>
                              {alert.fdaGroundingSummary}
                            </p>
                          )}
                          {alert.fdaCitationUrls.length > 0 && (
                            <div className="mt-2 flex flex-wrap items-center gap-3">
                              {alert.fdaCitationUrls.map((url, idx) => (
                                <a
                                  key={`${url}-${idx}`}
                                  href={url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-accent)] underline-offset-4 hover:underline"
                                >
                                  <span>{formatHostname(url)}</span>
                                  <ExternalLink className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                                </a>
                              ))}
                              <span
                                title={`Deterministic verification rule ${alert.deterministicRuleId}`}
                                className="ml-auto tabular-mono text-[11px] text-[var(--color-ink-muted)]"
                              >
                                {alert.deterministicRuleId}
                              </span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex items-center gap-3 rounded-[16px] bg-[var(--color-accent-soft)] px-4 py-3.5">
                <CheckCircle2
                  className="h-5 w-5 shrink-0 text-[var(--color-accent)]"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <div>
                  <h3 className="font-display text-base font-bold text-[var(--color-ink)]">
                    No active conflicts
                  </h3>
                  <p className="text-xs text-[var(--color-accent-deep)]">
                    All active medications are currently within daily safe limits.
                  </p>
                </div>
              </div>
            )}

            {/* 2. 24-Hour Exposure Timeline */}
            <div className="border-t border-[var(--color-rule)] pt-5">
              <ToxicityTimelineChart
                items={items}
                remoteConfig={remoteConfig}
                onToggleItemHeld={onToggleItemHeld}
              />
            </div>
          </>
        )}

        {/* 3. Clean Hairline-Divided Medication Lists (Hospital discharge vs. Home bottles) */}
        <div className="grid grid-cols-1 gap-6 border-t border-[var(--color-rule)] pt-5 md:grid-cols-2">
          {/* Hospital Discharge Column */}
          <div className="min-w-0">
            <div className="flex items-baseline justify-between pb-2">
              <h3 className="font-display text-base font-bold text-[var(--color-ink)]">
                Hospital discharge
              </h3>
              <span className="tabular-mono text-xs text-[var(--color-ink-muted)]">
                {dischargeItems.length}
              </span>
            </div>

            {dischargeItems.length === 0 ? (
              <div className="rounded-[12px] bg-[var(--color-surface-tint)] p-4 text-center">
                <p className="text-xs text-[var(--color-ink-muted)]">
                  No discharge orders scanned yet.
                </p>
                <button
                  type="button"
                  onClick={onScanDischargeFixture}
                  className="mt-2 cursor-pointer text-xs font-semibold text-[var(--color-accent)] hover:underline"
                >
                  Scan discharge summary
                </button>
              </div>
            ) : (
              <ul className="divide-y divide-[var(--color-rule)] border-t border-[var(--color-rule)]">
                {dischargeItems.map((item) => (
                  <MedicationRow
                    key={item.id}
                    item={item}
                    conflictSeverity={severityByItemId.get(item.id)}
                    highlighted={itemMatchesFocus(item)}
                    onToggleHeld={onToggleItemHeld}
                    onRemove={onRemoveItem}
                  />
                ))}
              </ul>
            )}
          </div>

          {/* Home Bottles Column */}
          <div className="min-w-0">
            <div className="flex items-baseline justify-between pb-2">
              <h3 className="font-display text-base font-bold text-[var(--color-ink)]">
                Home bottles
              </h3>
              <span className="tabular-mono text-xs text-[var(--color-ink-muted)]">
                {bottleItems.length}
              </span>
            </div>

            {bottleItems.length === 0 ? (
              <div className="rounded-[12px] bg-[var(--color-surface-tint)] p-4 text-center">
                <p className="text-xs text-[var(--color-ink-muted)]">
                  No home pill bottles scanned yet.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-[var(--color-rule)] border-t border-[var(--color-rule)]">
                {bottleItems.map((item) => (
                  <MedicationRow
                    key={item.id}
                    item={item}
                    conflictSeverity={severityByItemId.get(item.id)}
                    highlighted={itemMatchesFocus(item)}
                    onToggleHeld={onToggleItemHeld}
                    onRemove={onRemoveItem}
                  />
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
