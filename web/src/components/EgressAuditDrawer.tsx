import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  Check,
  ChevronDown,
  ChevronUp,
  Cloud,
  Copy,
  Cpu,
  Link2,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import {
  Badge,
  Button,
  ProgressTracker,
  SegmentedControl,
  ToolCallCard,
  type ProgressStep,
} from '@/components/affectui';
import { ModelOrchestraBar } from '@/components/ModelOrchestraBar';
import {
  RedTeamProofPanel,
  type DoctorsTableChallengeOutcome,
} from '@/components/RedTeamProofPanel';
import { WirePacketVisualizer } from '@/components/WirePacketVisualizer';
import type { AuditChainVerification, EgressAuditLog } from '@/types/medledger';

export interface EgressAuditDrawerProps {
  logs: EgressAuditLog[];
  chainVerification: AuditChainVerification;
  isTamperSimulated: boolean;
  lastInjectionEvidence: string[];
  isOpen: boolean;
  onToggle: () => void;
  airplaneMode: boolean;
  pulseKey: number;
  onRunPromptInjectionAttack: () => Promise<string[]>;
  onRecordPhiExfilBlocked: (violations: string[], blockedBytes: number) => Promise<void>;
  onTriggerTamperTest: () => Promise<void>;
  onRestoreVerifiedChain: () => void;
  onLaunchDoctorsTableChallenge?: () => Promise<DoctorsTableChallengeOutcome>;
}

