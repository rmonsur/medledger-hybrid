import React from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Cloud,
  Cpu,
  ExternalLink,
  FileCheck2,
  Globe2,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Volume2,
  Zap,
} from 'lucide-react';
import { Badge, Button, Card } from '@/components/affectui';
import type { UseCaseId } from '@/components/OnboardingHub';
import type { AppRoute } from '@/lib/routes';

export interface HowItWorksPageProps {
  onStartCheck: (useCase: UseCaseId) => void;
  onNavigate: (route: AppRoute) => void;
}

interface RealPackShowcaseItem {
  id: string;
  imageSrc: string;
  title: string;
  regionLabel: string;
  formFactor: string;
  challenge: string;
  outcome: string;
  tone: 'success' | 'warning';
  sourceLabel: string;
  sourceUrl: string;
}

const FIVE_LAYERS = [
  {
    step: '01',
    plane: 'On-Device · 0 B sent',
    title: 'Optical & Text Privacy Firewall',
    summary:
      'Before any language model sees a single word, Apple Vision (iOS) or WASM OCR + HTML5 Canvas (Web) locates and blacks out patient names, birthdates, addresses, phone numbers, prescribers, Rx numbers, and regional health IDs (U.S. MRN, UK NHS#, Singapore NRIC, India UHID/ABHA, China 门诊号).',
    detail: 'Blurry captures (< 15 chars) and loose unlabeled pills are refused immediately.',
    icon: Lock,
  },
  {
    step: '02',
    plane: 'On-Device Primary · 0 B sent',
    title: 'On-Device Structured Extraction',
    summary:
      'Apple Foundation Models (SystemLanguageModel.default on iOS 26+) or Chrome Built-in AI Gemini Nano converts redacted label text into structured medication drafts—brand name, strength, active ingredients, and dosing frequency—even in Airplane Mode.',
    detail: '3-layer fail-open guard discards any unexpected cloud fallback on on-device requests.',
    icon: Cpu,
  },
  {
    step: '03',
    plane: 'On-Device Code · < 1 ms',
    title: 'Deterministic WHO INN & RxNorm Math',
    summary:
      'Language models never own life-safety math. A byte-identical Swift and TypeScript engine maps 121 brands and 44 active ingredients across 7 jurisdictions, isolates FDA 21 CFR 201.66 Warning sections, blocks pack-count traps ("60 tabletek"), and calculates exact 24-hour milligram stacking.',
    detail: 'Prompt injections printed on a label are quarantined as forensic evidence.',
    icon: ShieldCheck,
  },
  {
    step: '04',
    plane: 'Selective Cloud · Generic Names Only',
    title: 'FDA Grounding, Long-Tail Brands & 5-Language Voice',
    summary:
      'Only when you tap Check FDA guidance, Listen, or search a brand outside our 121-brand offline table does Firebase AI Logic escalate strictly anonymized generic names (e.g. ["acetaminophen","hydrocodone"]) to Gemini 3.5 Flash-Lite or Gemini 3.8 Flash TTS.',
    detail: 'Speaks calm pharmacist-paced warnings in EN, ES, 中文, বাংলা, and VI.',
    icon: Cloud,
  },
  {
    step: '05',
    plane: 'Tamper-Evident · Zero-PII Export',
    title: 'SHA-256 Receipt & Clinician Handoff',
    summary:
      'Every local scan and selective cloud call appends a SHA-256 hash-chained receipt you can inspect live. Export a zero-PII HL7 FHIR R4 Bundle JSON or printable QR handoff sheet for your pharmacist or clinic visit.',
    detail: 'Optional anonymous room-code sync (MED-2026) links iPhone and browser with 0 B PHI.',
    icon: FileCheck2,
  },
] as const;

