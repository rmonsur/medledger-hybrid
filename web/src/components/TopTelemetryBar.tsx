import React from 'react';
import {
  BarChart3,
  Cloud,
  CloudOff,
  Layers,
  Plane,
  RefreshCw,
  SlidersHorizontal,
  Smartphone,
  Wifi,
  Zap,
} from 'lucide-react';
import type {
  DeviceCapabilityStatus,
  LedgerSyncState,
  RemoteConfigState,
} from '@/types/medledger';

export type CeilingProfileId = 'ADULT_4000' | 'GERIATRIC_3000' | 'POST_OP_2000';

export const CEILING_PROFILES: ReadonlyArray<{
  id: CeilingProfileId;
  label: string;
  acetaminophenCeilingMg: number;
  ibuprofenCeilingMg: number;
}> = [
  {
    id: 'ADULT_4000',
    label: 'Adult 4,000 mg',
    acetaminophenCeilingMg: 4000,
    ibuprofenCeilingMg: 3200,
  },
  {
    id: 'GERIATRIC_3000',
    label: 'Geriatric / Liver-Risk 3,000 mg',
    acetaminophenCeilingMg: 3000,
    ibuprofenCeilingMg: 2400,
  },
  {
    id: 'POST_OP_2000',
    label: 'Strict Post-Op 2,000 mg',
    acetaminophenCeilingMg: 2000,
    ibuprofenCeilingMg: 1600,
  },
];

export interface TopTelemetryBarProps {
  airplaneMode: boolean;
  onToggleAirplaneMode: () => void;
  judgeCloudFallback: boolean;
  onToggleJudgeCloudFallback: () => void;
  deviceCapability: DeviceCapabilityStatus | null;
  syncState: LedgerSyncState;
  syncRoomCode: string;
  remoteConfig: RemoteConfigState;
  ceilingProfileId: CeilingProfileId;
  onChangeCeilingProfile: (profileId: CeilingProfileId) => void;
  isRunningFlagship: boolean;
  onRunFlagshipDemo: () => void;
  onOpenSyncModal: () => void;
  onOpenBenchmark: () => void;
  onOpenArchitecture: () => void;
}

