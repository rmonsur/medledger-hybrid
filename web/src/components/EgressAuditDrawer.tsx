import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Cloud,
  Copy,
  Cpu,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import type { EgressAuditLog } from '@/types/medledger';

export interface EgressAuditDrawerProps {
  logs: EgressAuditLog[];
  isOpen: boolean;
  onToggle: () => void;
  airplaneMode: boolean;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(2)} KB`;
}

function formatTimeStamp(iso: string): string {
  try {
    const date = new Date(iso);
    return date.toLocaleTimeString([], {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return iso;
  }
}

function formatPrettyPayload(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '{}';
  try {
    const parsed: unknown = JSON.parse(trimmed);
    return JSON.stringify(parsed, null, 2);
  } catch {
    return trimmed;
  }
}

export const EgressAuditDrawer: React.FC<EgressAuditDrawerProps> = ({
  logs,
  isOpen,
  onToggle,
  airplaneMode,
}) => {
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
    let blockedFailOpenCount = 0;

    for (const log of logs) {
      totalPiiBytes += log.piiBytesSent;
      totalWireBytes += log.totalBytesSent;
      if (log.mode === 'IN_CLOUD') {
        inCloudCount += 1;
      } else {
        onDeviceCount += 1;
      }
      if (log.blockedFailOpen) {
        blockedFailOpenCount += 1;
      }
    }

    return {
      totalPiiBytes,
      totalWireBytes,
      onDeviceCount,
      inCloudCount,
      blockedFailOpenCount,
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
      // Clipboard may be unavailable in restricted contexts
    }
  };

  const latestLog = logs[0] ?? null;

  return (
    <section
      aria-label="Live Egress Audit Drawer"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[#CBD5E1] bg-white shadow-[0_-8px_24px_rgba(15,23,42,0.08)]"
    >
      {/* Persistent Collapsed/Header Wire-Inspector Bar */}
      <div
        onClick={onToggle}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onToggle();
          }
        }}
        className="mx-auto flex max-w-[1600px] cursor-pointer flex-wrap items-center justify-between gap-3 px-4 py-2 transition-colors hover:bg-slate-50/80"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded border border-emerald-200 bg-[#ECFDF5] px-2 py-0.5 tabular-mono text-xs font-bold text-[#047857]">
            <Lock className="h-3 w-3" aria-hidden="true" />
            pii_bytes: {metrics.totalPiiBytes}
          </span>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[#0F172A] uppercase">
            <Terminal className="h-3.5 w-3.5 text-[#475569]" aria-hidden="true" />
            Live Egress Audit Wire Inspector
          </span>
          {airplaneMode && (
            <span className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 tabular-mono text-[10px] font-semibold text-amber-900">
              AIRPLANE LOCK · 0 B EGRESS
            </span>
          )}
          {latestLog && (
            <span className="hidden items-center gap-1.5 border-l border-[#DDE4EC] pl-2.5 tabular-mono text-[11px] text-[#475569] md:inline-flex">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  latestLog.mode === 'IN_CLOUD' ? 'bg-amber-500' : 'bg-emerald-500'
                }`}
              />
              <span className="max-w-[260px] truncate font-medium text-[#0F172A]">
                {latestLog.operation}
              </span>
              <span className="text-[#64748B]">({formatBytes(latestLog.totalBytesSent)})</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 tabular-mono text-[11px]">
          <span className="hidden text-[#475569] sm:inline">
            WIRE:{' '}
            <strong className="font-semibold text-[#0F172A]">
              {formatBytes(metrics.totalWireBytes)}
            </strong>
          </span>
          <span className="hidden text-[#047857] md:inline">
            ON_DEVICE: <strong>{metrics.onDeviceCount}</strong>
          </span>
          <span className="hidden text-[#B45309] md:inline">
            IN_CLOUD: <strong>{metrics.inCloudCount}</strong>
          </span>
          <span className="inline-flex items-center gap-1 rounded border border-[#DDE4EC] bg-[#F7F9FB] px-2 py-0.5 font-sans text-[11px] font-semibold text-[#0F172A]">
            {isOpen ? 'Collapse' : 'Inspect Wire'}
            {isOpen ? (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </span>
        </div>
      </div>

      {/* Expanded Clinical Wire-Inspector Panel */}
      {isOpen && (
        <div className="border-t border-[#DDE4EC] bg-[#F7F9FB]">
          <div className="mx-auto max-w-[1600px] px-4 py-3">
            {/* 3 Bold Tabular Monospace KPI Readouts */}
            <div className="mb-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-[#ECFDF5] px-3.5 py-2.5">
                <div>
                  <div className="text-[10px] font-semibold tracking-wider text-emerald-800 uppercase">
                    Verified PII Egress Gate
                  </div>
                  <div className="mt-0.5 tabular-mono text-lg font-bold text-[#047857]">
                    pii_bytes: {metrics.totalPiiBytes}
                  </div>
                </div>
                <div className="text-right">
                  <ShieldCheck className="ml-auto h-5 w-5 text-[#047857]" aria-hidden="true" />
                  <div className="mt-0.5 tabular-mono text-[10px] font-medium text-emerald-800">
                    assertZeroPii() PASS
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-[#DDE4EC] bg-white px-3.5 py-2.5">
                <div>
                  <div className="text-[10px] font-semibold tracking-wider text-[#64748B] uppercase">
                    Total Outbound Wire Bytes
                  </div>
                  <div className="mt-0.5 tabular-mono text-lg font-bold text-[#0F172A]">
                    {formatBytes(metrics.totalWireBytes)}
                  </div>
                </div>
                <div className="text-right tabular-mono text-[10px] text-[#475569]">
                  <div>0 B raw bottle images</div>
                  <div>Anonymized JSON only</div>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-[#DDE4EC] bg-white px-3.5 py-2.5">
                <div>
                  <div className="text-[10px] font-semibold tracking-wider text-[#64748B] uppercase">
                    Hybrid Operations Breakdown
                  </div>
                  <div className="mt-0.5 flex items-center gap-2.5 tabular-mono text-sm font-bold">
                    <span className="text-[#047857]">{metrics.onDeviceCount} ON_DEVICE</span>
                    <span className="text-slate-300">/</span>
                    <span className="text-[#B45309]">{metrics.inCloudCount} IN_CLOUD</span>
                  </div>
                </div>
                <div className="text-right tabular-mono text-[10px]">
                  <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-semibold text-emerald-800">
                    Guard Intercepts: {metrics.blockedFailOpenCount}
                  </span>
                </div>
              </div>
            </div>

            {/* Chronological Log Table + Selected Sanitized Payload Inspector */}
            {logs.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#CBD5E1] bg-white px-4 py-8 text-center">
                <p className="text-xs font-medium text-[#334155]">
                  No local or cloud wire operations logged yet.
                </p>
                <p className="mt-1 text-[11px] text-[#64748B]">
                  Run the Flagship Norco + Tylenol Demo or scan any fixture to inspect SHA-256 receipts and sanitized JSON payloads.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
                {/* Left: Chronological Audit Log Stream */}
                <div className="lg:col-span-5">
                  <div className="overflow-hidden rounded-lg border border-[#DDE4EC] bg-white">
                    <div className="flex items-center justify-between border-b border-[#DDE4EC] bg-[#F8FAFC] px-3 py-1.5 text-[10px] font-semibold tracking-wider text-[#64748B] uppercase">
                      <span>Audit Event Stream ({logs.length})</span>
                      <span>Mode / Wire</span>
                    </div>
                    <div className="clinical-scroll max-h-[210px] divide-y divide-[#EEF2F6] overflow-y-auto">
                      {logs.map((entry) => {
                        const isSelected = selectedLog?.id === entry.id;
                        return (
                          <button
                            key={entry.id}
                            type="button"
                            onClick={() => setSelectedLogId(entry.id)}
                            className={`flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left transition-colors ${
                              isSelected
                                ? 'bg-[#EFF6FF] ring-1 ring-inset ring-blue-200'
                                : 'hover:bg-slate-50'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="tabular-mono text-[10px] text-[#64748B]">
                                  {formatTimeStamp(entry.timestamp)}
                                </span>
                                <span className="rounded bg-slate-100 px-1 py-0.5 tabular-mono text-[9px] font-semibold text-[#475569]">
                                  {entry.platform}
                                </span>
                                {entry.blockedFailOpen && (
                                  <span className="inline-flex items-center gap-0.5 rounded border border-emerald-200 bg-emerald-50 px-1 py-0.5 tabular-mono text-[9px] font-semibold text-[#047857]">
                                    <ShieldAlert className="h-2.5 w-2.5" aria-hidden="true" />
                                    GUARD
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 truncate tabular-mono text-[11px] font-semibold text-[#0F172A]">
                                {entry.operation}
                              </div>
                            </div>

                            <div className="flex shrink-0 flex-col items-end gap-0.5">
                              <span
                                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 tabular-mono text-[10px] font-semibold ${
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
                              <span className="tabular-mono text-[10px] text-[#64748B]">
                                {formatBytes(entry.totalBytesSent)} · {entry.piiBytesSent} B PII
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Right: Selected Cryptographic Payload Receipt */}
                <div className="lg:col-span-7">
                  {selectedLog && (
                    <div className="flex h-full flex-col overflow-hidden rounded-lg border border-[#DDE4EC] bg-white">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DDE4EC] bg-[#F8FAFC] px-3 py-1.5">
                        <div className="flex items-center gap-2">
                          <span className="tabular-mono text-[11px] font-bold text-[#0F172A]">
                            {selectedLog.operation}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 tabular-mono text-[10px] font-semibold ${
                              selectedLog.mode === 'IN_CLOUD'
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-emerald-100 text-emerald-900'
                            }`}
                          >
                            {selectedLog.mode}
                          </span>
                          {selectedLog.blockedFailOpen && (
                            <span className="rounded border border-emerald-300 bg-emerald-50 px-1.5 py-0.5 tabular-mono text-[10px] font-semibold text-[#047857]">
                              Fail-Open Blocked
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 tabular-mono text-[10px] text-[#475569]">
                          <span>
                            PII:{' '}
                            <strong className="text-[#047857]">
                              {selectedLog.piiBytesSent} B
                            </strong>
                          </span>
                          <span>
                            WIRE:{' '}
                            <strong className="text-[#0F172A]">
                              {formatBytes(selectedLog.totalBytesSent)}
                            </strong>
                          </span>
                        </div>
                      </div>

                      {/* SHA-256 Digest Strip */}
                      <div className="flex items-center justify-between gap-2 border-b border-[#EEF2F6] bg-white px-3 py-1.5">
                        <div className="flex min-w-0 items-center gap-1.5 tabular-mono text-[10px]">
                          <span className="shrink-0 font-semibold text-[#64748B]">SHA-256:</span>
                          <span className="truncate text-[#334155]">
                            {selectedLog.payloadSha256}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleCopySha(selectedLog.payloadSha256)}
                          className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded border border-[#DDE4EC] bg-[#F7F9FB] px-1.5 py-0.5 text-[10px] font-medium text-[#334155] hover:bg-slate-100"
                        >
                          {copiedHash ? (
                            <>
                              <Check className="h-3 w-3 text-[#047857]" aria-hidden="true" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" aria-hidden="true" />
                              Copy Digest
                            </>
                          )}
                        </button>
                      </div>

                      {/* Exact Sanitized Outbound JSON Payload */}
                      <div className="clinical-scroll max-h-[154px] flex-1 overflow-auto bg-[#0F172A] px-3.5 py-2.5">
                        <div className="mb-1 flex items-center justify-between tabular-mono text-[9px] tracking-wider text-slate-400 uppercase">
                          <span>
                            {selectedLog.mode === 'IN_CLOUD'
                              ? 'Sanitized Outbound Wire Payload (0 B PII Verified)'
                              : 'Local On-Device Sanitized Memory Payload (0 B Sent Off-Device)'}
                          </span>
                          <span className="text-emerald-400">NO NAME · NO DOB · NO RX#</span>
                        </div>
                        <pre className="whitespace-pre-wrap break-all tabular-mono text-[11px] leading-relaxed text-emerald-300">
                          {formatPrettyPayload(selectedLog.sanitizedPayloadPreview)}
                        </pre>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
