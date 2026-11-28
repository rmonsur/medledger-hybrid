import React from 'react';
import { ArrowRight, Cloud, Cpu, Lock, ShieldCheck } from 'lucide-react';

export interface WirePacketVisualizerProps {
  totalWireBytes: number;
  totalPiiBytes: number;
  inCloudCount: number;
  airplaneMode: boolean;
  latestGenericPayloadPreview?: string;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(2)} KB`;
}

export const WirePacketVisualizer: React.FC<WirePacketVisualizerProps> = ({
  totalWireBytes,
  totalPiiBytes,
  inCloudCount,
  airplaneMode,
  latestGenericPayloadPreview,
}) => {
  return (
    <div className="grid grid-cols-1 items-stretch gap-2.5 lg:grid-cols-11">
      {/* Zone 1: Local Browser RAM */}
      <div className="rounded-lg border border-amber-200 bg-[#FFFBEB]/80 p-3 lg:col-span-4">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-bold tracking-wider text-[#B45309] uppercase">
            <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
            Local Browser RAM Only
          </span>
          <span className="rounded bg-amber-100 px-1.5 py-0.5 tabular-mono text-[9px] font-bold text-amber-900">
            NEVER TRANSMITTED
          </span>
        </div>
        <div className="mt-1.5 tabular-mono text-xs font-bold text-[#0F172A]">
          3.5 MB Bottle Photo + 6 PHI Fields
        </div>
        <div className="mt-1.5 flex flex-wrap gap-1 tabular-mono text-[9px] text-amber-900">
          {['NAME', 'DOB', 'ADDRESS', 'PHONE', 'PRESCRIBER', 'RX# / MRN'].map((tag) => (
            <span
              key={tag}
              className="rounded border border-amber-300/80 bg-white px-1.5 py-0.5 line-through decoration-rose-500 decoration-2"
            >
              {tag}
            </span>
          ))}
        </div>
      </div>

      {/* Zone 2: Zero-Egress Firewall Boundary */}
      <div className="flex flex-col items-center justify-center rounded-lg border-2 border-emerald-400 bg-[#ECFDF5] px-3 py-2.5 text-center lg:col-span-3">
        <div className="inline-flex items-center gap-1.5 tabular-mono text-[11px] font-bold text-[#047857]">
          <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
          ZERO-EGRESS FIREWALL
        </div>
        <div className="mt-1 flex items-center gap-1.5 tabular-mono text-[10px] font-bold text-[#0F172A]">
          <Lock className="h-3 w-3 text-[#047857]" aria-hidden="true" />
          <span>PHI DROPPED · pii_bytes: {totalPiiBytes}</span>
        </div>
        <div className="mt-1 inline-flex items-center gap-1 tabular-mono text-[9px] text-emerald-800">
          <span>assertZeroPii()</span>
          <ArrowRight className="h-2.5 w-2.5" aria-hidden="true" />
          <span>SHA-256 Chain</span>
        </div>
      </div>

      {/* Zone 3: Outbound Cloud Wire */}
      <div className="rounded-lg border border-[#DDE4EC] bg-white p-3 lg:col-span-4">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-bold tracking-wider text-[#1D4ED8] uppercase">
            <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
            Outbound Cloud Wire
          </span>
          <span
            className={`rounded px-1.5 py-0.5 tabular-mono text-[9px] font-bold ${
              airplaneMode
                ? 'bg-amber-100 text-amber-900'
                : totalWireBytes === 0
                  ? 'bg-emerald-100 text-[#047857]'
                  : 'bg-blue-100 text-[#1D4ED8]'
            }`}
          >
            {airplaneMode
              ? 'AIRPLANE LOCKED'
              : totalWireBytes === 0
                ? '0 B EGRESS'
                : `${formatBytes(totalWireBytes)} · ${inCloudCount} OP${inCloudCount === 1 ? '' : 'S'}`}
          </span>
        </div>
        <div className="mt-1.5 tabular-mono text-xs font-bold text-[#0F172A]">
          {totalWireBytes === 0
            ? '0 B Sent (100% On-Device Execution)'
            : `${formatBytes(totalWireBytes)} Anonymized Generic Pairs JSON`}
        </div>
        <div className="mt-1 truncate tabular-mono text-[10px] text-[#475569]">
          {latestGenericPayloadPreview ||
            'Only sanitized generic compound arrays (e.g. ["acetaminophen","hydrocodone"]) may cross wire.'}
        </div>
      </div>
    </div>
  );
};
