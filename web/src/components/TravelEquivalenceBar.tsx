import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Globe2, Plus, Search, X } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  SegmentedControl,
  ThinkingLoader,
} from '@/components/affectui';
import { resolveInternationalBrandHybrid } from '@/lib/hybridRouter';
import type {
  EgressAuditLog,
  ForeignBrandLookupResult,
  RemoteConfigState,
} from '@/types/medledger';

export type TravelCountry = 'BD' | 'SG' | 'US';

export interface TravelEquivalenceBarProps {
  travelCountry: TravelCountry;
  onSelectCountry: (country: TravelCountry) => void;
  airplaneMode: boolean;
  remoteConfig: RemoteConfigState;
  isScanning: boolean;
  onAuditLogCreated: (log: EgressAuditLog) => void;
  onAddResolvedBrandToCheck: (result: ForeignBrandLookupResult) => Promise<void>;
}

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
  SG: {
    subtitle:
      'Comparing Singapore Panadol Extra + Cardiprin 100 against US Norco + Coumadin (5,300 mg + bleeding risk)',
    chips: ['Panadol Extra', 'Nurofen 400', 'Cardiprin 100', 'Marevan 5', 'Losec 20'],
  },
  US: {
    subtitle:
      'US travel baseline showing Bangladesh and Singapore pharmacy equivalents for home bottles',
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
    const summary = `${lookupResult.queryBrand} (WHO INN: ${titleCase(lookupResult.whoInnName)}) — US: ${lookupResult.equivalents.US || 'Not listed'} | BD: ${lookupResult.equivalents.BD || 'Not listed'} | SG: ${lookupResult.equivalents.SG || 'Not listed'} · 0 B personal data`;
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
    <Card as="section" aria-label="Travel and cross-border medication comparison" className="mb-5 p-4 sm:p-5">
      {/* Row 1: Title + Traveling In Segmented Control */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Globe2 className="h-4 w-4 shrink-0 text-[var(--color-accent)]" strokeWidth={1.75} aria-hidden="true" />
            <h2 className="font-display text-[16px] font-bold text-[var(--color-ink)]">
              Travel &amp; cross-border comparison
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">{meta.subtitle}</p>
        </div>

        <SegmentedControl<TravelCountry>
          variant="tray"
          size="sm"
          aria-label="Traveling in"
          disabled={isScanning}
          value={travelCountry}
          onChange={handleCountryChange}
          options={[
            { value: 'BD', label: '🇧🇩 Bangladesh (BD)' },
            { value: 'SG', label: '🇸🇬 Singapore (SG)' },
            { value: 'US', label: '🇺🇸 United States (US)' },
          ]}
        />
      </div>

      {/* Row 2: Instant Brand Equivalent Finder + Quick-Tap Chips */}
      <div className="space-y-2.5 border-t border-[var(--color-rule)] pt-3">
        <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--color-ink-muted)]"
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
              placeholder="e.g., Napa Extend, Panadol, Cardiprin, Seclo, Atova, or any foreign brand"
              className="min-h-[38px] w-full rounded-[10px] border border-[var(--color-rule)] bg-[var(--color-paper)] py-1.5 pr-9 pl-9 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)]/75 focus:border-[var(--color-accent)] focus:bg-[var(--color-surface)] focus:outline-none"
            />
            {query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  searchInputRef.current?.focus();
                }}
                aria-label="Clear brand search"
                className="absolute top-1/2 right-2 flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[var(--color-ink-muted)] hover:bg-[var(--color-rule)]/40 hover:text-[var(--color-ink)]"
              >
                <X className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              </button>
            ) : (
              <kbd
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 right-2.5 hidden -translate-y-1/2 rounded border border-[var(--color-rule)] bg-[var(--color-surface)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--color-ink-muted)] sm:inline-flex"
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

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-medium text-[var(--color-ink-muted)]">Quick match:</span>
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
              'Matching WHO INN & regional brands',
            ]}
          />
        </div>
      )}

      {/* Resolved 3-Column Equivalent Strip */}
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
                aria-label="Copy US, Bangladesh, and Singapore equivalents without personal data"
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

          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div className="rounded-[10px] border border-[var(--color-rule)] bg-[var(--color-surface)] px-3 py-2">
              <div className="text-[11px] font-medium text-[var(--color-ink-muted)]">🇺🇸 US</div>
              <div className="mt-0.5 text-sm font-semibold text-[var(--color-ink)]">
                {lookupResult.equivalents.US || 'Not listed'}
              </div>
            </div>
            <div className="rounded-[10px] border border-[var(--color-rule)] bg-[var(--color-surface)] px-3 py-2">
              <div className="text-[11px] font-medium text-[var(--color-ink-muted)]">🇧🇩 Bangladesh</div>
              <div className="mt-0.5 text-sm font-semibold text-[var(--color-ink)]">
                {lookupResult.equivalents.BD || 'Not listed'}
              </div>
            </div>
            <div className="rounded-[10px] border border-[var(--color-rule)] bg-[var(--color-surface)] px-3 py-2">
              <div className="text-[11px] font-medium text-[var(--color-ink-muted)]">🇸🇬 Singapore</div>
              <div className="mt-0.5 text-sm font-semibold text-[var(--color-ink)]">
                {lookupResult.equivalents.SG || 'Not listed'}
              </div>
            </div>
          </div>

          {lookupResult.source === 'OFFLINE_FALLBACK' && (
            <p className="mt-2.5 text-xs text-[var(--color-warn)]">{lookupResult.summary}</p>
          )}
        </div>
      )}
    </Card>
  );
};