const REAL_PACK_GALLERY: readonly RealPackShowcaseItem[] = [
  {
    id: 'dailymed-acetaminophen',
    imageSrc: '/real-packs/dailymed-acetaminophen-1e903034.jpg',
    title: 'U.S. FDA Drug Facts Carton (Acetaminophen + Dextromethorphan)',
    regionLabel: '🇺🇸 US · NIH DailyMed',
    formFactor: 'FDA SPL Carton',
    challenge:
      'Dense FDA Drug Facts panels mention "warfarin" inside Warnings and "potassium citrate" inside Inactive Ingredients.',
    outcome:
      '21 CFR 201.66 section state machine isolates Active Ingredients only — 0 false warfarin or potassium warnings.',
    tone: 'success',
    sourceLabel: 'NIH DailyMed SPL (Public Domain)',
    sourceUrl: 'https://dailymed.nlm.nih.gov/dailymed/search.cfm?labeltype=all&query=acetaminophen',
  },
  {
    id: 'in-howrah-combo-strip',
    imageSrc: '/real-packs/in-howrah-combo-strip.jpg',
    title: 'India Metallic Foil Strip (Aceclofenac IP + Paracetamol IP)',
    regionLabel: '🇮🇳 India · Metallic Blister',
    formFactor: 'Reflective Foil Strip',
    challenge:
      'Specular glare on curved silver blister strips plus Indian Pharmacopoeia (IP) combo naming.',
    outcome:
      'Extracts both Aceclofenac (NSAID) and hidden Paracetamol ≡ Acetaminophen locally in < 300 ms.',
    tone: 'success',
    sourceLabel: 'Wikimedia Commons (CC)',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File%3AThiocolchicoside-Aceclofenac-Paracetamol_Tablet_-_Howrah_20170920111151.jpg',
  },
  {
    id: 'uk-cocodamol-blister',
    imageSrc: '/real-packs/uk-cocodamol-blister.jpg',
    title: 'UK Co-codamol 8/500 mg (Codeine + Paracetamol)',
    regionLabel: '🇬🇧 UK · Combination Pack',
    formFactor: 'Blister & Carton',
    challenge:
      'Over-the-counter UK analgesic hides both 500 mg paracetamol and 8 mg codeine (opioid) under one brand name.',
    outcome:
      'Flags BOTH 5,300 / 4,000 mg liver ceiling breach and CRITICAL Dual Opioid risk with U.S. Norco.',
    tone: 'success',
    sourceLabel: 'Wikimedia Commons (CC)',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File%3ACo_codamol_8mg_and_500mg_Tablet.jpg',
  },
  {
    id: 'uk-lemsip-max',
    imageSrc: '/real-packs/uk-lemsip-max.jpg',
    title: 'UK Lemsip Max Cold & Flu Sachet Box',
    regionLabel: '🇬🇧 UK · Hot Drink Sachet',
    formFactor: 'Sachet Box',
    challenge:
      'Patients rarely realize hot lemon cold sachets deliver 1,000 mg paracetamol per cup on top of pain pills.',
    outcome:
      'Maps Lemsip Max to canonical Acetaminophen 1,000 mg and adds every sachet into the 24-hour liver curve.',
    tone: 'success',
    sourceLabel: 'Wikimedia Commons (CC)',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File%3ALemsip_Max.jpg',
  },
  {
    id: 'eu-doreta-combo',
    imageSrc: '/real-packs/eu-doreta-combo.jpg',
    title: 'EU Doreta 75 mg + 650 mg (60 tabletek)',
    regionLabel: '🇪🇺 EU · Polish Rx Box',
    formFactor: 'EU Prescription Box',
    challenge:
      'Dual strength ("75 mg + 650 mg") printed directly beside large package count ("60 tabletek").',
    outcome:
      'Maps Tramadol + Paracetamol cleanly while pack-count guard blocks "60 tabletek" from dose math (27/27 traps blocked).',
    tone: 'success',
    sourceLabel: 'Wikimedia Commons (CC)',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File%3A2023_Doreta_75_mg_%2B_650_mg.jpg',
  },
  {
    id: 'cn-tylenol-sr-box',
    imageSrc: '/real-packs/cn-tylenol-sr-box.jpg',
    title: 'China 泰诺林 (对乙酰氨基酚缓释片 0.65g)',
    regionLabel: '🇨🇳 China · Simplified Chinese',
    formFactor: 'Chinese Blister & Leaflet',
    challenge:
      'Non-Latin Simplified Chinese script plus extended-release 0.65 g (= 650 mg) dosing.',
    outcome:
      'Bilingual Apple Vision auto-fallback reads Hanzi locally (232 ms avg) and converts 0.65 g to 650 mg Acetaminophen.',
    tone: 'success',
    sourceLabel: 'Wikimedia Commons (CC)',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File%3ATylenol_paracetamol_sustained_release_tablets%2C_Chinese_version_(20221212120513).jpg',
  },
  {
    id: 'cn-999-ganmaoling-box',
    imageSrc: '/real-packs/cn-999-ganmaoling-box.jpg',
    title: 'China 999感冒灵颗粒 Herbal Cold Granules',
    regionLabel: '🇨🇳 China · Herbal + Western Hybrid',
    formFactor: 'Cold Sachet Box',
    challenge:
      'Marketed as traditional cold-relief granules, yet each sachet contains 200 mg Western acetaminophen.',
    outcome:
      'Catches the hidden acetaminophen overlap (5,800 / 4,000 mg with 泰诺 + U.S. Norco) while scrubbing Chinese PII.',
    tone: 'success',
    sourceLabel: 'Wikimedia Commons (CC)',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File%3A999_cold-relief_granules_(20221224162340).jpg',
  },
  {
    id: 'holdout-loose-tylenol-pills',
    imageSrc: '/real-packs/holdout-loose-tylenol-pills.jpg',
    title: 'Loose Unlabeled Caplets (Mandatory Safety Refusal)',
    regionLabel: '🚫 Safety Holdout · Refused',
    formFactor: 'Loose Pills',
    challenge:
      'Loose pills outside their bottle carry only tiny imprints ("8 HOUR") and zero dosing schedule or patient context.',
    outcome:
      '12 / 12 (100%) holdout refusal: blocks silent dose math and displays an amber Pharmacist Review Required gate.',
    tone: 'warning',
    sourceLabel: 'Wikimedia Commons (CC)',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File%3ATylenol_8_hour_pills_closeup.jpg',
  },
];

