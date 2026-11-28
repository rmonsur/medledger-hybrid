import React, { useMemo } from 'react';
import { RefreshCw, Square, Volume2 } from 'lucide-react';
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

const WAVEFORM_DELAYS = ['0ms', '110ms', '220ms', '70ms', '260ms', '150ms'];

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
      `${alert.title}. ${alert.description} This is a label discrepancy check only. Please confirm with your pharmacist or physician.`,
    [alert.description, alert.title],
  );

  const localizedCaption = useMemo(
    () => localizeCaregiverWarning(englishBaseScript, selectedLanguage),
    [englishBaseScript, selectedLanguage],
  );

  const activeLangMeta =
    CAREGIVER_LANGUAGES.find((l) => l.code === selectedLanguage) ?? CAREGIVER_LANGUAGES[0];

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-2">
        {isPlaying ? (
          <button
            type="button"
            onClick={onStop}
            className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-[12px] border border-[var(--color-danger)]/35 bg-[var(--color-danger-soft)] px-3.5 text-sm font-semibold text-[var(--color-danger)] transition-colors active:scale-[0.96]"
          >
            <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            <span>Stop</span>
            <span className="flex h-3.5 items-end gap-[2px] pl-0.5" aria-hidden="true">
              {WAVEFORM_DELAYS.map((delay, idx) => (
                <span
                  key={idx}
                  style={{ animationDelay: delay }}
                  className="animate-waveform-bar h-3.5 w-[2px] rounded-full bg-[var(--color-danger)]"
                />
              ))}
            </span>
          </button>
        ) : (
          <button
            type="button"
            disabled={isLoading}
            onClick={() => void onPlay(alert, selectedLanguage)}
            className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-[12px] border border-[var(--color-rule)] bg-[var(--color-surface)] px-3.5 text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-surface-tint)] active:scale-[0.96] disabled:cursor-wait disabled:opacity-70"
          >
            {isLoading ? (
              <RefreshCw className="h-4 w-4 animate-spin text-[var(--color-accent)]" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Volume2 className="h-4 w-4 text-[var(--color-accent)]" strokeWidth={1.75} aria-hidden="true" />
            )}
            <span>{isLoading ? 'Preparing voice...' : 'Listen'}</span>
          </button>
        )}

        {/* Calm 5-Language Selector Pills */}
        <div
          role="group"
          aria-label="Audio language"
          className="inline-flex rounded-[12px] bg-[var(--color-surface-tint)] p-1"
        >
          {CAREGIVER_LANGUAGES.map((lang) => {
            const active = lang.code === selectedLanguage;
            return (
              <button
                key={lang.code}
                type="button"
                onClick={() => onChangeLanguage(lang.code)}
                title={lang.label}
                className={`min-h-[30px] cursor-pointer rounded-[8px] px-2 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[var(--color-surface)] text-[var(--color-ink)] shadow-2xs'
                    : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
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

        {playbackMode && isPlaying && (
          <span className="text-xs text-[var(--color-ink-muted)]">
            {playbackMode === 'CLOUD_GEMINI_TTS' ? 'Gemini voice' : 'Device voice'}
          </span>
        )}
      </div>

      {/* Synchronized Plain-Language Caption when playing or non-English selected */}
      {(selectedLanguage !== 'en-US' || isPlaying) && (
        <p className="rounded-[12px] bg-[var(--color-surface-tint)] px-3.5 py-2.5 text-sm leading-relaxed text-[var(--color-ink)]">
          <span className="mr-2 rounded-full bg-[var(--color-surface)] px-2 py-0.5 text-xs font-medium text-[var(--color-accent-deep)]">
            {activeLangMeta.nativeLabel}
          </span>
          {localizedCaption}
        </p>
      )}
    </div>
  );
};
