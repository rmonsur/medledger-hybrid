import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Globe2, Plus, Search, X } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ThinkingLoader,
} from '@/components/affectui';
import { resolveInternationalBrandHybrid } from '@/lib/hybridRouter';
import type {
  EgressAuditLog,
  ForeignBrandLookupResult,
  RemoteConfigState,
} from '@/types/medledger';

export type TravelCountry = 'BD' | 'IN' | 'UK' | 'EU' | 'CN' | 'SG' | 'US';

export interface TravelEquivalenceBarProps {
  travelCountry: TravelCountry;
  onSelectCountry: (country: TravelCountry) => void;
  airplaneMode: boolean;
  remoteConfig: RemoteConfigState;
  isScanning: boolean;
  onAuditLogCreated: (log: EgressAuditLog) => void;
  onAddResolvedBrandToCheck: (result: ForeignBrandLookupResult) => Promise<void>;
}

const REGION_OPTIONS: ReadonlyArray<{
  value: TravelCountry;
  flag: string;
  shortLabel: string;
  fullLabel: string;
}> = [
  { value: 'BD', flag: '🇧🇩', shortLabel: 'BD', fullLabel: 'Bangladesh' },
  { value: 'IN', flag: '🇮🇳', shortLabel: 'India', fullLabel: 'India' },
  { value: 'UK', flag: '🇬🇧', shortLabel: 'UK', fullLabel: 'United Kingdom' },
  { value: 'EU', flag: '🇪🇺', shortLabel: 'EU', fullLabel: 'European Union' },
  { value: 'CN', flag: '🇨🇳', shortLabel: 'China', fullLabel: 'China' },
  { value: 'SG', flag: '🇸🇬', shortLabel: 'SG', fullLabel: 'Singapore' },
  { value: 'US', flag: '🇺🇸', shortLabel: 'US', fullLabel: 'United States' },
];

const COUNTRY_META: Record<
  TravelCountry,
  {
    subtitle: string;
    chips: readonly string[];
  }
> = {
  BD: {
    subtitle: 'Comparing Dhaka Napa Extend 665 mg against US Norco 5/325 (5,290 / 4,000 mg)',
    chips: ['Napa 500', 'Seclo 20', 'Atova 40', 'Ecosprin 75', 'Amdocal 5'],
  },
  IN: {
    subtitle:
      'Comparing Mumbai Dolo 650 + Combiflam against US Norco 5/325 (5,200 / 4,000 mg hidden triple-brand APAP)',
    chips: ['Dolo 650', 'Combiflam', 'Crocin', 'Zerodol-P', 'Glycomet 500'],
  },
  UK: {
    subtitle:
      'Comparing London Co-codamol 8/500 mg against US Norco 5/325 (5,300 mg APAP + Dual Opioid CRITICAL)',
    chips: ['Co-codamol 8/500', 'Lemsip Max', 'Anadin Extra', 'Voltarol 50', 'Panadol Advance'],
  },
  EU: {
    subtitle:
      'Comparing Paris Doliprane 1000 mg + Aspirin Protect 100 against US Norco + Coumadin (5,300 mg + bleeding risk)',
    chips: ['Doliprane 1000', 'Efferalgan Codéine', 'Doreta 75/650', 'Tachipirina', 'Ibalgin 400'],
  },
  CN: {
    subtitle:
      'Comparing Beijing 泰诺 650 mg + 999感冒灵颗粒 against US Norco 5/325 (5,800 / 4,000 mg · Chinese OCR & 0 B PII)',
    chips: ['泰诺', '999感冒灵', '芬必得', '拜阿司匹灵', '白加黑'],
  },
  SG: {
    subtitle:
      'Comparing Singapore Panadol Extra + Cardiprin 100 against US Norco + Coumadin (5,300 mg + bleeding risk)',
    chips: ['Panadol Extra', 'Nurofen 400', 'Cardiprin 100', 'Marevan 5', 'Losec 20'],
  },
  US: {
    subtitle:
      'US travel baseline showing India, UK, EU, China, Bangladesh & Singapore pharmacy equivalents',
    chips: ['Tylenol', 'Advil', 'Lipitor', 'Coumadin', 'Prilosec'],
  },
};

function titleCase(text: string): string {
  return text
    .split(/\s+/)
    .map((part) => (part.length > 0 ? part.charAt(0).toUpperCase() + part.slice(1) : part))
    .join(' ');
}

