import React from 'react';
import {
  BarChart3,
  Cloud,
  CloudOff,
  Cpu,
  Database,
  Lock,
  Plane,
  RefreshCw,
  ShieldCheck,
  Wifi,
  Zap,
} from 'lucide-react';
import type {
  DeviceCapabilityStatus,
  LedgerSyncState,
  RemoteConfigState,
} from '@/types/medledger';

export interface TopTelemetryBarProps {
  airplaneMode: boolean;
  onToggleAirplaneMode: () => void;
  judgeCloudFallback: boolean;
  onToggleJudgeCloudFallback: () => void;
  deviceCapability: DeviceCapabilityStatus | null;
  syncState: LedgerSyncState;
  remoteConfig: RemoteConfigState;
  isRunningFlagship: boolean;
  onRunFlagshipDemo: () => void;
  onOpenBenchmark: () => void;
  auditDrawerOpen: boolean;
  onToggleAuditDrawer: () => void;
  auditLogCount: number;
  totalPiiBytesSent: number;
  totalWireBytesSent: number;
}

function getNanoBadgeProps(capability: DeviceCapabilityStatus | null): {
  label: string;
  dotClass: string;
  pillClass: string;
  tooltip: string;
} {
  if (!capability) {
    return {
      label: 'Probing Nano...',
      dotClass: 'bg-slate-400',
      pillClass: 'border-[#DDE4EC] bg-slate-50 text-slate-600',
      tooltip: 'Checking Chrome window.LanguageModel (Gemini Nano) local availability.',
    };
  }

  if (capability.availability === 'available') {
    return {
      label: 'Gemini Nano: Ready',
      dotClass: 'bg-emerald-600',
      pillClass: 'border-emerald-200 bg-emerald-50 text-emerald-800',
      tooltip: capability.reason,
    };
  }

  if (capability.availability === 'downloadable' || capability.availability === 'downloading') {
    return {
      label:
        capability.availability === 'downloading'
          ? 'Gemini Nano: Downloading'
          : 'Gemini Nano: Downloadable',
      dotClass: 'bg-amber-500',
      pillClass: 'border-amber-200 bg-amber-50 text-amber-800',
      tooltip: capability.reason,
    };
  }

  return {
    label: 'Local Guard Active',
    dotClass: 'bg-emerald-600',
    pillClass: 'border-emerald-200/80 bg-[#F0FDF4] text-emerald-900',
    tooltip: capability.reason,
  };
}

function getSyncPillProps(syncState: LedgerSyncState, airplaneMode: boolean): {
  label: string;
  dotClass: string;
  pillClass: string;
  spinning?: boolean;
} {
  if (syncState.status === 'SYNCING') {
    return {
      label: 'Flushing Queue...',
      dotClass: 'bg-blue-600',
      pillClass: 'border-blue-200 bg-blue-50 text-blue-800',
      spinning: true,
    };
  }

  if (airplaneMode || syncState.status === 'OFFLINE_QUEUED' || syncState.queuedCount > 0) {
    return {
      label:
        syncState.queuedCount > 0
          ? `Offline Queued (${syncState.queuedCount})`
          : 'Offline Cache',
      dotClass: 'bg-amber-500',
      pillClass: 'border-amber-200 bg-amber-50 text-amber-900',
    };
  }

  if (syncState.status === 'SYNCED' && syncState.firebaseConnected) {
    return {
      label: 'Firestore Synced',
      dotClass: 'bg-emerald-600',
      pillClass: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    };
  }

  return {
    label: 'Local Demo Cache',
    dotClass: 'bg-slate-400',
    pillClass: 'border-[#DDE4EC] bg-slate-50 text-slate-700',
  };
}

