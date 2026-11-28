import React, { useMemo } from 'react';
import { Languages, RefreshCw, Square, Volume2 } from 'lucide-react';
import { CAREGIVER_LANGUAGES, localizeCaregiverWarning } from '@/lib/hybridRouter';
import type { CaregiverLanguage, ReconciliationAlert } from '@/types/medledger';

export interface CaregiverAudioPlayerProps {
  alert: ReconciliationAlert;
  selectedLanguage: CaregiverLanguage;
  onChangeLanguage: (lang: CaregiverLanguage) => void;
  isPlaying: boolean;
  isLoading: boolean;
  playbackMode?: 'CLOUD_GEMINI_TTS' | 'BROWSER_SPEECH_SYNTHESIS' | 'UNAVAILABLE';
  onPlay: (alert: ReconciliationAlert, language: CaregiverLanguage) => Promise<void>;
  onStop: () => void;
}

const WAVEFORM_DELAYS = ['0ms', '120ms', '240ms', '80ms', '300ms', '160ms', '60ms'];

export const CaregiverAudioPlayer: React.FC<CaregiverAudioPlayerProps> = ({
  alert,
  selectedLanguage,
  onChangeLanguage,
  isPlaying,
  isLoading,
  playbackMode,
  onPlay,
  onStop,
}) => {
  const englishBaseScript = useMemo(
    () =>
      `${alert.title}. ${alert.description} This is a non-diagnostic label reconciliation notice. Confirm with a licensed pharmacist or physician.`,
    [alert.description, alert.title],
  );

  const localizedCaption = useMemo(
    () => localizeCaregiverWarning(englishBaseScript, selectedLanguage),
    [englishBaseScript, selectedLanguage],
  );

  const activeLangMeta =
    CAREGIVER_LANGUAGES.find((l) => l.code === selectedLanguage) ?? CAREGIVER_LANGUAGES[0];

  return (
    <div className="rounded-lg border border-teal-200/90 bg-[#F0FDFA]/65 p-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* 5-Language Caregiver Selector */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[10px] font-bold tracking-wider text-[#0F766E] uppercase">
            <Languages className="h-3.5 w-3.5" aria-hidden="true" />
            Caregiver Audio:
          </span>
          <div
            role="group"
            aria-label="Caregiver TTS language"
            className="inline-flex rounded border border-teal-200 bg-white p-0.5"
          >
            {CAREGIVER_LANGUAGES.map((lang) => {
              const active = lang.code === selectedLanguage;
              return (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => onChangeLanguage(lang.code)}
                  title={`${lang.label} (${lang.nativeLabel})`}
                  className={`cursor-pointer rounded px-1.5 py-0.5 text-[10px] font-bold transition-colors ${
                    active
                      ? 'bg-[#0F766E] text-white'
                      : 'text-[#334155] hover:bg-teal-50 hover:text-[#0F766E]'
                  }`}
                >
                  {lang.code === 'zh-CN'
                    ? '中文'
                    : lang.code === 'bn-BD'
                      ? 'বাংলা'
                      : lang.shortTag}
                </button>
              );
            })}
          </div>
        </div>

        {/* Play / Stop Button + Live Waveform Indicator */}
        <div className="flex items-center gap-2">
          {isPlaying && (
            <div className="flex h-4 items-end gap-[2px] px-1" aria-hidden="true">
              {WAVEFORM_DELAYS.map((delay, idx) => (
                <span
                  key={idx}
                  style={{ animationDelay: delay }}
                  className="animate-waveform-bar h-3.5 w-[2.5px] rounded-full bg-[#0F766E]"
                />
              ))}
            </div>
          )}

          {playbackMode && (isPlaying || isLoading) && (
            <span className="rounded border border-teal-200 bg-white px-1.5 py-0.5 tabular-mono text-[9px] font-semibold text-[#0F766E]">
              {playbackMode === 'CLOUD_GEMINI_TTS'
                ? 'Gemini TTS · Kore'
                : 'Local Speech · 0 B'}
            </span>
          )}

          {isPlaying ? (
            <button
              type="button"
              onClick={onStop}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-rose-300 bg-[#FEF2F2] px-2.5 py-1 text-[11px] font-semibold text-[#B91C1C] transition-colors hover:bg-rose-100"
            >
              <Square className="h-3 w-3 fill-current" aria-hidden="true" />
              <span>Stop Audio</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={isLoading}
              onClick={() => void onPlay(alert, selectedLanguage)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#0F766E] bg-[#0F766E] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#115E59] disabled:cursor-wait disabled:opacity-70"
            >
              {isLoading ? (
                <RefreshCw className="h-3 w-3 animate-spin" aria-hidden="true" />
              ) : (
                <Volume2 className="h-3 w-3" aria-hidden="true" />
              )}
              <span>
                {isLoading ? 'Synthesizing...' : `Play ${activeLangMeta.shortTag} Audio`}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Synchronized Plain-Language Localized Caregiver Caption */}
      {(selectedLanguage !== 'en-US' || isPlaying) && (
        <div className="mt-2 rounded border border-teal-200/80 bg-white px-2.5 py-1.5 text-[11px] leading-relaxed text-[#1E293B]">
          <span className="mr-1.5 rounded bg-teal-50 px-1 py-0.5 tabular-mono text-[9px] font-bold text-[#0F766E]">
            {activeLangMeta.nativeLabel}
          </span>
          <span>{localizedCaption}</span>
        </div>
      )}
    </div>
  );
};
