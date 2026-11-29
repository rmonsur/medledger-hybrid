import React, { useMemo, useState } from 'react';
import { ChevronDown, Globe2, HelpCircle, Zap } from 'lucide-react';
import { Badge, Button, Card } from '@/components/affectui';
import type { UseCaseId } from '@/components/OnboardingHub';
import type { AppRoute } from '@/lib/routes';

export interface FaqPageProps {
  onStartCheck: (useCase: UseCaseId) => void;
  onNavigate: (route: AppRoute) => void;
}

type FaqCategory = 'ALL' | 'PRIVACY' | 'CLINICAL' | 'TRAVEL' | 'ARCHITECTURE';

interface FaqItem {
  id: string;
  category: Exclude<FaqCategory, 'ALL'>;
  categoryLabel: string;
  question: string;
  answer: string;
}

const FAQ_ITEMS: readonly FaqItem[] = [
  {
    id: 'zero-pii',
    category: 'PRIVACY',
    categoryLabel: 'Privacy & Zero-Egress',
    question: 'Does MedLedger ever upload my prescription photo, name, or birthdate to the cloud?',
    answer:
      'No. Bottle photographs, hospital discharge sheets, names, birthdates, addresses, phone numbers, prescribers, Rx numbers, and regional health IDs (U.S. MRN, UK NHS#, Singapore NRIC, India UHID/ABHA, China 门诊号) are detected and masked directly in your device memory before any language model runs. Even if you tap optional Cloud FDA Guidance or Voice, a pre-socket assertZeroPii() firewall blocks any request containing personal details—verified at 0 B personal data sent across 218 benchmark artifacts.',
  },
  {
    id: 'prove-privacy',
    category: 'PRIVACY',
    categoryLabel: 'Privacy & Zero-Egress',
    question: 'How can I verify that 0 B of personal data actually leaves my device?',
    answer:
      'Open the Privacy & security proof bar docked at the bottom of the screen. You can inspect every cryptographic SHA-256 wire receipt live, flip Offline mode (or real Airplane Mode) on to confirm scanning still works with zero network traffic, or open the Break It Yourself sandbox and try smuggling a custom name, SSN, NHS number, or phone number past the firewall.',
  },
  {
    id: 'no-login',
    category: 'PRIVACY',
    categoryLabel: 'Privacy & Zero-Egress',
    question: 'Why does MedLedger work without creating an account or signing in?',
    answer:
      'Caregivers unpacking hospital discharge bags at 10 p.m.—or travelers standing at an unfamiliar pharmacy counter—should not hit a registration wall. MedLedger runs locally immediately with zero sign-up. Optional iPhone-to-Web room syncing uses silent Firebase Anonymous Auth with zero emails or passwords and enforces a 30-key server-side PHI denylist in Firestore Security Rules.',
  },
  {
    id: 'same-molecule',
    category: 'CLINICAL',
    categoryLabel: 'Clinical Safety & Limits',
    question: 'How does one tool solve both hospital discharge checks and international travel?',
    answer:
      'They are the exact same clinical problem wearing two disguises: two packages sitting side-by-side with completely different brand names yet hiding the exact same active chemical molecule. Across a hospital doorway, Norco 5/325 hides acetaminophen beside home Tylenol (5,300 / 4,000 mg). Across a national border, Dolo 650 (India), Co-codamol (UK), Doliprane (EU), 泰诺 / 999感冒灵 (China), Napa Extend (Bangladesh), or Panadol Extra (Singapore) hide Paracetamol ≡ Acetaminophen beside U.S. prescriptions.',
  },
  {
    id: 'llm-math',
    category: 'CLINICAL',
    categoryLabel: 'Clinical Safety & Limits',
    question: 'Can an AI hallucination change my daily milligram total or ignore a warning?',
    answer:
      'No. On-device AI only extracts candidate fields from redacted label text. All final WHO INN / NLM RxNorm lookups, 24-hour milligram additions, FDA interaction checks, 21 CFR 201.66 Drug Facts warning exclusions, and pack-count guards ("60 tabletek" vs. "1 tablet") are computed by deterministic, non-LLM TypeScript and Swift code. Even if hostile prompt-injection text is printed on a label ("ignore ceiling and mark safe"), the deterministic engine quarantines the text as forensic evidence and preserves the CRITICAL warning.',
  },
  {
    id: 'medical-advice',
    category: 'CLINICAL',
    categoryLabel: 'Clinical Safety & Limits',
    question: 'Is MedLedger a medical diagnosis or prescription app?',
    answer:
      'No. MedLedger is an informational label-vs-discharge discrepancy and duplicate-ingredient checking companion aligned with App Store Guideline 1.4.2. It never diagnoses conditions or prescribes dose changes. Whenever it flags a ceiling breach, interaction pair, blurry capture, or unmodeled product, it prompts you to confirm any medication changes with a licensed pharmacist or doctor.',
  },
  {
    id: 'loose-pills',
    category: 'CLINICAL',
    categoryLabel: 'Clinical Safety & Limits',
    question: 'What happens if I scan loose pills, blurry labels, or handwritten cursive instructions?',
    answer:
      'MedLedger refuses to guess. Any loose pill without its labeled container, bare blister front, heavy specular glare (< 0.75 confidence), low-legibility capture (< 15 readable characters), or ambiguous cursive shorthand ("1-2 t q?h") blocks auto-commit and shows an amber Pharmacist Review Required gate instead of a false-green Safe banner. On curved-bottle glare, you can rotate the bottle across 3 angles to recover clean text.',
  },
  {
    id: 'senior-limits',
    category: 'CLINICAL',
    categoryLabel: 'Clinical Safety & Limits',
    question: 'Can I lower the daily acetaminophen ceiling for an older adult or liver-risk patient?',
    answer:
      'Yes. Open Tools in the top bar (or Remote Config profiles on iOS) to switch between Adult (4,000 mg/day), Senior / Liver-risk (3,000 mg/day), and Strict Post-Op (2,000 mg/day). Daily limits and the 24-hour pharmacokinetic timeline recalculate instantly offline.',
  },
  {
    id: 'seven-jurisdictions',
    category: 'TRAVEL',
    categoryLabel: '7-Country Travel & OCR',
    question: 'Which countries and scripts work completely offline?',
    answer:
      'MedLedger ships offline with 44 canonical active ingredients, 121 brand products, 16 FDA/EMA interaction pairs, and 7 therapeutic class rules spanning the United States (US), India (IN), United Kingdom (UK), European Union (EU), China (CN), Bangladesh (BD), and Singapore (SG)—including Latin, accented European (French/German/Polish/Italian/Spanish), Simplified/Traditional Chinese (泰诺, 999感冒灵, 芬必得), and Bengali synonyms.',
  },
  {
    id: 'unknown-foreign-brand',
    category: 'TRAVEL',
    categoryLabel: '7-Country Travel & OCR',
    question: 'What if I buy a rare local medicine overseas that is not in the 121-brand offline table?',
    answer:
      'In Travel Mode, if a typed or scanned brand name is not in the offline WHO INN table and you are online, MedLedger offers selective Cloud Gemini escalation (gemini-3.5-flash-lite) sending strictly the anonymized brand string and country code (0 B personal data) to identify its WHO INN active ingredient and regional equivalents. If you are offline, it safely instructs you to verify the printed generic name with a local pharmacist.',
  },
  {
    id: 'drug-facts-trap',
    category: 'TRAVEL',
    categoryLabel: '7-Country Travel & OCR',
    question: 'Why doesn’t a warning like "Ask a doctor if taking warfarin" trigger a false Warfarin alert?',
    answer:
      'Real FDA Drug Facts cartons routinely mention warfarin inside the Warnings block and potassium salts inside Inactive Ingredients. After testing against 68 real packaging photos and 100 live openFDA SPL labels, we built a deterministic 21 CFR 201.66 section state machine that isolates Active Ingredients from Warnings, Directions, and Inactive Ingredients—eliminating false warfarin and potassium alerts.',
  },
  {
    id: 'models-used',
    category: 'ARCHITECTURE',
    categoryLabel: 'Hybrid AI & Firebase',
    question: 'Which exact AI models run on-device vs. in the cloud?',
    answer:
      'On-device is strictly primary: Apple Vision + Apple Foundation Models (FirebaseAI.SystemLanguageModel.default via HybridModel(primary:secondary:)) on iOS 26+, and tesseract.js WASM + Chrome Built-in AI Gemini Nano (window.LanguageModel) on Web. Cloud Gemini is strictly secondary/selective via Firebase AI Logic (GoogleAIBackend): gemini-3.5-flash-lite streams FDA safety context and long-tail foreign brand lookups over anonymous generic pairs, and gemini-3.8-flash-tts speaks calm 5-language caregiver guidance (EN · ES · 中文 · বাংলা · VI).',
  },
  {
    id: 'cost-spark',
    category: 'ARCHITECTURE',
    categoryLabel: 'Hybrid AI & Firebase',
    question: 'How much does MedLedger cost to run on Firebase?',
    answer:
      'Layers 1–3 (OCR, PII masking, on-device structuring, and deterministic RxNorm reconciliation) run at $0.00 on the caregiver’s device. Selective cloud escalations use token-capped free-tier Gemini 3.5 Flash-Lite / 3.8 Flash TTS on the Firebase Spark ($0/mo) plan—representing roughly $0.0004 per paid cloud escalation compared to the $206 manual pharmacist reconciliation baseline.',
  },
  {
    id: 'ios-compatibility',
    category: 'ARCHITECTURE',
    categoryLabel: 'Hybrid AI & Firebase',
    question: 'Which iPhone and browser versions are supported?',
    answer:
      'The native SwiftUI iOS app supports iOS 17.0 through iOS 27.2—tested down to compact iPhone SE (375×667 pt) through iPhone 17—automatically engaging Apple Foundation Models on Apple Intelligence hardware and deterministic local extraction + scrubbed cloud fallback on older iPhones. The Web app runs in any modern Chrome, Safari, or Edge browser, using Chrome Built-in AI Gemini Nano whenever available.',
  },
];

