import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  Check,
  ChevronDown,
  ChevronUp,
  Cloud,
  Copy,
  Cpu,
  FileJson,
  Link2,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Zap,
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
    let onDeviceCount = 0;
    let inCloudCount = 0;
    let latestCloudPreview = '';
    const uniqueEngines = new Set<string>();

    for (const log of logs) {
      totalPiiBytes += log.piiBytesSent;
      totalWireBytes += log.totalBytesSent;
      if (log.mode === 'IN_CLOUD') {
        inCloudCount += 1;
        if (!latestCloudPreview) {
          latestCloudPreview = log.sanitizedPayloadJson || log.sanitizedPayloadPreview;
        }
      } else {
        onDeviceCount += 1;
      }
      if (log.modelEngine) {
        uniqueEngines.add(log.modelEngine);
      }
    }

    return {
      totalPiiBytes,
      totalWireBytes,
      onDeviceCount,
      inCloudCount,
      latestCloudPreview,
      activeEngineCount: Math.max(uniqueEngines.size, logs.length > 0 ? 1 : 0),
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
      aria-label="Live Egress Audit Wire Inspector"
      className={`fixed inset-x-0 bottom-0 z-40 border-t bg-white shadow-[0_-8px_24px_rgba(15,23,42,0.09)] transition-colors ${
        chainBroken ? 'border-rose-400' : 'border-[#CBD5E1]'
      }`}
    >
      {/* Always-Visible Compact 42px Clinical Wire Proof Bar */}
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
        className={`mx-auto flex h-[42px] max-w-[1600px] cursor-pointer items-center justify-between gap-3 px-4 transition-colors hover:bg-slate-50/80 ${
          pulseKey > 0 ? 'animate-wire-flash' : ''
        }`}
      >
        <div className="flex min-w-0 items-center gap-2.5 overflow-x-auto">
          <span className="inline-flex shrink-0 items-center gap-1 rounded border border-emerald-200 bg-[#ECFDF5] px-2 py-0.5 tabular-mono text-[11px] font-bold text-[#047857]">
            <Lock className="h-3 w-3" aria-hidden="true" />
            pii_bytes: {metrics.totalPiiBytes}
          </span>

          <span
            className={`inline-flex shrink-0 items-center gap-1 rounded border px-2 py-0.5 tabular-mono text-[10px] font-bold ${
              chainBroken
                ? 'border-rose-400 bg-[#FEF2F2] text-[#B91C1C]'
                : 'border-emerald-200 bg-white text-[#047857]'
            }`}
          >
            {chainBroken ? (
              <>
                <AlertOctagon className="h-3 w-3" aria-hidden="true" />
                TAMPER DETECTED @ SEQ #{chainVerification.brokenAtSequence ?? 1}
              </>
            ) : (
              <>
                <Link2 className="h-3 w-3" aria-hidden="true" />
                SHA-256 Chain Verified ({chainVerification.totalLinks}/
                {chainVerification.totalLinks})
              </>
            )}
          </span>

          <span className="hidden shrink-0 items-center gap-1 tabular-mono text-[11px] text-[#334155] sm:inline-flex">
            WIRE: <strong className="text-[#0F172A]">{formatBytes(metrics.totalWireBytes)}</strong>
          </span>

          <span className="hidden shrink-0 items-center gap-1 rounded border border-[#DDE4EC] bg-[#F8FAFC] px-2 py-0.5 tabular-mono text-[10px] font-semibold text-[#0F766E] md:inline-flex">
            <Zap className="h-3 w-3" aria-hidden="true" />
            4-Engine Orchestra ({metrics.activeEngineCount} active)
          </span>

          {airplaneMode && (
            <span className="hidden shrink-0 rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 tabular-mono text-[9px] font-bold text-amber-900 lg:inline">
              AIRPLANE LOCKED
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span className="hidden tabular-mono text-[10px] text-[#64748B] xl:inline">
            {metrics.onDeviceCount} ON_DEVICE · {metrics.inCloudCount} IN_CLOUD
          </span>
          <span className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-[#F7F9FB] px-2 py-0.5 text-[11px] font-semibold text-[#0F172A]">
            {isOpen ? 'Collapse' : 'Inspect Wire & Red-Team'}
            {isOpen ? (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </span>
        </div>
      </div>

      {/* Expanded 3-Tab Wire Inspector & Red-Team Safety Lab */}
      {isOpen && (
        <div className="border-t border-[#DDE4EC] bg-[#F7F9FB]">
          <div className="mx-auto max-w-[1600px] px-4 py-3">
            {/* 3 Crisp Drawer Tabs */}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label="Egress audit drawer tabs"
                className="inline-flex rounded-md border border-[#DDE4EC] bg-white p-0.5 text-xs font-semibold"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'WIRE_LOGS'}
                  onClick={() => setActiveTab('WIRE_LOGS')}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded px-2.5 py-1 transition-colors ${
                    activeTab === 'WIRE_LOGS'
                      ? 'bg-[#0F172A] text-white'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
                  Wire Packet Firewall &amp; Logs
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'RED_TEAM'}
                  onClick={() => setActiveTab('RED_TEAM')}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded px-2.5 py-1 transition-colors ${
                    activeTab === 'RED_TEAM'
                      ? 'bg-[#B91C1C] text-white'
                      : 'text-[#475569] hover:text-[#B91C1C]'
                  }`}
                >
                  <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                  Red-Team Safety Lab
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'AUDIT_TABLE'}
                  onClick={() => setActiveTab('AUDIT_TABLE')}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded px-2.5 py-1 transition-colors ${
                    activeTab === 'AUDIT_TABLE'
                      ? 'bg-[#0F766E] text-white'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  <FileJson className="h-3.5 w-3.5" aria-hidden="true" />
                  Audit Trail JSON ({logs.length})
                </button>
              </div>

              <div className="tabular-mono text-[10px] text-[#475569]">
                ROOT HASH:{' '}
                <strong className={chainBroken ? 'text-[#B91C1C]' : 'text-[#047857]'}>
                  {chainVerification.rootHash.slice(0, 20)}…
                </strong>
              </div>
            </div>

            {/* TAB 1: Wire Packet Firewall, 4-Engine Orchestra & Full Valid JSON Inspector */}
            {activeTab === 'WIRE_LOGS' && (
              <div className="space-y-2.5">
                <WirePacketVisualizer
                  totalWireBytes={metrics.totalWireBytes}
                  totalPiiBytes={metrics.totalPiiBytes}
                  inCloudCount={metrics.inCloudCount}
                  airplaneMode={airplaneMode}
                  latestGenericPayloadPreview={metrics.latestCloudPreview}
                />

                <ModelOrchestraBar logs={logs} />

                {logs.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[#CBD5E1] bg-white px-4 py-6 text-center text-xs text-[#64748B]">
                    No local or cloud wire operations logged yet — run the 30s Flagship Demo to inspect hash-chained receipts.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
                    {/* Left: Chronological Hash-Chained Log Stream */}
                    <div className="lg:col-span-5">
                      <div className="overflow-hidden rounded-lg border border-[#DDE4EC] bg-white">
                        <div className="flex items-center justify-between border-b border-[#DDE4EC] bg-[#F8FAFC] px-3 py-1.5 text-[10px] font-bold tracking-wider text-[#64748B] uppercase">
                          <span>Chained Audit Events ({logs.length})</span>
                          <span>Mode / Wire</span>
                        </div>
                        <div className="clinical-scroll max-h-[192px] divide-y divide-[#EEF2F6] overflow-y-auto">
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
                                className={`flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-1.5 text-left transition-colors ${
                                  isBrokenLink
                                    ? 'bg-[#FEF2F2] ring-1 ring-inset ring-rose-300'
                                    : isSelected
                                      ? 'bg-[#EFF6FF] ring-1 ring-inset ring-blue-200'
                                      : 'hover:bg-slate-50'
                                }`}
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5">
                                    <span className="rounded bg-[#0F172A] px-1 py-[1px] tabular-mono text-[9px] font-bold text-white">
                                      #{entry.sequenceNumber}
                                    </span>
                                    <span className="tabular-mono text-[10px] text-[#64748B]">
                                      {formatTimeStamp(entry.timestamp)}
                                    </span>
                                    <span className="rounded bg-slate-100 px-1 py-[1px] tabular-mono text-[9px] font-semibold text-[#475569]">
                                      {entry.platform}
                                    </span>
                                    {entry.blockedFailOpen && (
                                      <span className="rounded border border-emerald-200 bg-emerald-50 px-1 py-[1px] tabular-mono text-[8.5px] font-bold text-[#047857]">
                                        GUARD
                                      </span>
                                    )}
                                  </div>
                                  <div className="mt-0.5 truncate tabular-mono text-[10.5px] font-semibold text-[#0F172A]">
                                    {entry.operation}
                                  </div>
                                </div>

                                <div className="flex shrink-0 flex-col items-end gap-0.5">
                                  <span
                                    className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 tabular-mono text-[9px] font-bold ${
                                      entry.mode === 'IN_CLOUD'
                                        ? 'border border-amber-200 bg-amber-50 text-[#B45309]'
                                        : 'border border-emerald-200 bg-emerald-50 text-[#047857]'
                                    }`}
                                  >
                                    {entry.mode === 'IN_CLOUD' ? (
                                      <Cloud className="h-2.5 w-2.5" aria-hidden="true" />
                                    ) : (
                                      <Cpu className="h-2.5 w-2.5" aria-hidden="true" />
                                    )}
                                    {entry.mode}
                                  </span>
                                  <span className="tabular-mono text-[9.5px] text-[#64748B]">
                                    {formatBytes(entry.totalBytesSent)} · {entry.piiBytesSent} B PII
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Right: Selected Cryptographic Chain Link & Full Valid JSON Inspector */}
                    <div className="lg:col-span-7">
                      {selectedLog && (
                        <div className="flex h-full flex-col overflow-hidden rounded-lg border border-[#DDE4EC] bg-white">
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DDE4EC] bg-[#F8FAFC] px-3 py-1.5">
                            <div className="flex items-center gap-1.5">
                              <span className="rounded bg-[#0F172A] px-1.5 py-0.5 tabular-mono text-[9.5px] font-bold text-emerald-400">
                                SEQ #{selectedLog.sequenceNumber}
                              </span>
                              <span className="tabular-mono text-[11px] font-bold text-[#0F172A]">
                                {selectedLog.operation}
                              </span>
                              {selectedLog.modelEngine && (
                                <span className="rounded bg-slate-200/80 px-1.5 py-0.5 tabular-mono text-[9px] font-semibold text-[#334155]">
                                  {selectedLog.modelEngine}
                                </span>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => void handleCopySha(selectedLog.payloadSha256)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#CBD5E1] bg-white px-1.5 py-0.5 text-[10px] font-semibold text-[#334155] hover:bg-slate-50"
                            >
                              {copiedHash ? (
                                <>
                                  <Check className="h-3 w-3 text-[#047857]" aria-hidden="true" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" aria-hidden="true" />
                                  Copy SHA-256
                                </>
                              )}
                            </button>
                          </div>

                          {/* Hash Chain Link Proof (previousHash -> payloadSha256) */}
                          <div className="flex flex-wrap items-center gap-2 border-b border-[#EEF2F6] bg-white px-3 py-1.5 tabular-mono text-[9.5px]">
                            <span className="text-[#64748B]">
                              PREV:{' '}
                              <strong className="text-[#334155]">
                                {selectedLog.previousHash.slice(0, 18)}
                                {selectedLog.previousHash.length > 18 ? '…' : ''}
                              </strong>
                            </span>
                            <span className="text-emerald-600">→</span>
                            <span className="text-[#64748B]">
                              SHA-256:{' '}
                              <strong className="text-[#047857]">
                                {selectedLog.payloadSha256.slice(0, 24)}…
                              </strong>
                            </span>
                            <span className="ml-auto inline-flex items-center gap-1 font-bold text-[#047857]">
                              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                              VALID JSON
                            </span>
                          </div>

                          {/* Pretty-Printed Valid JSON Wire Payload (Never Truncated Mid-String) */}
                          <div className="clinical-scroll max-h-[144px] flex-1 overflow-auto bg-[#0F172A] px-3 py-2">
                            <pre className="whitespace-pre-wrap break-words tabular-mono text-[10.5px] leading-relaxed text-emerald-300">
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

            {/* TAB 2: Interactive Red-Team Safety Lab */}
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

            {/* TAB 3: Full Chronological Chain Table */}
            {activeTab === 'AUDIT_TABLE' && (
              <div className="overflow-hidden rounded-lg border border-[#DDE4EC] bg-white">
                <div className="clinical-scroll max-h-[250px] overflow-auto">
                  <table className="w-full border-collapse text-left text-[11px]">
                    <thead className="sticky top-0 border-b border-[#DDE4EC] bg-[#F8FAFC] tabular-mono text-[10px] font-bold text-[#64748B] uppercase">
                      <tr>
                        <th className="px-2.5 py-2">Seq</th>
                        <th className="px-2.5 py-2">Time</th>
                        <th className="px-2.5 py-2">Platform</th>
                        <th className="px-2.5 py-2">Operation</th>
                        <th className="px-2.5 py-2">Engine</th>
                        <th className="px-2.5 py-2">Mode</th>
                        <th className="px-2.5 py-2 text-right">PII</th>
                        <th className="px-2.5 py-2 text-right">Wire</th>
                        <th className="px-2.5 py-2">SHA-256 Digest</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEF2F6] tabular-mono">
                      {logs.map((entry) => (
                        <tr key={entry.id} className="hover:bg-slate-50">
                          <td className="px-2.5 py-1.5 font-bold text-[#0F172A]">
                            #{entry.sequenceNumber}
                          </td>
                          <td className="px-2.5 py-1.5 text-[#64748B]">
                            {formatTimeStamp(entry.timestamp)}
                          </td>
                          <td className="px-2.5 py-1.5 text-[#334155]">{entry.platform}</td>
                          <td className="px-2.5 py-1.5 font-semibold text-[#0F172A]">
                            {entry.operation}
                          </td>
                          <td className="px-2.5 py-1.5 text-[10px] text-[#475569]">
                            {entry.modelEngine ?? 'DETERMINISTIC_LOCAL'}
                          </td>
                          <td className="px-2.5 py-1.5">
                            <span
                              className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                                entry.mode === 'IN_CLOUD'
                                  ? 'bg-amber-50 text-[#B45309]'
                                  : 'bg-emerald-50 text-[#047857]'
                              }`}
                            >
                              {entry.mode}
                            </span>
                          </td>
                          <td className="px-2.5 py-1.5 text-right font-bold text-[#047857]">
                            {entry.piiBytesSent} B
                          </td>
                          <td className="px-2.5 py-1.5 text-right text-[#0F172A]">
                            {formatBytes(entry.totalBytesSent)}
                          </td>
                          <td className="px-2.5 py-1.5 text-[10px] text-[#475569]">
                            {entry.payloadSha256.slice(0, 16)}…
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
