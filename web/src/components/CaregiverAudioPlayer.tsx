import React, { useMemo } from 'react';
import { Square, Volume2 } from 'lucide-react';
import { Badge, Button, SegmentedControl } from '@/components/affectui';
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

  const languageOptions = useMemo(
    () =>
      CAREGIVER_LANGUAGES.map((lang) => ({
        value: lang.code,
        label:
          lang.code === 'zh-CN' ? '中文' : lang.code === 'bn-BD' ? 'বাংলা' : lang.shortTag,
        ariaLabel: lang.label,
      })),
    [],
  );

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-2">
        {isPlaying ? (
          <Button
            variant="destructive"
            size="md"
            onClick={onStop}
            icon={<Square className="h-3.5 w-3.5 fill-current" />}
            iconRight={
              <span className="flex h-3.5 items-end gap-[2px]" aria-hidden="true">
                {WAVEFORM_DELAYS.map((delay, idx) => (
                  <span
                    key={idx}
                    style={{ animationDelay: delay }}
                    className="animate-waveform-bar h-3.5 w-[2px] rounded-full bg-[var(--color-danger)]"
                  />
                ))}
              </span>
            }
          >
            Stop
          </Button>
        ) : (
          <Button
            variant="secondary"
            size="md"
            loading={isLoading}
            disabled={isLoading}
            onClick={() => void onPlay(alert, selectedLanguage)}
            icon={<Volume2 className="h-4 w-4 text-[var(--color-accent)]" strokeWidth={1.75} />}
          >
            {isLoading ? 'Preparing voice...' : 'Listen'}
          </Button>
        )}

        {/* Calm AffectUI 5-Language Segmented Selector */}
        <SegmentedControl<CaregiverLanguage>
          variant="tray"
          size="sm"
          aria-label="Audio language"
          value={selectedLanguage}
          onChange={onChangeLanguage}
          options={languageOptions}
        />

        {playbackMode && isPlaying && (
          <Badge tone="success" size="sm" live>
            {playbackMode === 'CLOUD_GEMINI_TTS' ? 'Gemini voice' : 'Device voice'}
          </Badge>
        )}
      </div>

      {/* Synchronized Plain-Language Caption when playing or non-English selected */}
      {(selectedLanguage !== 'en-US' || isPlaying) && (
        <p className="rounded-[12px] bg-[var(--color-paper)] px-3.5 py-2.5 text-sm leading-relaxed text-[var(--color-ink)]">
          <Badge tone="success" size="sm" className="mr-2 align-baseline">
            {activeLangMeta.nativeLabel}
          </Badge>
          {localizedCaption}
        </p>
      )}
    </div>
  );
};
