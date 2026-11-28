import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Link2,
  ShieldCheck,
} from 'lucide-react';
import { ModelOrchestraBar } from '@/components/ModelOrchestraBar';
import { RedTeamProofPanel } from '@/components/RedTeamProofPanel';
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

function formatValidJson(log: EgressAuditLog): string {
  const source = log.sanitizedPayloadJson || log.sanitizedPayloadPreview || '{}';
  try {
    const parsed: unknown = JSON.parse(source);
    return JSON.stringify(parsed, null, 2);
  } catch {
    return source;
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
}) => {
  const [activeTab, setActiveTab] = useState<DrawerTab>('WIRE_LOGS');
  const [selectedLogId, setSelectedLogId] = useState<string | null>(null);
  const [copiedHash, setCopiedHash] = useState(false);

  useEffect(() => {
    if (logs.length === 0) {
      setSelectedLogId(null);
      return;
    }
    if (!selectedLogId || !logs.some((log) => log.id === selectedLogId)) {
      setSelectedLogId(logs[0].id);
    }
  }, [logs, selectedLogId]);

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

  const selectedLog = useMemo(
    () => logs.find((l) => l.id === selectedLogId) ?? logs[0] ?? null,
    [logs, selectedLogId],
  );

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
        <div className="flex min-w-0 items-center gap-4">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-accent-deep)]">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--color-accent)]" strokeWidth={1.75} aria-hidden="true" />
            <span className="tabular-nums-strict">
              {metrics.totalPiiBytes} B personal data sent
            </span>
          </span>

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
                  {chainVerification.totalLinks > 0
                    ? ` (${chainVerification.totalLinks})`
                    : ''}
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
            {/* 3 Clean Sentence-Case Tabs */}
            <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label="Security proof sections"
                className="inline-flex rounded-[12px] bg-[var(--color-surface-tint)] p-1 text-xs font-medium"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'WIRE_LOGS'}
                  onClick={() => setActiveTab('WIRE_LOGS')}
                  className={`cursor-pointer rounded-[8px] px-3 py-1.5 transition-colors ${
                    activeTab === 'WIRE_LOGS'
                      ? 'bg-[var(--color-surface)] text-[var(--color-ink)] shadow-2xs'
                      : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                  }`}
                >
                  Wire firewall &amp; logs
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'RED_TEAM'}
                  onClick={() => setActiveTab('RED_TEAM')}
                  className={`cursor-pointer rounded-[8px] px-3 py-1.5 transition-colors ${
                    activeTab === 'RED_TEAM'
                      ? 'bg-[var(--color-danger)] text-white shadow-2xs'
                      : 'text-[var(--color-ink-muted)] hover:text-[var(--color-danger)]'
                  }`}
                >
                  Red-team safety lab
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'AUDIT_TABLE'}
                  onClick={() => setActiveTab('AUDIT_TABLE')}
                  className={`cursor-pointer rounded-[8px] px-3 py-1.5 transition-colors ${
                    activeTab === 'AUDIT_TABLE'
                      ? 'bg-[var(--color-surface)] text-[var(--color-ink)] shadow-2xs'
                      : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                  }`}
                >
                  Audit trail ({logs.length})
                </button>
              </div>

              <span className="tabular-mono text-xs text-[var(--color-ink-muted)]">
                Chain root:{' '}
                <strong
                  className={
                    chainBroken ? 'text-[var(--color-danger)]' : 'text-[var(--color-accent-deep)]'
                  }
                >
                  {chainVerification.rootHash.slice(0, 18)}…
                </strong>
              </span>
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

                {logs.length === 0 ? (
                  <p className="rounded-[12px] bg-[var(--color-surface-tint)] px-4 py-6 text-center text-xs text-[var(--color-ink-muted)]">
                    No operations logged yet. Run the demo or scan a label to inspect SHA-256 wire receipts.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
                    {/* Left: Chronological Hash-Chained Log List */}
                    <div className="overflow-hidden rounded-[12px] border border-[var(--color-rule)] bg-[var(--color-surface)] lg:col-span-5">
                      <div className="clinical-scroll max-h-[192px] divide-y divide-[var(--color-rule)] overflow-y-auto">
                        {logs.map((entry) => {
                          const isSelected = selectedLog?.id === entry.id;
                          const isBrokenLink =
                            chainBroken &&
                            chainVerification.brokenAtSequence === entry.sequenceNumber;
                          return (
                            <button
                              key={entry.id}
                              type="button"
                              onClick={() => setSelectedLogId(entry.id)}
                              className={`flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left transition-colors ${
                                isBrokenLink
                                  ? 'bg-[var(--color-danger-soft)]'
                                  : isSelected
                                    ? 'bg-[var(--color-accent-soft)]/70'
                                    : 'hover:bg-[var(--color-surface-tint)]'
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2 text-[11px] text-[var(--color-ink-muted)]">
                                  <span className="tabular-mono font-medium text-[var(--color-ink)]">
                                    #{entry.sequenceNumber}
                                  </span>
                                  <span className="tabular-mono">
                                    {formatTimeStamp(entry.timestamp)}
                                  </span>
                                  <span>{entry.platform}</span>
                                </div>
                                <div className="mt-0.5 truncate tabular-mono text-xs font-medium text-[var(--color-ink)]">
                                  {entry.operation}
                                </div>
                              </div>

                              <div className="shrink-0 text-right tabular-mono text-[11px]">
                                <div
                                  className={
                                    entry.mode === 'IN_CLOUD'
                                      ? 'font-medium text-[var(--color-warn)]'
                                      : 'font-medium text-[var(--color-accent-deep)]'
                                  }
                                >
                                  {entry.mode === 'IN_CLOUD' ? 'Cloud' : 'On device'}
                                </div>
                                <div className="text-[var(--color-ink-muted)]">
                                  {formatBytes(entry.totalBytesSent)}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Right: Valid JSON Payload + SHA-256 Chain Proof */}
                    <div className="lg:col-span-7">
                      {selectedLog && (
                        <div className="flex h-full flex-col overflow-hidden rounded-[12px] border border-[var(--color-rule)] bg-[var(--color-surface)]">
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-rule)] bg-[var(--color-surface-tint)] px-3 py-2">
                            <div className="flex items-center gap-2 text-xs">
                              <span className="tabular-mono font-medium text-[var(--color-ink)]">
                                #{selectedLog.sequenceNumber}
                              </span>
                              <span className="tabular-mono font-medium text-[var(--color-ink)]">
                                {selectedLog.operation}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleCopySha(selectedLog.payloadSha256)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-surface)] px-2 py-1 text-xs font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-paper)]"
                            >
                              {copiedHash ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-[var(--color-accent)]" strokeWidth={2} aria-hidden="true" />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                                  <span>Copy SHA-256</span>
                                </>
                              )}
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 border-b border-[var(--color-rule)] px-3 py-1.5 tabular-mono text-[11px] text-[var(--color-ink-muted)]">
                            <span>Prev {selectedLog.previousHash.slice(0, 14)}…</span>
                            <span>→</span>
                            <span className="text-[var(--color-accent-deep)]">
                              Hash {selectedLog.payloadSha256.slice(0, 18)}…
                            </span>
                            <span className="ml-auto text-[var(--color-accent-deep)]">
                              {selectedLog.piiBytesSent} B PII
                            </span>
                          </div>

                          <div className="clinical-scroll max-h-[144px] flex-1 overflow-auto bg-[var(--color-ink)] px-3.5 py-2.5">
                            <pre className="whitespace-pre-wrap break-words tabular-mono text-[11px] leading-relaxed text-[#A7F3D0]">
                              {formatValidJson(selectedLog)}
                            </pre>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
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
              />
            )}

            {activeTab === 'AUDIT_TABLE' && (
              <div className="overflow-hidden rounded-[12px] border border-[var(--color-rule)]">
                <div className="clinical-scroll max-h-[248px] overflow-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="sticky top-0 border-b border-[var(--color-rule)] bg-[var(--color-surface-tint)] text-xs font-medium text-[var(--color-ink-muted)]">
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
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                entry.mode === 'IN_CLOUD'
                                  ? 'bg-[var(--color-warn-soft)] text-[var(--color-warn)]'
                                  : 'bg-[var(--color-accent-soft)] text-[var(--color-accent-deep)]'
                              }`}
                            >
                              {entry.mode === 'IN_CLOUD' ? 'Cloud' : 'On device'}
                            </span>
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
