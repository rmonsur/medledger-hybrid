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
  where: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number; 'aria-hidden'?: boolean }>;
}

const ENGINES: readonly EngineDescriptor[] = [
  {
    id: 'APPLE_FOUNDATION',
    label: 'Apple Foundation',
    role: 'iPhone scanner',
    where: 'On device',
    icon: Smartphone,
  },
  {
    id: 'CHROME_GEMINI_NANO',
    label: 'Gemini Nano',
    role: 'Browser reader',
    where: 'On device',
    icon: Cpu,
  },
  {
    id: 'DETERMINISTIC_LOCAL',
    label: 'RxNorm engine',
    role: 'Dose math & firewall',
    where: 'No model',
    icon: ShieldCheck,
  },
  {
    id: 'GEMINI_FLASH_LITE_CLOUD',
    label: 'Gemini Flash-Lite',
    role: 'FDA search citations',
    where: 'Cloud only',
    icon: Globe,
  },
  {
    id: 'GEMINI_TTS_CLOUD',
    label: 'Gemini TTS',
    role: '5-language voice',
    where: 'Cloud only',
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

        return (
          <div
            key={engine.id}
            className={`rounded-[10px] px-3 py-2 transition-colors ${
              active
                ? 'bg-[var(--color-accent-soft)] text-[var(--color-ink)]'
                : 'bg-[var(--color-surface-tint)] text-[var(--color-ink-muted)]'
            }`}
          >
            <div className="flex items-center justify-between gap-1 text-xs font-medium">
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <Icon
                  className={`h-3.5 w-3.5 shrink-0 ${
                    active ? 'text-[var(--color-accent)]' : 'text-[var(--color-ink-muted)]'
                  }`}
                  strokeWidth={1.75}
                  aria-hidden={true}
                />
                <span className="truncate text-[var(--color-ink)]">{engine.label}</span>
              </span>
              <span className="tabular-mono text-[11px] font-medium text-[var(--color-accent-deep)]">
                {count}×
              </span>
            </div>
            <div className="mt-0.5 flex items-center justify-between gap-1 text-[11px] text-[var(--color-ink-muted)]">
              <span className="truncate">{engine.role}</span>
              <span className="shrink-0">{engine.where}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
};
