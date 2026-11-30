import React from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Globe2,
  Network,
  WifiOff,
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

export type UseCaseId = 'DISCHARGE' | 'TRAVEL' | 'DISASTER' | 'CABINET' | 'AUDIT';

export interface OnboardingHubProps {
  onSelectUseCase: (useCase: UseCaseId) => void;
  onNavigate?: (route: AppRoute) => void;
  isBusy?: boolean;
}

interface UseCaseCardSpec {
  id: Exclude<UseCaseId, 'AUDIT'>;
  title: string;
  subtitle: string;
  highlight: string;
  ctaLabel: string;
  badge?: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number; 'aria-hidden'?: boolean }>;
}

const USE_CASE_CARDS: readonly UseCaseCardSpec[] = [
  {
    id: 'DISCHARGE',
    title: 'Hospital discharge',
    subtitle: 'Compare hospital discharge papers against bottles already at home.',
    highlight: 'Catches Norco + Tylenol (5,300 / 4,000 mg)',
    ctaLabel: 'Start discharge check',
    icon: ClipboardCheck,
  },
  {
    id: 'TRAVEL',
    title: 'Travel · 7 countries',
    subtitle: 'Match foreign pharmacy packs against U.S. orders offline.',
    highlight: 'US · India · UK · EU · China · BD · Singapore',
    ctaLabel: 'Open travel check',
    icon: Globe2,
  },
  {
    id: 'DISASTER',
    title: 'Disaster & blackout aid',
    subtitle: 'Verify mixed-country donated relief packs with zero Wi-Fi or cell service.',
    highlight: 'Auto-offline · EU Doliprane + India Combiflam + Cardiprin + Coumadin',
    ctaLabel: 'Launch blackout mode',
    badge: '0 B network',
    icon: WifiOff,
  },
  {
    id: 'CABINET',
    title: 'Full cabinet review',
    subtitle: 'Check every prescription and OTC bottle on the table at once.',
    highlight: 'Interactive conflict map across 5 medications',
    ctaLabel: 'Open conflict map',
    icon: Network,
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
      className="editorial-container py-14 sm:py-18"
    >
      {/* Calm, Condensed Hero Header */}
      <div className="max-w-[740px]">
        <Badge
          tone="success"
          size="md"
          icon={<CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />}
        >
          Offline Available
        </Badge>

        <h2
          className="mt-6 font-display font-bold tracking-tight text-[var(--color-ink)]"
          style={{ fontSize: 'var(--text-display)', lineHeight: 1.08 }}
        >
          Different labels. Same molecule.
        </h2>

        <p className="mt-5 max-w-[58ch] text-[18px] leading-[1.65] text-[var(--color-ink-muted)] sm:text-[19px]">
          Catch hidden double doses across hospital discharges, 7 countries, and zero-Wi-Fi disaster
          relief zones. Names and birthdates stay on your device by default.
        </p>
      </div>

      {/* 4 Focused Clinical & Humanitarian Use-Case Cards (Balanced 2x2 Grid) */}
      <div className="mt-11 grid grid-cols-1 gap-7 md:grid-cols-2">
        {USE_CASE_CARDS.map((card) => {
          const Icon = card.icon;
          const isDisaster = card.id === 'DISASTER';
          return (
            <Card
              key={card.id}
              as="article"
              interactive
              className="justify-between p-8"
            >
              <div className="space-y-5">
                <CardHeader
                  titleAs="h3"
                  icon={
                    <span
                      className={`flex h-12 w-12 items-center justify-center rounded-[14px] ${
                        isDisaster
                          ? 'bg-[var(--color-warn-soft)] text-[var(--color-warn)]'
                          : 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                      }`}
                    >
                      <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden={true} />
                    </span>
                  }
                  action={
                    card.badge ? (
                      <Badge tone="warning" size="sm">
                        {card.badge}
                      </Badge>
                    ) : undefined
                  }
                  title={
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onSelectUseCase(card.id)}
                      className="text-left font-display text-[21px] font-bold leading-snug text-[var(--color-ink)]"
                    >
                      {card.title}
                    </button>
                  }
                  description={card.subtitle}
                />

                <CardContent>
                  <p className="rounded-[12px] bg-[var(--color-paper)] px-4 py-3 text-[14.5px] leading-relaxed font-medium text-[var(--color-ink)]">
                    {card.highlight}
                  </p>
                </CardContent>
              </div>

              <CardFooter className="pt-3">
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

      {/* Quiet Editorial Navigation Strip */}
      {onNavigate && (
        <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--color-rule)] pt-7 text-[15px]">
          <p className="text-[var(--color-ink-muted)]">
            44 active ingredients &amp; 121 brand products bundled offline across 7 jurisdictions.
          </p>
          <div className="flex flex-wrap items-center gap-6">
            {(
              [
                { path: '/how-it-works', label: 'How it works' },
                { path: '/jurisdictions', label: 'Full drug list' },
                { path: '/privacy', label: 'Privacy proof' },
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
                className="font-medium text-[var(--color-accent)] underline decoration-[var(--color-accent)]/35 underline-offset-4 transition-colors hover:text-[var(--color-accent-deep)]"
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
