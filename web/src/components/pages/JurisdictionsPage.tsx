import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  ArrowRight,
  ExternalLink,
  Globe2,
  Pill,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import { Badge, Button, Card, SegmentedControl } from '@/components/affectui';
import type { TravelCountry } from '@/components/TravelEquivalenceBar';
import { DEFAULT_RXNORM_TABLE } from '@/lib/rxnormVerifier';
import type { CountryRegion } from '@/types/medledger';

export interface JurisdictionsPageProps {
  onLaunchRegionCheck: (country: TravelCountry) => void;
}

type RegionFilter = 'ALL' | TravelCountry;
type DatabaseTab = 'BRANDS' | 'INGREDIENTS' | 'INTERACTIONS';

interface JurisdictionMeta {
  code: TravelCountry;
  flag: string;
  name: string;
  authority: string;
  highlight: string;
}

const JURISDICTIONS: readonly JurisdictionMeta[] = [
  {
    code: 'US',
    flag: '🇺🇸',
    name: 'United States',
    authority: 'FDA / NLM RxNorm',
    highlight: 'Norco, Percocet, Tylenol, Advil, Coumadin, Eliquis, Lipitor, Prilosec',
  },
  {
    code: 'IN',
    flag: '🇮🇳',
    name: 'India',
    authority: 'CDSCO / Indian Pharmacopoeia',
    highlight: 'Dolo 650, Combiflam, Crocin, Zerodol-P, Calpol, Glycomet, Ecosprin',
  },
  {
    code: 'UK',
    flag: '🇬🇧',
    name: 'United Kingdom',
    authority: 'MHRA / BNF',
    highlight: 'Co-codamol 8/500, Lemsip Max, Anadin Extra, Voltarol, Panadol Advance',
  },
  {
    code: 'EU',
    flag: '🇪🇺',
    name: 'European Union',
    authority: 'EMA / National Formularies',
    highlight: 'Doliprane 1000, Efferalgan Codéine, Doreta, Tachipirina, Aspirin Protect',
  },
  {
    code: 'CN',
    flag: '🇨🇳',
    name: 'China',
    authority: 'NMPA / Chinese Pharmacopoeia',
    highlight: '泰诺 (Tylenol CN), 999感冒灵, 芬必得, 拜阿司匹灵, 白加黑, 格华止',
  },
  {
    code: 'BD',
    flag: '🇧🇩',
    name: 'Bangladesh',
    authority: 'DGDA / British Pharmacopoeia',
    highlight: 'Napa Extend 665, Napa Extra, Seclo 20, Atova 40, Amdocal 5, Ace Plus',
  },
  {
    code: 'SG',
    flag: '🇸🇬',
    name: 'Singapore',
    authority: 'HSA / Singapore Formulary',
    highlight: 'Panadol Extra, Cardiprin 100, Nurofen 400, Marevan 5, Losec 20',
  },
];

const REGION_BADGE_MAP: Record<string, string> = {
  US: '🇺🇸 US',
  IN: '🇮🇳 India',
  UK: '🇬🇧 UK',
  EU: '🇪🇺 EU',
  CN: '🇨🇳 China',
  BD: '🇧🇩 BD',
  SG: '🇸🇬 SG',
  GLOBAL: '🌐 Global',
};