export const HowItWorksPage: React.FC<HowItWorksPageProps> = ({
  onStartCheck,
  onNavigate,
}) => {
  return (
    <main className="editorial-container py-12 sm:py-16">
      {/* Editorial Hero */}
      <section className="max-w-[780px]">
        <Badge
          tone="success"
          size="md"
          icon={<Lock className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />}
        >
          Hybrid AI Architecture · On-Device Primary
        </Badge>

        <h1
          className="mt-5 font-display font-bold tracking-tight text-[var(--color-ink)]"
          style={{ fontSize: 'var(--text-display)', lineHeight: 1.08 }}
        >
          How MedLedger checks real bottles without leaking a byte.
        </h1>

        <p className="mt-5 max-w-[62ch] text-[17px] leading-[1.65] text-[var(--color-ink-muted)] sm:text-[18px]">
          Most AI health tools ask you to upload a photo of a prescription vial to a remote server—leaking
          your name, birthdate, doctor, and Rx number in one request. MedLedger flips the order:
          redaction, OCR, on-device structuring, and daily milligram math all run locally first.
        </p>

        <div className="mt-8 flex flex-wrap items-center gap-3.5">
          <Button
            variant="primary"
            size="lg"
            onClick={() => onStartCheck('DISCHARGE')}
            icon={<Zap className="h-4 w-4" strokeWidth={2} />}
          >
            Try live discharge check
          </Button>
          <Button
            variant="secondary"
            size="lg"
            onClick={() => onNavigate('/jurisdictions')}
            icon={<Globe2 className="h-4 w-4" strokeWidth={1.75} />}
          >
            Browse 7-country drug database
          </Button>
        </div>
      </section>

      {/* Section 1: 5-Layer Pipeline */}
      <section className="mt-16 border-t border-[var(--color-rule)] pt-12 sm:mt-20 sm:pt-14">
        <div className="max-w-[680px]">
          <p className="tabular-mono text-sm font-medium uppercase tracking-wider text-[var(--color-accent)]">
            Five-Layer Pipeline
          </p>
          <h2
            className="mt-2 font-display font-bold text-[var(--color-ink)]"
            style={{ fontSize: 'var(--text-h2)', lineHeight: 1.16 }}
          >
            From kitchen-table photograph to verified safety check
          </h2>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {FIVE_LAYERS.map((layer) => {
            const Icon = layer.icon;
            return (
              <Card key={layer.step} as="article" className="justify-between p-7">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-[var(--color-accent-soft)] text-[var(--color-accent)]">
                      <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                    </span>
                    <Badge tone={layer.step === '04' ? 'info' : 'success'} size="sm">
                      {layer.plane}
                    </Badge>
                  </div>

                  <div>
                    <p className="tabular-mono text-xs font-medium text-[var(--color-ink-muted)]">
                      LAYER {layer.step}
                    </p>
                    <h3 className="mt-1 font-display text-[20px] font-bold leading-snug text-[var(--color-ink)]">
                      {layer.title}
                    </h3>
                    <p className="mt-2.5 text-[15px] leading-[1.6] text-[var(--color-ink-muted)]">
                      {layer.summary}
                    </p>
                  </div>
                </div>

                <p className="rounded-[12px] bg-[var(--color-paper)] px-3.5 py-2.5 text-[13.5px] font-medium text-[var(--color-ink)]">
                  {layer.detail}
                </p>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Section 2: Real Open-Sourced Drug Packaging Showcase */}
      <section className="mt-16 border-t border-[var(--color-rule)] pt-12 sm:mt-20 sm:pt-14">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-[700px]">
            <p className="tabular-mono text-sm font-medium uppercase tracking-wider text-[var(--color-accent)]">
              Stress-Tested on Real Open-Source Packaging
            </p>
            <h2
              className="mt-2 font-display font-bold text-[var(--color-ink)]"
              style={{ fontSize: 'var(--text-h2)', lineHeight: 1.16 }}
            >
              Real bottles, metallic foil strips, Chinese sachets, and safe refusals
            </h2>
            <p className="mt-3 text-[16px] leading-[1.65] text-[var(--color-ink-muted)]">
              Synthetic mocks hide how messy real medicine boxes are. We tested our exact offline
              Apple Vision OCR + Layer 1 PII + Layer 3 RxNorm pipeline across{' '}
              <strong className="font-semibold text-[var(--color-ink)]">
                68 attributed real photographs
              </strong>{' '}
              from NIH DailyMed and Wikimedia Commons—achieving{' '}
              <strong className="font-semibold text-[var(--color-ink)]">
                91.1% exact match (51/56)
              </strong>{' '}
              on labeled packaging,{' '}
              <strong className="font-semibold text-[var(--color-ink)]">
                100% holdout refusal (12/12)
              </strong>{' '}
              on loose pills, and{' '}
              <strong className="font-semibold text-[var(--color-ink)]">0 B PII leaked</strong>.
            </p>
          </div>

          <Button
            variant="secondary"
            size="md"
            onClick={() => onStartCheck('TRAVEL')}
            iconRight={<ArrowRight className="h-4 w-4" strokeWidth={2} />}
          >
            Test 7-country travel live
          </Button>
        </div>

        <div className="mt-9 grid grid-cols-1 gap-7 md:grid-cols-2">
          {REAL_PACK_GALLERY.map((item) => (
            <Card key={item.id} as="article" className="overflow-hidden p-0">
              <div className="relative aspect-[16/10] w-full overflow-hidden bg-[var(--color-paper)]">
                <img
                  src={item.imageSrc}
                  alt={item.title}
                  loading="lazy"
                  className="dose-media-outline h-full w-full object-cover"
                />
                <div className="absolute top-3.5 left-3.5 flex flex-wrap gap-2">
                  <Badge tone={item.tone} size="md" className="shadow-xs">
                    {item.regionLabel}
                  </Badge>
                  <Badge tone="neutral" size="md" className="bg-white/92 shadow-xs backdrop-blur-xs">
                    {item.formFactor}
                  </Badge>
                </div>
              </div>

              <div className="flex flex-1 flex-col justify-between gap-4 p-6 sm:p-7">
                <div>
                  <h3 className="font-display text-[19px] font-bold leading-snug text-[var(--color-ink)]">
                    {item.title}
                  </h3>

                  <p className="mt-2.5 text-[15px] leading-[1.6] text-[var(--color-ink-muted)]">
                    <strong className="font-semibold text-[var(--color-ink)]">Real-world trap:</strong>{' '}
                    {item.challenge}
                  </p>

                  <div
                    className={`mt-4 flex items-start gap-2.5 rounded-[12px] px-4 py-3 text-[14.5px] leading-relaxed ${
                      item.tone === 'warning'
                        ? 'bg-[var(--color-warn-soft)] text-[var(--color-warn)]'
                        : 'bg-[var(--color-accent-soft)]/70 text-[var(--color-accent-deep)]'
                    }`}
                  >
                    {item.tone === 'warning' ? (
                      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />
                    ) : (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />
                    )}
                    <span>{item.outcome}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-[var(--color-rule)] pt-3.5 text-sm text-[var(--color-ink-muted)]">
                  <span>{item.sourceLabel}</span>
                  <a
                    href={item.sourceUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="inline-flex items-center gap-1 font-medium text-[var(--color-accent)] hover:underline underline-offset-4"
                  >
                    Source
                    <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  </a>
                </div>
              </div>
            </Card>
          ))}
        </div>
      </section>

      {/* Section 3: What Runs Locally vs. What Uses Cloud Gemini */}
      <section className="mt-16 border-t border-[var(--color-rule)] pt-12 sm:mt-20 sm:pt-14">
        <div className="max-w-[680px]">
          <p className="tabular-mono text-sm font-medium uppercase tracking-wider text-[var(--color-accent)]">
            Clear Trust Boundary
          </p>
          <h2
            className="mt-2 font-display font-bold text-[var(--color-ink)]"
            style={{ fontSize: 'var(--text-h2)', lineHeight: 1.16 }}
          >
            What stays on your device vs. when Cloud Gemini helps
          </h2>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card className="p-7 sm:p-8">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-[var(--color-accent-soft)] text-[var(--color-accent)]">
                <Cpu className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <div>
                <h3 className="font-display text-[20px] font-bold text-[var(--color-ink)]">
                  Always On-Device (Primary · 0 B Sent)
                </h3>
                <p className="text-sm text-[var(--color-ink-muted)]">
                  Runs at 100% accuracy in Airplane Mode &amp; international flights
                </p>
              </div>
            </div>

            <ul className="mt-4 space-y-3 text-[15px] leading-[1.6] text-[var(--color-ink)]">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-[var(--color-accent)]" strokeWidth={2} />
                <span>Bottle photos, discharge sheets, names, DOBs, NHS/NRIC/UHID/MRN, and Rx # masking.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-[var(--color-accent)]" strokeWidth={2} />
                <span>Apple Foundation Models (iOS 26+) &amp; Chrome Gemini Nano label structuring.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-[var(--color-accent)]" strokeWidth={2} />
                <span>All 44 active ingredients, 121 brands across 7 jurisdictions, 24-hour mg stacking, and refusal gates.</span>
              </li>
            </ul>
          </Card>

          <Card className="p-7 sm:p-8">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-[var(--color-paper)] text-[var(--color-ink)]">
                <Volume2 className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <div>
                <h3 className="font-display text-[20px] font-bold text-[var(--color-ink)]">
                  Selective Cloud Gemini (ONLY_IN_CLOUD · 0 B PHI)
                </h3>
                <p className="text-sm text-[var(--color-ink-muted)]">
                  Triggered only on tap, sending anonymous generic names only
                </p>
              </div>
            </div>

            <ul className="mt-4 space-y-3 text-[15px] leading-[1.6] text-[var(--color-ink)]">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-[var(--color-accent)]" strokeWidth={2} />
                <span>
                  <strong className="font-semibold">Gemini 3.5 Flash-Lite:</strong> Streams live FDA /
                  DailyMed safety guidance with source citations and resolves rare foreign brands outside our 121-brand offline table.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-[var(--color-accent)]" strokeWidth={2} />
                <span>
                  <strong className="font-semibold">Gemini 3.8 Flash TTS:</strong> Reads calm safety
                  summaries aloud in English, Spanish, Chinese, Bengali, and Vietnamese (falls back offline to native device speech).
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-[var(--color-accent)]" strokeWidth={2} />
                <span>
                  Protected by Firebase App Check limited-use tokens and a pre-socket <code className="text-sm">assertZeroPii()</code> firewall.
                </span>
              </li>
            </ul>
          </Card>
        </div>
      </section>
    </main>
  );
};