export const TopTelemetryBar: React.FC<TopTelemetryBarProps> = ({
  airplaneMode,
  onToggleAirplaneMode,
  judgeCloudFallback,
  onToggleJudgeCloudFallback,
  deviceCapability,
  syncState,
  remoteConfig,
  isRunningFlagship,
  onRunFlagshipDemo,
  onOpenBenchmark,
  auditDrawerOpen,
  onToggleAuditDrawer,
  auditLogCount,
  totalPiiBytesSent,
  totalWireBytesSent,
}) => {
  const nanoBadge = getNanoBadgeProps(deviceCapability);
  const syncPill = getSyncPillProps(syncState, airplaneMode);

  return (
    <header className="sticky top-0 z-30 w-full">
      {/* Subtle Non-Diagnostic Clinical Safety & Remote Config Reference Strip */}
      <div className="border-b border-[#DDE4EC] bg-[#EEF2F6] px-4 py-1.5 text-[11px] text-[#334155]">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#047857]" aria-hidden="true" />
            <span className="font-medium text-[#0F172A]">
              Non-Diagnostic Label vs. Discharge Discrepancy &amp; Duplicate-Ingredient Firewall
            </span>
            <span className="hidden text-[#475569] sm:inline">
              — Verify all medication changes with your pharmacist or physician (FDA/DailyMed Reference).
            </span>
          </div>
          <div className="flex items-center gap-3 tabular-mono text-[10px] text-[#475569]">
            <span>
              APAP MAX:{' '}
              <strong className="font-semibold text-[#0F172A]">
                {remoteConfig.acetaminophenCeilingMg.toLocaleString()} mg/d
              </strong>
            </span>
            <span className="hidden md:inline">
              NSAID MAX:{' '}
              <strong className="font-semibold text-[#0F172A]">
                {remoteConfig.ibuprofenCeilingMg.toLocaleString()} mg/d
              </strong>
            </span>
            <span className="hidden lg:inline">
              RC:{' '}
              <strong className="font-semibold uppercase text-[#0F766E]">
                {remoteConfig.source}
              </strong>
            </span>
          </div>
        </div>
      </div>

      {/* Main Clinical Instrument Telemetry Bar */}
      <div
        className={`border-b transition-colors ${
          airplaneMode
            ? 'border-amber-300 bg-[#FFFDF7]'
            : 'border-[#DDE4EC] bg-white'
        }`}
      >
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-2.5">
          {/* Brand Instrument Mark */}
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#0F172A]/15 bg-[#0F172A] shadow-xs">
              <svg
                viewBox="0 0 36 36"
                className="h-6 w-6"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <path
                  d="M18 3L6 8v9.5c0 7.6 5.1 14.3 12 16 6.9-1.7 12-8.4 12-16V8L18 3Z"
                  fill="#1E293B"
                  stroke="#34D399"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                <rect x="15.5" y="10.5" width="5" height="14" rx="1" fill="#34D399" />
                <rect x="11" y="15" width="14" height="5" rx="1" fill="#34D399" />
              </svg>
            </div>
            <div className="leading-tight">
              <div className="flex items-center gap-1.5">
                <h1 className="text-[15px] font-bold tracking-tight text-[#0F172A]">
                  MedLedger
                </h1>
                <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 tabular-mono text-[10px] font-semibold tracking-wider text-[#047857]">
                  HYBRID
                </span>
              </div>
              <p className="text-[11px] font-medium text-[#64748B]">
                Post-Discharge Reconciliation Console
              </p>
            </div>
          </div>

          {/* Center Clinical Telemetry Toggles & Status Readouts */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Airplane Mode / Offline Capture Toggle */}
            <button
              type="button"
              role="switch"
              aria-checked={airplaneMode}
              onClick={onToggleAirplaneMode}
              title={
                airplaneMode
                  ? 'Airplane Mode active: all network egress is locked. Click to reconnect and flush queued redacted records.'
                  : 'Simulate Airplane Mode to prove zero-egress offline scanning & reconciliation.'
              }
              className={`inline-flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                airplaneMode
                  ? 'border-amber-500 bg-amber-100 text-amber-950 shadow-xs'
                  : 'border-[#DDE4EC] bg-white text-[#334155] hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              {airplaneMode ? (
                <Plane className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
              ) : (
                <Wifi className="h-3.5 w-3.5 text-[#047857]" aria-hidden="true" />
              )}
              <span>{airplaneMode ? 'Airplane Mode: ON' : 'Network: Online'}</span>
              <span
                className={`ml-0.5 inline-flex h-4 w-7 items-center rounded-full p-0.5 transition-colors ${
                  airplaneMode ? 'bg-amber-600' : 'bg-slate-200'
                }`}
              >
                <span
                  className={`h-3 w-3 rounded-full bg-white shadow-xs transition-transform ${
                    airplaneMode ? 'translate-x-3' : 'translate-x-0'
                  }`}
                />
              </span>
            </button>

            {/* Judge Mode / Cloud Fallback Toggle */}
            <button
              type="button"
              role="switch"
              aria-checked={judgeCloudFallback && !airplaneMode}
              disabled={airplaneMode}
              onClick={onToggleJudgeCloudFallback}
              title={
                airplaneMode
                  ? 'Judge Cloud Fallback is locked OFF while Airplane Mode is enabled.'
                  : 'For evaluators without 22 GB Chrome Gemini Nano weights: routes pre-redacted (0 B PII) text to ONLY_IN_CLOUD Gemini extraction.'
              }
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                airplaneMode
                  ? 'cursor-not-allowed border-[#DDE4EC] bg-slate-100 text-slate-400'
                  : judgeCloudFallback
                    ? 'cursor-pointer border-amber-300 bg-amber-50 text-amber-900'
                    : 'cursor-pointer border-[#DDE4EC] bg-white text-[#475569] hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              {judgeCloudFallback && !airplaneMode ? (
                <Cloud className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
              ) : (
                <CloudOff className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              )}
              <span>Judge Cloud Fallback</span>
              <span
                className={`tabular-mono text-[10px] font-semibold ${
                  judgeCloudFallback && !airplaneMode ? 'text-amber-800' : 'text-slate-400'
                }`}
              >
                {judgeCloudFallback && !airplaneMode ? 'ON' : 'OFF'}
              </span>
            </button>

            {/* Live Gemini Nano Availability Pill */}
            <div
              title={nanoBadge.tooltip}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium ${nanoBadge.pillClass}`}
            >
              <Cpu className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className={`h-1.5 w-1.5 rounded-full ${nanoBadge.dotClass}`} />
              <span>{nanoBadge.label}</span>
            </div>

            {/* Firebase Sync Status Pill */}
            <div
              title={
                syncState.lastSyncedAt
                  ? `Ledger ${syncState.ledgerId} • Last synced ${new Date(syncState.lastSyncedAt).toLocaleTimeString()}`
                  : `Ledger ${syncState.ledgerId} • ${syncState.firebaseConnected ? 'Cloud Firestore persistence active' : 'Offline-first local IndexedDB/Storage demo mode'}`
              }
              className={`hidden items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium xl:inline-flex ${syncPill.pillClass}`}
            >
              {syncPill.spinning ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Database className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              <span className={`h-1.5 w-1.5 rounded-full ${syncPill.dotClass}`} />
              <span className="tabular-nums-strict">{syncPill.label}</span>
            </div>
          </div>

          {/* Right Action Cluster */}
          <div className="flex flex-wrap items-center gap-2">
            {/* 1-Click Flagship Norco + Tylenol Scenario CTA */}
            <button
              type="button"
              onClick={onRunFlagshipDemo}
              disabled={isRunningFlagship}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#0F172A] bg-[#0F172A] px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#1E293B] disabled:cursor-wait disabled:opacity-70"
            >
              {isRunningFlagship ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin text-emerald-400" aria-hidden="true" />
              ) : (
                <Zap className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              )}
              <span>
                {isRunningFlagship ? 'Reconciling Flagship...' : 'Run Flagship Norco + Tylenol Demo'}
              </span>
            </button>

            {/* 50-Bottle Benchmark & Candor Modal Button */}
            <button
              type="button"
              onClick={onOpenBenchmark}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#DDE4EC] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] transition-colors hover:border-slate-300 hover:bg-slate-50"
            >
              <BarChart3 className="h-3.5 w-3.5 text-[#0F766E]" aria-hidden="true" />
              <span>50-Bottle Bench</span>
              <span className="rounded bg-slate-100 px-1 py-0.5 tabular-mono text-[10px] font-semibold text-[#334155]">
                96%
              </span>
            </button>

            {/* Egress Audit Drawer Toggle */}
            <button
              type="button"
              onClick={onToggleAuditDrawer}
              aria-expanded={auditDrawerOpen}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                auditDrawerOpen
                  ? 'border-emerald-600 bg-emerald-50 text-[#047857]'
                  : 'border-emerald-200 bg-[#ECFDF5] text-[#047857] hover:border-emerald-300 hover:bg-emerald-100/70'
              }`}
            >
              <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="tabular-mono">pii_bytes: {totalPiiBytesSent}</span>
              <span
                className="rounded bg-white/90 px-1.5 py-0.5 tabular-mono text-[10px] font-semibold text-[#0F172A] ring-1 ring-emerald-200"
                title={`Total outbound wire bytes: ${totalWireBytesSent.toLocaleString()} B across ${auditLogCount} logged ops`}
              >
                {auditLogCount}
              </span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
