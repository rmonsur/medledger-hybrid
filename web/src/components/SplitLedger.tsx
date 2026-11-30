import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  CloudOff,
  Copy,
  Download,
  ExternalLink,
  Globe,
  PauseCircle,
  PlayCircle,
  Printer,
  Share2,
  ShieldAlert,
  Smartphone,
  X,
  Zap,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  NumberTicker,
  SegmentedControl,
  ThinkingLoader,
} from '@/components/affectui';
import { CaregiverAudioPlayer } from '@/components/CaregiverAudioPlayer';
import { ConflictGraph } from '@/components/ConflictGraph';
import type { UseCaseId } from '@/components/OnboardingHub';
import { ToxicityTimelineChart } from '@/components/ToxicityTimelineChart';
import type {
  CaregiverLanguage,
  MedicationItem,
  ReconciliationAlert,
  RemoteConfigState,
} from '@/types/medledger';

export interface SplitLedgerProps {
  activeUseCase?: UseCaseId | null;
  defaultTab?: 'OVERVIEW' | 'CONFLICT_MAP';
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
  onOpenTravelLookup?: () => void;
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

function buildConciseAlertTakeaway(alert: ReconciliationAlert, excessMg: number): string {
  if (alert.cumulativeDailyMg > 0 && alert.ceilingMg > 0 && excessMg > 0) {
    const name =
      alert.activeIngredient.charAt(0).toUpperCase() + alert.activeIngredient.slice(1);
    return `Combined ${name} reaches ${alert.cumulativeDailyMg.toLocaleString()} mg/day (+${excessMg.toLocaleString()} mg over the ${alert.ceilingMg.toLocaleString()} mg daily ceiling). Pause the overlapping bottle and confirm with your pharmacist.`;
  }
  if (alert.description.length > 180) {
    const trimmed = alert.description.slice(0, 170);
    const lastSpace = trimmed.lastIndexOf(' ');
    return `${lastSpace > 0 ? trimmed.slice(0, lastSpace) : trimmed}…`;
  }
  return alert.description;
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

function formatEquivalenceLine(item: MedicationItem, showForUs: boolean): string | null {
  const region = item.originRegion;
  const eq = item.internationalEquivalents;
  const isForeign =
    region === 'BD' ||
    region === 'SG' ||
    region === 'IN' ||
    region === 'UK' ||
    region === 'CN' ||
    region === 'EU';

  if (!isForeign && !(showForUs && (eq || region))) {
    return null;
  }

  const inn = item.whoInnName
    ? item.whoInnName.charAt(0).toUpperCase() + item.whoInnName.slice(1)
    : item.genericIngredients[0]?.name
      ? item.genericIngredients[0].name.charAt(0).toUpperCase() +
        item.genericIngredients[0].name.slice(1)
      : '';

  const peerEntries: Array<[string, string | undefined]> = [
    ['US', eq?.US],
    ['IN', eq?.IN],
    ['UK', eq?.UK],
    ['EU', eq?.EU],
    ['CN', eq?.CN],
    ['BD', eq?.BD],
    ['SG', eq?.SG],
  ];
  const peers: string[] = [];
  for (const [code, label] of peerEntries) {
    if (label && code !== region) {
      peers.push(`${code} ${label}`);
      if (peers.length >= 3) break;
    }
  }

  const prefix = [region, inn].filter(Boolean).join(' · ');
  if (peers.length > 0 && prefix) {
    return `${prefix} ≡ ${peers.join(' · ')}`;
  }
  return prefix || peers.join(' · ') || null;
}

interface MedicationRowProps {
  item: MedicationItem;
  showUsEquivalence: boolean;
  conflictSeverity?: 'CRITICAL' | 'WARNING' | 'INFO';
  highlighted?: boolean;
  onToggleHeld: (id: string) => void;
  onRemove: (id: string) => void;
}

const MedicationRow: React.FC<MedicationRowProps> = ({
  item,
  showUsEquivalence,
  conflictSeverity,
  highlighted = false,
  onToggleHeld,
  onRemove,
}) => {
  const isHeld = Boolean(item.held);
  const lowConfidence = item.confidence < 0.75 || Boolean(item.needsHumanReview);
  const hasAdversarial = Boolean(item.adversarialEvidence && item.adversarialEvidence.length > 0);
  const equivalenceLine = formatEquivalenceLine(item, showUsEquivalence);
  const [copiedSafe, setCopiedSafe] = useState(false);

  const handleCopySafeIngredients = async () => {
    const safeSummary = `${item.brandName} — ${formatIngredientsLine(item)} (${item.sigRaw}) · Shared with 0 B personal data`;
    try {
      await navigator.clipboard.writeText(safeSummary);
      setCopiedSafe(true);
      window.setTimeout(() => setCopiedSafe(false), 1800);
    } catch {
      // Ignore clipboard permission restrictions
    }
  };

  return (
    <li
      className={`rounded-[14px] px-3.5 py-4 transition-colors ${
        highlighted
          ? 'bg-[var(--color-accent-soft)]/60'
          : isHeld
            ? 'opacity-65'
            : ''
      }`}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h4
              className={`text-[16px] font-semibold text-[var(--color-ink)] ${
                isHeld ? 'line-through text-[var(--color-ink-muted)]' : ''
              }`}
            >
              {item.brandName}
            </h4>

            {isHeld && (
              <Badge
                tone="neutral"
                size="sm"
                icon={<PauseCircle className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />}
              >
                On hold
              </Badge>
            )}

            {!isHeld && conflictSeverity === 'CRITICAL' && (
              <Badge
                tone="danger"
                size="sm"
                icon={<AlertOctagon className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />}
              >
                Overlap
              </Badge>
            )}

            {lowConfidence && (
              <Badge
                tone="warning"
                size="sm"
                icon={<AlertTriangle className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />}
              >
                Needs review
              </Badge>
            )}

            {hasAdversarial && (
              <Badge
                tone="danger"
                size="sm"
                icon={<ShieldAlert className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />}
              >
                Override ignored
              </Badge>
            )}

            {item.platform === 'iOS' && (
              <Badge
                tone="success"
                size="sm"
                icon={<Smartphone className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />}
              >
                iPhone
              </Badge>
            )}
          </div>

          {/* Single Calm Cross-Border Equivalence Line */}
          {equivalenceLine && (
            <div className="mt-1">
              <Badge tone="success" size="sm" className="max-w-full">
                {equivalenceLine}
              </Badge>
            </div>
          )}

          {/* Active Ingredient & Daily Total (DM Mono) */}
          <p className="mt-1.5 tabular-mono text-[13.5px] text-[var(--color-ink)]">
            {isHeld ? 'Excluded from today’s total' : formatIngredientsLine(item)}
          </p>

          {/* Plain Schedule */}
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-ink-muted)]">
            {item.sigRaw}
          </p>

          {lowConfidence && item.reviewReason && (
            <p className="mt-2 rounded-[10px] bg-[var(--color-warn-soft)] px-3 py-2 text-sm text-[var(--color-warn)]">
              {item.reviewReason}
            </p>
          )}
        </div>

        {/* Clean AffectUI Hold/Resume + Zero-PII Copy + Subtle Remove */}
        <div className="flex shrink-0 items-center gap-1">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onToggleHeld(item.id)}
            icon={
              isHeld ? (
                <PlayCircle className="h-3.5 w-3.5 text-[var(--color-accent)]" strokeWidth={1.75} />
              ) : (
                <PauseCircle className="h-3.5 w-3.5" strokeWidth={1.75} />
              )
            }
            className={
              isHeld
                ? '!bg-[var(--color-accent-soft)] !text-[var(--color-accent-deep)]'
                : undefined
            }
          >
            {isHeld ? 'Resume' : 'Hold'}
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => void handleCopySafeIngredients()}
            aria-label={`Copy active ingredients for ${item.brandName} without personal data`}
            title={
              copiedSafe
                ? 'Copied active ingredients (0 B personal data)'
                : 'Copy active ingredients (0 B personal data)'
            }
            icon={
              copiedSafe ? (
                <Check className="h-3.5 w-3.5 text-[var(--color-accent)]" strokeWidth={2} />
              ) : (
                <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
              )
            }
          />

          <Button
            variant="ghost"
            size="sm"
            onClick={() => onRemove(item.id)}
            aria-label={`Remove ${item.brandName}`}
            icon={<X className="h-4 w-4" strokeWidth={1.75} />}
          />
        </div>
      </div>
    </li>
  );
};

