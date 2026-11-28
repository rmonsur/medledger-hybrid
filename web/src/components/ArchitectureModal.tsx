import React, { useEffect, useState } from 'react';
import {
  Cloud,
  Cpu,
  Globe,
  Layers,
  Link2,
  Lock,
  Play,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ProgressTracker,
  type ProgressStep,
} from '@/components/affectui';

export interface ArchitectureModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface ArchLayerSpec {
  id: number;
  name: string;
  shortTitle: string;
  boundary: 'ON_DEVICE (0 B)' | 'NON-LLM GATE' | 'ONLY_IN_CLOUD (0 B PII)' | 'CRYPTO SYNC';
  filePaths: string[];
  engines: string[];
  summary: string;
  staysInRam: string;
  leavesDevice: string;
}

const ARCH_LAYERS: readonly ArchLayerSpec[] = [
  {
    id: 1,
    name: 'Layer 1 — Local Optical & Text PII Firewall',
    shortTitle: 'L1 Optical PII Firewall',
    boundary: 'ON_DEVICE (0 B)',
    filePaths: ['web/src/lib/piiFirewall.ts', 'web/src/lib/localOcr.ts'],
    engines: ['HTML5 Canvas Pixel Mask', 'Tesseract.js WASM OCR', 'Apple Vision VNRecognizeTextRequest (iOS)'],
    summary:
      'Captures bottle frames, runs 100% local WASM / Apple Vision OCR, paints opaque pixel masks over Name, DOB, Address, Phone, Prescriber, Rx#, and MRN, and runs detectPromptInjectionEvidence() before extraction.',
    staysInRam: 'Raw 3.5 MB camera frame + all 7 HIPAA Safe Harbor PHI categories',
    leavesDevice: '0 B — Nothing crosses the network boundary',
  },
  {
    id: 2,
    name: 'Layer 2 — Hybrid On-Device Extraction + 3-Layer Fail-Open Guard',
    shortTitle: 'L2 Hybrid Extraction',
    boundary: 'ON_DEVICE (0 B)',
    filePaths: ['web/src/lib/hybridRouter.ts', 'ios/MedLedgerHybrid/HybridRouter.swift'],
    engines: ['Chrome Gemini Nano (window.LanguageModel)', 'Apple Foundation Models (iOS 26+)', 'Deterministic Guard Fallback'],
    summary:
      'Probes local model availability BEFORE touching Firebase AI Logic so @firebase/ai cannot silently fail-open to cloud. Inspects response.inferenceSource post-call and blocks any unauthorized cloud hop.',
    staysInRam: 'Pre-redacted label text & structured JSON extraction',
    leavesDevice: '0 B by default (or pre-redacted 0 B PHI text only if Cloud Fallback is explicitly enabled)',
  },
  {
    id: 3,
    name: 'Layer 3 — Deterministic Non-LLM RxNorm & WHO INN Commit Gate',
    shortTitle: 'L3 RxNorm Commit Gate',
    boundary: 'NON-LLM GATE',
    filePaths: ['web/src/lib/rxnormVerifier.ts', 'shared/rxnorm-synonym-table.json'],
    engines: ['Deterministic TypeScript / Swift Parity Engine (Zero LLM Calls)', 'WHO INN US · BD · SG Table'],
    summary:
      'Maps US, Bangladesh (Napa Extend, Ecosprin), and Singapore (Panadol Extra, Cardiprin) brands to canonical RxCUIs and WHO INNs, computes exact 24h cumulative mg totals, pharmacokinetic dose curves, interaction pairs, and <0.75 confidence human review gates.',
    staysInRam: 'Full local medication schedule, Remote Config ceiling profiles, and deterministic alerts',
    leavesDevice: '0 B — Runs 100% offline in Airplane Mode (~1.1 ms wall-clock)',
  },
  {
    id: 4,
    name: 'Layer 4 — Explicit ONLY_IN_CLOUD FDA Grounding, Foreign Brands & 5-Lang TTS',
    shortTitle: 'L4 Cloud FDA & TTS',
    boundary: 'ONLY_IN_CLOUD (0 B PII)',
    filePaths: ['web/src/lib/hybridRouter.ts', 'web/src/components/CaregiverAudioPlayer.tsx'],
    engines: ['Gemini Flash-Lite (ONLY_IN_CLOUD)', 'Gemini Flash TTS Voice "Kore" (ONLY_IN_CLOUD)'],
    summary:
      'Dedicated cloud-only Firebase AI Logic instances that strictly pass assertZeroPii(). Escalates ONLY anonymized generic compound arrays (or long-tail foreign brand names) for live FDA citations, cross-border lookups, and 5-language caregiver voice alerts.',
    staysInRam: 'All patient identity, bottle photos, and raw Rx numbers',
    leavesDevice: '~240 B anonymized generic compound JSON or sanitized plain-language audio script (0 B PHI)',
  },
  {
    id: 5,
    name: 'Layer 5 — Tamper-Evident SHA-256 Audit Chain, Sync Rooms & FHIR R4 Export',
    shortTitle: 'L5 Audit Chain & Export',
    boundary: 'CRYPTO SYNC',
    filePaths: ['web/src/lib/ledgerStore.ts', 'web/src/lib/handoffExport.ts'],
    engines: ['WebCrypto SHA-256 Chain', 'Cloud Firestore Persistent Sync Rooms', 'Pure-TS ISO-18004 QR & HL7 FHIR R4'],
    summary:
      'Links every operation into a monotonic SHA-256 hash chain from GENESIS_MEDLEDGER_2026, syncs zero-PII records across iPhone & Chrome via MED-2026 Sync Rooms with offline queue flush, and exports print-ready Pharmacist Handoff PDFs + HL7 FHIR R4 Bundles.',
    staysInRam: 'Unredacted capture history & local pixel buffers',
    leavesDevice: 'Redacted RxNorm medication items + SHA-256 chain digests (0 B PHI asserted on every write)',
  },
];

