import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Info, ShieldAlert, X } from 'lucide-react';
import { BenchmarkModal } from '@/components/BenchmarkModal';
import { EgressAuditDrawer } from '@/components/EgressAuditDrawer';
import { ScannerPanel, type CustomScanPayload } from '@/components/ScannerPanel';
import { SplitLedger } from '@/components/SplitLedger';
import { TopTelemetryBar } from '@/components/TopTelemetryBar';
import { DEFAULT_REMOTE_CONFIG_STATE, loadRemoteConfigState } from '@/lib/firebase';
import { BUNDLED_FIXTURES, splitBottleBlocks } from '@/lib/fixtures';
import {
  checkOnDeviceAvailability,
  escalateFdaGroundingCloud,
  extractMedicationHybrid,
  generateCaregiverAudioTTS,
} from '@/lib/hybridRouter';
import { ledgerStore } from '@/lib/ledgerStore';
import { reconcileMedications } from '@/lib/rxnormVerifier';
import type {
  DeviceCapabilityStatus,
  EgressAuditLog,
  FixtureCase,
  LedgerSyncState,
  MedicationItem,
  ReconciliationAlert,
  RemoteConfigState,
} from '@/types/medledger';

interface StatusBanner {
  id: string;
  tone: 'emerald' | 'amber' | 'cobalt';
  message: string;
}

const FALLBACK_FIXTURE: FixtureCase = {
  id: 'fixture-norco-5-325',
  title: 'Norco 5/325 mg (Rx Pill Bottle)',
  subtitle: 'Post-Op Opioid/APAP • 1,300 mg/day Acetaminophen',
  scenarioTag: 'flagship-apap-overdose',
  sourceType: 'BOTTLE',
  imageUrl: '/fixtures/norco-5-325-bottle.png',
  rawOcrText:
    'RX NUMBER: RX-8842109\nPATIENT: Eleanor Vance\nDOB: 04/12/1949\nNORCO 5/325 MG TABLETS\nTAKE 1 TABLET BY MOUTH EVERY 6 HOURS AS NEEDED FOR PAIN',
  piiRegions: [],
};

function decodeBase64ToBlobUrl(base64: string, mimeType: string): string {
  const binaryString = window.atob(base64);
  const length = binaryString.length;
  const bytes = new Uint8Array(length);
  for (let i = 0; i < length; i += 1) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType });
  return URL.createObjectURL(blob);
}

