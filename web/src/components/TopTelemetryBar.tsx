import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  ChevronDown,
  Cloud,
  CloudOff,
  Layers,
  Lock,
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
    label: 'Adult (4,000 mg)',
    acetaminophenCeilingMg: 4000,
    ibuprofenCeilingMg: 3200,
  },
  {
    id: 'GERIATRIC_3000',
    label: 'Senior / Liver-risk (3,000 mg)',
    acetaminophenCeilingMg: 3000,
    ibuprofenCeilingMg: 2400,
  },
  {
    id: 'POST_OP_2000',
    label: 'Strict post-op (2,000 mg)',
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
  const [toolsOpen, setToolsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!toolsOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setToolsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setToolsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [toolsOpen]);

  const nanoReady = deviceCapability?.availability === 'available';

  return (
    <header className="sticky top-0 z-30 w-full border-b border-[var(--color-rule)] bg-[var(--color-paper)]/92 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between gap-4 px-5">
        {/* Left: Brand Wordmark + Quiet Privacy Pill */}
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-[var(--color-accent)] shadow-xs">
            <svg
              viewBox="0 0 36 36"
              className="h-5 w-5"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <path
                d="M18 3L6 8v9.5c0 7.6 5.1 14.3 12 16 6.9-1.7 12-8.4 12-16V8L18 3Z"
                fill="#0A5F49"
                stroke="#FAF8F4"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <rect x="15.5" y="10.5" width="5" height="14" rx="1.2" fill="#FAF8F4" />
              <rect x="11" y="15" width="14" height="5" rx="1.2" fill="#FAF8F4" />
            </svg>
          </div>

          <div className="flex min-w-0 items-center gap-3">
            <h1 className="font-display text-[19px] font-bold tracking-tight text-[var(--color-ink)]">
              MedLedger
            </h1>
            <span
              className={`hidden items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium sm:inline-flex ${
                airplaneMode
                  ? 'bg-[var(--color-warn-soft)] text-[var(--color-warn)]'
                  : 'bg-[var(--color-accent-soft)] text-[var(--color-accent-deep)]'
              }`}
            >
              {airplaneMode ? (
                <>
                  <Plane className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>Offline mode</span>
                </>
              ) : (
                <>
                  <Lock className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span className="tabular-nums-strict">0 B personal data sent</span>
                </>
              )}
            </span>
          </div>
        </div>

        {/* Right: Primary Demo CTA, Calm Offline Toggle, and Clean Tools Popover */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onRunFlagshipDemo}
            disabled={isRunningFlagship}
            className="pressable inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-[12px] bg-[var(--color-accent)] px-4 text-sm font-semibold text-white shadow-xs hover:bg-[var(--color-accent-deep)] active:scale-[0.96] disabled:cursor-wait disabled:opacity-70"
          >
            {isRunningFlagship ? (
              <RefreshCw className="h-4 w-4 animate-spin" strokeWidth={2} aria-hidden="true" />
            ) : (
              <Zap className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            )}
            <span>{isRunningFlagship ? 'Running...' : 'Run demo'}</span>
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={airplaneMode}
            onClick={onToggleAirplaneMode}
            title={
              airplaneMode
                ? 'Offline mode is on. Turn off to reconnect and sync queued items.'
                : 'Turn on offline mode to prove scanning works with zero network.'
            }
            className={`pressable inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-[12px] border px-3.5 text-sm font-medium active:scale-[0.96] ${
              airplaneMode
                ? 'border-[var(--color-warn)]/40 bg-[var(--color-warn-soft)] text-[var(--color-warn)]'
                : 'border-[var(--color-rule)] bg-[var(--color-surface)] text-[var(--color-ink)] hover:bg-[var(--color-surface-tint)]'
            }`}
          >
            {airplaneMode ? (
              <Plane className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Wifi
                className="h-4 w-4 shrink-0 text-[var(--color-accent)]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            )}
            <span className="hidden sm:inline">Offline</span>
            {syncState.queuedCount > 0 && (
              <span className="rounded-full bg-[var(--color-warn)] px-1.5 py-0.5 tabular-mono text-[11px] font-medium text-white">
                {syncState.queuedCount}
              </span>
            )}
          </button>

          {/* Clean Tools Popover Menu */}
          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setToolsOpen((prev) => !prev)}
              aria-expanded={toolsOpen}
              aria-haspopup="menu"
              className={`pressable inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-[12px] border px-3.5 text-sm font-medium active:scale-[0.96] ${
                toolsOpen
                  ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent-deep)]'
                  : 'border-[var(--color-rule)] bg-[var(--color-surface)] text-[var(--color-ink)] hover:bg-[var(--color-surface-tint)]'
              }`}
            >
              <SlidersHorizontal className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Tools</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-150 ${
                  toolsOpen ? 'rotate-180' : ''
                }`}
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </button>

            {toolsOpen && (
              <div
                role="menu"
                className="dose-lift absolute right-0 mt-2 w-80 border border-[var(--color-rule)] p-4 text-left"
              >
                {/* Daily Limit Profile Selector */}
                <div className="pb-3">
                  <label
                    htmlFor="rc-ceiling-profile"
                    className="block text-xs font-medium text-[var(--color-ink-muted)]"
                  >
                    Daily acetaminophen limit
                  </label>
                  <select
                    id="rc-ceiling-profile"
                    value={ceilingProfileId}
                    onChange={(e) => onChangeCeilingProfile(e.target.value as CeilingProfileId)}
                    className="mt-1.5 min-h-[40px] w-full cursor-pointer rounded-[12px] border border-[var(--color-rule)] bg-[var(--color-surface)] px-3 text-sm font-medium text-[var(--color-ink)]"
                  >
                    {CEILING_PROFILES.map((profile) => (
                      <option key={profile.id} value={profile.id}>
                        {profile.label}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 tabular-mono text-[11px] text-[var(--color-ink-muted)]">
                    Ibuprofen max {remoteConfig.ibuprofenCeilingMg.toLocaleString()} mg/day
                  </p>
                </div>

                {/* Quick Navigation Tools */}
                <div className="space-y-1 border-t border-[var(--color-rule)] py-2.5">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setToolsOpen(false);
                      onOpenSyncModal();
                    }}
                    className="flex min-h-[40px] w-full cursor-pointer items-center justify-between rounded-[12px] px-2.5 text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-surface-tint)]"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Smartphone
                        className="h-4 w-4 text-[var(--color-accent)]"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <span>Phone sync</span>
                    </span>
                    <span className="rounded-full bg-[var(--color-surface-tint)] px-2.5 py-0.5 tabular-mono text-xs text-[var(--color-ink-muted)]">
                      {syncRoomCode}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setToolsOpen(false);
                      onOpenBenchmark();
                    }}
                    className="flex min-h-[40px] w-full cursor-pointer items-center justify-between rounded-[12px] px-2.5 text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-surface-tint)]"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <BarChart3
                        className="h-4 w-4 text-[var(--color-accent)]"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <span>50-bottle benchmark</span>
                    </span>
                    <span className="rounded-full bg-[var(--color-accent-soft)] px-2.5 py-0.5 tabular-mono text-xs font-medium text-[var(--color-accent-deep)]">
                      96%
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setToolsOpen(false);
                      onOpenArchitecture();
                    }}
                    className="flex min-h-[40px] w-full cursor-pointer items-center justify-between rounded-[12px] px-2.5 text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-surface-tint)]"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Layers
                        className="h-4 w-4 text-[var(--color-accent)]"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <span>How it works</span>
                    </span>
                    <span className="text-xs text-[var(--color-ink-muted)]">5 layers</span>
                  </button>
                </div>

                {/* Cloud Fallback Evaluator Toggle */}
                <div className="border-t border-[var(--color-rule)] pt-2.5">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={judgeCloudFallback && !airplaneMode}
                    disabled={airplaneMode}
                    onClick={onToggleJudgeCloudFallback}
                    className="flex min-h-[40px] w-full cursor-pointer items-center justify-between rounded-[12px] px-2.5 text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-surface-tint)] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      {judgeCloudFallback && !airplaneMode ? (
                        <Cloud
                          className="h-4 w-4 text-[var(--color-warn)]"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      ) : (
                        <CloudOff
                          className="h-4 w-4 text-[var(--color-ink-muted)]"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      )}
                      <span>Cloud extraction fallback</span>
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 tabular-mono text-xs font-medium ${
                        judgeCloudFallback && !airplaneMode
                          ? 'bg-[var(--color-warn-soft)] text-[var(--color-warn)]'
                          : 'bg-[var(--color-surface-tint)] text-[var(--color-ink-muted)]'
                      }`}
                    >
                      {judgeCloudFallback && !airplaneMode ? 'On' : 'Off'}
                    </span>
                  </button>
                  <p className="mt-1 px-2.5 text-xs text-[var(--color-ink-muted)]">
                    {nanoReady
                      ? 'Chrome Gemini Nano is ready on this device.'
                      : 'On-device guard active. Only redacted text ever leaves.'}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
