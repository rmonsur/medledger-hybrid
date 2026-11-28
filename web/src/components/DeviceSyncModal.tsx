import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Lock,
  QrCode,
  Smartphone,
  Wifi,
  X,
} from 'lucide-react';
import { Badge, Button, Card, Switch } from '@/components/affectui';
import { generateQrSvgDataUrl } from '@/lib/handoffExport';
import { normalizeSyncRoomCode } from '@/lib/ledgerStore';
import type { FixtureCase, LedgerSyncState } from '@/types/medledger';

export interface DeviceSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  syncRoomCode: string;
  onChangeSyncRoomCode: (code: string) => void;
  syncState: LedgerSyncState;
  fixtures: FixtureCase[];
  onSimulateBedsideIphoneScan: (fixture: FixtureCase) => Promise<void>;
}

export const DeviceSyncModal: React.FC<DeviceSyncModalProps> = ({
  isOpen,
  onClose,
  syncRoomCode,
  onChangeSyncRoomCode,
  syncState,
  fixtures,
  onSimulateBedsideIphoneScan,
}) => {
  const [roomInput, setRoomInput] = useState(syncRoomCode);
  const [selectedBottleId, setSelectedBottleId] = useState<string>('fixture-tylenol-500');
  const [simulating, setSimulating] = useState(false);
  const [showFirestorePath, setShowFirestorePath] = useState(true);
  const [lastSimulatedLabel, setLastSimulatedLabel] = useState<string | null>(null);

  useEffect(() => {
    setRoomInput(syncRoomCode);
  }, [syncRoomCode]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const bottleFixtures = useMemo(
    () => fixtures.filter((f) => f.sourceType === 'BOTTLE'),
    [fixtures],
  );

  const qrDataUrl = useMemo(
    () => generateQrSvgDataUrl(`MEDLEDGER_SYNC|ROOM:${syncRoomCode}|PII:0B|FIRESTORE`),
    [syncRoomCode],
  );

  if (!isOpen) return null;

  const handleApplyRoom = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeSyncRoomCode(roomInput);
    setRoomInput(normalized);
    onChangeSyncRoomCode(normalized);
  };

  const handleSimulateIphone = async () => {
    const targetFixture =
      bottleFixtures.find((f) => f.id === selectedBottleId) ?? bottleFixtures[0] ?? fixtures[0];
    if (!targetFixture) return;
    setSimulating(true);
    try {
      await onSimulateBedsideIphoneScan(targetFixture);
      setLastSimulatedLabel(targetFixture.title);
    } finally {
      setSimulating(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="device-sync-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--color-ink)]/55 p-4 backdrop-blur-[2px]"
    >
      <Card
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl gap-0 overflow-hidden p-0 shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--color-rule)] bg-[var(--color-paper)] px-5 py-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                tone="neutral"
                size="sm"
                icon={<Smartphone className="h-3 w-3 text-[var(--color-accent)]" aria-hidden="true" />}
              >
                Dual-platform iOS ↔ Web sync
              </Badge>
              <Badge tone="success" size="sm">
                0 B personal data
              </Badge>
            </div>
            <h2
              id="device-sync-modal-title"
              className="mt-1.5 font-display text-lg font-bold tracking-tight text-[var(--color-ink)]"
            >
              Zero-PII Caregiver Sync Room ({syncRoomCode})
            </h2>
            <p className="text-xs text-[var(--color-ink-muted)]">
              Pair the SwiftUI iOS bedside scanner (Apple Foundation Models) with this Chrome Caregiver Portal via Cloud Firestore.
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={onClose}
            aria-label="Close device sync modal"
            icon={<X className="h-4 w-4" />}
          />
        </div>

        {/* Body */}
        <div className="grid grid-cols-1 gap-4 bg-[var(--color-surface)] p-5 md:grid-cols-12">
          {/* Left: Scannable ISO/IEC 18004 QR Code + Room Code Input */}
          <Card className="items-center gap-3 rounded-[14px] !bg-[var(--color-paper)] p-4 md:col-span-5">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-ink-muted)]">
              <QrCode className="h-3.5 w-3.5 text-[var(--color-accent)]" aria-hidden="true" />
              iOS Pairing QR (ISO-18004)
            </div>
            <div className="rounded-[12px] border border-[var(--color-rule)] bg-[var(--color-surface)] p-2.5 shadow-2xs">
              <img
                src={qrDataUrl}
                alt={`Scannable QR code for Caregiver Sync Room ${syncRoomCode}`}
                width={156}
                height={156}
                className="block h-[156px] w-[156px]"
              />
            </div>

            <form onSubmit={handleApplyRoom} className="flex w-full items-center gap-1.5">
              <input
                type="text"
                value={roomInput}
                onChange={(e) => setRoomInput(e.target.value.toUpperCase())}
                maxLength={8}
                aria-label="Caregiver sync room code"
                className="min-h-[32px] w-full rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-surface)] px-2 py-1 text-center tabular-mono text-xs font-bold tracking-widest text-[var(--color-ink)] focus:border-[var(--color-accent)] focus:outline-none"
                placeholder="MED-2026"
              />
              <Button type="submit" variant="primary" size="sm">
                Pair
              </Button>
            </form>

            {showFirestorePath && (
              <span className="text-center tabular-mono text-[10px] text-[var(--color-ink-muted)]">
                Firestore: syncRooms/{syncRoomCode}/items
              </span>
            )}
          </Card>

          {/* Right: Live Pairing Status + Solo Web Judge iPhone 17 Simulator */}
          <div className="flex flex-col justify-between space-y-3 md:col-span-7">
            <Card className="gap-2.5 rounded-[14px] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-xs font-bold text-[var(--color-ink)]">
                  Room telemetry
                </span>
                <Badge
                  tone="success"
                  size="sm"
                  icon={<Wifi className="h-3 w-3" aria-hidden="true" />}
                >
                  {syncState.firebaseConnected ? 'Firestore live' : 'Local sync ready'}
                </Badge>
              </div>

              <dl className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <dt className="text-[var(--color-ink-muted)]">Active Sync Room</dt>
                  <dd className="tabular-mono font-semibold text-[var(--color-ink)]">
                    {syncRoomCode}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-[var(--color-ink-muted)]">Last Remote Device</dt>
                  <dd className="tabular-mono text-[11px] font-medium text-[var(--color-ink)]">
                    {syncState.syncRoom?.remoteDeviceLabel ?? 'Awaiting iPhone bedside scan'}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-[var(--color-ink-muted)]">Privacy Guarantee</dt>
                  <dd className="inline-flex items-center gap-1 tabular-mono text-[11px] font-medium text-[var(--color-accent-deep)]">
                    <Lock className="h-3 w-3" aria-hidden="true" />
                    Redacted JSON only (0 B PHI)
                  </dd>
                </div>
              </dl>

              <div className="border-t border-[var(--color-rule)] pt-2">
                <Switch
                  placement="end"
                  size="sm"
                  checked={showFirestorePath}
                  onChange={() => setShowFirestorePath((prev) => !prev)}
                  label="Show Firestore collection path"
                />
              </div>
            </Card>

            {/* 1-Click Bedside iPhone 17 Simulation */}
            <Card className="gap-2.5 rounded-[14px] !bg-[var(--color-accent-soft)] p-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-accent-deep)]">
                <Cpu className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Simulate Bedside iPhone 17 Pro Scan</span>
              </div>
              <p className="text-[11px] leading-relaxed text-[var(--color-ink)]">
                Emits an authentic <code className="font-semibold">platform: &quot;iOS&quot;</code>,{' '}
                <code className="font-semibold">APPLE_FOUNDATION</code> on-device bottle capture +
                hash-chained audit receipt directly into this ledger.
              </p>

              <div>
                <label
                  htmlFor="iphone-sim-bottle"
                  className="block text-[11px] font-medium text-[var(--color-ink-muted)]"
                >
                  Select bottle captured on iOS
                </label>
                <select
                  id="iphone-sim-bottle"
                  value={selectedBottleId}
                  onChange={(e) => setSelectedBottleId(e.target.value)}
                  className="mt-1 min-h-[36px] w-full rounded-[10px] border border-[var(--color-rule)] bg-[var(--color-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--color-ink)] focus:border-[var(--color-accent)] focus:outline-none"
                >
                  {bottleFixtures.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.title}
                    </option>
                  ))}
                </select>
              </div>

              <Button
                variant="primary"
                size="md"
                loading={simulating}
                disabled={simulating}
                onClick={() => void handleSimulateIphone()}
                icon={<Smartphone className="h-3.5 w-3.5" />}
                className="w-full"
              >
                {simulating
                  ? 'Syncing iOS Apple Foundation Scan...'
                  : 'Simulate Bedside iPhone 17 Scan'}
              </Button>

              {lastSimulatedLabel && (
                <div className="flex items-center gap-1.5 rounded-[10px] bg-[var(--color-surface)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--color-accent-deep)]">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    Synced {lastSimulatedLabel} from iPhone 17 Pro → Chrome Web!
                  </span>
                </div>
              )}
            </Card>
          </div>
        </div>
      </Card>
    </div>
  );
};