export const SplitLedger: React.FC<SplitLedgerProps> = ({
  activeUseCase = 'DISCHARGE',
  defaultTab = 'OVERVIEW',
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
  onOpenTravelLookup,
}) => {
  const [workspaceTab, setWorkspaceTab] = useState<'OVERVIEW' | 'CONFLICT_MAP'>(defaultTab);
  const [focusedIngredient, setFocusedIngredient] = useState<string | null>(null);
  const [shareMenuOpen, setShareMenuOpen] = useState(false);
  const shareRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setWorkspaceTab(defaultTab);
  }, [defaultTab]);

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

  const showUsEquivalence = activeUseCase === 'TRAVEL' || activeUseCase === 'DISASTER';

  const unverifiedItems = useMemo(
    () =>
      items.filter(
        (item) =>
          !item.held &&
          (Boolean(item.needsHumanReview) ||
            item.genericIngredients.length === 0 ||
            item.confidence < remoteConfig.minExtractionConfidence),
      ),
    [items, remoteConfig.minExtractionConfidence],
  );

  // Warm, Unhurried Empty State
  if (items.length === 0) {
    return (
      <Card
        as="section"
        aria-label="Medication safety check"
        className="justify-center p-8 sm:p-10"
      >
        {isScanning && (
          <div className="mb-2">
            <ThinkingLoader
              size="sm"
              variant="pill"
              phases={[
                scanningLabel || 'Hiding personal details and checking ingredients locally',
                'Verifying daily safe limits',
              ]}
            />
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
            <Button
              variant="primary"
              size="lg"
              onClick={onRunFlagshipDemo}
              disabled={isScanning}
              icon={<Zap className="h-4 w-4" strokeWidth={2} />}
            >
              Run the Norco + Tylenol demo
            </Button>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <Button
              variant="secondary"
              size="md"
              onClick={onLoadAllFixtures}
              disabled={isScanning}
            >
              Load full 5-bottle cabinet
            </Button>

            <Button
              variant="ghost"
              size="md"
              onClick={onRunCandidEdgeCases}
              disabled={isScanning}
            >
              Test glare &amp; cursive refusal
            </Button>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <Card as="section" aria-label="Medication safety summary" className="p-6 sm:p-7">
      {/* Clean Top Bar: AffectUI Segmented Control + Share with Pharmacist Popover */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl<'OVERVIEW' | 'CONFLICT_MAP'>
          variant="tray"
          size="sm"
          kind="tabs"
          aria-label="Safety view"
          value={workspaceTab}
          onChange={setWorkspaceTab}
          options={[
            { value: 'OVERVIEW', label: 'Overview' },
            { value: 'CONFLICT_MAP', label: 'Conflict map' },
          ]}
        />

        {/* Share with Pharmacist Menu */}
        <div ref={shareRef} className="relative">
          <Button
            variant="secondary"
            size="md"
            onClick={() => setShareMenuOpen((prev) => !prev)}
            aria-expanded={shareMenuOpen}
            aria-haspopup="menu"
            icon={<Share2 className="h-4 w-4 text-[var(--color-accent)]" strokeWidth={1.75} />}
            iconRight={
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-150 ${
                  shareMenuOpen ? 'rotate-180' : ''
                }`}
                strokeWidth={1.75}
              />
            }
          >
            Share with pharmacist
          </Button>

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

      {/* Transient Scanning Status (shown ONLY while scanning) */}
      {isScanning && (
        <div>
          <ThinkingLoader
            size="sm"
            variant="pill"
            phases={[
              scanningLabel || 'Hiding personal details and checking ingredients locally',
            ]}
          />
        </div>
      )}

      <div className="space-y-6">
        {workspaceTab === 'CONFLICT_MAP' ? (
          <>
            {alerts.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[var(--color-danger)]/25 bg-[var(--color-danger-soft)] px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-2 font-semibold text-[var(--color-danger)]">
                  <AlertOctagon className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>
                    {alerts.length} active conflict{alerts.length === 1 ? '' : 's'} detected across{' '}
                    {items.filter((i) => !i.held).length} medications
                  </span>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setWorkspaceTab('OVERVIEW')}
                  className="font-semibold text-[var(--color-danger)]"
                >
                  View alert actions
                </Button>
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
            {/* 1. CRITICAL ALERT HERO */}
            {alerts.length > 0 ? (
              <div className="space-y-3">
                {alerts.map((alert) => {
                  const isCritical = alert.severity === 'CRITICAL';
                  const isWarning = alert.severity === 'WARNING';
                  const conflictingItems = items.filter((i) =>
                    alert.conflictingItemIds.includes(i.id),
                  );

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
                      className={`rounded-[18px] border p-6 sm:p-7 ${
                        isCritical
                          ? 'border-[var(--color-danger)]/30 bg-[var(--color-danger-soft)]'
                          : isWarning
                            ? 'border-[var(--color-warn)]/30 bg-[var(--color-warn-soft)]'
                            : 'border-[var(--color-rule)] bg-[var(--color-surface-tint)]'
                      }`}
                    >
                      {/* Critical Action Headline + Prominent Metric Callout */}
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="flex min-w-0 items-start gap-3">
                          {isCritical ? (
                            <AlertOctagon
                              className="mt-1 h-6 w-6 shrink-0 text-[var(--color-danger)]"
                              strokeWidth={2}
                              aria-hidden="true"
                            />
                          ) : (
                            <AlertTriangle
                              className="mt-1 h-6 w-6 shrink-0 text-[var(--color-warn)]"
                              strokeWidth={2}
                              aria-hidden="true"
                            />
                          )}
                          <h3 className="font-display text-[21px] font-bold leading-snug text-[var(--color-ink)]">
                            {formatPlainAlertHeading(alert)}
                          </h3>
                        </div>

                        {alert.cumulativeDailyMg > 0 && alert.ceilingMg > 0 && (
                          <div className="shrink-0 text-right tabular-mono">
                            <div
                              className={`text-[22px] font-bold ${
                                isCritical ? 'text-[var(--color-danger)]' : 'text-[var(--color-warn)]'
                              }`}
                            >
                              <NumberTicker
                                value={alert.cumulativeDailyMg}
                                locale="en-US"
                                duration={550}
                              />{' '}
                              / {alert.ceilingMg.toLocaleString()} mg
                            </div>
                            {excessMg > 0 && (
                              <div className="mt-0.5 text-sm font-semibold text-[var(--color-danger)]">
                                +{excessMg.toLocaleString()} mg over daily limit
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Concise Action-First Takeaway (Full Math Tucked in Details) */}
                      <p className="mt-4 text-[16px] leading-[1.65] text-[var(--color-ink)]">
                        {buildConciseAlertTakeaway(alert, excessMg)}
                      </p>

                      {alert.description.length > 160 && (
                        <details className="mt-3 text-sm text-[var(--color-ink-muted)]">
                          <summary className="cursor-pointer font-semibold hover:text-[var(--color-ink)]">
                            View full ingredient breakdown
                          </summary>
                          <p className="mt-2 rounded-[12px] bg-[var(--color-surface)]/80 px-4 py-3 text-sm leading-relaxed text-[var(--color-ink-muted)]">
                            {alert.description}
                          </p>
                        </details>
                      )}

                      {adversarialQuotes.length > 0 && (
                        <div className="mt-2">
                          <Badge
                            tone="danger"
                            size="md"
                            icon={<ShieldAlert className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />}
                          >
                            Suspicious override text inside label was ignored.
                          </Badge>
                        </div>
                      )}

                      {/* Immediate Action Row: AffectUI Quick Hold + Check FDA Guidance */}
                      <div className="mt-4 flex flex-wrap items-center gap-2">
                        {holdCandidate && (
                          <Button
                            variant="primary"
                            size="md"
                            onClick={() => onToggleItemHeld(holdCandidate.id)}
                            icon={<PauseCircle className="h-4 w-4 text-[#6EE7B7]" strokeWidth={1.75} />}
                            className="!bg-[var(--color-ink)] !text-white hover:!bg-[#22352F]"
                          >
                            Hold {holdCandidate.brandName.split(' ')[0]}
                            {remainingAfterHoldMg !== null
                              ? ` (drops to ${remainingAfterHoldMg.toLocaleString()} mg)`
                              : ''}
                          </Button>
                        )}

                        <Button
                          variant="secondary"
                          size="md"
                          loading={isEscalating}
                          disabled={airplaneMode || isEscalating}
                          onClick={() => void onEscalateFdaGrounding(alert)}
                          title={
                            airplaneMode
                              ? 'Turn off offline mode to fetch live FDA guidance.'
                              : 'Checks official FDA guidance using only generic ingredient names (0 B personal data).'
                          }
                          icon={
                            airplaneMode ? (
                              <CloudOff className="h-4 w-4 text-[var(--color-ink-muted)]" strokeWidth={1.75} />
                            ) : (
                              <Globe className="h-4 w-4 text-[var(--color-accent)]" strokeWidth={1.75} />
                            )
                          }
                        >
                          {isEscalating ? 'Checking FDA...' : 'Check FDA guidance'}
                        </Button>
                      </div>

                      {/* Caregiver Audio Row */}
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

                      {/* Cited FDA Guidance */}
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
            ) : unverifiedItems.length > 0 ? (
              <div className="rounded-[16px] border border-[var(--color-warn)]/30 bg-[var(--color-warn-soft)] px-4 py-4">
                <div className="flex items-start gap-3">
                  <AlertTriangle
                    className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-warn)]"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-base font-bold text-[var(--color-ink)]">
                        Could not verify every label safely — review required
                      </h3>
                      <Badge tone="warning" size="sm">
                        {unverifiedItems.length}{' '}
                        {unverifiedItems.length === 1 ? 'label' : 'labels'} gated
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--color-warn)]">
                      {unverifiedItems.length}{' '}
                      {unverifiedItems.length === 1 ? 'label has' : 'labels have'} low optical
                      legibility, ambiguous dosing, or unrecognized active ingredients (
                      <span className="font-semibold">
                        {unverifiedItems.map((i) => i.brandName).join(', ')}
                      </span>
                      ). MedLedger never shows a green all-clear when any bottle is unverified—please
                      confirm with a licensed pharmacist or look up foreign brands in Travel check.
                    </p>
                    {onOpenTravelLookup && activeUseCase !== 'TRAVEL' && (
                      <div className="mt-2.5">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={onOpenTravelLookup}
                          icon={<Globe className="h-3.5 w-3.5 text-[var(--color-accent)]" strokeWidth={1.75} />}
                        >
                          Open Travel Brand Lookup
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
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

        {/* 3. Hairline-Divided Medication Lists */}
        <div className="grid grid-cols-1 gap-6 border-t border-[var(--color-rule)] pt-5 md:grid-cols-2">
          {/* Hospital Discharge Column */}
          <div className="min-w-0">
            <div className="flex items-center justify-between pb-2">
              <h3 className="font-display text-base font-bold text-[var(--color-ink)]">
                Hospital discharge
              </h3>
              <Badge tone="neutral" size="sm" count={dischargeItems.length} />
            </div>

            {dischargeItems.length === 0 ? (
              <div className="rounded-[12px] bg-[var(--color-paper)] p-4 text-center">
                <p className="text-xs text-[var(--color-ink-muted)]">
                  No discharge orders scanned yet.
                </p>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onScanDischargeFixture}
                  className="mt-2 font-semibold text-[var(--color-accent)]"
                >
                  Scan discharge summary
                </Button>
              </div>
            ) : (
              <ul className="divide-y divide-[var(--color-rule)] border-t border-[var(--color-rule)]">
                {dischargeItems.map((item) => (
                  <MedicationRow
                    key={item.id}
                    item={item}
                    showUsEquivalence={showUsEquivalence}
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
            <div className="flex items-center justify-between pb-2">
              <h3 className="font-display text-base font-bold text-[var(--color-ink)]">
                {activeUseCase === 'DISASTER'
                  ? 'Donated relief packs'
                  : activeUseCase === 'TRAVEL'
                    ? 'Travel & home packs'
                    : 'Home bottles'}
              </h3>
              <Badge tone="neutral" size="sm" count={bottleItems.length} />
            </div>

            {bottleItems.length === 0 ? (
              <div className="rounded-[12px] bg-[var(--color-paper)] p-4 text-center">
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
                    showUsEquivalence={showUsEquivalence}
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
    </Card>
  );
};
