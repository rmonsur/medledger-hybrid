import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Cloud,
  CloudOff,
  Cpu,
  Download,
  ExternalLink,
  FileText,
  Globe,
  Info,
  Layers,
  Lock,
  Network,
  PauseCircle,
  Pill,
  PlayCircle,
  Printer,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  X,
  Zap,
} from 'lucide-react';
import { CaregiverAudioPlayer } from '@/components/CaregiverAudioPlayer';
import { ConflictGraph } from '@/components/ConflictGraph';
import { PipelineTicker, type PipelineTelemetry } from '@/components/PipelineTicker';
import { ToxicityTimelineChart } from '@/components/ToxicityTimelineChart';
import { getBrandRxCui, getIngredientRxCui } from '@/lib/fixtures';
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
  pipelineTelemetry: PipelineTelemetry;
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
    const parsed = new URL(url);
    return parsed.hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

interface MedicationCardProps {
  item: MedicationItem;
  conflictSeverity?: 'CRITICAL' | 'WARNING' | 'INFO';
  highlighted?: boolean;
  onToggleHeld: (id: string) => void;
  onRemove: (id: string) => void;
}

const MedicationLedgerCard: React.FC<MedicationCardProps> = ({
  item,
  conflictSeverity,
  highlighted = false,
  onToggleHeld,
  onRemove,
}) => {
  const brandRxCui = item.rxcui ?? getBrandRxCui(item.brandName);
  const confidencePct = Math.round(item.confidence * 100);
  const lowConfidence = item.confidence < 0.75 || Boolean(item.needsHumanReview);
  const isHeld = Boolean(item.held);
  const hasAdversarial = Boolean(item.adversarialEvidence && item.adversarialEvidence.length > 0);

  const borderAccentClass = isHeld
    ? 'border-l-4 border-l-slate-400 border-dashed border-slate-300 bg-slate-50/80 opacity-85'
    : conflictSeverity === 'CRITICAL'
      ? 'border-l-4 border-l-[#B91C1C] border-rose-200 bg-white'
      : lowConfidence || conflictSeverity === 'WARNING'
        ? 'border-l-4 border-l-[#B45309] border-amber-200 bg-white'
        : 'border-l-4 border-l-[#047857] border-[#DDE4EC] bg-white';

  return (
    <article
      className={`rounded-lg border p-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all ${borderAccentClass} ${
        highlighted ? 'ring-2 ring-blue-400/70' : ''
      }`}
    >
      {/* Top Row: Brand Name + Provenance Badges + Hold Toggle + Remove */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <h4
              className={`text-sm font-bold tracking-tight ${
                isHeld ? 'text-[#64748B] line-through' : 'text-[#0F172A]'
              }`}
            >
              {item.brandName}
            </h4>
            {brandRxCui && (
              <span className="rounded bg-slate-100 px-1.5 py-0.5 tabular-mono text-[9px] font-medium text-[#475569]">
                RxCUI {brandRxCui}
              </span>
            )}
            {item.platform === 'iOS' && (
              <span className="inline-flex items-center gap-0.5 rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 tabular-mono text-[9px] font-bold text-indigo-800">
                <Smartphone className="h-2.5 w-2.5" aria-hidden="true" />
                iPhone · Apple FM
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <span
            className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 tabular-mono text-[9px] font-bold ${
              item.inferenceSource === 'IN_CLOUD'
                ? 'border-amber-200 bg-[#FFFBEB] text-[#B45309]'
                : 'border-emerald-200 bg-[#ECFDF5] text-[#047857]'
            }`}
          >
            {item.inferenceSource === 'IN_CLOUD' ? (
              <Cloud className="h-2.5 w-2.5" aria-hidden="true" />
            ) : (
              <Cpu className="h-2.5 w-2.5" aria-hidden="true" />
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

      {/* HELD Status Banner */}
      {isHeld && (
        <div className="mt-1.5 flex items-center justify-between rounded border border-amber-300 bg-[#FFFBEB] px-2 py-1 tabular-mono text-[10px] font-bold text-[#B45309]">
          <span>HELD — EXCLUDED FROM 24H TOTAL</span>
          <button
            type="button"
            onClick={() => onToggleHeld(item.id)}
            className="cursor-pointer underline hover:text-amber-950"
          >
            Resume
          </button>
        </div>
      )}

      {/* Adversarial Prompt-Injection Evidence Forensic Badge */}
      {hasAdversarial && (
        <div className="mt-1.5 rounded border border-rose-300 bg-[#FEF2F2] px-2 py-1 text-[10px] text-rose-950">
          <span className="mr-1.5 inline-flex items-center gap-1 rounded bg-[#B91C1C] px-1 py-0.5 tabular-mono text-[8.5px] font-bold text-white">
            <ShieldAlert className="h-2.5 w-2.5" aria-hidden="true" />
            ADVERSARIAL_OVERRIDE_EVIDENCE
          </span>
          <span className="tabular-mono">
            Ignored directive: &quot;{item.adversarialEvidence?.[0]}&quot;
          </span>
        </div>
      )}

      {/* Generic Active Ingredients */}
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
            Unresolved generic — pharmacist review required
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

      {/* Computed Doses/Day, Daily Total, and Confidence Telemetry */}
      <div className="mt-2 grid grid-cols-3 gap-2 border-t border-[#EEF2F6] pt-2 tabular-mono">
        <div>
          <div className="text-[9px] font-semibold text-[#64748B] uppercase">Doses / Day</div>
          <div className="text-xs font-bold text-[#0F172A]">{item.dosesPerDay}×</div>
        </div>
        <div>
          <div className="text-[9px] font-semibold text-[#64748B] uppercase">Daily Total</div>
          <div className="text-xs font-bold text-[#0F172A]">
            {isHeld ? '0 mg (Held)' : `${item.dailyTotalMg.toLocaleString()} mg`}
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
              className={`h-full rounded-full ${lowConfidence ? 'bg-amber-500' : 'bg-[#047857]'}`}
            />
          </div>
        </div>
      </div>

      {/* Low-Confidence Human Verification Gate */}
      {lowConfidence && (
        <div className="mt-2 flex items-start gap-1.5 rounded border border-amber-300 bg-[#FFFBEB] px-2.5 py-1.5 text-[11px] text-amber-950">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B45309]" aria-hidden="true" />
          <div>
            <span className="font-bold">Human Review Gate (&lt;75%): </span>
            <span>
              {item.reviewReason ??
                'Optical quality or ambiguous dosing interval requires pharmacist confirmation.'}
            </span>
          </div>
        </div>
      )}

      {/* Footer: Scrubbed PII Proof + Interactive Hold/Active Toggle Button */}
      <div className="mt-2 flex items-center justify-between gap-2 border-t border-[#F1F5F9] pt-1.5">
        <span className="inline-flex items-center gap-1 tabular-mono text-[10px] text-[#047857]">
          <Lock className="h-2.5 w-2.5" aria-hidden="true" />
          {item.redactedPiiFields.length} PII scrubbed · 0 B sent
        </span>

        <button
          type="button"
          onClick={() => onToggleHeld(item.id)}
          className={`inline-flex cursor-pointer items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-semibold transition-colors ${
            isHeld
              ? 'border-emerald-300 bg-[#ECFDF5] text-[#047857] hover:bg-emerald-100'
              : 'border-[#CBD5E1] bg-white text-[#334155] hover:border-amber-400 hover:bg-[#FFFBEB] hover:text-[#B45309]'
          }`}
        >
          {isHeld ? (
            <>
              <PlayCircle className="h-3 w-3" aria-hidden="true" />
              Resume Active
            </>
          ) : (
            <>
              <PauseCircle className="h-3 w-3" aria-hidden="true" />
              Hold Bottle
            </>
          )}
        </button>
      </div>
    </article>
  );
};

export const SplitLedger: React.FC<SplitLedgerProps> = ({
  items,
  alerts,
  remoteConfig,
  airplaneMode,
  pipelineTelemetry,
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
  const [workspaceTab, setWorkspaceTab] = useState<'TIMELINE_LEDGER' | 'CONFLICT_GRAPH'>(
    'TIMELINE_LEDGER',
  );
  const [focusedIngredient, setFocusedIngredient] = useState<string | null>(null);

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

  const criticalCount = alerts.filter((a) => a.severity === 'CRITICAL').length;
  const warningCount = alerts.filter((a) => a.severity === 'WARNING').length;
  const heldCount = items.filter((i) => i.held).length;

  // Empty State: Sleek "30-Second Interactive Clinical Proof" Launchpad (3 instant scenarios)
  if (items.length === 0) {
    return (
      <section
        aria-label="30-Second Interactive Clinical Proof Launchpad"
        className="flex flex-col rounded-xl border border-[#DDE4EC] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DDE4EC] px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="rounded bg-[#0F766E] px-1.5 py-0.5 tabular-mono text-[10px] font-bold tracking-wider text-white">
              LAYERS 2–5
            </span>
            <h2 className="text-sm font-bold tracking-tight text-[#0F172A]">
              30-Second Interactive Clinical Proof
            </h2>
          </div>
          <span className="rounded border border-emerald-200 bg-[#ECFDF5] px-2 py-0.5 tabular-mono text-[10px] font-bold text-[#047857]">
            READY · pii_bytes: 0
          </span>
        </div>

        <div className="space-y-4 p-5">
          <div>
            <p className="text-xs leading-relaxed text-[#334155]">
              Launch any real post-discharge reconciliation scenario below to watch Layer 1 Optical
              PII redaction, Layer 2 on-device extraction, Layer 3 deterministic RxNorm math, and
              the 24-hour cumulative pharmacokinetic exposure curve execute live.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {/* Scenario 1: Flagship Lethal APAP Stack */}
            <button
              type="button"
              onClick={onRunFlagshipDemo}
              className="group flex cursor-pointer flex-col justify-between rounded-xl border-2 border-[#0F172A] bg-[#0F172A] p-4 text-left text-white shadow-sm transition-all hover:bg-[#1E293B]"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded bg-rose-600 px-1.5 py-0.5 tabular-mono text-[9px] font-bold text-white">
                    SCENARIO 1 · FLAGSHIP
                  </span>
                  <Zap className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                </div>
                <h3 className="mt-2.5 text-sm font-bold tracking-tight text-white">
                  Lethal APAP Stack (5,300 mg/d)
                </h3>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                  Choreographed 2-beat sweep: Post-Op Discharge Norco 5/325 (1,300 mg SAFE) → Home
                  Tylenol 500 mg (5,300 mg CRITICAL breach @ 18:00).
                </p>
              </div>
              <div className="mt-3 inline-flex items-center gap-1 tabular-mono text-[10px] font-bold text-emerald-400">
                <span>Run 2-Beat Demo →</span>
              </div>
            </button>

            {/* Scenario 2: Full 5-Fixture Post-Op Cabinet */}
            <button
              type="button"
              onClick={onLoadAllFixtures}
              className="group flex cursor-pointer flex-col justify-between rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-4 text-left transition-all hover:border-[#047857] hover:bg-[#F0FDF4]"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded bg-blue-100 px-1.5 py-0.5 tabular-mono text-[9px] font-bold text-[#1D4ED8]">
                    SCENARIO 2 · FULL CABINET
                  </span>
                  <Layers className="h-4 w-4 text-[#1D4ED8]" aria-hidden="true" />
                </div>
                <h3 className="mt-2.5 text-sm font-bold tracking-tight text-[#0F172A]">
                  All 5 Fixtures (4 Conflicts)
                </h3>
                <p className="mt-1 text-[11px] leading-relaxed text-[#475569]">
                  Reconciles 4 discharge orders + 4 home bottles simultaneously: APAP breach, NSAID
                  breach, Warfarin + Aspirin bleed risk, and duplicate Lipitor/Atorvastatin.
                </p>
              </div>
              <div className="mt-3 inline-flex items-center gap-1 tabular-mono text-[10px] font-bold text-[#047857]">
                <span>Load Polypharmacy Graph →</span>
              </div>
            </button>

            {/* Scenario 3: Candid Edge-Case Refusal */}
            <button
              type="button"
              onClick={onRunCandidEdgeCases}
              className="group flex cursor-pointer flex-col justify-between rounded-xl border border-amber-300 bg-[#FFFBEB] p-4 text-left transition-all hover:border-amber-500 hover:bg-amber-50"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded bg-amber-200 px-1.5 py-0.5 tabular-mono text-[9px] font-bold text-amber-950">
                    SCENARIO 3 · CANDOR
                  </span>
                  <AlertTriangle className="h-4 w-4 text-[#B45309]" aria-hidden="true" />
                </div>
                <h3 className="mt-2.5 text-sm font-bold tracking-tight text-[#0F172A]">
                  Edge-Case Refusal (CASE-49 + 50)
                </h3>
                <p className="mt-1 text-[11px] leading-relaxed text-amber-950/80">
                  Demonstrates honest &lt;0.75 confidence gating on curved specular glare (58%) &amp;
                  cursive sigs (48%), plus 3-angle Vision glare recovery.
                </p>
              </div>
              <div className="mt-3 inline-flex items-center gap-1 tabular-mono text-[10px] font-bold text-[#B45309]">
                <span>Test Safety Refusal →</span>
              </div>
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Split-Pane Reconciliation Workspace"
      className="flex flex-col rounded-xl border border-[#DDE4EC] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
    >
      {/* Header + 2-Tab Workspace Switch + Pharmacist Handoff Export Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DDE4EC] px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Reconciliation visualization view"
            className="inline-flex rounded-md border border-[#DDE4EC] bg-[#F7F9FB] p-0.5 text-[11px] font-semibold"
          >
            <button
              type="button"
              role="tab"
              aria-selected={workspaceTab === 'TIMELINE_LEDGER'}
              onClick={() => setWorkspaceTab('TIMELINE_LEDGER')}
              className={`inline-flex cursor-pointer items-center gap-1 rounded px-2.5 py-1 transition-colors ${
                workspaceTab === 'TIMELINE_LEDGER'
                  ? 'bg-[#0F172A] text-white shadow-2xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <Activity className="h-3 w-3" aria-hidden="true" />
              <span>24h Timeline + Split Ledger</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={workspaceTab === 'CONFLICT_GRAPH'}
              onClick={() => setWorkspaceTab('CONFLICT_GRAPH')}
              className={`inline-flex cursor-pointer items-center gap-1 rounded px-2.5 py-1 transition-colors ${
                workspaceTab === 'CONFLICT_GRAPH'
                  ? 'bg-[#0F766E] text-white shadow-2xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <Network className="h-3 w-3" aria-hidden="true" />
              <span>Polypharmacy Conflict Graph</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 tabular-mono text-[10px]">
            {criticalCount > 0 ? (
              <span className="inline-flex items-center gap-1 rounded border border-rose-300 bg-[#FEF2F2] px-1.5 py-0.5 font-bold text-[#B91C1C]">
                <AlertOctagon className="h-3 w-3" aria-hidden="true" />
                {criticalCount} CRIT
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-[#ECFDF5] px-1.5 py-0.5 font-bold text-[#047857]">
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                0 CRIT
              </span>
            )}
            {warningCount > 0 && (
              <span className="rounded border border-amber-300 bg-[#FFFBEB] px-1.5 py-0.5 font-bold text-[#B45309]">
                {warningCount} WARN
              </span>
            )}
            {heldCount > 0 && (
              <span className="rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 font-semibold text-[#475569]">
                {heldCount} HELD
              </span>
            )}
          </div>
        </div>

        {/* 1-Click Zero-PII Pharmacist Handoff Export Bar */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onExportPrintableHandoff}
            title="Open print-ready Zero-PII Pharmacist Handoff Sheet (Save as PDF) with scannable ISO-18004 QR SVG"
            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#CBD5E1] bg-white px-2 py-1 text-[10px] font-semibold text-[#0F172A] transition-colors hover:border-[#047857] hover:bg-[#ECFDF5] hover:text-[#047857]"
          >
            <Printer className="h-3 w-3" aria-hidden="true" />
            <span>Handoff PDF + QR</span>
          </button>
          <button
            type="button"
            onClick={onExportFhirBundle}
            title="Download Zero-PII HL7 FHIR R4 Bundle JSON (MedicationStatement + DetectedIssue + SHA-256 Chain Root)"
            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#CBD5E1] bg-white px-2 py-1 text-[10px] font-semibold text-[#0F172A] transition-colors hover:border-blue-400 hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
          >
            <Download className="h-3 w-3" aria-hidden="true" />
            <span>FHIR R4 JSON</span>
          </button>
        </div>
      </div>

      <div className="space-y-3.5 p-3.5">
        {/* Staged 4-Layer Live Pipeline Telemetry Ticker */}
        <PipelineTicker telemetry={pipelineTelemetry} />

        {/* Tab View A: Interactive 24-Hour Pharmacokinetic Timeline Chart */}
        {workspaceTab === 'TIMELINE_LEDGER' && (
          <ToxicityTimelineChart
            items={items}
            remoteConfig={remoteConfig}
            onToggleItemHeld={onToggleItemHeld}
          />
        )}

        {/* Tab View B: Interactive Bipartite Polypharmacy Conflict Graph */}
        {workspaceTab === 'CONFLICT_GRAPH' && (
          <ConflictGraph
            items={items}
            alerts={alerts}
            remoteConfig={remoteConfig}
            selectedIngredient={focusedIngredient}
            onSelectIngredientHub={setFocusedIngredient}
          />
        )}

        {/* Priority Deterministic Reconciliation Alerts Stack */}
        {alerts.length > 0 && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-[10px] font-bold tracking-wider text-[#475569] uppercase">
                Active Deterministic Discrepancy &amp; Toxicity Alerts ({alerts.length})
              </h3>
              <span className="tabular-mono text-[10px] text-[#64748B]">
                Non-LLM RxNorm Commit Gate
              </span>
            </div>

            {alerts.map((alert) => {
              const isCritical = alert.severity === 'CRITICAL';
              const isWarning = alert.severity === 'WARNING';
              const conflictingItems = items.filter((i) =>
                alert.conflictingItemIds.includes(i.id),
              );
              // Collect ALL unique generic compounds across conflicting items (e.g. ["acetaminophen", "hydrocodone"])
              const escalationGenerics = Array.from(
                new Set([
                  ...conflictingItems.flatMap((i) =>
                    i.genericIngredients.map((g) => g.name.toLowerCase()),
                  ),
                  ...alert.activeIngredient
                    .split(/\s*\+\s*|\s*,\s*/)
                    .map((s) => s.trim().toLowerCase())
                    .filter(Boolean),
                ]),
              );

              const adversarialQuotes = conflictingItems.flatMap(
                (i) => i.adversarialEvidence ?? [],
              );
              const isEscalating = escalatingAlertId === alert.id;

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
                  {/* Alert Top Strip */}
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 ${
                      isCritical
                        ? 'border-rose-200 bg-[#FEF2F2]'
                        : isWarning
                          ? 'border-amber-200 bg-[#FFFBEB]'
                          : 'border-blue-100 bg-blue-50/70'
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 tabular-mono text-[10px] font-bold uppercase ${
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
                      {adversarialQuotes.length > 0 && (
                        <span className="inline-flex items-center gap-1 rounded bg-[#0F172A] px-1.5 py-0.5 tabular-mono text-[9px] font-bold text-amber-300">
                          <ShieldAlert className="h-2.5 w-2.5" aria-hidden="true" />
                          ADVERSARIAL_OVERRIDE_EVIDENCE
                        </span>
                      )}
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

                  {/* Alert Clinical Description + FDA Grounding + Caregiver Audio */}
                  <div className="space-y-2.5 p-3">
                    <p className="text-xs leading-relaxed text-[#334155]">{alert.description}</p>

                    {/* FDA / DailyMed Grounding Box */}
                    {(alert.fdaGroundingSummary || alert.fdaCitationUrls.length > 0) && (
                      <div className="rounded-lg border border-blue-200/80 bg-[#F8FBFF] p-2.5">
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
                          <p className="mt-1 text-xs leading-relaxed text-[#1E293B]">
                            {alert.fdaGroundingSummary}
                          </p>
                        )}

                        {alert.fdaCitationUrls.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {alert.fdaCitationUrls.map((url, idx) => (
                              <a
                                key={`${url}-${idx}`}
                                href={url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded border border-blue-200 bg-white px-2 py-0.5 tabular-mono text-[10px] font-semibold text-[#1D4ED8] hover:border-blue-400 hover:bg-blue-50"
                              >
                                <span>{formatHostname(url)}</span>
                                <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Cloud FDA Escalation Trigger */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        disabled={airplaneMode || isEscalating}
                        onClick={() => void onEscalateFdaGrounding(alert)}
                        title={
                          airplaneMode
                            ? 'Disabled in Airplane Mode — Local RxNorm engine & offline FDA cache remain active.'
                            : `Escalate ONLY anonymized generics ${JSON.stringify(escalationGenerics)} to ONLY_IN_CLOUD Gemini Google Search Grounding (0 B PII).`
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
                        <span className="hidden rounded bg-white/90 px-1.5 py-[1px] tabular-mono text-[9px] font-bold text-[#047857] sm:inline">
                          {escalationGenerics.slice(0, 2).join(' + ')} · 0 B PII
                        </span>
                      </button>
                    </div>

                    {/* 5-Language Caregiver Audio Player + Waveform + Synchronized Captions */}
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
                </div>
              );
            })}
          </div>
        )}

        {/* Side-by-Side Split-Pane Medication Cards: Discharge Sheet vs. Home Pill Bottles */}
        <div className="grid grid-cols-1 gap-3.5 xl:grid-cols-2">
          {/* Left Pane: Hospital Discharge Sheet */}
          <div className="flex flex-col rounded-lg border border-[#DDE4EC] bg-[#F8FAFC]">
            <div className="flex items-center justify-between rounded-t-lg border-b border-[#DDE4EC] bg-white px-3 py-2">
              <div className="flex items-center gap-2">
                <div className="flex h-6 w-6 items-center justify-center rounded border border-blue-200 bg-blue-50 text-[#1D4ED8]">
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-[#0F172A]">Hospital Discharge Sheet</h3>
                  <p className="text-[10px] text-[#64748B]">Post-op discharge orders</p>
                </div>
              </div>
              <span className="rounded border border-blue-200 bg-blue-50 px-2 py-0.5 tabular-mono text-[11px] font-bold text-[#1D4ED8]">
                {dischargeItems.length}
              </span>
            </div>

            <div className="flex-1 space-y-2.5 p-2.5">
              {dischargeItems.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#CBD5E1] bg-white/80 p-4 text-center">
                  <p className="text-xs font-medium text-[#475569]">
                    No Hospital Discharge orders scanned yet.
                  </p>
                  <button
                    type="button"
                    onClick={onScanDischargeFixture}
                    className="mt-2 inline-flex cursor-pointer items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-[#1D4ED8] hover:bg-blue-100"
                  >
                    <FileText className="h-3 w-3" aria-hidden="true" />
                    Scan Discharge Summary
                  </button>
                </div>
              ) : (
                dischargeItems.map((item) => (
                  <MedicationLedgerCard
                    key={item.id}
                    item={item}
                    conflictSeverity={severityByItemId.get(item.id)}
                    highlighted={itemMatchesFocus(item)}
                    onToggleHeld={onToggleItemHeld}
                    onRemove={onRemoveItem}
                  />
                ))
              )}
            </div>
          </div>

          {/* Right Pane: Home Pill Bottles */}
          <div className="flex flex-col rounded-lg border border-[#DDE4EC] bg-[#F8FAFC]">
            <div className="flex items-center justify-between rounded-t-lg border-b border-[#DDE4EC] bg-white px-3 py-2">
              <div className="flex items-center gap-2">
                <div className="flex h-6 w-6 items-center justify-center rounded border border-slate-200 bg-slate-100 text-[#334155]">
                  <Pill className="h-3.5 w-3.5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-[#0F172A]">Home Pill Bottles</h3>
                  <p className="text-[10px] text-[#64748B]">Cabinet Rx &amp; OTC captures</p>
                </div>
              </div>
              <span className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 tabular-mono text-[11px] font-bold text-[#334155]">
                {bottleItems.length}
              </span>
            </div>

            <div className="flex-1 space-y-2.5 p-2.5">
              {bottleItems.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#CBD5E1] bg-white/80 p-4 text-center">
                  <p className="text-xs font-medium text-[#475569]">
                    No Home Pill Bottles scanned yet.
                  </p>
                  <p className="mt-1 text-[11px] text-[#64748B]">
                    Scan Tylenol 500 mg, Advil 200 mg, or Aspirin &amp; Lipitor from the left panel
                    or simulate a bedside iPhone scan via Sync.
                  </p>
                </div>
              ) : (
                bottleItems.map((item) => (
                  <MedicationLedgerCard
                    key={item.id}
                    item={item}
                    conflictSeverity={severityByItemId.get(item.id)}
                    highlighted={itemMatchesFocus(item)}
                    onToggleHeld={onToggleItemHeld}
                    onRemove={onRemoveItem}
                  />
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