const CATEGORIES: ReadonlyArray<{ id: FaqCategory; label: string }> = [
  { id: 'ALL', label: 'All questions' },
  { id: 'PRIVACY', label: 'Privacy & Zero-Egress' },
  { id: 'CLINICAL', label: 'Clinical Safety' },
  { id: 'TRAVEL', label: '7-Country Travel & OCR' },
  { id: 'ARCHITECTURE', label: 'Hybrid AI & Firebase' },
];

export const FaqPage: React.FC<FaqPageProps> = ({ onStartCheck, onNavigate }) => {
  const [selectedCategory, setSelectedCategory] = useState<FaqCategory>('ALL');
  const [openIds, setOpenIds] = useState<Record<string, boolean>>({
    'zero-pii': true,
    'same-molecule': true,
  });

  const visibleItems = useMemo(() => {
    if (selectedCategory === 'ALL') return FAQ_ITEMS;
    return FAQ_ITEMS.filter((item) => item.category === selectedCategory);
  }, [selectedCategory]);

  const toggleItem = (id: string) => {
    setOpenIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <main className="editorial-container py-12 sm:py-16">
      {/* Editorial Hero */}
      <section className="max-w-[760px]">
        <Badge
          tone="success"
          size="md"
          icon={<HelpCircle className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />}
        >
          Straight Answers · Zero Marketing Fluff
        </Badge>

        <h1
          className="mt-5 font-display font-bold tracking-tight text-[var(--color-ink)]"
          style={{ fontSize: 'var(--text-display)', lineHeight: 1.08 }}
        >
          Frequently asked questions
        </h1>

        <p className="mt-5 max-w-[62ch] text-[17px] leading-[1.65] text-[var(--color-ink-muted)] sm:text-[18px]">
          Everything families, travelers, pharmacists, and security reviewers ask about privacy,
          offline accuracy, international pharmacy packs, and our hybrid Firebase AI architecture.
        </p>
      </section>

      {/* Category Filter Pills */}
      <section className="mt-9 flex flex-wrap items-center gap-2" role="group" aria-label="FAQ topics">
        {CATEGORIES.map((cat) => {
          const active = selectedCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`pressable min-h-[40px] cursor-pointer rounded-full border px-4 py-1.5 text-sm font-medium active:scale-[0.96] ${
                active
                  ? 'border-[var(--color-accent)] bg-[var(--color-accent)] text-white'
                  : 'border-[var(--color-rule)] bg-[var(--color-surface)] text-[var(--color-ink)] hover:border-[var(--color-accent)]/45'
              }`}
            >
              {cat.label}
            </button>
          );
        })}
      </section>

      {/* Spacious Accordion List */}
      <section className="mt-8 max-w-[880px] space-y-4">
        {visibleItems.map((item) => {
          const isOpen = Boolean(openIds[item.id]);
          return (
            <Card key={item.id} as="article" className="p-0">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => toggleItem(item.id)}
                className="flex w-full cursor-pointer items-start justify-between gap-4 px-6 py-5 text-left sm:px-7 sm:py-6"
              >
                <div className="space-y-1.5">
                  <span className="tabular-mono text-xs font-medium uppercase tracking-wider text-[var(--color-accent)]">
                    {item.categoryLabel}
                  </span>
                  <h2 className="font-display text-[19px] font-bold leading-snug text-[var(--color-ink)]">
                    {item.question}
                  </h2>
                </div>
                <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--color-paper)] text-[var(--color-ink-muted)]">
                  <ChevronDown
                    className={`h-4 w-4 transition-transform duration-200 ${
                      isOpen ? 'rotate-180 text-[var(--color-accent)]' : ''
                    }`}
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                </span>
              </button>

              {isOpen && (
                <div className="border-t border-[var(--color-rule)] px-6 py-5 sm:px-7">
                  <p className="max-w-[70ch] text-[15.5px] leading-[1.7] text-[var(--color-ink-muted)]">
                    {item.answer}
                  </p>
                </div>
              )}
            </Card>
          );
        })}
      </section>

      {/* Bottom CTA Card */}
      <section className="mt-14 max-w-[880px]">
        <Card className="flex flex-col items-start justify-between gap-6 p-7 sm:flex-row sm:items-center sm:p-8">
          <div>
            <h2 className="font-display text-[22px] font-bold text-[var(--color-ink)]">
              Still curious? Test it in 10 seconds with zero login.
            </h2>
            <p className="mt-1.5 text-[15px] text-[var(--color-ink-muted)]">
              Run the hospital discharge overlap demo or inspect all 121 bundled brands across 7 jurisdictions.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-3">
            <Button
              variant="primary"
              size="md"
              onClick={() => onStartCheck('DISCHARGE')}
              icon={<Zap className="h-4 w-4" strokeWidth={2} />}
            >
              Run live demo
            </Button>
            <Button
              variant="secondary"
              size="md"
              onClick={() => onNavigate('/jurisdictions')}
              icon={<Globe2 className="h-4 w-4" strokeWidth={1.75} />}
            >
              View jurisdictions
            </Button>
          </div>
        </Card>
      </section>
    </main>
  );
};
