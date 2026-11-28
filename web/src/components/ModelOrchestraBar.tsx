import React from 'react';
import { Cpu, Globe, ShieldCheck, Smartphone, Volume2 } from 'lucide-react';
import type { EgressAuditLog, ModelEngine } from '@/types/medledger';

export interface ModelOrchestraBarProps {
  logs: EgressAuditLog[];
}

interface EngineDescriptor {
  id: ModelEngine;
  label: string;
  role: string;
  modeTag: string;
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
}

const ENGINES: readonly EngineDescriptor[] = [
  {
    id: 'APPLE_FOUNDATION',
    label: 'Apple Foundation Models',
    role: 'iOS Bedside Capture',
    modeTag: 'ON_DEVICE',
    icon: Smartphone,
  },
  {
    id: 'CHROME_GEMINI_NANO',
    label: 'Chrome Gemini Nano',
    role: 'Web Local Extraction',
    modeTag: 'ON_DEVICE',
    icon: Cpu,
  },
  {
    id: 'DETERMINISTIC_LOCAL',
    label: 'RxNorm Commit Gate',
    role: 'Non-LLM Ceiling & Firewall',
    modeTag: 'NON-LLM',
    icon: ShieldCheck,
  },
  {
    id: 'GEMINI_FLASH_LITE_CLOUD',
    label: 'Gemini Flash-Lite',
    role: 'FDA Search Grounding',
    modeTag: 'ONLY_IN_CLOUD',
    icon: Globe,
  },
  {
    id: 'GEMINI_TTS_CLOUD',
    label: 'Gemini Flash TTS',
    role: '5-Lang Caregiver Audio',
    modeTag: 'ONLY_IN_CLOUD',
    icon: Volume2,
  },
];

export const ModelOrchestraBar: React.FC<ModelOrchestraBarProps> = ({ logs }) => {
  const countsByEngine = new Map<ModelEngine, number>();
  for (const log of logs) {
    if (log.modelEngine) {
      countsByEngine.set(log.modelEngine, (countsByEngine.get(log.modelEngine) ?? 0) + 1);
    }
  }

  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
      {ENGINES.map((engine) => {
        const count = countsByEngine.get(engine.id) ?? 0;
        const active = count > 0;
        const Icon = engine.icon;
        const isCloud = engine.modeTag === 'ONLY_IN_CLOUD';

        return (
          <div
            key={engine.id}
            className={`rounded-md border px-2.5 py-1.5 transition-colors ${
              active
                ? isCloud
                  ? 'border-blue-300 bg-[#EFF6FF]'
                  : 'border-emerald-300 bg-[#ECFDF5]'
                : 'border-[#DDE4EC] bg-white'
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span
                className={`inline-flex items-center gap-1 text-[10px] font-bold ${
                  active
                    ? isCloud
                      ? 'text-[#1D4ED8]'
                      : 'text-[#047857]'
                    : 'text-[#475569]'
                }`}
              >
                <Icon className="h-3 w-3 shrink-0" aria-hidden={true} />
                <span className="truncate">{engine.label}</span>
              </span>
              <span
                className={`rounded px-1 py-0.5 tabular-mono text-[9px] font-bold ${
                  active
                    ? isCloud
                      ? 'bg-[#1D4ED8] text-white'
                      : 'bg-[#047857] text-white'
                    : 'bg-slate-100 text-[#64748B]'
                }`}
              >
                {count}×
              </span>
            </div>
            <div className="mt-0.5 flex items-center justify-between gap-1 text-[9px] text-[#64748B]">
              <span className="truncate">{engine.role}</span>
              <span className="shrink-0 tabular-mono font-semibold">{engine.modeTag}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
};