const INVARIANT_STEPS: ProgressStep[] = [
  {
    id: 'inv-pii',
    label: 'HIPAA / PHI text & canvas pixel redaction (deterministic regex + pixel overwrite)',
    done: true,
    icon: <Lock className="h-3.5 w-3.5" />,
  },
  {
    id: 'inv-math',
    label: 'Cumulative 24-hour mg arithmetic & pharmacokinetic timeline curve (pure math)',
    done: true,
    icon: <ShieldCheck className="h-3.5 w-3.5" />,
  },
  {
    id: 'inv-rules',
    label: 'FDA ceiling breach, WHO INN cross-border match & interaction rules (RxNorm table)',
    done: true,
    icon: <ShieldCheck className="h-3.5 w-3.5" />,
  },
  {
    id: 'inv-inject',
    label: 'Prompt-injection override detection (detectPromptInjectionEvidence forensic gate)',
    done: true,
    icon: <ShieldCheck className="h-3.5 w-3.5" />,
  },
  {
    id: 'inv-chain',
    label: 'Confidence < 0.75 human verification lock & SHA-256 tamper-evident audit chaining',
    done: true,
    icon: <Link2 className="h-3.5 w-3.5" />,
  },
];

export const ArchitectureModal: React.FC<ArchitectureModalProps> = ({ isOpen, onClose }) => {
  const [selectedLayerId, setSelectedLayerId] = useState<number>(1);
  const [isStepping, setIsStepping] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isStepping || !isOpen) return;
    const timer = window.setInterval(() => {
      setSelectedLayerId((prev) => {
        if (prev >= 5) {
          setIsStepping(false);
          return 5;
        }
        return prev + 1;
      });
    }, 1150);
    return () => window.clearInterval(timer);
  }, [isOpen, isStepping]);

  if (!isOpen) return null;

  const activeLayer = ARCH_LAYERS.find((l) => l.id === selectedLayerId) ?? ARCH_LAYERS[0];

  const handleStepThrough = () => {
    setSelectedLayerId(1);
    setIsStepping(true);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="arch-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--color-ink)]/55 p-4 backdrop-blur-[2px]"
    >
      <Card
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-4xl flex-col gap-0 overflow-hidden p-0 shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--color-rule)] bg-[var(--color-paper)] px-5 py-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                tone="neutral"
                size="sm"
                icon={<Layers className="h-3 w-3 text-[var(--color-accent)]" aria-hidden="true" />}
              >
                Hybrid clinical architecture
              </Badge>
              <Badge tone="success" size="sm">
                4 AI engines + non-LLM commit gate
              </Badge>
            </div>
            <h2
              id="arch-modal-title"
              className="mt-1.5 font-display text-lg font-bold tracking-tight text-[var(--color-ink)]"
            >
              5-Layer Zero-Egress Pipeline &amp; Model Boundary Inspector
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="primary"
              size="sm"
              loading={isStepping}
              onClick={handleStepThrough}
              icon={<Play className="h-3 w-3 fill-current" />}
            >
              {isStepping ? 'Stepping Pipeline...' : 'Step Through Pipeline'}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={onClose}
              aria-label="Close architecture modal"
              icon={<X className="h-4 w-4" />}
            />
          </div>
        </div>

        <div className="clinical-scroll flex-1 space-y-4 overflow-y-auto bg-[var(--color-surface)] p-5">
          {/* Interactive 5-Layer Horizontal Pipeline Stepper */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
            {ARCH_LAYERS.map((layer) => {
              const selected = layer.id === selectedLayerId;
              const isCloud = layer.boundary.includes('CLOUD');
              return (
                <Card
                  key={layer.id}
                  interactive
                  selected={selected}
                  onClick={() => {
                    setIsStepping(false);
                    setSelectedLayerId(layer.id);
                  }}
                  className="gap-1.5 rounded-[14px] p-3"
                >
                  <div className="flex items-center justify-between tabular-mono text-[10px] font-bold">
                    <span className={isCloud ? 'text-[var(--color-warn)]' : 'text-[var(--color-accent-deep)]'}>
                      LAYER {layer.id}
                    </span>
                    {layer.id === 1 && <Lock className="h-3.5 w-3.5 text-[var(--color-accent)]" aria-hidden="true" />}
                    {layer.id === 2 && <Cpu className="h-3.5 w-3.5 text-[var(--color-accent)]" aria-hidden="true" />}
                    {layer.id === 3 && (
                      <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-accent)]" aria-hidden="true" />
                    )}
                    {layer.id === 4 && <Globe className="h-3.5 w-3.5 text-[var(--color-warn)]" aria-hidden="true" />}
                    {layer.id === 5 && <Link2 className="h-3.5 w-3.5 text-[var(--color-accent)]" aria-hidden="true" />}
                  </div>
                  <div className="font-display text-xs font-bold leading-snug text-[var(--color-ink)]">
                    {layer.shortTitle}
                  </div>
                  <div className="tabular-mono text-[9.5px] font-medium text-[var(--color-ink-muted)]">
                    {layer.boundary}
                  </div>
                </Card>
              );
            })}
          </div>

          {/* Selected Layer Inspection Panel */}
          <Card className="gap-3 rounded-[14px] !bg-[var(--color-paper)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-[var(--color-ink)]">
                {activeLayer.name}
              </h3>
              <Badge tone={activeLayer.boundary.includes('CLOUD') ? 'warning' : 'success'} size="sm">
                {activeLayer.boundary}
              </Badge>
            </div>

            <p className="text-xs leading-relaxed text-[var(--color-ink-muted)]">
              {activeLayer.summary}
            </p>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <Card className="gap-2 rounded-[12px] p-3.5">
                <div className="text-[11px] font-medium text-[var(--color-ink-muted)]">
                  Implementation files
                </div>
                <ul className="space-y-1 tabular-mono text-[11px] font-medium text-[var(--color-ink)]">
                  {activeLayer.filePaths.map((path) => (
                    <li key={path}>{path}</li>
                  ))}
                </ul>
                <div className="pt-1 text-[11px] font-medium text-[var(--color-ink-muted)]">
                  Active runtime engines
                </div>
                <div className="flex flex-wrap gap-1">
                  {activeLayer.engines.map((eng) => (
                    <Badge key={eng} tone="neutral" size="sm">
                      {eng}
                    </Badge>
                  ))}
                </div>
              </Card>

              <Card className="gap-2.5 rounded-[12px] p-3.5">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--color-accent-deep)]">
                    <Lock className="h-3 w-3" aria-hidden="true" />
                    Stays strictly in local device RAM
                  </div>
                  <p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">
                    {activeLayer.staysInRam}
                  </p>
                </div>
                <div className="border-t border-[var(--color-rule)] pt-2">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--color-ink)]">
                    <Cloud className="h-3 w-3 text-[var(--color-accent)]" aria-hidden="true" />
                    Crosses network wire
                  </div>
                  <p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">
                    {activeLayer.leavesDevice}
                  </p>
                </div>
              </Card>
            </div>
          </Card>

          {/* Deterministic Clinical Safety Invariants via AffectUI ProgressTracker */}
          <ProgressTracker
            title="Strictly NOT a model call (deterministic clinical safety invariants)"
            steps={INVARIANT_STEPS}
            readOnly
          />
        </div>
      </Card>
    </div>
  );
};
