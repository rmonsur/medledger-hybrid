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

export type UseCaseId = 'DISCHARGE' | 'TRAVEL' | 'CABINET' | 'AUDIT';

export interface OnboardingHubProps {
  onSelectUseCase: (useCase: UseCaseId) => void;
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
  isBusy = false,
}) => {
  return (
    <section
      aria-label="Choose a medication check"
      className="mx-auto w-full max-w-[1040px] px-5 py-8"
    >
      {/* Calm Hero Header */}
      <div className="max-w-2xl">
        <Badge
          tone="success"
          size="md"
          icon={<Lock className="h-3 w-3" strokeWidth={2} aria-hidden="true" />}
        >
          On-device privacy · 0 B personal data sent
        </Badge>

        <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-[var(--color-ink)] sm:text-4xl">
          What are you checking today?
        </h2>

        <p className="mt-2.5 text-[15px] leading-relaxed text-[var(--color-ink-muted)]">
          Names and birthdates stay on your device (0 B sent). Pick a check to start.
        </p>
      </div>

      {/* 4 Serene Task Cards (2x2 Grid, Zero Clutter) */}
      <div className="mt-7 grid grid-cols-1 gap-4 md:grid-cols-2">
        {USE_CASE_CARDS.map((card) => {
          const Icon = card.icon;
          return (
            <Card
              key={card.id}
              as="article"
              interactive
              className="justify-between p-6"
            >
              <div className="space-y-3">
                <CardHeader
                  titleAs="h3"
                  icon={
                    <span className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[var(--color-accent-soft)] text-[var(--color-accent)]">
                      <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden={true} />
                    </span>
                  }
                  title={
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onSelectUseCase(card.id)}
                      className="text-left font-display text-[18px] font-bold leading-snug text-[var(--color-ink)]"
                    >
                      {card.title}
                    </button>
                  }
                  description={card.subtitle}
                />

                <CardContent>
                  <p className="rounded-[12px] bg-[var(--color-paper)] px-3.5 py-2.5 text-xs font-medium text-[var(--color-ink-muted)]">
                    {card.concreteLine}
                  </p>
                </CardContent>
              </div>

              <CardFooter className="pt-1">
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={isBusy}
                  onClick={() => onSelectUseCase(card.id)}
                  iconRight={<ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />}
                  className="-ml-2 font-semibold text-[var(--color-accent)] hover:text-[var(--color-accent-deep)]"
                >
                  {card.ctaLabel}
                </Button>
              </CardFooter>
            </Card>
          );
        })}
      </div>

      {/* Quiet Attribution Line */}
      <p className="mt-7 text-center text-xs text-[var(--color-ink-muted)]">
        Works in Airplane Mode · 0 B personal data sent · UI crafted with AffectUI (MIT)
      </p>
    </section>
  );
};
