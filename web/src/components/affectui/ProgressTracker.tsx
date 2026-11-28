// Adapted from AffectUI (https://github.com/flohoeller/affectui)
// MIT License — Copyright (c) 2026 Florian Höller (adfects)

import { useEffect, useState, type ReactNode } from "react";

/*
 * Progress Tracker – a checklist with a smooth progress bar, in a single self-contained file.
 * Styled for Dose warm morning paper & pharmacy emerald checks. Supports both live controlled
 * pipeline steps (syncing whenever step.done changes) and interactive checklists.
 */

export type ProgressStep = {
  id: string;
  label: string;
  done?: boolean;
  /** Small icon on the right */
  icon?: ReactNode;
};

export type ProgressTrackerProps = {
  title?: string;
  steps: ProgressStep[];
  /** Ticks open steps automatically until user interacts */
  autoPlay?: boolean;
  /** Pause between automatic steps, in ms */
  interval?: number;
  /** When true, steps reflect live `steps[].done` props without toggling on click */
  readOnly?: boolean;
  onChange?: (steps: ProgressStep[]) => void;
  className?: string;
};

export function ProgressTracker({
  title = "Privacy proof pipeline",
  steps: initial,
  autoPlay = false,
  interval = 2200,
  readOnly = false,
  onChange,
  className,
}: ProgressTrackerProps) {
  const [done, setDone] = useState(() => new Set(initial.filter((s) => s.done).map((s) => s.id)));
  const [playing, setPlaying] = useState(autoPlay);

  const signature = initial.map((s) => `${s.id}:${s.done ? 1 : 0}`).join("|");
  useEffect(() => {
    setDone(new Set(initial.filter((s) => s.done).map((s) => s.id)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  const total = initial.length;
  const count = initial.filter((s) => done.has(s.id)).length;
  const progress = total ? count / total : 0;

  const toggle = (id: string) => {
    if (readOnly) return;
    const next = new Set(done);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setDone(next);
    onChange?.(initial.map((s) => ({ ...s, done: next.has(s.id) })));
  };

  useEffect(() => {
    if (!playing || readOnly) return;
    const open = initial.find((s) => !done.has(s.id));
    const t = window.setTimeout(
      () => {
        if (open) toggle(open.id);
        else setDone(new Set(initial.filter((s) => s.done).map((s) => s.id)));
      },
      open ? interval : interval * 2,
    );
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, done, readOnly]);

  return (
    <div
      className={["ui-progressc", className].filter(Boolean).join(" ")}
      data-complete={count === total || undefined}
      onPointerDown={() => setPlaying(false)}
      onKeyDown={() => setPlaying(false)}
    >
      <style href="ui-progress-tracker-clean" precedence="default">
        {css}
      </style>

      <div className="ui-progressc__head">
        <h3 className="ui-progressc__title" dir="auto" title={title}>
          {title}
        </h3>
        <span className="ui-progressc__count" aria-hidden="true">
          <span className="ui-progressc__digit" key={count}>
            {num.format(count)}
          </span>
          /{num.format(total)}
        </span>
      </div>

      <div
        className="ui-progressc__bar"
        role="progressbar"
        aria-label={title}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={count}
        aria-valuetext={`${num.format(count)} of ${num.format(total)} verified`}
      >
        <span className="ui-progressc__fill" style={{ transform: `scaleX(${progress})` }}>
          <span className="ui-progressc__shine" key={count} />
        </span>
      </div>

      <ul className="ui-progressc__list">
        {initial.map((step, index) => {
          const checked = done.has(step.id);
          return (
            <li key={step.id} style={{ animationDelay: `${120 + Math.min(index, 12) * 70}ms` }}>
              <button
                type="button"
                role="checkbox"
                aria-checked={checked}
                aria-readonly={readOnly || undefined}
                className="ui-progressc__step"
                data-readonly={readOnly || undefined}
                onClick={() => toggle(step.id)}
              >
                <span className="ui-progressc__check" aria-hidden="true">
                  <svg viewBox="0 0 24 24">
                    <path d="M6.5 12.5l3.5 3.5 7.5-8" pathLength={1} />
                  </svg>
                </span>
                <span className="ui-progressc__label" title={step.label || undefined}>
                  <span dir="auto">{step.label || "\u00a0"}</span>
                </span>
                {step.icon && (
                  <span className="ui-progressc__icon" aria-hidden="true">
                    {step.icon}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const num = new Intl.NumberFormat("en");

const css = /* css */ `
@layer theme, base, components, utilities;
@layer components {
.ui-progressc {
  --ui-pgc-card: var(--aui-surface, #ffffff);
  --ui-pgc-strong: var(--aui-ink, #15221e);
  --ui-pgc-ink: var(--aui-ink, #15221e);
  --ui-pgc-muted: var(--aui-muted, #5a6c64);
  --ui-pgc-faint: var(--aui-placeholder, #7d8c86);
  --ui-pgc-icon: var(--aui-muted, #5a6c64);
  --ui-pgc-ring: var(--aui-border-strong, #d4cfc3);
  --ui-pgc-track: var(--aui-subtle, #f3f1eb);
  --ui-pgc-hover: var(--color-surface-tint, #f3f7f5);
  --ui-pgc-accent: var(--aui-blue, #0e7a5f);
  --ui-pgc-on-accent: #ffffff;
  --ui-pgc-shine: rgba(255, 255, 255, 0.82);
  --ui-pgc-focus: var(--aui-focus, rgba(14, 122, 95, 0.35));
  --ui-pgc-shadow: var(--aui-shadow-card, 0 1px 2px rgba(21, 34, 30, 0.05), 0 0 0 1px #e5e2d9);
  --ui-pgc-ease: cubic-bezier(0.22, 1, 0.36, 1);

  container-type: inline-size;
  box-sizing: border-box;
  width: 100%;
  padding: 12px 6px 6px;
  background: var(--ui-pgc-card);
  border-radius: 14px;
  box-shadow: var(--ui-pgc-shadow);
  font-family: var(--aui-font, var(--font-body, "Instrument Sans", ui-sans-serif, system-ui, sans-serif));
  font-size: 13px;
  font-weight: 400;
  line-height: 20px;
  color: var(--ui-pgc-ink);
  text-align: left;
  -webkit-font-smoothing: antialiased;
  animation: ui-progressc-in 420ms var(--ui-pgc-ease) both;
}
.ui-progressc *, .ui-progressc *::before, .ui-progressc *::after { box-sizing: border-box; }
:where(.ui-progressc) button { margin: 0; padding: 0; border: 0; background: none; font: inherit; color: inherit; cursor: pointer; }

.ui-progressc__head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; padding: 0 10px; }
.ui-progressc__title {
  margin: 0; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  color: var(--ui-pgc-strong); font-family: var(--font-display, inherit); font-size: 13px; font-weight: 700; line-height: 20px;
}
.ui-progressc__count { font-size: 11px; line-height: 16px; color: var(--ui-pgc-muted); font-family: var(--font-mono, monospace); font-variant-numeric: tabular-nums; white-space: nowrap; }
.ui-progressc__digit { display: inline-block; color: var(--ui-pgc-accent); font-weight: 600; animation: ui-progressc-roll 420ms var(--ui-pgc-ease); }

.ui-progressc__bar { position: relative; height: 4px; margin: 8px 10px 6px; border-radius: 999px; background: var(--ui-pgc-track); overflow: hidden; }
.ui-progressc__fill { position: absolute; inset: 0; border-radius: inherit; background: var(--ui-pgc-accent); transform-origin: 0 50%; overflow: hidden; transition: transform 760ms var(--ui-pgc-ease); }
.ui-progressc__shine { position: absolute; inset: 0; background: linear-gradient(90deg, transparent 30%, var(--ui-pgc-shine) 50%, transparent 70%) 0 0 / 220% 100% no-repeat; animation: ui-progressc-shine 1200ms ease-out both; }

.ui-progressc__list { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0; margin: 0; padding: 0; list-style: none; }
.ui-progressc__list > li { position: relative; animation: ui-progressc-row-in 480ms var(--ui-pgc-ease) both; }

.ui-progressc__step {
  display: flex; align-items: center; gap: 9px; width: 100%; padding: 5px 10px;
  border-radius: 8px; background: transparent; font-size: 12.5px; line-height: 18px; text-align: left;
  transition: background-color 90ms ease-out;
}
.ui-progressc__step[data-readonly] { cursor: default; }
.ui-progressc__step:not([data-readonly]):hover { background: var(--ui-pgc-hover); }
.ui-progressc__step:focus-visible { outline: 2px solid var(--ui-pgc-focus); outline-offset: -2px; }

.ui-progressc__check {
  position: relative; flex: none; display: grid; place-items: center; width: 16px; height: 16px;
  border-radius: 50%; background: transparent; box-shadow: inset 0 0 0 1.25px var(--ui-pgc-ring);
  transition: background-color 220ms var(--ui-pgc-ease), box-shadow 220ms var(--ui-pgc-ease);
}
.ui-progressc__check svg {
  width: 11px; height: 11px; fill: none; stroke: var(--ui-pgc-on-accent); stroke-width: 2.3;
  stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 1; stroke-dashoffset: 1; transition: stroke-dashoffset 120ms ease-in;
}
.ui-progressc__step[aria-checked="true"] .ui-progressc__check {
  background: var(--ui-pgc-accent); box-shadow: inset 0 0 0 1px transparent; animation: ui-progressc-pop 460ms var(--ui-pgc-ease);
}
.ui-progressc__step[aria-checked="true"] .ui-progressc__check svg { stroke-dashoffset: 0; transition: stroke-dashoffset 360ms var(--ui-pgc-ease) 120ms; }

.ui-progressc__label { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; transition: color 240ms ease; }
.ui-progressc__step[aria-checked="true"] .ui-progressc__label { color: var(--ui-pgc-ink); font-weight: 500; }

.ui-progressc__icon { flex: none; display: grid; place-items: center; width: 15px; height: 15px; color: var(--ui-pgc-accent); overflow: hidden; }
.ui-progressc__icon > :is(svg, img) { width: 100%; height: 100%; object-fit: contain; }
}

@keyframes ui-progressc-pop { 0% { transform: scale(0.9); } 60% { transform: scale(1.08); } 100% { transform: scale(1); } }
@keyframes ui-progressc-in { from { opacity: 0; transform: translateY(6px); } }
@keyframes ui-progressc-row-in { from { opacity: 0; transform: translateY(6px); } }
@keyframes ui-progressc-roll { from { opacity: 0; transform: translateY(60%); } to { opacity: 1; transform: none; } }
@keyframes ui-progressc-shine { from { background-position: 120% 0; opacity: 1; } to { background-position: -20% 0; opacity: 0; } }

@media (prefers-reduced-motion: reduce) {
  .ui-progressc, .ui-progressc *, .ui-progressc *::before, .ui-progressc *::after {
    animation: none !important; transition-duration: 1ms !important; transition-delay: 0ms !important;
  }
}
`;
