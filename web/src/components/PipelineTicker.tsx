import React from 'react';
import { CheckCircle2, Cloud, Cpu, Globe, Lock, ShieldCheck } from 'lucide-react';
import type { InferenceSource, ModelEngine } from '@/types/medledger';

export type PipelineActiveStage = 0 | 1 | 2 | 3 | 4;

export interface PipelineTelemetry {
  activeStage: PipelineActiveStage;
  piiMasksCount: number;
  extractMs: number;
  extractMode: InferenceSource;
  extractEngine: ModelEngine;
  rxnormAlertCount: number;
  cloudGroundingUsed: boolean;
  airplaneMode: boolean;
  beatLabel?: string;
}

export interface PipelineTickerProps {
  telemetry: PipelineTelemetry;
}

export const PipelineTicker: React.FC<PipelineTickerProps> = ({ telemetry }) => {
  const {
    activeStage,
    piiMasksCount,
    extractMs,
    extractMode,
    extractEngine,
    rxnormAlertCount,
    cloudGroundingUsed,
    airplaneMode,
    beatLabel,
  } = telemetry;

  const engineShort =
    extractEngine === 'APPLE_FOUNDATION'
      ? 'Apple FM'
      : extractEngine === 'CHROME_GEMINI_NANO'
        ? 'Gemini Nano'
        : extractEngine === 'GEMINI_FLASH_LITE_CLOUD'
          ? 'Flash-Lite'
          : 'Local Guard';

  const stages = [
    {
      num: 1,
      label: 'L1 Optical Firewall',
      metric: `0 B PII · ${piiMasksCount} masks`,
      icon: Lock,
      done: activeStage >= 1,
      active: activeStage === 1,
      tone: 'emerald' as const,
    },
    {
      num: 2,
      label: 'L2 Hybrid Extract',
      metric:
        extractMs > 0
          ? `${extractMode} · ${engineShort} (${extractMs} ms)`
          : `${extractMode} · ${engineShort}`,
      icon: extractMode === 'IN_CLOUD' ? Cloud : Cpu,
      done: activeStage >= 2,
      active: activeStage === 2,
      tone: extractMode === 'IN_CLOUD' ? ('amber' as const) : ('emerald' as const),
    },
    {
      num: 3,
      label: 'L3 RxNorm Gate',
      metric: `Non-LLM Math · ${rxnormAlertCount} flag${rxnormAlertCount === 1 ? '' : 's'}`,
      icon: ShieldCheck,
      done: activeStage >= 3,
      active: activeStage === 3,
      tone: rxnormAlertCount > 0 ? ('crimson' as const) : ('emerald' as const),
    },
    {
      num: 4,
      label: 'L4 Cloud Escalation',
      metric: airplaneMode
        ? 'Offline Locked (0 B)'
        : cloudGroundingUsed
          ? 'FDA Search Grounded'
          : 'Standby (0 B Wire)',
      icon: Globe,
      done: cloudGroundingUsed,
      active: activeStage === 4,
      tone: airplaneMode ? ('amber' as const) : ('cobalt' as const),
    },
  ];

  return (
    <div className="rounded-lg border border-[#DDE4EC] bg-[#F8FAFC] p-2.5">
      {beatLabel && (
        <div className="mb-2 flex items-center justify-between rounded border border-emerald-200 bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-semibold text-[#047857]">
          <span className="inline-flex items-center gap-1.5">
            <span className="animate-live-dot h-2 w-2 rounded-full bg-[#047857]" />
            {beatLabel}
          </span>
          <span className="tabular-mono text-[10px]">LIVE PIPELINE</span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        {stages.map((stage) => {
          const Icon = stage.icon;
          const borderClass = stage.active
            ? 'border-[#047857] bg-white ring-1 ring-emerald-400/50'
            : stage.done
              ? stage.tone === 'crimson'
                ? 'border-rose-200 bg-[#FEF2F2]/60'
                : stage.tone === 'amber'
                  ? 'border-amber-200 bg-[#FFFBEB]/70'
                  : stage.tone === 'cobalt'
                    ? 'border-blue-200 bg-[#EFF6FF]/70'
                    : 'border-emerald-200 bg-white'
              : 'border-[#DDE4EC] bg-white/70';

          const accentText =
            stage.tone === 'crimson'
              ? 'text-[#B91C1C]'
              : stage.tone === 'amber'
                ? 'text-[#B45309]'
                : stage.tone === 'cobalt'
                  ? 'text-[#1D4ED8]'
                  : 'text-[#047857]';

          return (
            <div key={stage.num} className={`rounded-md border px-2.5 py-1.5 transition-colors ${borderClass}`}>
              <div className="flex items-center justify-between gap-1">
                <span className={`inline-flex items-center gap-1 text-[10px] font-bold ${accentText}`}>
                  <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">{stage.label}</span>
                </span>
                {stage.done && (
                  <CheckCircle2 className={`h-3 w-3 shrink-0 ${accentText}`} aria-hidden="true" />
                )}
              </div>
              <div className="mt-0.5 truncate tabular-mono text-[10px] font-semibold text-[#0F172A]">
                {stage.metric}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
