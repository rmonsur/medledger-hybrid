import React from 'react';
import { Cloud, Cpu, Lock, ShieldCheck } from 'lucide-react';
import { Badge, Card } from '@/components/affectui';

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
      <Card className="gap-1.5 rounded-[14px] !bg-[var(--color-warn-soft)] p-3 lg:col-span-4">
        <div className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--color-warn)]">
          <span className="inline-flex items-center gap-1.5">
            <Cpu className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            Stays in device memory
          </span>
          <Badge tone="warning" size="sm">
            Never uploaded
          </Badge>
        </div>
        <div className="tabular-mono text-xs font-medium text-[var(--color-ink)]">
          3.5 MB bottle photo + 6 personal fields
        </div>
        <div className="flex flex-wrap gap-1 pt-0.5">
          {['Name', 'DOB', 'Address', 'Phone', 'Prescriber', 'Rx #'].map((tag) => (
            <Badge
              key={tag}
              tone="neutral"
              size="sm"
              className="!bg-[var(--color-surface)] line-through decoration-[var(--color-danger)]"
            >
              {tag}
            </Badge>
          ))}
        </div>
      </Card>

      {/* Zone 2: Zero-Egress Firewall Boundary */}
      <Card className="items-center justify-center gap-1 rounded-[14px] !bg-[var(--color-accent-soft)] p-3 text-center lg:col-span-3">
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-accent-deep)]">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--color-accent)]" strokeWidth={1.75} aria-hidden="true" />
          Zero-egress firewall
        </div>
        <Badge
          tone="success"
          size="md"
          icon={<Lock className="h-3 w-3" strokeWidth={2} aria-hidden="true" />}
          className="!bg-[var(--color-surface)] tabular-mono"
        >
          {totalPiiBytes} B personal data
        </Badge>
        <p className="text-[11px] text-[var(--color-accent-deep)]">
          Personal pixels dropped before network
        </p>
      </Card>

      {/* Zone 3: Outbound Cloud Wire */}
      <Card className="gap-1.5 rounded-[14px] !bg-[var(--color-paper)] p-3 lg:col-span-4">
        <div className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--color-ink)]">
          <span className="inline-flex items-center gap-1.5">
            <Cloud className="h-3.5 w-3.5 text-[var(--color-accent)]" strokeWidth={1.75} aria-hidden="true" />
            Sent over network
          </span>
          <Badge tone={airplaneMode ? 'warning' : 'success'} size="sm">
            {airplaneMode
              ? 'Offline locked'
              : totalWireBytes === 0
                ? '0 B sent'
                : `${formatBytes(totalWireBytes)} (${inCloudCount})`}
          </Badge>
        </div>
        <div className="tabular-mono text-xs font-medium text-[var(--color-ink)]">
          {totalWireBytes === 0
            ? '0 B sent (100% on-device)'
            : `${formatBytes(totalWireBytes)} generic ingredient JSON`}
        </div>
        <p className="truncate tabular-mono text-[11px] text-[var(--color-ink-muted)]">
          {latestGenericPayloadPreview ||
            'Only generic names (e.g. ["acetaminophen","hydrocodone"]) can reach FDA search.'}
        </p>
      </Card>
    </div>
  );
};
