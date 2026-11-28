import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Cpu,
  Globe,
  Layers,
  Link2,
  Lock,
  Play,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';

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
      'Captures bottle frames, runs 100% local WASM / Apple Vision OCR, paints opaque clinical-slate pixel masks over Name, DOB, Address, Phone, Prescriber, Rx#, and MRN, and runs detectPromptInjectionEvidence() before extraction.',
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
    leavesDevice: '0 B by default (or pre-redacted 0 B PHI text only if Judge Cloud Fallback is explicitly toggled ON)',
  },
  {
    id: 3,
    name: 'Layer 3 — Deterministic Non-LLM RxNorm Commit Gate',
    shortTitle: 'L3 RxNorm Commit Gate',
    boundary: 'NON-LLM GATE',
    filePaths: ['web/src/lib/rxnormVerifier.ts', 'shared/rxnorm-synonym-table.json'],
    engines: ['Deterministic TypeScript / Swift Parity Engine (Zero LLM Calls)'],
    summary:
      'Maps brand & combination labels (Norco 5/325, Tylenol 500, Advil, Motrin, Lipitor) to canonical RxCUIs, computes exact 24h cumulative mg totals, pharmacokinetic dose curves, class duplicates, interaction pairs, and <0.75 confidence human review gates.',
    staysInRam: 'Full local medication schedule, Remote Config ceiling profiles, and deterministic alerts',
    leavesDevice: '0 B — Runs 100% offline in Airplane Mode (~1.1 ms wall-clock)',
  },
  {
    id: 4,
    name: 'Layer 4 — Explicit ONLY_IN_CLOUD FDA Search Grounding & 5-Lang TTS',
    shortTitle: 'L4 Cloud FDA & TTS',
    boundary: 'ONLY_IN_CLOUD (0 B PII)',
    filePaths: ['web/src/lib/hybridRouter.ts', 'web/src/components/CaregiverAudioPlayer.tsx'],
    engines: ['Gemini Flash-Lite + Google Search Tool (ONLY_IN_CLOUD)', 'Gemini Flash TTS Voice "Kore" (ONLY_IN_CLOUD)'],
    summary:
      'Dedicated cloud-only Firebase AI Logic instances that strictly pass assertZeroPii(). Escalates ONLY anonymized generic compound arrays (e.g. ["acetaminophen", "hydrocodone"]) for live FDA/DailyMed citations and calm 5-language caregiver voice alerts.',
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

const NOT_A_MODEL_CALL = [
  'HIPAA / PHI text & canvas pixel redaction (deterministic regex + pixel overwrite)',
  'Cumulative 24-hour mg arithmetic & pharmacokinetic timeline curve (pure math)',
  'FDA ceiling breach, therapeutic duplicate & drug-drug interaction rules (RxNorm table)',
  'Prompt-injection override detection (detectPromptInjectionEvidence forensic gate)',
  'Confidence < 0.75 human verification lock & SHA-256 tamper-evident audit chaining',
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/60 p-4 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[#CBD5E1] bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#DDE4EC] bg-[#F8FAFC] px-5 py-3.5">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded bg-[#0F172A] px-2 py-0.5 tabular-mono text-[10px] font-bold text-emerald-400">
                <Layers className="h-3 w-3" aria-hidden="true" />
                HYBRID CLINICAL ARCHITECTURE
              </span>
              <span className="rounded border border-emerald-200 bg-[#ECFDF5] px-2 py-0.5 tabular-mono text-[10px] font-bold text-[#047857]">
                4 AI ENGINES + NON-LLM COMMIT GATE
              </span>
            </div>
            <h2
              id="arch-modal-title"
              className="mt-1 text-base font-bold tracking-tight text-[#0F172A]"
            >
              5-Layer Zero-Egress Pipeline &amp; Model Boundary Inspector
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleStepThrough}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#047857] bg-[#047857] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#065F46]"
            >
              <Play className="h-3 w-3 fill-current" aria-hidden="true" />
              {isStepping ? 'Stepping Pipeline...' : 'Step Through Pipeline'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close architecture modal"
              className="cursor-pointer rounded-lg border border-[#DDE4EC] bg-white p-1.5 text-[#475569] hover:bg-slate-100 hover:text-[#0F172A]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="clinical-scroll flex-1 space-y-4 overflow-y-auto p-5">
          {/* Interactive 5-Layer Horizontal Pipeline Stepper */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
            {ARCH_LAYERS.map((layer) => {
              const selected = layer.id === selectedLayerId;
              const isCloud = layer.boundary.includes('CLOUD');
              return (
                <button
                  key={layer.id}
                  type="button"
                  onClick={() => {
                    setIsStepping(false);
                    setSelectedLayerId(layer.id);
                  }}
                  className={`cursor-pointer rounded-[12px] border p-2.5 text-left transition-colors ${
                    selected
                      ? isCloud
                        ? 'border-[#1D4ED8] bg-[#EFF6FF] ring-2 ring-blue-300/60'
                        : 'border-[#047857] bg-[#ECFDF5] ring-2 ring-emerald-300/60'
                      : 'border-[#DDE4EC] bg-white hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between tabular-mono text-[10px] font-bold">
                    <span className={isCloud ? 'text-[#1D4ED8]' : 'text-[#047857]'}>
                      LAYER {layer.id}
                    </span>
                    {layer.id === 1 && <Lock className="h-3 w-3 text-[#047857]" aria-hidden="true" />}
                    {layer.id === 2 && <Cpu className="h-3 w-3 text-[#047857]" aria-hidden="true" />}
                    {layer.id === 3 && (
                      <ShieldCheck className="h-3 w-3 text-[#047857]" aria-hidden="true" />
                    )}
                    {layer.id === 4 && <Globe className="h-3 w-3 text-[#1D4ED8]" aria-hidden="true" />}
                    {layer.id === 5 && <Link2 className="h-3 w-3 text-[#0F766E]" aria-hidden="true" />}
                  </div>
                  <div className="mt-1 text-xs font-bold leading-snug text-[#0F172A]">
                    {layer.shortTitle}
                  </div>
                  <div className="mt-1 tabular-mono text-[9px] font-semibold text-[#64748B]">
                    {layer.boundary}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Layer Inspection Panel */}
          <div className="rounded-lg border border-[#DDE4EC] bg-[#F8FAFC] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#0F172A]">{activeLayer.name}</h3>
              <span
                className={`rounded px-2 py-0.5 tabular-mono text-[10px] font-bold ${
                  activeLayer.boundary.includes('CLOUD')
                    ? 'bg-blue-100 text-[#1D4ED8]'
                    : 'bg-emerald-100 text-[#047857]'
                }`}
              >
                {activeLayer.boundary}
              </span>
            </div>

            <p className="mt-2 text-xs leading-relaxed text-[#334155]">{activeLayer.summary}</p>

            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="rounded-md border border-[#DDE4EC] bg-white p-3">
                <div className="tabular-mono text-[10px] font-bold text-[#64748B] uppercase">
                  Exact Implementation Files
                </div>
                <ul className="mt-1.5 space-y-1 tabular-mono text-[11px] font-semibold text-[#0F172A]">
                  {activeLayer.filePaths.map((path) => (
                    <li key={path}>{path}</li>
                  ))}
                </ul>
                <div className="mt-2.5 tabular-mono text-[10px] font-bold text-[#64748B] uppercase">
                  Active Runtime Engines
                </div>
                <div className="mt-1 flex flex-wrap gap-1">
                  {activeLayer.engines.map((eng) => (
                    <span
                      key={eng}
                      className="rounded border border-[#DDE4EC] bg-[#F8FAFC] px-1.5 py-0.5 tabular-mono text-[10px] font-medium text-[#334155]"
                    >
                      {eng}
                    </span>
                  ))}
                </div>
              </div>

              <div className="space-y-2 rounded-md border border-[#DDE4EC] bg-white p-3">
                <div>
                  <div className="inline-flex items-center gap-1 tabular-mono text-[10px] font-bold text-[#047857] uppercase">
                    <Lock className="h-3 w-3" aria-hidden="true" />
                    Stays Strictly in Local Device RAM
                  </div>
                  <p className="mt-0.5 text-xs text-[#334155]">{activeLayer.staysInRam}</p>
                </div>
                <div className="border-t border-[#EEF2F6] pt-2">
                  <div className="inline-flex items-center gap-1 tabular-mono text-[10px] font-bold text-[#1D4ED8] uppercase">
                    <Cloud className="h-3 w-3" aria-hidden="true" />
                    Crosses Network Wire
                  </div>
                  <p className="mt-0.5 text-xs text-[#334155]">{activeLayer.leavesDevice}</p>
                </div>
              </div>
            </div>
          </div>

          {/* "What Is NOT a Model Call" Clinical Safety Guarantee Box */}
          <div className="rounded-lg border border-emerald-300 bg-[#ECFDF5] p-4">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0 text-[#047857]" aria-hidden="true" />
              <h3 className="text-xs font-bold tracking-wider text-emerald-950 uppercase">
                What Is Strictly NOT a Model Call (Deterministic Clinical Safety Invariants)
              </h3>
            </div>
            <ul className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {NOT_A_MODEL_CALL.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-1.5 text-[11px] font-medium text-emerald-950"
                >
                  <CheckCircle2
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#047857]"
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
