import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  ChevronDown,
  Layers,
  Lock,
  Plane,
  SlidersHorizontal,
  Smartphone,
  Zap,
} from 'lucide-react';
import { Badge, Button, Switch } from '@/components/affectui';
import type { UseCaseId } from '@/components/OnboardingHub';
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

const USE_CASE_LABEL: Record<UseCaseId, string> = {
  DISCHARGE: 'Discharge check',
  TRAVEL: 'Travel check',
  CABINET: 'Full cabinet',
  AUDIT: 'Safety lab',
};

export interface TopTelemetryBarProps {
  activeUseCase?: UseCaseId | null;
  onReturnToOnboarding?: () => void;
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
  activeUseCase = null,
  onReturnToOnboarding,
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
      <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between gap-3 px-5">
        {/* Left: Brand Mark, Back to All Checks, Active Task Pill & 0 B Privacy Badge */}
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onReturnToOnboarding}
            className="flex shrink-0 cursor-pointer items-center gap-2.5 rounded-[12px] py-1 pr-1 text-left transition-opacity hover:opacity-85"
            title="Return to all medication checks"
          >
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
            <h1 className="font-display text-[19px] font-bold tracking-tight text-[var(--color-ink)]">
              MedLedger
            </h1>
          </button>

          {activeUseCase && onReturnToOnboarding && (
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={onReturnToOnboarding}
                icon={<ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} />}
                className="rounded-full"
              >
                All checks
              </Button>
              <Badge tone="neutral" size="md" className="hidden md:inline-flex">
                {USE_CASE_LABEL[activeUseCase]}
              </Badge>
            </div>
          )}

          <Badge
            tone={airplaneMode ? 'warning' : 'success'}
            size="md"
            icon={
              airplaneMode ? (
                <Plane className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Lock className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              )
            }
            className="hidden sm:inline-flex"
          >
            {airplaneMode ? 'Offline mode' : '0 B personal data sent'}
          </Badge>
        </div>

        {/* Right: Run Demo, Offline Switch, and Tools Popover */}
        <div className="flex shrink-0 items-center gap-2">
          <Button
            variant="primary"
            size="md"
            loading={isRunningFlagship}
            disabled={isRunningFlagship}
            onClick={onRunFlagshipDemo}
            icon={<Zap className="h-4 w-4" strokeWidth={2} />}
          >
            {isRunningFlagship ? 'Running...' : 'Run demo'}
          </Button>

          {/* Clean Offline Switch Pill */}
          <div
            className={`inline-flex min-h-[36px] items-center gap-2 rounded-[10px] border px-3 transition-colors ${
              airplaneMode
                ? 'border-[var(--color-warn)]/40 bg-[var(--color-warn-soft)]'
                : 'border-[var(--color-rule)] bg-[var(--color-surface)]'
            }`}
            title={
              airplaneMode
                ? 'Offline mode is on. Turn off to reconnect and sync queued items.'
                : 'Turn on offline mode to prove scanning works with zero network.'
            }
          >
            <Switch
              size="sm"
              checked={airplaneMode}
              onChange={onToggleAirplaneMode}
              label={<span className="hidden text-xs sm:inline">Offline</span>}
              aria-label="Offline mode"
            />
            {syncState.queuedCount > 0 && (
              <Badge tone="warning" size="sm" count={syncState.queuedCount} />
            )}
          </div>

          {/* Clean Tools Popover Menu */}
          <div ref={menuRef} className="relative">
            <Button
              variant="secondary"
              size="md"
              onClick={() => setToolsOpen((prev) => !prev)}
              aria-expanded={toolsOpen}
              aria-haspopup="menu"
              icon={<SlidersHorizontal className="h-4 w-4" strokeWidth={1.75} />}
              iconRight={
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform duration-150 ${
                    toolsOpen ? 'rotate-180' : ''
                  }`}
                  strokeWidth={1.75}
                />
              }
            >
              Tools
            </Button>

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
                    className="mt-1.5 min-h-[40px] w-full cursor-pointer rounded-[10px] border border-[var(--color-rule)] bg-[var(--color-surface)] px-3 text-sm font-medium text-[var(--color-ink)]"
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
                    className="flex min-h-[40px] w-full cursor-pointer items-center justify-between rounded-[10px] px-2.5 text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-surface-tint)]"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Smartphone
                        className="h-4 w-4 text-[var(--color-accent)]"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <span>Phone sync</span>
                    </span>
                    <Badge tone="neutral" size="sm" className="tabular-mono">
                      {syncRoomCode}
                    </Badge>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setToolsOpen(false);
                      onOpenBenchmark();
                    }}
                    className="flex min-h-[40px] w-full cursor-pointer items-center justify-between rounded-[10px] px-2.5 text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-surface-tint)]"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <BarChart3
                        className="h-4 w-4 text-[var(--color-accent)]"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <span>50-bottle benchmark</span>
                    </span>
                    <Badge tone="success" size="sm">
                      96%
                    </Badge>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setToolsOpen(false);
                      onOpenArchitecture();
                    }}
                    className="flex min-h-[40px] w-full cursor-pointer items-center justify-between rounded-[10px] px-2.5 text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-surface-tint)]"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Layers
                        className="h-4 w-4 text-[var(--color-accent)]"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <span>How it works</span>
                    </span>
                    <Badge tone="neutral" size="sm">
                      5 layers
                    </Badge>
                  </button>
                </div>

                {/* Cloud Fallback Evaluator Switch */}
                <div className="border-t border-[var(--color-rule)] pt-3">
                  <div className="px-2">
                    <Switch
                      placement="end"
                      size="sm"
                      checked={judgeCloudFallback && !airplaneMode}
                      disabled={airplaneMode}
                      onChange={onToggleJudgeCloudFallback}
                      label="Cloud extraction fallback"
                      description={
                        nanoReady
                          ? 'Chrome Gemini Nano is ready on this device.'
                          : 'On-device guard active. Only redacted text ever leaves.'
                      }
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