type DrawerTab = 'WIRE_LOGS' | 'RED_TEAM' | 'AUDIT_TABLE';

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(2)} KB`;
}

function formatTimeStamp(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const EgressAuditDrawer: React.FC<EgressAuditDrawerProps> = ({
  logs,
  chainVerification,
  isTamperSimulated,
  lastInjectionEvidence,
  isOpen,
  onToggle,
  airplaneMode,
  pulseKey,
  onRunPromptInjectionAttack,
  onRecordPhiExfilBlocked,
  onTriggerTamperTest,
  onRestoreVerifiedChain,
  onLaunchDoctorsTableChallenge,
}) => {
  const [activeTab, setActiveTab] = useState<DrawerTab>('WIRE_LOGS');
  const [copiedHash, setCopiedHash] = useState(false);

  const metrics = useMemo(() => {
    let totalPiiBytes = 0;
    let totalWireBytes = 0;
    let inCloudCount = 0;
    let latestCloudPreview = '';

    for (const log of logs) {
      totalPiiBytes += log.piiBytesSent;
      totalWireBytes += log.totalBytesSent;
      if (log.mode === 'IN_CLOUD') {
        inCloudCount += 1;
        if (!latestCloudPreview) {
          latestCloudPreview = log.sanitizedPayloadJson || log.sanitizedPayloadPreview;
        }
      }
    }

    return {
      totalPiiBytes,
      totalWireBytes,
      inCloudCount,
      latestCloudPreview,
    };
  }, [logs]);

  const handleCopySha = async (sha: string) => {
    try {
      await navigator.clipboard.writeText(sha);
      setCopiedHash(true);
      window.setTimeout(() => setCopiedHash(false), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  const chainBroken = !chainVerification.valid;

  const privacySteps: ProgressStep[] = useMemo(
    () => [
      {
        id: 'pii-scrub',
        label: 'Optical & text PII scrubbed locally (0 B sent)',
        done: metrics.totalPiiBytes === 0,
        icon: <Lock className="h-3.5 w-3.5" strokeWidth={1.75} />,
      },
      {
        id: 'rxnorm-gate',
        label: 'Non-LLM RxNorm & WHO INN commit gate verified',
        done: logs.length > 0,
        icon: <Cpu className="h-3.5 w-3.5" strokeWidth={1.75} />,
      },
      {
        id: 'sha-chain',
        label: chainBroken
          ? `SHA-256 chain alert at entry #${chainVerification.brokenAtSequence ?? 1}`
          : `SHA-256 audit chain unbroken (${chainVerification.totalLinks} links)`,
        done: !chainBroken && logs.length > 0,
        icon: <Link2 className="h-3.5 w-3.5" strokeWidth={1.75} />,
      },
    ],
    [chainBroken, chainVerification.brokenAtSequence, chainVerification.totalLinks, logs.length, metrics.totalPiiBytes],
  );

  return (
    <section
      aria-label="Privacy and security proof drawer"
      className={`fixed inset-x-0 bottom-0 z-40 border-t bg-[var(--color-paper)]/95 backdrop-blur-md transition-colors ${
        chainBroken ? 'border-[var(--color-danger)]' : 'border-[var(--color-rule)]'
      }`}
    >
      {/* Ultra-Calm 44px Docked Bar */}
      <div
        key={pulseKey > 0 ? `bar-pulse-${pulseKey}` : 'bar-idle'}
        onClick={onToggle}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onToggle();
          }
        }}
        className={`mx-auto flex h-11 max-w-[1360px] cursor-pointer items-center justify-between gap-3 px-5 transition-colors hover:bg-[var(--color-surface-tint)]/80 ${
          pulseKey > 0 ? 'animate-wire-flash' : ''
        }`}
      >
        <div className="flex min-w-0 items-center gap-3">
          <Badge
            tone="success"
            size="md"
            icon={<ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />}
          >
            {metrics.totalPiiBytes} B personal data sent
          </Badge>

          <span
            className={`hidden items-center gap-1.5 text-xs sm:inline-flex ${
              chainBroken
                ? 'font-semibold text-[var(--color-danger)]'
                : 'text-[var(--color-ink-muted)]'
            }`}
          >
            {chainBroken ? (
              <>
                <AlertOctagon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>
                  Tamper detected at entry #{chainVerification.brokenAtSequence ?? 1}
                </span>
              </>
            ) : (
              <>
                <Link2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>
                  Audit chain verified
                  {chainVerification.totalLinks > 0 ? ` (${chainVerification.totalLinks})` : ''}
                </span>
              </>
            )}
          </span>
        </div>

        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--color-rule)] bg-[var(--color-surface)] px-3 py-1 text-xs font-medium text-[var(--color-ink)]">
          <span>{isOpen ? 'Hide proof' : 'Privacy & security proof'}</span>
          {isOpen ? (
            <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <ChevronUp className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          )}
        </span>
      </div>

      {/* Expanded 3-Tab Wire Proof & Red-Team Safety Lab */}
      {isOpen && (
        <div className="border-t border-[var(--color-rule)] bg-[var(--color-surface)]">
          <div className="mx-auto max-w-[1360px] px-5 py-4">
            {/* AffectUI Segmented Control + Chain Root Copy */}
            <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
              <SegmentedControl<DrawerTab>
                variant="tray"
                size="sm"
                kind="tabs"
                aria-label="Security proof sections"
                value={activeTab}
                onChange={setActiveTab}
                options={[
                  { value: 'WIRE_LOGS', label: 'Wire firewall & logs' },
                  { value: 'RED_TEAM', label: 'Red-team safety lab' },
                  { value: 'AUDIT_TABLE', label: 'Audit trail', count: logs.length },
                ]}
              />

              <div className="flex items-center gap-2">
                <span className="tabular-mono text-xs text-[var(--color-ink-muted)]">
                  Chain root:{' '}
                  <strong
                    className={
                      chainBroken ? 'text-[var(--color-danger)]' : 'text-[var(--color-accent-deep)]'
                    }
                  >
                    {chainVerification.rootHash.slice(0, 16)}…
                  </strong>
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleCopySha(chainVerification.rootHash)}
                  icon={
                    copiedHash ? (
                      <Check className="h-3.5 w-3.5 text-[var(--color-accent)]" strokeWidth={2} />
                    ) : (
                      <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
                    )
                  }
                >
                  {copiedHash ? 'Copied' : 'Copy SHA-256'}
                </Button>
              </div>
            </div>

            {activeTab === 'WIRE_LOGS' && (
              <div className="space-y-3">
                <WirePacketVisualizer
                  totalWireBytes={metrics.totalWireBytes}
                  totalPiiBytes={metrics.totalPiiBytes}
                  inCloudCount={metrics.inCloudCount}
                  airplaneMode={airplaneMode}
                  latestGenericPayloadPreview={metrics.latestCloudPreview}
                />

                <ModelOrchestraBar logs={logs} />

                <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
                  {/* Left: 3-Step Local Privacy Proof ProgressTracker */}
                  <div className="lg:col-span-4">
                    <ProgressTracker
                      title="Local privacy proof"
                      steps={privacySteps}
                      readOnly
                    />
                  </div>

                  {/* Right: Live AffectUI ToolCallCard Wire Log Inspector */}
                  <div className="lg:col-span-8">
                    {logs.length === 0 ? (
                      <div className="flex h-full items-center justify-center rounded-[14px] border border-[var(--color-rule)] bg-[var(--color-paper)] px-4 py-6 text-center text-xs text-[var(--color-ink-muted)]">
                        No operations logged yet. Run a check or scan a label to inspect live SHA-256 wire receipts.
                      </div>
                    ) : (
                      <div className="clinical-scroll max-h-[210px] space-y-2 overflow-y-auto pr-1">
                        {logs.slice(0, 8).map((entry, idx) => {
                          const isBrokenLink =
                            chainBroken &&
                            chainVerification.brokenAtSequence === entry.sequenceNumber;
                          const isCloud = entry.mode === 'IN_CLOUD';
                          return (
                            <ToolCallCard
                              key={entry.id}
                              name={`#${entry.sequenceNumber} ${entry.operation}`}
                              summary={`${isCloud ? 'Cloud' : 'On device'} · ${formatBytes(entry.totalBytesSent)} · ${entry.piiBytesSent} B PII · ${formatTimeStamp(entry.timestamp)}`}
                              icon={
                                isCloud ? (
                                  <Cloud className="h-4 w-4 text-[var(--color-warn)]" />
                                ) : (
                                  <Cpu className="h-4 w-4 text-[var(--color-accent)]" />
                                )
                              }
                              status={isBrokenLink ? 'error' : 'success'}
                              error={
                                isBrokenLink
                                  ? `SHA-256 integrity mismatch at entry #${entry.sequenceNumber}`
                                  : undefined
                              }
                              defaultOpen={idx === 0}
                              maxCodeHeight={120}
                              args={{
                                platform: entry.platform,
                                mode: entry.mode,
                                modelEngine: entry.modelEngine ?? 'DETERMINISTIC_LOCAL',
                                piiBytesSent: entry.piiBytesSent,
                                totalBytesSent: entry.totalBytesSent,
                                previousHash: `${entry.previousHash.slice(0, 16)}…`,
                                payloadSha256: `${entry.payloadSha256.slice(0, 24)}…`,
                              }}
                              result={entry.sanitizedPayloadJson || entry.sanitizedPayloadPreview}
                            />
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'RED_TEAM' && (
              <RedTeamProofPanel
                chainVerification={chainVerification}
                isTamperSimulated={isTamperSimulated}
                lastInjectionEvidence={lastInjectionEvidence}
                onRunPromptInjectionAttack={onRunPromptInjectionAttack}
                onRecordPhiExfilBlocked={onRecordPhiExfilBlocked}
                onTriggerTamperTest={onTriggerTamperTest}
                onRestoreVerifiedChain={onRestoreVerifiedChain}
                onLaunchDoctorsTableChallenge={onLaunchDoctorsTableChallenge}
              />
            )}

            {activeTab === 'AUDIT_TABLE' && (
              <div className="overflow-hidden rounded-[14px] border border-[var(--color-rule)]">
                <div className="clinical-scroll max-h-[248px] overflow-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="sticky top-0 border-b border-[var(--color-rule)] bg-[var(--color-paper)] text-xs font-medium text-[var(--color-ink-muted)]">
                      <tr>
                        <th className="px-3 py-2">Seq</th>
                        <th className="px-3 py-2">Time</th>
                        <th className="px-3 py-2">Device</th>
                        <th className="px-3 py-2">Operation</th>
                        <th className="px-3 py-2">Where</th>
                        <th className="px-3 py-2 text-right">Personal data</th>
                        <th className="px-3 py-2 text-right">Wire size</th>
                        <th className="px-3 py-2">SHA-256</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-rule)] bg-[var(--color-surface)] tabular-mono">
                      {logs.map((entry) => (
                        <tr key={entry.id} className="hover:bg-[var(--color-surface-tint)]/60">
                          <td className="px-3 py-2 font-medium text-[var(--color-ink)]">
                            #{entry.sequenceNumber}
                          </td>
                          <td className="px-3 py-2 text-[var(--color-ink-muted)]">
                            {formatTimeStamp(entry.timestamp)}
                          </td>
                          <td className="px-3 py-2 font-sans text-[var(--color-ink)]">
                            {entry.platform}
                          </td>
                          <td className="px-3 py-2 font-medium text-[var(--color-ink)]">
                            {entry.operation}
                          </td>
                          <td className="px-3 py-2 font-sans">
                            <Badge tone={entry.mode === 'IN_CLOUD' ? 'warning' : 'success'} size="sm">
                              {entry.mode === 'IN_CLOUD' ? 'Cloud' : 'On device'}
                            </Badge>
                          </td>
                          <td className="px-3 py-2 text-right font-medium text-[var(--color-accent-deep)]">
                            {entry.piiBytesSent} B
                          </td>
                          <td className="px-3 py-2 text-right text-[var(--color-ink)]">
                            {formatBytes(entry.totalBytesSent)}
                          </td>
                          <td className="px-3 py-2 text-[var(--color-ink-muted)]">
                            {entry.payloadSha256.slice(0, 14)}…
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