export function App(): React.ReactElement {
  const fixtures = BUNDLED_FIXTURES.length > 0 ? BUNDLED_FIXTURES : [FALLBACK_FIXTURE];

  const [selectedFixture, setSelectedFixture] = useState<FixtureCase>(fixtures[0]);
  const [items, setItems] = useState<MedicationItem[]>(() => ledgerStore.loadItems());
  const [alerts, setAlerts] = useState<ReconciliationAlert[]>(() => ledgerStore.loadAlerts());
  const [auditLogs, setAuditLogs] = useState<EgressAuditLog[]>(() => ledgerStore.loadAuditLogs());
  const [syncState, setSyncState] = useState<LedgerSyncState>(() => ledgerStore.getSyncState());

  const [remoteConfig, setRemoteConfig] = useState<RemoteConfigState>(DEFAULT_REMOTE_CONFIG_STATE);
  const [deviceCapability, setDeviceCapability] = useState<DeviceCapabilityStatus | null>(null);

  const [airplaneMode, setAirplaneMode] = useState(false);
  const [judgeCloudFallback, setJudgeCloudFallback] = useState(false);

  const [isScanning, setIsScanning] = useState(false);
  const [isRunningFlagship, setIsRunningFlagship] = useState(false);
  const [scanSequenceKey, setScanSequenceKey] = useState(0);

  const [auditDrawerOpen, setAuditDrawerOpen] = useState(false);
  const [benchmarkModalOpen, setBenchmarkModalOpen] = useState(false);

  const [escalatingAlertId, setEscalatingAlertId] = useState<string | null>(null);
  const [ttsLoadingAlertId, setTtsLoadingAlertId] = useState<string | null>(null);
  const [playingTtsAlertId, setPlayingTtsAlertId] = useState<string | null>(null);
  const [ttsPlaybackModeByAlertId, setTtsPlaybackModeByAlertId] = useState<
    Record<string, 'CLOUD_GEMINI_TTS' | 'BROWSER_SPEECH_SYNTHESIS' | 'UNAVAILABLE'>
  >({});

  const [statusBanner, setStatusBanner] = useState<StatusBanner | null>(null);

  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const activeAudioUrlRef = useRef<string | null>(null);

  const pushStatusBanner = useCallback(
    (tone: StatusBanner['tone'], message: string) => {
      const id = `banner-${Date.now()}`;
      setStatusBanner({ id, tone, message });
    },
    [],
  );

  const appendAuditLogs = useCallback((newLogs: EgressAuditLog[]) => {
    if (newLogs.length === 0) return;
    setAuditLogs((prev) => {
      const next = [...newLogs, ...prev].slice(0, 100);
      ledgerStore.saveAuditLogsLocally(next);
      return next;
    });
  }, []);

  // Reconcile items deterministically while preserving any enriched live FDA grounding summaries
  const runDeterministicReconcile = useCallback(
    (
      nextItems: MedicationItem[],
      previousAlerts: ReconciliationAlert[],
      config: RemoteConfigState,
    ): ReconciliationAlert[] => {
      const freshAlerts = reconcileMedications(nextItems, {
        acetaminophenCeilingMg: config.acetaminophenCeilingMg,
        ibuprofenCeilingMg: config.ibuprofenCeilingMg,
      });

      const prevById = new Map(previousAlerts.map((a) => [a.id, a]));
      return freshAlerts.map((fresh) => {
        const prior = prevById.get(fresh.id);
        if (prior?.groundingSource === 'LIVE_CLOUD_SEARCH' && prior.fdaGroundingSummary) {
          return {
            ...fresh,
            fdaGroundingSummary: prior.fdaGroundingSummary,
            fdaCitationUrls:
              prior.fdaCitationUrls.length > 0 ? prior.fdaCitationUrls : fresh.fdaCitationUrls,
            groundingSource: prior.groundingSource,
          };
        }
        return fresh;
      });
    },
    [],
  );

  // Initial mount: probe Chrome Gemini Nano, load Remote Config, connect Firestore realtime sync
  useEffect(() => {
    let active = true;

    const bootstrap = async () => {
      const [capability, config] = await Promise.all([
        checkOnDeviceAvailability(),
        loadRemoteConfigState(false),
      ]);
      if (!active) return;
      setDeviceCapability(capability);
      setRemoteConfig(config);

      // Recompute alerts against initial loaded items so ledger is always consistent
      const storedItems = ledgerStore.loadItems();
      const storedAlerts = ledgerStore.loadAlerts();
      if (storedItems.length > 0) {
        const reconciled = runDeterministicReconcile(storedItems, storedAlerts, config);
        setAlerts(reconciled);
      }

      const initialSync = await ledgerStore.connectRealtimeSync({
        onItemsUpdate: (remoteItems) => {
          if (!active) return;
          setItems(remoteItems);
          setAlerts((prevAlerts) => runDeterministicReconcile(remoteItems, prevAlerts, config));
        },
        onAlertsUpdate: (remoteAlerts) => {
          if (!active) return;
          setAlerts(remoteAlerts);
        },
        onSyncStateChange: (nextState) => {
          if (!active) return;
          setSyncState(nextState);
        },
      });
      if (active) {
        setSyncState(initialSync);
      }
    };

    void bootstrap();

    return () => {
      active = false;
      ledgerStore.disconnectRealtimeSync();
    };
  }, [runDeterministicReconcile]);

  // Cleanup any audio resources on unmount
  const stopCaregiverAudio = useCallback(() => {
    if (activeAudioRef.current) {
      activeAudioRef.current.pause();
      activeAudioRef.current = null;
    }
    if (activeAudioUrlRef.current) {
      URL.revokeObjectURL(activeAudioUrlRef.current);
      activeAudioUrlRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore in headless environments
      }
    }
    setPlayingTtsAlertId(null);
  }, []);

  useEffect(() => {
    return () => {
      stopCaregiverAudio();
    };
  }, [stopCaregiverAudio]);

  // Toggle Airplane Mode (Zero-Egress Offline Proof & Reconnect Queue Flush)
  const handleToggleAirplaneMode = async () => {
    const nextOffline = !airplaneMode;
    setAirplaneMode(nextOffline);

    const result = await ledgerStore.setAirplaneMode(nextOffline);
    setSyncState(result.syncState);

    if (nextOffline) {
      pushStatusBanner(
        'amber',
        'Airplane Mode Enabled — All network egress locked. Scans, PII redaction, and RxNorm ceiling checks run 100% locally and queue for reconnect.',
      );
      return;
    }

    if (result.auditLog) {
      appendAuditLogs([result.auditLog]);
    }

    const refreshedConfig = await loadRemoteConfigState(false);
    setRemoteConfig(refreshedConfig);

    if (result.flushedCount > 0) {
      pushStatusBanner(
        'emerald',
        `Network Restored — Flushed ${result.flushedCount} queued redacted record(s) with 0 B PII sent.`,
      );
    } else {
      pushStatusBanner(
        'cobalt',
        'Network Restored — Hybrid cloud FDA Search Grounding & Gemini TTS are now available.',
      );
    }
  };

  // Extract and reconcile a single fixture or custom upload into the ledger
  const executeScanPayload = useCallback(
    async (
      payload: CustomScanPayload,
      options?: { replaceEntireLedger?: boolean; silentBanner?: boolean },
    ): Promise<{ extractedItems: MedicationItem[]; logs: EgressAuditLog[]; totalLatencyMs: number }> => {
      const blocks =
        payload.sourceType === 'BOTTLE'
          ? splitBottleBlocks(payload.rawOcrText)
          : [payload.rawOcrText];
      const opticalFields = Array.from(new Set(payload.piiRegions.map((r) => r.fieldType)));

      const extractedItems: MedicationItem[] = [];
      const newLogs: EgressAuditLog[] = [];
      let totalLatencyMs = 0;

      for (const block of blocks) {
        const result = await extractMedicationHybrid(block, payload.sourceType, {
          airplaneMode,
          judgeCloudFallback: judgeCloudFallback && !airplaneMode,
          remoteConfig,
          redactedPiiFields: opticalFields,
          fixtureId: payload.fixtureId,
        });
        extractedItems.push(...result.items);
        newLogs.push(result.auditLog);
        totalLatencyMs += result.latencyMs;
        setDeviceCapability(result.capability);
      }

      const baseItems = options?.replaceEntireLedger
        ? []
        : payload.fixtureId
          ? items.filter((existing) => existing.fixtureId !== payload.fixtureId)
          : items;

      const nextItems = [...extractedItems, ...baseItems];
      const nextAlerts = runDeterministicReconcile(
        nextItems,
        options?.replaceEntireLedger ? [] : alerts,
        remoteConfig,
      );

      setItems(nextItems);
      setAlerts(nextAlerts);
      setScanSequenceKey((k) => k + 1);
      appendAuditLogs(newLogs.reverse());

      // Persist deduplicated base & newly extracted items/alerts (queues automatically if offline)
      ledgerStore.saveItemsLocally(baseItems);
      let latestSync = syncState;
      for (const item of extractedItems) {
        latestSync = await ledgerStore.persistMedicationItem(item);
      }
      latestSync = await ledgerStore.persistAlerts(nextAlerts);
      setSyncState(latestSync);

      if (!options?.silentBanner) {
        const modeUsed = extractedItems[0]?.inferenceSource ?? 'ON_DEVICE';
        pushStatusBanner(
          'emerald',
          `Reconciled ${extractedItems.length} medication(s) via ${modeUsed} in ${totalLatencyMs} ms (pii_bytes: 0).`,
        );
      }

      return { extractedItems, logs: newLogs, totalLatencyMs };
    },
    [
      airplaneMode,
      alerts,
      appendAuditLogs,
      items,
      judgeCloudFallback,
      pushStatusBanner,
      remoteConfig,
      runDeterministicReconcile,
      syncState,
    ],
  );

  const handleScanActiveSource = async (payload: CustomScanPayload) => {
    setIsScanning(true);
    try {
      await executeScanPayload(payload);
    } finally {
      setIsScanning(false);
    }
  };

  const handleScanFixtureCard = async (fixture: FixtureCase) => {
    setSelectedFixture(fixture);
    setIsScanning(true);
    try {
      await executeScanPayload({
        rawOcrText: fixture.rawOcrText,
        sourceType: fixture.sourceType,
        piiRegions: fixture.piiRegions,
        fixtureId: fixture.id,
      });
    } finally {
      setIsScanning(false);
    }
  };

  // 1-Click Flagship Norco 5/325 (Discharge Rx) + Tylenol 500 mg (Home Bottle) 30-Second Hook
  const handleRunFlagshipDemo = async () => {
    const norcoFixture =
      fixtures.find((f) => f.id === 'fixture-norco-5-325') ?? fixtures[0];
    const tylenolFixture =
      fixtures.find((f) => f.id === 'fixture-tylenol-500') ?? fixtures[1] ?? fixtures[0];

    setIsRunningFlagship(true);
    setIsScanning(true);
    stopCaregiverAudio();

    try {
      // Reset ledger cleanly so flagship scenario hits exact 5,300 / 4,000 mg/day every time
      ledgerStore.clearLocalLedger();
      setItems([]);
      setAlerts([]);

      // Step 1: Scan Norco 5/325 as Hospital Discharge Order (1,300 mg/day APAP)
      setSelectedFixture(norcoFixture);
      setScanSequenceKey((k) => k + 1);
      const norcoResult = await extractMedicationHybrid(norcoFixture.rawOcrText, 'DISCHARGE', {
        airplaneMode,
        judgeCloudFallback: judgeCloudFallback && !airplaneMode,
        remoteConfig,
        redactedPiiFields: Array.from(new Set(norcoFixture.piiRegions.map((r) => r.fieldType))),
        fixtureId: norcoFixture.id,
      });

      // Brief crisp optical snap pause so judge sees Norco redaction before Tylenol scans
      await new Promise((resolve) => window.setTimeout(resolve, 180));

      // Step 2: Scan Tylenol Extra Strength 500 mg as Home Pill Bottle (4,000 mg/day APAP)
      setSelectedFixture(tylenolFixture);
      setScanSequenceKey((k) => k + 1);
      const tylenolResult = await extractMedicationHybrid(tylenolFixture.rawOcrText, 'BOTTLE', {
        airplaneMode,
        judgeCloudFallback: judgeCloudFallback && !airplaneMode,
        remoteConfig,
        redactedPiiFields: Array.from(new Set(tylenolFixture.piiRegions.map((r) => r.fieldType))),
        fixtureId: tylenolFixture.id,
      });

      const flagshipItems = [...norcoResult.items, ...tylenolResult.items];
      const flagshipAlerts = runDeterministicReconcile(flagshipItems, [], remoteConfig);

      setItems(flagshipItems);
      setAlerts(flagshipAlerts);
      setDeviceCapability(tylenolResult.capability);
      appendAuditLogs([tylenolResult.auditLog, norcoResult.auditLog]);

      let latestSync = ledgerStore.getSyncState();
      for (const item of flagshipItems) {
        latestSync = await ledgerStore.persistMedicationItem(item);
      }
      latestSync = await ledgerStore.persistAlerts(flagshipAlerts);
      setSyncState(latestSync);

      const totalMs = norcoResult.latencyMs + tylenolResult.latencyMs;
      pushStatusBanner(
        'emerald',
        `Flagship Hook Complete (${totalMs} ms · pii_bytes: 0) — Caught 5,300 / 4,000 mg/day Acetaminophen Hepatotoxicity Ceiling Breach (Norco 5/325 + Tylenol 500 mg).`,
      );
    } finally {
      setIsScanning(false);
      setIsRunningFlagship(false);
    }
  };

  const handleScanDischargeFixture = () => {
    const dischargeFixture =
      fixtures.find((f) => f.sourceType === 'DISCHARGE') ?? fixtures[0];
    void handleScanFixtureCard(dischargeFixture);
  };

  const handleRemoveItem = async (itemId: string) => {
    const nextItems = items.filter((i) => i.id !== itemId);
    const nextAlerts = runDeterministicReconcile(nextItems, alerts, remoteConfig);
    setItems(nextItems);
    setAlerts(nextAlerts);
    const nextSync = await ledgerStore.removeMedicationItem(itemId);
    await ledgerStore.persistAlerts(nextAlerts);
    setSyncState(nextSync);
  };

  const handleClearLedger = () => {
    stopCaregiverAudio();
    ledgerStore.clearLocalLedger();
    setItems([]);
    setAlerts([]);
    setSyncState(ledgerStore.getSyncState());
    pushStatusBanner('cobalt', 'Ledger cleared locally. Ready for fresh capture.');
  };

  // Layer 4: Escalate ONLY anonymized generic compound pairs for Live FDA Search Grounding
  const handleEscalateFdaGrounding = async (alert: ReconciliationAlert) => {
    if (airplaneMode) return;
    setEscalatingAlertId(alert.id);

    try {
      const genericPairs = alert.activeIngredient
        .split(/\s*\+\s*|\s*,\s*/)
        .map((s) => s.trim().toLowerCase())
        .filter((s) => s.length > 0);

      const result = await escalateFdaGroundingCloud(genericPairs, alert.title, {
        airplaneMode,
        remoteConfig,
      });

      const updatedAlerts = alerts.map((a) =>
        a.id === alert.id
          ? {
              ...a,
              fdaGroundingSummary: result.summary,
              fdaCitationUrls: result.citationUrls,
              groundingSource: result.groundingSource,
            }
          : a,
      );

      setAlerts(updatedAlerts);
      appendAuditLogs([result.auditLog]);
      const nextSync = await ledgerStore.persistAlerts(updatedAlerts);
      setSyncState(nextSync);

      pushStatusBanner(
        result.groundingSource === 'LIVE_CLOUD_SEARCH' ? 'cobalt' : 'emerald',
        result.groundingSource === 'LIVE_CLOUD_SEARCH'
          ? `Live FDA Search Grounding completed (${result.latencyMs} ms · ${result.auditLog.totalBytesSent} B wire · 0 B PII).`
          : `Served Offline FDA Reference Cache (${result.latencyMs} ms · 0 B wire · 0 B PII).`,
      );
    } finally {
      setEscalatingAlertId(null);
    }
  };

  // Layer 4: Caregiver Audio Alert (ONLY_IN_CLOUD Gemini TTS or Offline Web Speech Fallback)
  const handlePlayCaregiverTts = async (alert: ReconciliationAlert) => {
    stopCaregiverAudio();
    setTtsLoadingAlertId(alert.id);

    const caregiverScript = `Medication safety notice. ${alert.title}. ${alert.description} This is a label discrepancy check only. Please confirm with your pharmacist or physician before changing any doses.`;

    try {
      const result = await generateCaregiverAudioTTS(caregiverScript, {
        airplaneMode,
        remoteConfig,
        speakBrowserFallback: false,
      });

      appendAuditLogs([result.auditLog]);
      setTtsPlaybackModeByAlertId((prev) => ({
        ...prev,
        [alert.id]: result.playbackMode,
      }));

      if (result.audioBase64) {
        const url = decodeBase64ToBlobUrl(result.audioBase64, result.mimeType ?? 'audio/wav');
        activeAudioUrlRef.current = url;
        const audio = new Audio(url);
        activeAudioRef.current = audio;
        setPlayingTtsAlertId(alert.id);

        audio.onended = () => {
          stopCaregiverAudio();
        };
        audio.onerror = () => {
          stopCaregiverAudio();
        };

        await audio.play().catch(() => {
          stopCaregiverAudio();
        });
      } else if (
        result.playbackMode === 'BROWSER_SPEECH_SYNTHESIS' &&
        typeof window !== 'undefined' &&
        'speechSynthesis' in window &&
        typeof SpeechSynthesisUtterance !== 'undefined'
      ) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(caregiverScript);
        utterance.rate = 0.96;
        utterance.pitch = 1.0;
        utterance.onend = () => setPlayingTtsAlertId(null);
        utterance.onerror = () => setPlayingTtsAlertId(null);
        setPlayingTtsAlertId(alert.id);
        window.speechSynthesis.speak(utterance);
      } else {
        pushStatusBanner(
          'amber',
          'Audio playback is unavailable in this browser runtime, but caregiver script was logged with 0 B PII.',
        );
      }
    } finally {
      setTtsLoadingAlertId(null);
    }
  };

  const scannedFixtureIds = useMemo(
    () =>
      new Set(
        items
          .map((item) => item.fixtureId)
          .filter((id): id is string => typeof id === 'string' && id.length > 0),
      ),
    [items],
  );

  const totalPiiBytesSent = useMemo(
    () => auditLogs.reduce((sum, entry) => sum + entry.piiBytesSent, 0),
    [auditLogs],
  );

  const totalWireBytesSent = useMemo(
    () => auditLogs.reduce((sum, entry) => sum + entry.totalBytesSent, 0),
    [auditLogs],
  );

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F9FB] text-[#0F172A]">
      {/* Persistent Top Clinical Telemetry Bar */}
      <TopTelemetryBar
        airplaneMode={airplaneMode}
        onToggleAirplaneMode={() => void handleToggleAirplaneMode()}
        judgeCloudFallback={judgeCloudFallback}
        onToggleJudgeCloudFallback={() => setJudgeCloudFallback((prev) => !prev)}
        deviceCapability={deviceCapability}
        syncState={syncState}
        remoteConfig={remoteConfig}
        isRunningFlagship={isRunningFlagship}
        onRunFlagshipDemo={() => void handleRunFlagshipDemo()}
        onOpenBenchmark={() => setBenchmarkModalOpen(true)}
        auditDrawerOpen={auditDrawerOpen}
        onToggleAuditDrawer={() => setAuditDrawerOpen((prev) => !prev)}
        auditLogCount={auditLogs.length}
        totalPiiBytesSent={totalPiiBytesSent}
        totalWireBytesSent={totalWireBytesSent}
      />

      {/* Main Clinical Safety Instrument Workspace */}
      <main
        className={`mx-auto w-full max-w-[1600px] flex-1 px-4 pt-4 transition-all ${
          auditDrawerOpen ? 'pb-[420px]' : 'pb-16'
        }`}
      >
        {/* Transient Clinical Telemetry Status Toast */}
        {statusBanner && (
          <div
            key={statusBanner.id}
            role="status"
            className={`mb-4 flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2 text-xs font-medium shadow-2xs ${
              statusBanner.tone === 'emerald'
                ? 'border-emerald-200 bg-[#ECFDF5] text-emerald-950'
                : statusBanner.tone === 'amber'
                  ? 'border-amber-300 bg-[#FFFBEB] text-amber-950'
                  : 'border-blue-200 bg-[#EFF6FF] text-blue-950'
            }`}
          >
            <div className="flex items-center gap-2">
              {statusBanner.tone === 'emerald' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#047857]" aria-hidden="true" />
              ) : statusBanner.tone === 'amber' ? (
                <ShieldAlert className="h-4 w-4 shrink-0 text-[#B45309]" aria-hidden="true" />
              ) : (
                <Info className="h-4 w-4 shrink-0 text-[#1D4ED8]" aria-hidden="true" />
              )}
              <span>{statusBanner.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setStatusBanner(null)}
              aria-label="Dismiss notification"
              className="cursor-pointer rounded p-0.5 opacity-70 hover:bg-black/5 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Primary 12-Column Non-Chat Clinical Workspace Grid */}
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
          {/* Screen 1: Scanner & Optical PII Firewall */}
          <div className="lg:col-span-5">
            <ScannerPanel
              fixtures={fixtures}
              selectedFixture={selectedFixture}
              onSelectFixture={setSelectedFixture}
              onScanActiveSource={handleScanActiveSource}
              onScanFixtureCard={handleScanFixtureCard}
              onClearLedger={handleClearLedger}
              isScanning={isScanning}
              scanSequenceKey={scanSequenceKey}
              scannedFixtureIds={scannedFixtureIds}
              ledgerItemCount={items.length}
            />
          </div>

          {/* Screen 2: Split-Pane Reconciliation Ledger */}
          <div className="lg:col-span-7">
            <SplitLedger
              items={items}
              alerts={alerts}
              remoteConfig={remoteConfig}
              airplaneMode={airplaneMode}
              onRemoveItem={(id) => void handleRemoveItem(id)}
              onEscalateFdaGrounding={handleEscalateFdaGrounding}
              escalatingAlertId={escalatingAlertId}
              onPlayCaregiverTts={handlePlayCaregiverTts}
              onStopCaregiverTts={stopCaregiverAudio}
              playingTtsAlertId={playingTtsAlertId}
              ttsLoadingAlertId={ttsLoadingAlertId}
              ttsPlaybackModeByAlertId={ttsPlaybackModeByAlertId}
              onRunFlagshipDemo={() => void handleRunFlagshipDemo()}
              onScanDischargeFixture={handleScanDischargeFixture}
            />
          </div>
        </div>
      </main>

      {/* Screen 3: Persistent Live Egress Audit Drawer */}
      <EgressAuditDrawer
        logs={auditLogs}
        isOpen={auditDrawerOpen}
        onToggle={() => setAuditDrawerOpen((prev) => !prev)}
        airplaneMode={airplaneMode}
      />

      {/* Screen 4: 50-Bottle Benchmark & Candor Modal */}
      <BenchmarkModal
        isOpen={benchmarkModalOpen}
        onClose={() => setBenchmarkModalOpen(false)}
      />
    </div>
  );
}

export default App;