export const TravelEquivalenceBar: React.FC<TravelEquivalenceBarProps> = ({
  travelCountry,
  onSelectCountry,
  airplaneMode,
  remoteConfig,
  isScanning,
  onAuditLogCreated,
  onAddResolvedBrandToCheck,
}) => {
  const [query, setQuery] = useState('');
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [copiedEquiv, setCopiedEquiv] = useState(false);
  const [lookupResult, setLookupResult] = useState<ForeignBrandLookupResult | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const meta = COUNTRY_META[travelCountry];

  // Best-in-Class Keyboard Power: press '/' to focus the brand equivalent finder
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      event.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleCopyEquivalents = async () => {
    if (!lookupResult) return;
    const eq = lookupResult.equivalents;
    const parts = [
      eq.US ? `US: ${eq.US}` : null,
      eq.IN ? `IN: ${eq.IN}` : null,
      eq.UK ? `UK: ${eq.UK}` : null,
      eq.EU ? `EU: ${eq.EU}` : null,
      eq.CN ? `CN: ${eq.CN}` : null,
      eq.BD ? `BD: ${eq.BD}` : null,
      eq.SG ? `SG: ${eq.SG}` : null,
    ].filter(Boolean);
    const summary = `${lookupResult.queryBrand} (WHO INN: ${titleCase(lookupResult.whoInnName)}) — ${parts.join(' | ')} · 0 B personal data`;
    try {
      await navigator.clipboard.writeText(summary);
      setCopiedEquiv(true);
      window.setTimeout(() => setCopiedEquiv(false), 1800);
    } catch {
      // Ignore clipboard permission errors in restricted contexts
    }
  };

  const runLookup = async (rawTerm: string) => {
    const cleaned = rawTerm.trim();
    if (!cleaned) return;
    setIsLookingUp(true);
    try {
      const result = await resolveInternationalBrandHybrid(cleaned, travelCountry, {
        airplaneMode,
        remoteConfig,
      });
      setLookupResult(result);
      onAuditLogCreated(result.auditLog);
    } finally {
      setIsLookingUp(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runLookup(query);
  };

  const handleChipClick = (chip: string) => {
    setQuery(chip);
    void runLookup(chip);
  };

  const handleAddClick = async () => {
    if (!lookupResult || lookupResult.usGenericName === 'unknown') return;
    setIsAdding(true);
    try {
      await onAddResolvedBrandToCheck(lookupResult);
    } finally {
      setIsAdding(false);
    }
  };

  const handleCountryChange = (nextCountry: TravelCountry) => {
    setLookupResult(null);
    setQuery('');
    onSelectCountry(nextCountry);
  };

  const innDisplay = lookupResult
    ? lookupResult.whoInnName.toLowerCase() !== lookupResult.usGenericName.toLowerCase() &&
      lookupResult.usGenericName !== 'unknown'
      ? `${titleCase(lookupResult.whoInnName)} ≡ ${titleCase(lookupResult.usGenericName)}`
      : titleCase(lookupResult.whoInnName)
    : '';

  return (
    <Card as="section" aria-label="Travel and cross-border medication comparison" className="mb-7 p-6 sm:p-7">
      {/* Row 1: Title + 7-Jurisdiction Spacious Selector */}
      <div className="space-y-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <Globe2 className="h-5 w-5 shrink-0 text-[var(--color-accent)]" strokeWidth={1.75} aria-hidden="true" />
            <h2 className="font-display text-[20px] font-bold text-[var(--color-ink)]">
              Travel &amp; cross-border comparison
            </h2>
            <Badge tone="success" size="sm">
              7 jurisdictions · Offline
            </Badge>
          </div>
          <p className="mt-1.5 text-[15px] leading-relaxed text-[var(--color-ink-muted)]">{meta.subtitle}</p>
        </div>

        <div
          role="radiogroup"
          aria-label="Traveling in"
          className="flex flex-wrap items-center gap-2"
        >
          {REGION_OPTIONS.map((opt) => {
            const active = travelCountry === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={opt.fullLabel}
                disabled={isScanning}
                onClick={() => handleCountryChange(opt.value)}
                className={`pressable inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full border px-4 py-1.5 text-sm font-semibold active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-60 ${
                  active
                    ? 'border-[var(--color-accent)] bg-[var(--color-accent)] text-white shadow-xs'
                    : 'border-[var(--color-rule)] bg-[var(--color-paper)] text-[var(--color-ink)] hover:border-[var(--color-accent)]/50 hover:bg-[var(--color-surface)]'
                }`}
              >
                <span aria-hidden="true">{opt.flag}</span>
                <span>{opt.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Row 2: Instant Brand Equivalent Finder + Quick-Tap Chips */}
      <div className="space-y-3.5 border-t border-[var(--color-rule)] pt-4">
        <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[240px] flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--color-ink-muted)]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Instant brand equivalent finder"
              aria-keyshortcuts="/"
              placeholder="e.g., Dolo 650, Co-codamol, Doliprane, 泰诺, 999感冒灵, Napa, Panadol"
              className="min-h-[44px] w-full rounded-[12px] border border-[var(--color-rule)] bg-[var(--color-paper)] py-2 pr-10 pl-10 text-[15px] text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)]/75 focus:border-[var(--color-accent)] focus:bg-[var(--color-surface)] focus:outline-none"
            />
            {query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  searchInputRef.current?.focus();
                }}
                aria-label="Clear brand search"
                className="absolute top-1/2 right-2.5 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[var(--color-ink-muted)] hover:bg-[var(--color-rule)]/40 hover:text-[var(--color-ink)]"
              >
                <X className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              </button>
            ) : (
              <kbd
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 rounded border border-[var(--color-rule)] bg-[var(--color-surface)] px-2 py-0.5 text-xs font-medium text-[var(--color-ink-muted)] sm:inline-flex"
              >
                /
              </kbd>
            )}
          </div>

          <Button
            type="submit"
            variant="primary"
            size="md"
            loading={isLookingUp}
            disabled={isLookingUp || !query.trim()}
          >
            Compare
          </Button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-sm font-medium text-[var(--color-ink-muted)]">Quick match:</span>
          {meta.chips.map((chip) => (
            <Button
              key={chip}
              variant="secondary"
              size="sm"
              disabled={isLookingUp}
              onClick={() => handleChipClick(chip)}
              className="rounded-full"
            >
              {chip}
            </Button>
          ))}
        </div>
      </div>

      {/* Thinking Loader during resolution */}
      {isLookingUp && (
        <div>
          <ThinkingLoader
            size="sm"
            variant="pill"
            interval={700}
            loop
            phases={[
              'Scrubbing personal text locally',
              'Matching WHO INN & 7-region brands',
            ]}
          />
        </div>
      )}

      {/* Resolved 7-Jurisdiction Equivalent Strip */}
      {lookupResult && !isLookingUp && (
        <div className="rounded-[14px] border border-[var(--color-rule)] bg-[var(--color-paper)] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-display text-sm font-bold text-[var(--color-ink)]">
                WHO INN: {innDisplay}
              </span>
              {lookupResult.strengthMg > 0 && (
                <span className="tabular-mono text-xs text-[var(--color-ink-muted)]">
                  {lookupResult.strengthMg} mg
                </span>
              )}
              <Badge
                tone={
                  lookupResult.source === 'OFFLINE_WHO_INN_TABLE'
                    ? 'success'
                    : lookupResult.source === 'LIVE_CLOUD_GEMINI'
                      ? 'info'
                      : 'warning'
                }
                size="sm"
              >
                {lookupResult.source === 'OFFLINE_WHO_INN_TABLE'
                  ? 'Offline WHO INN · 0 B'
                  : lookupResult.source === 'LIVE_CLOUD_GEMINI'
                    ? 'Live Gemini Cloud · 0 B PHI'
                    : 'Offline · Verify printed generic'}
              </Badge>
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => void handleCopyEquivalents()}
                aria-label="Copy 7-region international equivalents without personal data"
                icon={
                  copiedEquiv ? (
                    <Check className="h-3.5 w-3.5 text-[var(--color-accent)]" strokeWidth={2} />
                  ) : (
                    <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
                  )
                }
              >
                {copiedEquiv ? 'Copied' : 'Copy'}
              </Button>
              {lookupResult.usGenericName !== 'unknown' && (
                <Button
                  variant="secondary"
                  size="sm"
                  loading={isAdding}
                  disabled={isAdding || isScanning}
                  onClick={() => void handleAddClick()}
                  icon={<Plus className="h-3.5 w-3.5" strokeWidth={2} />}
                >
                  Add to check
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                aria-label="Clear brand comparison"
                onClick={() => setLookupResult(null)}
                icon={<X className="h-3.5 w-3.5" strokeWidth={1.75} />}
              />
            </div>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {(
              [
                { code: 'US', label: '🇺🇸 US', value: lookupResult.equivalents.US },
                { code: 'IN', label: '🇮🇳 India', value: lookupResult.equivalents.IN },
                { code: 'UK', label: '🇬🇧 UK', value: lookupResult.equivalents.UK },
                { code: 'EU', label: '🇪🇺 EU', value: lookupResult.equivalents.EU },
                { code: 'CN', label: '🇨🇳 China', value: lookupResult.equivalents.CN },
                { code: 'BD', label: '🇧🇩 Bangladesh', value: lookupResult.equivalents.BD },
                { code: 'SG', label: '🇸🇬 Singapore', value: lookupResult.equivalents.SG },
              ] as const
            ).map((cell) => {
              const isHighlighted = cell.code === travelCountry || cell.code === lookupResult.region;
              return (
                <div
                  key={cell.code}
                  className={`rounded-[10px] border px-3 py-2 ${
                    isHighlighted
                      ? 'border-[var(--color-accent)]/40 bg-[var(--color-accent-soft)]/50'
                      : 'border-[var(--color-rule)] bg-[var(--color-surface)]'
                  }`}
                >
                  <div className="text-xs font-medium text-[var(--color-ink-muted)]">
                    {cell.label}
                  </div>
                  <div className="mt-1 text-sm font-semibold text-[var(--color-ink)]">
                    {cell.value || 'Not listed'}
                  </div>
                </div>
              );
            })}
          </div>

          {lookupResult.source === 'OFFLINE_FALLBACK' && (
            <p className="mt-2.5 text-xs text-[var(--color-warn)]">{lookupResult.summary}</p>
          )}
        </div>
      )}
    </Card>
  );
};
