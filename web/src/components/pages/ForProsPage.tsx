import React, { useState } from 'react';
import {
  BarChart3,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileCode2,
  Globe2,
  Lock,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Zap,
} from 'lucide-react';
import { Badge, Button, Card } from '@/components/affectui';
import type { UseCaseId } from '@/components/OnboardingHub';
import type { AppRoute } from '@/lib/routes';

export interface ForProsPageProps {
  onStartCheck: (useCase: UseCaseId) => void;
  onNavigate: (route: AppRoute) => void;
  onOpenBenchmark: () => void;
}

const SAMPLE_ZERO_PII_FHIR_BUNDLE = `{
  "resourceType": "Bundle",
  "type": "collection",
  "timestamp": "2026-11-30T09:15:00Z",
  "meta": {
    "tag": [
      { "system": "https://medledger.app/privacy", "code": "ZERO_PII_VERIFIED", "display": "0 Bytes Patient PHI" }
    ]
  },
  "entry": [
    {
      "resource": {
        "resourceType": "MedicationStatement",
        "status": "active",
        "medicationCodeableConcept": {
          "coding": [
            { "system": "http://www.nlm.nih.gov/research/umls/rxnorm", "code": "856987", "display": "Norco 5/325" },
            { "system": "http://www.nlm.nih.gov/research/umls/rxnorm", "code": "161", "display": "Acetaminophen" }
          ]
        },
        "dosage": [{ "text": "Take 1 tablet by mouth every 6 hours as needed (1,300 mg/day APAP)" }]
      }
    },
    {
      "resource": {
        "resourceType": "DetectedIssue",
        "status": "final",
        "severity": "high",
        "code": { "text": "RXN-CEIL-161 · Daily Acetaminophen Ceiling Breach (5,300 / 4,000 mg)" },
        "detail": "Discharge Norco 5/325 (1,300 mg/day) + Home Tylenol 500 mg (4,000 mg/day). Confirm hold with pharmacist.",
        "extension": [
          { "url": "https://medledger.app/fhir/auditChainRoot", "valueString": "sha256:9f84b2c1...e710a4" }
        ]
      }
    }
  ]
}`;

const CLINICIAN_PILLARS = [
  {
    title: 'Zero-PHI intake with no cloud image storage',
    body: 'Patients and caregivers run optical masking (Apple Vision / WASM OCR + HTML5 Canvas) directly on their own phone or laptop. Because names, DOBs, MRNs, NHS numbers, and raw vial photographs never hit a third-party server, your clinic avoids risky photo uploads while getting a clean ingredient inventory.',
    tag: '0 B PHI Egress',
    icon: Lock,
  },
  {
    title: 'Deterministic RxNorm commit gate behind the AI',
    body: 'Language models parse messy label layouts into drafts—nothing more. Every cumulative milligram sum, therapeutic class duplicate, FDA interaction pair, and 21 CFR 201.66 Drug Facts warning exclusion is computed by auditable local code that refuses to guess on glare, loose pills, or cursive shorthand.',
    tag: 'Non-LLM Math',
    icon: ShieldCheck,
  },
  {
    title: 'Walk-in HL7 FHIR R4 JSON & printable QR sheets',
    body: 'Instead of dumping five plastic bottles onto the pharmacy counter or exam table, patients hand over a 1-page printable reconciliation summary with an ISO/IEC 18004 QR code and downloadable zero-PII FHIR R4 Bundle (MedicationStatement + DetectedIssue + SHA-256 receipt).',
    tag: 'FHIR R4 + QR',
    icon: FileCode2,
  },
  {
    title: '7-jurisdiction cross-border brand decoding',
    body: 'Decode unfamiliar pharmacy packs brought back from India, the UK, Europe, China, Bangladesh, and Singapore (Dolo 650, Combiflam, Co-codamol 8/500, Doliprane, 泰诺, 999感冒灵颗粒, Napa Extend, Panadol Extra, Cardiprin 100) into canonical WHO INN and U.S. RxCUI offline in under a millisecond.',
    tag: '7 Jurisdictions',
    icon: Globe2,
  },
] as const;

