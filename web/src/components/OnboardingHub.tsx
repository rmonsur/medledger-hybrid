import React from 'react';
import {
  ArrowRight,
  ClipboardCheck,
  Globe2,
  Lock,
  Network,
  ShieldCheck,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardFooter,
  CardHeader,
} from '@/components/affectui';
import type { AppRoute } from '@/lib/routes';

export type UseCaseId = 'DISCHARGE' | 'TRAVEL' | 'CABINET' | 'AUDIT';

export interface OnboardingHubProps {
  onSelectUseCase: (useCase: UseCaseId) => void;
  onNavigate?: (route: AppRoute) => void;
  isBusy?: boolean;
}

interface UseCaseCardSpec {
  id: UseCaseId;
  title: string;
  subtitle: string;
  concreteLine: string;
  ctaLabel: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number; 'aria-hidden'?: boolean }>;
}

const USE_CASE_CARDS: readonly UseCaseCardSpec[] = [
  {
    id: 'DISCHARGE',
    title: 'Hospital discharge check',
    subtitle: 'Compare hospital orders against bottles at home.',
    concreteLine: 'Catches Norco 5/325 + home Tylenol (5,300 / 4,000 mg)',
    ctaLabel: 'Start discharge check',
    icon: ClipboardCheck,
  },
  {
    id: 'TRAVEL',
    title: 'Travel & cross-border check',
    subtitle: 'Match pharmacy brands across US, India, UK, EU, China, Bangladesh, and Singapore—even offline.',
    concreteLine: 'Dolo 650 (IN) · Co-codamol (UK) · Doliprane (EU) · 泰诺/999 (CN) · Napa (BD) · Panadol (SG)',
    ctaLabel: 'Open travel check',
    icon: Globe2,
  },
  {
    id: 'CABINET',
    title: 'Full cabinet second opinion',
    subtitle: 'Check every prescription and OTC bottle on the table at once.',
    concreteLine: 'Interactive conflict map across 5 post-op & cardiac medications',
    ctaLabel: 'Open conflict map',
    icon: Network,
  },
  {
    id: 'AUDIT',
    title: 'Privacy & safety audit lab',
    subtitle: 'Verify 0 B personal data, glare refusal, prompt-injection defense & 50-bottle eval.',
    concreteLine: 'For clinicians, security reviewers & judges',
    ctaLabel: 'Open safety lab',
    icon: ShieldCheck,
  },
];

export const OnboardingHub: React.FC<OnboardingHubProps> = ({
  onSelectUseCase,
  onNavigate,
  isBusy = false,
}) => {
  return (
    <section
      aria-label="Choose a medication check"
      className="editorial-container py-12 sm:py-16"
    >
      {/* Relaxed Editorial Hero Header */}
      <div className="max-w-[720px]">
        <Badge
          tone="success"
          size="md"
          icon={<Lock className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />}
        >
          On-device privacy · 0 B personal data sent
        </Badge>

        <h2
          className="mt-5 font-display font-bold tracking-tight text-[var(--color-ink)]"
          style={{ fontSize: 'var(--text-display)', lineHeight: 1.08 }}
        >
          Different labels. Same molecule.
        </h2>

        <p className="mt-4 max-w-[60ch] text-[17px] leading-[1.65] text-[var(--color-ink-muted)] sm:text-[18px]">
          Catch hidden double doses across hospital discharges and 7 countries offline—with
          names, birthdates, and bottle photos staying on your device. Pick a check to start.
        </p>
      </div>

      {/* 4 Serene Task Cards (Airy 2x2 Grid) */}
      <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
        {USE_CASE_CARDS.map((card) => {
          const Icon = card.icon;
          return (
            <Card
              key={card.id}
              as="article"
              interactive
              className="justify-between p-7 sm:p-8"
            >
              <div className="space-y-4">
                <CardHeader
                  titleAs="h3"
                  icon={
                    <span className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-[var(--color-accent-soft)] text-[var(--color-accent)]">
                      <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden={true} />
                    </span>
                  }
                  title={
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onSelectUseCase(card.id)}
                      className="text-left font-display text-[20px] font-bold leading-snug text-[var(--color-ink)]"
                    >
                      {card.title}
                    </button>
                  }
                  description={card.subtitle}
                />

                <CardContent>
                  <p className="rounded-[12px] bg-[var(--color-paper)] px-4 py-3 text-[13.5px] leading-relaxed font-medium text-[var(--color-ink-muted)]">
                    {card.concreteLine}
                  </p>
                </CardContent>
              </div>

              <CardFooter className="pt-2">
                <Button
                  variant="ghost"
                  size="md"
                  disabled={isBusy}
                  onClick={() => onSelectUseCase(card.id)}
                  iconRight={<ArrowRight className="h-4 w-4" strokeWidth={2} />}
                  className="-ml-3 font-semibold text-[var(--color-accent)] hover:text-[var(--color-accent-deep)]"
                >
                  {card.ctaLabel}
                </Button>
              </CardFooter>
            </Card>
          );
        })}
      </div>

      {/* Relaxed Editorial Explore Strip */}
      {onNavigate && (
        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--color-rule)] pt-7 text-[15px]">
          <p className="text-[var(--color-ink-muted)]">
            Works in Airplane Mode · 44 active ingredients &amp; 121 brands offline across 7 jurisdictions.
          </p>
          <div className="flex flex-wrap items-center gap-6">
            {(
              [
                { path: '/how-it-works', label: 'How it works' },
                { path: '/jurisdictions', label: 'Explore full drug list' },
                { path: '/for-pros', label: 'For clinicians' },
                { path: '/faq', label: 'FAQ' },
              ] as const
            ).map((item) => (
              <a
                key={item.path}
                href={item.path}
                onClick={(event) => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  event.preventDefault();
                  onNavigate(item.path);
                }}
                className="font-medium text-[var(--color-accent)] underline decoration-[var(--color-accent)]/35 underline-offset-4 transition-colors hover:text-[var(--color-accent-deep)] hover:decoration-[var(--color-accent-deep)]"
              >
                {item.label}
              </a>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