function formatRiskCategory(raw: string): string {
  return raw
    .toLowerCase()
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

function titleCase(value: string): string {
  return value
    .split(/\s+/)
    .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(' ');
}

export const JurisdictionsPage: React.FC<JurisdictionsPageProps> = ({
  onLaunchRegionCheck,
}) => {
  const [regionFilter, setRegionFilter] = useState<RegionFilter>('ALL');
  const [activeTab, setActiveTab] = useState<DatabaseTab>('BRANDS');
  const [searchQuery, setSearchQuery] = useState('');

  const { ingredients, brandProducts, interactionPairs, therapeuticClassDuplicates } =
    DEFAULT_RXNORM_TABLE;

  // Count brands per jurisdiction (brands with an explicit region + equivalents listed for that jurisdiction)
  const regionStats = useMemo(() => {
    const counts: Record<TravelCountry, { primaryBrands: number; mappedEquivalents: number }> = {
      US: { primaryBrands: 0, mappedEquivalents: 0 },
      IN: { primaryBrands: 0, mappedEquivalents: 0 },
      UK: { primaryBrands: 0, mappedEquivalents: 0 },
      EU: { primaryBrands: 0, mappedEquivalents: 0 },
      CN: { primaryBrands: 0, mappedEquivalents: 0 },
      BD: { primaryBrands: 0, mappedEquivalents: 0 },
      SG: { primaryBrands: 0, mappedEquivalents: 0 },
    };

    for (const product of brandProducts) {
      const reg = (product.region ?? 'US') as CountryRegion;
      if (reg in counts) {
        counts[reg as TravelCountry].primaryBrands += 1;
      }
      if (product.equivalents) {
        for (const code of Object.keys(counts) as TravelCountry[]) {
          if (product.equivalents[code]) {
            counts[code].mappedEquivalents += 1;
          }
        }
      }
    }
    return counts;
  }, [brandProducts]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredBrands = useMemo(() => {
    return brandProducts.filter((product) => {
      const productRegion = (product.region ?? 'US') as RegionFilter;
      if (regionFilter !== 'ALL' && productRegion !== regionFilter) {
        return false;
      }
      if (!normalizedQuery) return true;
      const haystack = [
        product.brandName,
        product.rxcui,
        product.whoInnName ?? '',
        product.region ?? 'US',
        ...product.aliases,
        ...product.defaultComponents.map((c) => `${c.genericName} ${c.strengthMg}mg`),
        ...Object.values(product.equivalents ?? {}),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [brandProducts, regionFilter, normalizedQuery]);

  const filteredIngredients = useMemo(() => {
    if (!normalizedQuery) return ingredients;
    return ingredients.filter((ing) => {
      const haystack = [
        ing.displayName,
        ing.genericName,
        ing.rxcui,
        ing.riskCategory,
        ing.fdaReference,
        ...ing.synonyms,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [ingredients, normalizedQuery]);

  const filteredInteractions = useMemo(() => {
    if (!normalizedQuery) return interactionPairs;
    return interactionPairs.filter((pair) => {
      const haystack = [
        pair.ruleId,
        pair.title,
        pair.ingredientA,
        pair.ingredientB,
        pair.mechanismSummary,
        pair.fdaReference,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [interactionPairs, normalizedQuery]);

  return (
    <main className="editorial-container py-12 sm:py-16">
      {/* Editorial Hero */}
      <section className="max-w-[780px]">
        <Badge
          tone="success"
          size="md"
          icon={<Globe2 className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />}
        >
          100% Offline Formulary · Version {DEFAULT_RXNORM_TABLE.version}
        </Badge>

        <h1
          className="mt-5 font-display font-bold tracking-tight text-[var(--color-ink)]"
          style={{ fontSize: 'var(--text-display)', lineHeight: 1.08 }}
        >
          Seven jurisdictions. Every bundled drug, fully inspectable.
        </h1>

        <p className="mt-5 max-w-[64ch] text-[17px] leading-[1.65] text-[var(--color-ink-muted)] sm:text-[18px]">
          Every brand product, WHO INN molecule, daily safe limit, and FDA/EMA interaction rule
          below ships right inside MedLedger for instant offline checks—with live cloud fallback
          available when you encounter a long-tail brand not listed here.
        </p>
      </section>

      {/* Live Database Totals */}
      <section className="mt-10 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card className="p-6">
          <p className="text-sm font-medium text-[var(--color-ink-muted)]">Jurisdictions covered</p>
          <p className="mt-1 font-display text-3xl font-bold tabular-nums-strict text-[var(--color-ink)]">
            {JURISDICTIONS.length}
          </p>
          <p className="text-sm text-[var(--color-ink-muted)]">US · IN · UK · EU · CN · BD · SG</p>
        </Card>

        <Card className="p-6">
          <p className="text-sm font-medium text-[var(--color-ink-muted)]">Bundled brand products</p>
          <p className="mt-1 font-display text-3xl font-bold tabular-nums-strict text-[var(--color-accent)]">
            {brandProducts.length}
          </p>
          <p className="text-sm text-[var(--color-ink-muted)]">Rx &amp; OTC combos + multi-script</p>
        </Card>

        <Card className="p-6">
          <p className="text-sm font-medium text-[var(--color-ink-muted)]">Active ingredients</p>
          <p className="mt-1 font-display text-3xl font-bold tabular-nums-strict text-[var(--color-ink)]">
            {ingredients.length}
          </p>
          <p className="text-sm text-[var(--color-ink-muted)]">WHO INN + NLM RxCUI limits</p>
        </Card>

        <Card className="p-6">
          <p className="text-sm font-medium text-[var(--color-ink-muted)]">Clinical safety rules</p>
          <p className="mt-1 font-display text-3xl font-bold tabular-nums-strict text-[var(--color-ink)]">
            {interactionPairs.length + therapeuticClassDuplicates.length}
          </p>
          <p className="text-sm text-[var(--color-ink-muted)]">
            {interactionPairs.length} interaction pairs · {therapeuticClassDuplicates.length} class rules
          </p>
        </Card>
      </section>

      {/* 7 Jurisdiction Cards */}
      <section className="mt-14 border-t border-[var(--color-rule)] pt-12">
        <div className="max-w-[680px]">
          <p className="tabular-mono text-sm font-medium uppercase tracking-wider text-[var(--color-accent)]">
            Coverage by Country &amp; Region
          </p>
          <h2
            className="mt-2 font-display font-bold text-[var(--color-ink)]"
            style={{ fontSize: 'var(--text-h2)', lineHeight: 1.16 }}
          >
            Select a jurisdiction to filter the list or run its live check
          </h2>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {JURISDICTIONS.map((jur) => {
            const stat = regionStats[jur.code];
            const isSelected = regionFilter === jur.code;
            return (
              <Card
                key={jur.code}
                as="article"
                selected={isSelected}
                className="justify-between p-6"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span className="text-2xl" aria-hidden="true">
                        {jur.flag}
                      </span>
                      <div>
                        <h3 className="font-display text-[19px] font-bold text-[var(--color-ink)]">
                          {jur.name}
                        </h3>
                        <p className="text-xs font-medium text-[var(--color-ink-muted)]">
                          {jur.authority}
                        </p>
                      </div>
                    </div>
                    <Badge tone={isSelected ? 'success' : 'neutral'} size="md">
                      {stat.primaryBrands} brands
                    </Badge>
                  </div>

                  <p className="text-[14.5px] leading-relaxed text-[var(--color-ink-muted)]">
                    {jur.highlight}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 border-t border-[var(--color-rule)] pt-4">
                  <Button
                    variant={isSelected ? 'primary' : 'secondary'}
                    size="sm"
                    onClick={() => {
                      setActiveTab('BRANDS');
                      setRegionFilter(isSelected ? 'ALL' : jur.code);
                    }}
                  >
                    {isSelected ? 'Showing region' : `Filter (${stat.primaryBrands})`}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onLaunchRegionCheck(jur.code)}
                    iconRight={<ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />}
                    className="font-semibold text-[var(--color-accent)]"
                  >
                    Run live check
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Complete Searchable Drug & Rule Database */}
      <section className="mt-16 border-t border-[var(--color-rule)] pt-12">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="tabular-mono text-sm font-medium uppercase tracking-wider text-[var(--color-accent)]">
              Complete Offline Database
            </p>
            <h2
              className="mt-2 font-display font-bold text-[var(--color-ink)]"
              style={{ fontSize: 'var(--text-h2)', lineHeight: 1.16 }}
            >
              Every medication, ceiling, and interaction rule bundled in MedLedger
            </h2>
          </div>

          <SegmentedControl<DatabaseTab>
            variant="tray"
            size="md"
            kind="tabs"
            aria-label="Database view"
            value={activeTab}
            onChange={setActiveTab}
            options={[
              { value: 'BRANDS', label: `Brands (${brandProducts.length})` },
              { value: 'INGREDIENTS', label: `Ingredients (${ingredients.length})` },
              { value: 'INTERACTIONS', label: `Safety Rules (${interactionPairs.length + therapeuticClassDuplicates.length})` },
            ]}
          />
        </div>

        {/* Search & Region Filter Toolbar */}
        <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-md">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--color-ink-muted)]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search complete drug database"
              placeholder="Search brand, generic, RxCUI, or Chinese / Bengali name..."
              className="min-h-[44px] w-full rounded-[12px] border border-[var(--color-rule)] bg-[var(--color-surface)] py-2 pr-10 pl-10 text-[15px] text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)]/75 focus:border-[var(--color-accent)] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute top-1/2 right-2.5 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[var(--color-ink-muted)] hover:bg-[var(--color-rule)]/40"
              >
                <X className="h-4 w-4" strokeWidth={2} />
              </button>
            )}
          </div>

          {activeTab === 'BRANDS' && (
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter brands by jurisdiction">
              {(['ALL', 'US', 'IN', 'UK', 'EU', 'CN', 'BD', 'SG'] as const).map((code) => {
                const active = regionFilter === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setRegionFilter(code)}
                    className={`pressable min-h-[36px] cursor-pointer rounded-full border px-3.5 text-sm font-medium active:scale-[0.96] ${
                      active
                        ? 'border-[var(--color-accent)] bg-[var(--color-accent)] text-white'
                        : 'border-[var(--color-rule)] bg-[var(--color-surface)] text-[var(--color-ink)] hover:border-[var(--color-accent)]/45'
                    }`}
                  >
                    {code === 'ALL' ? `All (${brandProducts.length})` : code}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* TAB 1: ALL 121 BRAND PRODUCTS */}
        {activeTab === 'BRANDS' && (
          <Card className="mt-6 overflow-hidden p-0">
            <div className="flex items-center justify-between border-b border-[var(--color-rule)] bg-[var(--color-paper)]/70 px-6 py-3.5 text-sm text-[var(--color-ink-muted)]">
              <span>
                Showing <strong className="font-semibold text-[var(--color-ink)]">{filteredBrands.length}</strong> of{' '}
                {brandProducts.length} bundled brand products
              </span>
              {regionFilter !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setRegionFilter('ALL')}
                  className="cursor-pointer font-medium text-[var(--color-accent)] hover:underline underline-offset-4"
                >
                  Show all 7 jurisdictions
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[var(--color-rule)] bg-[var(--color-paper)]/40 text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                    <th className="px-6 py-3.5">Brand Product &amp; Aliases</th>
                    <th className="px-4 py-3.5">Region</th>
                    <th className="px-4 py-3.5">Canonical Active Ingredients</th>
                    <th className="px-4 py-3.5">RxCUI</th>
                    <th className="px-6 py-3.5">Cross-Border Equivalents</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-rule)] text-[14.5px]">
                  {filteredBrands.map((product) => {
                    const regKey = product.region ?? 'US';
                    const eqList = Object.entries(product.equivalents ?? {})
                      .filter(([code, val]) => Boolean(val) && code !== regKey)
                      .slice(0, 4);
                    return (
                      <tr
                        key={`${regKey}-${product.brandName}-${product.rxcui}`}
                        className="align-top transition-colors hover:bg-[var(--color-paper)]/60"
                      >
                        <td className="px-6 py-4">
                          <div className="font-semibold text-[var(--color-ink)]">
                            {product.brandName}
                          </div>
                          {product.whoInnName && (
                            <div className="mt-0.5 text-xs text-[var(--color-ink-muted)]">
                              WHO INN: {titleCase(product.whoInnName)}
                            </div>
                          )}
                          {product.aliases.length > 0 && (
                            <div className="mt-1 text-xs text-[var(--color-ink-muted)]">
                              Aliases: {product.aliases.slice(0, 4).join(', ')}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-4">
                          <Badge tone="neutral" size="sm">
                            {REGION_BADGE_MAP[regKey] ?? regKey}
                          </Badge>
                        </td>
                        <td className="px-4 py-4">
                          <div className="flex flex-col gap-1 tabular-mono text-[13.5px] text-[var(--color-ink)]">
                            {product.defaultComponents.map((comp) => (
                              <span key={`${product.brandName}-${comp.genericName}-${comp.strengthMg}`}>
                                {titleCase(comp.genericName)} {comp.strengthMg} mg
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-4 tabular-mono text-xs text-[var(--color-ink-muted)]">
                          {product.rxcui}
                        </td>
                        <td className="px-6 py-4">
                          {eqList.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5">
                              {eqList.map(([code, label]) => (
                                <span
                                  key={`${product.brandName}-${code}`}
                                  className="rounded-md bg-[var(--color-paper)] px-2 py-1 text-xs text-[var(--color-ink-muted)]"
                                >
                                  <strong className="font-semibold text-[var(--color-ink)]">
                                    {code}:
                                  </strong>{' '}
                                  {label}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-xs text-[var(--color-ink-muted)]">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {filteredBrands.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-6 py-10 text-center text-[15px] text-[var(--color-ink-muted)]">
                        No offline brand products matched &ldquo;{searchQuery}&rdquo;. Inside Travel
                        Mode, MedLedger can escalate unknown foreign brands to Gemini Cloud using
                        only the brand name (0 B personal data).
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {/* TAB 2: ALL 44 ACTIVE INGREDIENTS */}
        {activeTab === 'INGREDIENTS' && (
          <Card className="mt-6 overflow-hidden p-0">
            <div className="border-b border-[var(--color-rule)] bg-[var(--color-paper)]/70 px-6 py-3.5 text-sm text-[var(--color-ink-muted)]">
              Showing <strong className="font-semibold text-[var(--color-ink)]">{filteredIngredients.length}</strong> of{' '}
              {ingredients.length} canonical active ingredients with FDA/EMA daily safety ceilings
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[var(--color-rule)] bg-[var(--color-paper)]/40 text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                    <th className="px-6 py-3.5">Active Ingredient &amp; Multilingual Synonyms</th>
                    <th className="px-4 py-3.5">RxCUI</th>
                    <th className="px-4 py-3.5">Warning / Daily Max</th>
                    <th className="px-4 py-3.5">Risk Focus</th>
                    <th className="px-6 py-3.5">Reference</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-rule)] text-[14.5px]">
                  {filteredIngredients.map((ing) => (
                    <tr
                      key={ing.rxcui}
                      className="align-top transition-colors hover:bg-[var(--color-paper)]/60"
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2 font-semibold text-[var(--color-ink)]">
                          <Pill className="h-4 w-4 shrink-0 text-[var(--color-accent)]" strokeWidth={1.75} />
                          <span>{ing.displayName}</span>
                        </div>
                        <div className="mt-1.5 text-xs leading-relaxed text-[var(--color-ink-muted)]">
                          {ing.synonyms.slice(0, 8).join(' · ')}
                          {ing.synonyms.length > 8 ? ` (+${ing.synonyms.length - 8} more)` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-4 tabular-mono text-xs text-[var(--color-ink-muted)]">
                        {ing.rxcui}
                      </td>
                      <td className="px-4 py-4 tabular-mono text-[13.5px]">
                        <div className="text-[var(--color-ink)]">
                          Max: <strong>{ing.dailyCeilingMg.toLocaleString()} {ing.unit}</strong>
                        </div>
                        <div className="text-xs text-[var(--color-ink-muted)]">
                          Warn: {ing.warningThresholdMg.toLocaleString()} {ing.unit}
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <Badge tone="neutral" size="sm">
                          {formatRiskCategory(ing.riskCategory)}
                        </Badge>
                      </td>
                      <td className="px-6 py-4 text-sm">
                        <a
                          href={ing.fdaUrl}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="inline-flex items-center gap-1 font-medium text-[var(--color-accent)] hover:underline underline-offset-4"
                        >
                          FDA / Guidance
                          <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} />
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {/* TAB 3: INTERACTION PAIRS & THERAPEUTIC CLASS DUPLICATES */}
        {activeTab === 'INTERACTIONS' && (
          <div className="mt-6 space-y-8">
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {filteredInteractions.map((pair) => (
                <Card key={pair.ruleId} as="article" className="p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge
                      tone={pair.severity === 'CRITICAL' ? 'danger' : 'warning'}
                      size="md"
                      icon={
                        pair.severity === 'CRITICAL' ? (
                          <AlertOctagon className="h-3.5 w-3.5" strokeWidth={2} />
                        ) : (
                          <ShieldAlert className="h-3.5 w-3.5" strokeWidth={2} />
                        )
                      }
                    >
                      {pair.severity} · {pair.ruleId}
                    </Badge>
                    <span className="tabular-mono text-xs font-medium text-[var(--color-ink-muted)]">
                      {titleCase(pair.ingredientA)} + {titleCase(pair.ingredientB)}
                    </span>
                  </div>

                  <h3 className="font-display text-[18px] font-bold text-[var(--color-ink)]">
                    {pair.title}
                  </h3>
                  <p className="text-[15px] leading-relaxed text-[var(--color-ink-muted)]">
                    {pair.mechanismSummary}
                  </p>
                  <div className="flex items-center justify-between border-t border-[var(--color-rule)] pt-3 text-sm">
                    <span className="truncate pr-3 text-xs text-[var(--color-ink-muted)]">
                      {pair.fdaReference}
                    </span>
                    <a
                      href={pair.fdaUrl}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="inline-flex shrink-0 items-center gap-1 font-medium text-[var(--color-accent)] hover:underline underline-offset-4"
                    >
                      Source
                      <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </a>
                  </div>
                </Card>
              ))}
            </div>

            <div>
              <h3 className="font-display text-[22px] font-bold text-[var(--color-ink)]">
                Therapeutic Class Duplicate Rules ({therapeuticClassDuplicates.length})
              </h3>
              <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {therapeuticClassDuplicates.map((rule) => (
                  <Card key={rule.ruleId} as="article" className="p-6">
                    <div className="flex items-center justify-between gap-2">
                      <Badge tone={rule.severity === 'CRITICAL' ? 'danger' : 'warning'} size="sm">
                        {rule.severity}
                      </Badge>
                      <span className="tabular-mono text-xs text-[var(--color-ink-muted)]">
                        {rule.ruleId}
                      </span>
                    </div>
                    <h4 className="font-display text-[17px] font-bold text-[var(--color-ink)]">
                      {rule.className}
                    </h4>
                    <p className="text-sm leading-relaxed text-[var(--color-ink-muted)]">
                      {rule.summary}
                    </p>
                    <p className="rounded-[10px] bg-[var(--color-paper)] px-3 py-2 tabular-mono text-xs text-[var(--color-ink)]">
                      {rule.ingredients.map(titleCase).join(' · ')}
                    </p>
                  </Card>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>
    </main>
  );
};