export const ForProsPage: React.FC<ForProsPageProps> = ({
  onStartCheck,
  onNavigate,
  onOpenBenchmark,
}) => {
  const [copiedFhir, setCopiedFhir] = useState(false);

  const handleCopyFhirSample = async () => {
    try {
      await navigator.clipboard.writeText(SAMPLE_ZERO_PII_FHIR_BUNDLE);
      setCopiedFhir(true);
      window.setTimeout(() => setCopiedFhir(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleDownloadSampleFhir = () => {
    const blob = new Blob([SAMPLE_ZERO_PII_FHIR_BUNDLE], { type: 'application/fhir+json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'medledger-zero-pii-sample-fhir-r4.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <main className="editorial-container py-12 sm:py-16">
      {/* Editorial Hero */}
      <section className="max-w-[780px]">
        <Badge
          tone="success"
          size="md"
          icon={<Stethoscope className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />}
        >
          For Pharmacists, Hospitalists &amp; Care Teams
        </Badge>

        <h1
          className="mt-5 font-display font-bold tracking-tight text-[var(--color-ink)]"
          style={{ fontSize: 'var(--text-display)', lineHeight: 1.08 }}
        >
          Faster brown-bag reconciliation—with zero patient data on external servers.
        </h1>

        <p className="mt-5 max-w-[64ch] text-[17px] leading-[1.65] text-[var(--color-ink-muted)] sm:text-[18px]">
          Roughly half of discharged patients experience a medication discrepancy at home. MedLedger
          helps caregivers surface duplicate active molecules, discharge mismatches, and foreign
          pharmacy equivalents before the follow-up visit—then hands your team a structured,
          zero-PII summary to confirm.
        </p>

        <div className="mt-8 flex flex-wrap items-center gap-3.5">
          <Button
            variant="primary"
            size="lg"
            onClick={() => onStartCheck('DISCHARGE')}
            icon={<Zap className="h-4 w-4" strokeWidth={2} />}
          >
            Run discharge reconciliation demo
          </Button>
          <Button
            variant="secondary"
            size="lg"
            onClick={onOpenBenchmark}
            icon={<BarChart3 className="h-4 w-4" strokeWidth={1.75} />}
          >
            Inspect 218-artifact audit
          </Button>
        </div>
      </section>

      {/* Clinical Workflow Impact Strip */}
      <section className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-3">
        <Card className="p-6">
          <p className="tabular-mono text-xs font-medium uppercase tracking-wider text-[var(--color-accent)]">
            Real-World Packaging OCR
          </p>
          <p className="mt-2 font-display text-3xl font-bold tabular-nums-strict text-[var(--color-ink)]">
            91.1% · 100%
          </p>
          <p className="mt-1 text-sm leading-relaxed text-[var(--color-ink-muted)]">
            51/56 real packaging photos matched accurately; 12/12 loose-pill &amp; bare-blister
            holdouts refused for pharmacist confirmation.
          </p>
        </Card>

        <Card className="p-6">
          <p className="tabular-mono text-xs font-medium uppercase tracking-wider text-[var(--color-accent)]">
            Live openFDA 100-Label Audit
          </p>
          <p className="mt-2 font-display text-3xl font-bold tabular-nums-strict text-[var(--color-ink)]">
            0 / 100
          </p>
          <p className="mt-1 text-sm leading-relaxed text-[var(--color-ink-muted)]">
            Zero false ingredient matches across 100 live <code className="text-xs">api.fda.gov</code>{' '}
            SPL labels, with 65/100 unmodeled OTC combos safely gated instead of guessed.
          </p>
        </Card>

        <Card className="p-6">
          <p className="tabular-mono text-xs font-medium uppercase tracking-wider text-[var(--color-accent)]">
            Per-Check Latency &amp; Cost
          </p>
          <p className="mt-2 font-display text-3xl font-bold tabular-nums-strict text-[var(--color-ink)]">
            413 ms · $0
          </p>
          <p className="mt-1 text-sm leading-relaxed text-[var(--color-ink-muted)]">
            5.8× faster than cloud-only vision pipelines; Layers 1–3 execute locally at $0.00 with
            selective cloud FDA grounding at $0.0004.
          </p>
        </Card>
      </section>

      {/* 4 Clinician Pillars */}
      <section className="mt-16 border-t border-[var(--color-rule)] pt-12">
        <div className="max-w-[680px]">
          <p className="tabular-mono text-sm font-medium uppercase tracking-wider text-[var(--color-accent)]">
            Built for Transition-of-Care Reality
          </p>
          <h2
            className="mt-2 font-display font-bold text-[var(--color-ink)]"
            style={{ fontSize: 'var(--text-h2)', lineHeight: 1.16 }}
          >
            How MedLedger supports pharmacists and outpatient clinics
          </h2>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
          {CLINICIAN_PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <Card key={pillar.title} as="article" className="p-7 sm:p-8">
                <div className="flex items-center justify-between gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-[var(--color-accent-soft)] text-[var(--color-accent)]">
                    <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <Badge tone="success" size="sm">
                    {pillar.tag}
                  </Badge>
                </div>
                <h3 className="font-display text-[20px] font-bold leading-snug text-[var(--color-ink)]">
                  {pillar.title}
                </h3>
                <p className="text-[15.5px] leading-[1.65] text-[var(--color-ink-muted)]">
                  {pillar.body}
                </p>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Zero-PII HL7 FHIR R4 Preview */}
      <section className="mt-16 border-t border-[var(--color-rule)] pt-12">
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div>
            <p className="tabular-mono text-sm font-medium uppercase tracking-wider text-[var(--color-accent)]">
              Clinical Interoperability
            </p>
            <h2
              className="mt-2 font-display font-bold text-[var(--color-ink)]"
              style={{ fontSize: 'var(--text-h2)', lineHeight: 1.16 }}
            >
              Zero-PII HL7 FHIR R4 &amp; printable QR handoff
            </h2>
            <p className="mt-4 text-[16px] leading-[1.65] text-[var(--color-ink-muted)]">
              Every reconciliation session exports a standards-aligned FHIR R4{' '}
              <code className="text-sm">Bundle</code> containing coded RxNorm{' '}
              <code className="text-sm">MedicationStatement</code> entries,{' '}
              <code className="text-sm">DetectedIssue</code> alerts, and the session&apos;s SHA-256
              audit root—verified by <code className="text-sm">assertZeroPii()</code> before download.
            </p>

            <div className="mt-6 flex flex-wrap gap-3">
              <Button
                variant="primary"
                size="md"
                onClick={handleDownloadSampleFhir}
                icon={<Download className="h-4 w-4" strokeWidth={1.75} />}
              >
                Download sample FHIR R4
              </Button>
              <Button
                variant="secondary"
                size="md"
                onClick={() => onStartCheck('CABINET')}
                icon={<Printer className="h-4 w-4" strokeWidth={1.75} />}
              >
                Open full cabinet &amp; QR print
              </Button>
            </div>
          </div>

          <Card className="overflow-hidden p-0">
            <div className="flex items-center justify-between border-b border-[var(--color-rule)] bg-[var(--color-paper)] px-5 py-3.5">
              <div className="flex items-center gap-2">
                <span className="tabular-mono text-xs font-semibold text-[var(--color-ink)]">
                  Bundle · HL7 FHIR R4 (application/fhir+json)
                </span>
                <Badge tone="success" size="sm">
                  0 B PHI
                </Badge>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => void handleCopyFhirSample()}
                icon={
                  copiedFhir ? (
                    <Check className="h-3.5 w-3.5 text-[var(--color-accent)]" strokeWidth={2} />
                  ) : (
                    <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
                  )
                }
              >
                {copiedFhir ? 'Copied' : 'Copy JSON'}
              </Button>
            </div>
            <pre className="clinical-scroll max-h-[380px] overflow-auto bg-[#15221E] p-5 text-[13px] leading-relaxed text-[#E6F4EF]">
              <code>{SAMPLE_ZERO_PII_FHIR_BUNDLE}</code>
            </pre>
          </Card>
        </div>
      </section>

      {/* Clinical Scope & Safety Boundaries (App Store 1.4.2 / Non-Device CDS) */}
      <section className="mt-16 border-t border-[var(--color-rule)] pt-12">
        <div className="max-w-[700px]">
          <p className="tabular-mono text-sm font-medium uppercase tracking-wider text-[var(--color-accent)]">
            Clinical Governance &amp; Honest Boundaries
          </p>
          <h2
            className="mt-2 font-display font-bold text-[var(--color-ink)]"
            style={{ fontSize: 'var(--text-h2)', lineHeight: 1.16 }}
          >
            Built to assist verification—never to replace licensed judgment
          </h2>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
          <Card className="p-7">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-5 w-5 text-[var(--color-accent)]" strokeWidth={2} />
              <h3 className="font-display text-[19px] font-bold text-[var(--color-ink)]">
                What MedLedger handles deterministically
              </h3>
            </div>
            <ul className="mt-3 space-y-3 text-[15px] leading-relaxed text-[var(--color-ink-muted)]">
              <li>• Masks patient identity locally before any structured parsing begins.</li>
              <li>• Surfaces duplicate active ingredients across brand, generic, and 7-country packs.</li>
              <li>• Calculates cumulative 24-hour exposure against configurable Adult (4,000 mg), Senior/Liver-risk (3,000 mg), or Strict Post-Op (2,000 mg) ceilings.</li>
              <li>• Produces auditable SHA-256 receipts, printable QR sheets, and zero-PII FHIR R4 bundles.</li>
            </ul>
          </Card>

          <Card className="p-7">
            <div className="flex items-center gap-2.5">
              <ShieldAlert className="h-5 w-5 text-[var(--color-warn)]" strokeWidth={2} />
              <h3 className="font-display text-[19px] font-bold text-[var(--color-ink)]">
                What MedLedger always defers to a clinician
              </h3>
            </div>
            <ul className="mt-3 space-y-3 text-[15px] leading-relaxed text-[var(--color-ink-muted)]">
              <li>• Never diagnoses conditions, writes prescriptions, or recommends dose titrations (App Store Guideline 1.4.2 compliant).</li>
              <li>• Refuses auto-commit on loose unlabeled pills, bare blister fronts, heavy specular glare (&lt; 0.75 confidence), or handwritten cursive sigs.</li>
              <li>• Gates unmodeled multi-ingredient OTC cold/flu syrups and topical gels rather than showing a false-green &ldquo;Safe&rdquo; banner.</li>
              <li>• Encourages patients to confirm every &ldquo;Hold&rdquo; decision with their dispensing pharmacist or prescriber.</li>
            </ul>
          </Card>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-[20px] border border-[var(--color-rule)] bg-[var(--color-surface)] p-7">
          <div>
            <h3 className="font-display text-[20px] font-bold text-[var(--color-ink)]">
              Want to audit every bundled molecule &amp; interaction rule?
            </h3>
            <p className="mt-1 text-[15px] text-[var(--color-ink-muted)]">
              Inspect all 121 brand products, 44 ingredients, and 16 FDA/EMA interaction pairs live.
            </p>
          </div>
          <Button variant="secondary" size="lg" onClick={() => onNavigate('/jurisdictions')}>
            Open full database
          </Button>
        </div>
      </section>
    </main>
  );
};