export const TopTelemetryBar: React.FC<TopTelemetryBarProps> = ({
  airplaneMode,
  onToggleAirplaneMode,
  judgeCloudFallback,
  onToggleJudgeCloudFallback,
  deviceCapability,
  syncState,
  syncRoomCode,
  remoteConfig,
  ceilingProfileId,
  onChangeCeilingProfile,
  isRunningFlagship,
  onRunFlagshipDemo,
  onOpenSyncModal,
  onOpenBenchmark,
  onOpenArchitecture,
}) => {
  const nanoReady = deviceCapability?.availability === 'available';

  return (
    <header
      className={`sticky top-0 z-30 w-full border-b transition-colors ${
        airplaneMode
          ? 'border-amber-300 bg-[#FFFDF7]'
          : 'border-[#DDE4EC] bg-white'
      }`}
    >
      {/* Razor-Clean Single-Row 56px Clinical Instrument Header */}
      <div className="mx-auto flex h-14 max-w-[1600px] items-center justify-between gap-2 px-4">
        {/* Brand Instrument Mark + Compact Nano Status Dot */}
        <div className="flex shrink-0 items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#0F172A]/15 bg-[#0F172A] shadow-xs">
            <svg
              viewBox="0 0 36 36"
              className="h-5 w-5"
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
          <div className="leading-none">
            <div className="flex items-center gap-1.5">
              <h1 className="text-[14px] font-bold tracking-tight text-[#0F172A]">
                MedLedger
              </h1>
              <span className="rounded border border-emerald-200 bg-[#ECFDF5] px-1 py-0.5 tabular-mono text-[9px] font-bold tracking-wider text-[#047857]">
                HYBRID
              </span>
            </div>
            <div
              title={deviceCapability?.reason ?? 'Probing local Gemini Nano availability'}
              className="mt-0.5 hidden items-center gap-1 tabular-mono text-[9px] text-[#64748B] sm:flex"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  nanoReady ? 'bg-emerald-600' : 'bg-emerald-500'
                }`}
              />
              <span>{nanoReady ? 'Gemini Nano Ready' : 'Local Guard Active'}</span>
            </div>
          </div>
        </div>

        {/* Center Surgical Telemetry Switches + Live Remote Config Ceiling Dropdown */}
        <div className="flex min-w-0 items-center gap-1.5 overflow-x-auto py-1">
          {/* Airplane Mode Switch */}
          <button
            type="button"
            role="switch"
            aria-checked={airplaneMode}
            onClick={onToggleAirplaneMode}
            title={
              airplaneMode
                ? 'Airplane Mode ON: network egress locked, records queued locally. Click to reconnect and flush.'
                : 'Simulate Airplane Mode to prove 0 B zero-egress offline reconciliation.'
            }
            className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors ${
              airplaneMode
                ? 'border-amber-500 bg-amber-100 text-amber-950 shadow-2xs'
                : 'border-[#DDE4EC] bg-white text-[#334155] hover:border-slate-300 hover:bg-slate-50'
            }`}
          >
            {airplaneMode ? (
              <Plane className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
            ) : (
              <Wifi className="h-3.5 w-3.5 text-[#047857]" aria-hidden="true" />
            )}
            <span className="hidden md:inline">
              {airplaneMode ? 'Airplane ON' : 'Online'}
            </span>
            {syncState.queuedCount > 0 && (
              <span className="rounded bg-amber-600 px-1 py-[1px] tabular-mono text-[9px] font-bold text-white">
                {syncState.queuedCount}
              </span>
            )}
          </button>

          {/* Judge Cloud Fallback Switch */}
          <button
            type="button"
            role="switch"
            aria-checked={judgeCloudFallback && !airplaneMode}
            disabled={airplaneMode}
            onClick={onToggleJudgeCloudFallback}
            title={
              airplaneMode
                ? 'Judge Cloud Fallback locked OFF during Airplane Mode.'
                : 'Optional evaluator fallback: routes pre-redacted (0 B PHI) text to ONLY_IN_CLOUD Gemini when Nano weights are not installed.'
            }
            className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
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
            <span className="hidden xl:inline">Judge Cloud</span>
            <span className="tabular-mono text-[9px] font-bold">
              {judgeCloudFallback && !airplaneMode ? 'ON' : 'OFF'}
            </span>
          </button>

          {/* Interactive Remote Config Ceiling Profile Selector */}
          <div
            title={`Live Remote Config (${remoteConfig.source}): APAP max ${remoteConfig.acetaminophenCeilingMg.toLocaleString()} mg/d · Ibuprofen max ${remoteConfig.ibuprofenCeilingMg.toLocaleString()} mg/d`}
            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#CBD5E1] bg-[#F8FAFC] px-2 py-1"
          >
            <SlidersHorizontal className="h-3 w-3 shrink-0 text-[#0F766E]" aria-hidden="true" />
            <label htmlFor="rc-ceiling-profile" className="sr-only">
              Remote Config Acetaminophen Ceiling Profile
            </label>
            <select
              id="rc-ceiling-profile"
              value={ceilingProfileId}
              onChange={(e) => onChangeCeilingProfile(e.target.value as CeilingProfileId)}
              className="cursor-pointer bg-transparent tabular-mono text-[11px] font-bold text-[#0F172A] focus:outline-none"
            >
              {CEILING_PROFILES.map((profile) => (
                <option key={profile.id} value={profile.id}>
                  {profile.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Right Primary Actions: Flagship Demo CTA + Sync + Bench + Arch */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onRunFlagshipDemo}
            disabled={isRunningFlagship}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#0F172A] bg-[#0F172A] px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-xs transition-colors hover:bg-[#1E293B] disabled:cursor-wait disabled:opacity-70"
          >
            {isRunningFlagship ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin text-emerald-400" aria-hidden="true" />
            ) : (
              <Zap className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
            )}
            <span>{isRunningFlagship ? 'Running 2-Beat Demo...' : 'Run 30s Flagship Demo'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenSyncModal}
            title={`Caregiver Sync Room ${syncRoomCode} — Pair iPhone 17 or simulate Apple Foundation bedside scan`}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#DDE4EC] bg-white px-2 py-1.5 text-[11px] font-semibold text-[#0F172A] transition-colors hover:border-emerald-300 hover:bg-[#ECFDF5]"
          >
            <Smartphone className="h-3.5 w-3.5 text-[#047857]" aria-hidden="true" />
            <span className="hidden lg:inline">Sync</span>
            <span className="rounded bg-slate-100 px-1 py-[1px] tabular-mono text-[9px] font-bold text-[#0F172A]">
              {syncRoomCode}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenBenchmark}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#DDE4EC] bg-white px-2 py-1.5 text-[11px] font-semibold text-[#0F172A] transition-colors hover:border-slate-300 hover:bg-slate-50"
          >
            <BarChart3 className="h-3.5 w-3.5 text-[#0F766E]" aria-hidden="true" />
            <span className="hidden md:inline">50-Bottle Bench</span>
            <span className="rounded bg-slate-100 px-1 py-[1px] tabular-mono text-[9px] font-bold text-[#334155]">
              96%
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenArchitecture}
            title="Inspect 5-layer hybrid architecture & What Is NOT a Model Call"
            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#DDE4EC] bg-white px-2 py-1.5 text-[11px] font-semibold text-[#0F172A] transition-colors hover:border-slate-300 hover:bg-slate-50"
          >
            <Layers className="h-3.5 w-3.5 text-[#1D4ED8]" aria-hidden="true" />
            <span className="hidden sm:inline">Arch</span>
          </button>
        </div>
      </div>
    </header>
  );
};
