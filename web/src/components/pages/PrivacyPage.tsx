import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  BarChart3,
  Check,
  Cloud,
  Copy,
  Cpu,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { Badge, Button, Card, SegmentedControl, ToolCallCard } from '@/components/affectui';
import {
  RedTeamProofPanel,
  type DoctorsTableChallengeOutcome,
} from '@/components/RedTeamProofPanel';
import { WirePacketVisualizer } from '@/components/WirePacketVisualizer';
import type { AuditChainVerification, EgressAuditLog } from '@/types/medledger';

export interface PrivacyPageProps {
  logs: EgressAuditLog[];
  chainVerification: AuditChainVerification;
  isTamperSimulated: boolean;
  lastInjectionEvidence: string[];
  airplaneMode: boolean;
  onRunPromptInjectionAttack: () => Promise<string[]>;
  onRecordPhiExfilBlocked: (violations: string[], blockedBytes: number) => Promise<void>;
  onTriggerTamperTest: () => Promise<void>;
  onRestoreVerifiedChain: () => void;
  onLaunchDoctorsTableChallenge: () => Promise<DoctorsTableChallengeOutcome>;
  onOpenBenchmark: () => void;
}

type PrivacyTab = 'PROOF' | 'RED_TEAM' | 'RECEIPTS';

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(2)} KB`;
}

export const PrivacyPage: React.FC<PrivacyPageProps> = ({
  logs,
  chainVerification,
  isTamperSimulated,
  lastInjectionEvidence,
  airplaneMode,
  onRunPromptInjectionAttack,
  onRecordPhiExfilBlocked,
  onTriggerTamperTest,
  onRestoreVerifiedChain,
  onLaunchDoctorsTableChallenge,
  onOpenBenchmark,
}) => {
  const [activeTab, setActiveTab] = useState<PrivacyTab>('PROOF');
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

    return { totalPiiBytes, totalWireBytes, inCloudCount, latestCloudPreview };
  }, [logs]);

  const chainBroken = !chainVerification.valid;

  const handleCopySha = async () => {
    try {
      await navigator.clipboard.writeText(chainVerification.rootHash);
      setCopiedHash(true);
      window.setTimeout(() => setCopiedHash(false), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <main className="editorial-container py-12 sm:py-16">
      {/* Editorial Hero */}
      <section className="max-w-[780px]">
        <Badge
          tone={chainBroken ? 'danger' : 'success'}
          size="md"
          icon={
            chainBroken ? (
              <AlertOctagon className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            ) : (
              <Lock className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            )
          }
        >
          Private by Default · 0 B Personal Data Sent
        </Badge>

        <h1
          className="mt-5 font-display font-bold tracking-tight text-[var(--color-ink)]"
          style={{ fontSize: 'var(--text-display)', lineHeight: 1.08 }}
        >
          Privacy is the default, not a feature toggle.
        </h1>

        <p className="mt-5 max-w-[62ch] text-[17px] leading-[1.65] text-[var(--color-ink-muted)] sm:text-[18px]">
          Every name, birthdate, phone number, Rx number, and bottle photograph stays inside your
          device. Inspect the live SHA-256 wire receipts below or try breaking our firewall yourself.
        </p>

        <div className="mt-8 flex flex-wrap items-center gap-3.5">
          <Button
            variant="primary"
            size="lg"
            onClick={() => setActiveTab('RED_TEAM')}
            icon={<ShieldCheck className="h-4 w-4" strokeWidth={2} />}
          >
            Try Break-It-Yourself sandbox
          </Button>
          <Button
            variant="secondary"
            size="lg"
            onClick={onOpenBenchmark}
            icon={<BarChart3 className="h-4 w-4" strokeWidth={1.75} />}
          >
            Inspect 218-artifact audit
          </Button>
        </div>
      </section>

      {/* Live Cryptographic Metric Strip */}
      <section className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-3">
        <Card className="p-6">
          <p className="text-sm font-medium text-[var(--color-ink-muted)]">Personal data transmitted</p>
          <p className="mt-1 font-display text-3xl font-bold tabular-nums-strict text-[var(--color-accent)]">
            {metrics.totalPiiBytes} B
          </p>
          <p className="text-sm text-[var(--color-ink-muted)]">
            Verified before any network socket opens
          </p>
        </Card>

        <Card className="p-6">
          <p className="text-sm font-medium text-[var(--color-ink-muted)]">SHA-256 audit chain</p>
          <p
            className={`mt-1 font-display text-3xl font-bold tabular-nums-strict ${
              chainBroken ? 'text-[var(--color-danger)]' : 'text-[var(--color-ink)]'
            }`}
          >
            {chainBroken ? 'Tamper flagged' : `${chainVerification.totalLinks} verified`}
          </p>
          <div className="mt-1 flex items-center gap-2">
            <span className="truncate tabular-mono text-xs text-[var(--color-ink-muted)]">
              {chainVerification.rootHash.slice(0, 18)}…
            </span>
            <button
              type="button"
              onClick={() => void handleCopySha()}
              className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[var(--color-accent)] hover:underline"
            >
              {copiedHash ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedHash ? 'Copied' : 'Copy'}
            </button>
          </div>
        </Card>

        <Card className="p-6">
          <p className="text-sm font-medium text-[var(--color-ink-muted)]">Cloud escalations</p>
          <p className="mt-1 font-display text-3xl font-bold tabular-nums-strict text-[var(--color-ink)]">
            {metrics.inCloudCount}
          </p>
          <p className="text-sm text-[var(--color-ink-muted)]">
            {formatBytes(metrics.totalWireBytes)} generic drug names only
          </p>
        </Card>
      </section>

      {/* Interactive Privacy Proof & Red-Team Workspace */}
      <section className="mt-12 border-t border-[var(--color-rule)] pt-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <SegmentedControl<PrivacyTab>
            variant="tray"
            size="md"
            kind="tabs"
            aria-label="Privacy verification tools"
            value={activeTab}
            onChange={setActiveTab}
            options={[
              { value: 'PROOF', label: 'Live wire proof' },
              { value: 'RED_TEAM', label: 'Break it yourself' },
              { value: 'RECEIPTS', label: `SHA-256 log (${logs.length})` },
            ]}
          />

          {isTamperSimulated && (
            <Button variant="secondary" size="sm" onClick={onRestoreVerifiedChain}>
              Restore verified chain
            </Button>
          )}
        </div>

        <div className="mt-7">
          {activeTab === 'PROOF' && (
            <div className="space-y-6">
              <WirePacketVisualizer
                totalWireBytes={metrics.totalWireBytes}
                totalPiiBytes={metrics.totalPiiBytes}
                inCloudCount={metrics.inCloudCount}
                airplaneMode={airplaneMode}
                latestGenericPayloadPreview={metrics.latestCloudPreview}
              />

              <Card className="p-7">
                <h2 className="font-display text-[20px] font-bold text-[var(--color-ink)]">
                  Recent verifiable receipts
                </h2>
                {logs.length === 0 ? (
                  <p className="mt-2 text-[15px] text-[var(--color-ink-muted)]">
                    No operations logged yet. Run a discharge or travel check to inspect live
                    cryptographic wire receipts here.
                  </p>
                ) : (
                  <div className="mt-4 space-y-3">
                    {logs.slice(0, 6).map((entry, idx) => {
                      const isCloud = entry.mode === 'IN_CLOUD';
                      const isBrokenLink =
                        chainBroken &&
                        chainVerification.brokenAtSequence === entry.sequenceNumber;
                      return (
                        <ToolCallCard
                          key={entry.id}
                          name={`#${entry.sequenceNumber} ${entry.operation}`}
                          summary={`${isCloud ? 'Cloud (generic only)' : 'On device'} · ${formatBytes(entry.totalBytesSent)} · ${entry.piiBytesSent} B PII`}
                          icon={
                            isCloud ? (
                              <Cloud className="h-4 w-4 text-[var(--color-warn)]" />
                            ) : (
                              <Cpu className="h-4 w-4 text-[var(--color-accent)]" />
                            )
                          }
                          status={isBrokenLink ? 'error' : 'success'}
                          defaultOpen={idx === 0}
                          maxCodeHeight={140}
                          args={{
                            platform: entry.platform,
                            mode: entry.mode,
                            piiBytesSent: entry.piiBytesSent,
                            totalBytesSent: entry.totalBytesSent,
                            payloadSha256: `${entry.payloadSha256.slice(0, 24)}…`,
                          }}
                          result={entry.sanitizedPayloadJson || entry.sanitizedPayloadPreview}
                        />
                      );
                    })}
                  </div>
                )}
              </Card>
            </div>
          )}

          {activeTab === 'RED_TEAM' && (
            <Card className="p-7">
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
            </Card>
          )}

          {activeTab === 'RECEIPTS' && (
            <Card className="overflow-hidden p-0">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[var(--color-rule)] bg-[var(--color-paper)] text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                      <th className="px-5 py-3.5">Seq</th>
                      <th className="px-4 py-3.5">Operation</th>
                      <th className="px-4 py-3.5">Execution</th>
                      <th className="px-4 py-3.5 text-right">Personal data</th>
                      <th className="px-4 py-3.5 text-right">Wire size</th>
                      <th className="px-5 py-3.5">SHA-256</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-rule)] tabular-mono">
                    {logs.map((entry) => (
                      <tr key={entry.id} className="hover:bg-[var(--color-paper)]/60">
                        <td className="px-5 py-3.5 font-semibold text-[var(--color-ink)]">
                          #{entry.sequenceNumber}
                        </td>
                        <td className="px-4 py-3.5 font-sans font-medium text-[var(--color-ink)]">
                          {entry.operation}
                        </td>
                        <td className="px-4 py-3.5 font-sans">
                          <Badge tone={entry.mode === 'IN_CLOUD' ? 'warning' : 'success'} size="sm">
                            {entry.mode === 'IN_CLOUD' ? 'Cloud' : 'On device'}
                          </Badge>
                        </td>
                        <td className="px-4 py-3.5 text-right font-semibold text-[var(--color-accent-deep)]">
                          {entry.piiBytesSent} B
                        </td>
                        <td className="px-4 py-3.5 text-right text-[var(--color-ink)]">
                          {formatBytes(entry.totalBytesSent)}
                        </td>
                        <td className="px-5 py-3.5 text-xs text-[var(--color-ink-muted)]">
                          {entry.payloadSha256.slice(0, 18)}…
                        </td>
                      </tr>
                    ))}
                    {logs.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-6 py-10 text-center font-sans text-[15px] text-[var(--color-ink-muted)]">
                          No receipts recorded yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
      </section>
    </main>
  );
};
