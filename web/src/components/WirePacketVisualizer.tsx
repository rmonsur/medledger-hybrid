import React from 'react';
import { Cloud, Cpu, Lock, ShieldCheck } from 'lucide-react';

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
    <div className="grid grid-cols-1 items-stretch gap-3 lg:grid-cols-11">
      {/* Zone 1: Local Device RAM */}
      <div className="rounded-[12px] bg-[var(--color-warn-soft)] p-3 lg:col-span-4">
        <div className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--color-warn)]">
          <span className="inline-flex items-center gap-1.5">
            <Cpu className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            Stays in device memory
          </span>
          <span>Never uploaded</span>
        </div>
        <div className="mt-1.5 tabular-mono text-xs font-medium text-[var(--color-ink)]">
          3.5 MB bottle photo + 6 personal fields
        </div>
        <div className="mt-2 flex flex-wrap gap-1 text-[11px] text-[var(--color-warn)]">
          {['Name', 'DOB', 'Address', 'Phone', 'Prescriber', 'Rx #'].map((tag) => (
            <span
              key={tag}
              className="rounded-full bg-[var(--color-surface)] px-2 py-0.5 line-through decoration-[var(--color-danger)]"
            >
              {tag}
            </span>
          ))}
        </div>
      </div>

      {/* Zone 2: Zero-Egress Firewall Boundary */}
      <div className="flex flex-col items-center justify-center rounded-[12px] border border-[var(--color-accent)]/35 bg-[var(--color-accent-soft)] px-3 py-2.5 text-center lg:col-span-3">
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-accent-deep)]">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--color-accent)]" strokeWidth={1.75} aria-hidden="true" />
          Zero-egress firewall
        </div>
        <div className="mt-1 inline-flex items-center gap-1 tabular-mono text-xs font-medium text-[var(--color-ink)]">
          <Lock className="h-3 w-3 text-[var(--color-accent)]" strokeWidth={2} aria-hidden="true" />
          <span>{totalPiiBytes} B personal data</span>
        </div>
        <p className="mt-0.5 text-[11px] text-[var(--color-accent-deep)]">
          Personal pixels dropped before network
        </p>
      </div>

      {/* Zone 3: Outbound Cloud Wire */}
      <div className="rounded-[12px] bg-[var(--color-surface-tint)] p-3 lg:col-span-4">
        <div className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--color-ink)]">
          <span className="inline-flex items-center gap-1.5">
            <Cloud className="h-3.5 w-3.5 text-[var(--color-accent)]" strokeWidth={1.75} aria-hidden="true" />
            Sent over network
          </span>
          <span className="tabular-mono text-[var(--color-accent-deep)]">
            {airplaneMode
              ? 'Offline locked'
              : totalWireBytes === 0
                ? '0 B sent'
                : `${formatBytes(totalWireBytes)} (${inCloudCount})`}
          </span>
        </div>
        <div className="mt-1.5 tabular-mono text-xs font-medium text-[var(--color-ink)]">
          {totalWireBytes === 0
            ? '0 B sent (100% on-device)'
            : `${formatBytes(totalWireBytes)} generic ingredient JSON`}
        </div>
        <p className="mt-1 truncate tabular-mono text-[11px] text-[var(--color-ink-muted)]">
          {latestGenericPayloadPreview ||
            'Only generic names (e.g. ["acetaminophen","hydrocodone"]) can reach FDA search.'}
        </p>
      </div>
    </div>
  );
};
