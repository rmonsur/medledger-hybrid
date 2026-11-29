// Adapted from AffectUI (https://github.com/flohoeller/affectui)
// MIT License — Copyright (c) 2026 Florian Höller (adfects)

import { createElement, type ComponentPropsWithRef, type ReactNode } from "react";

/*
 * Badge – a single self-contained file, clean style.
 * A small status label – soft Dose tint with matching text, optional leading dot or icon,
 * a live dot that pulses softly while active, or a round count like 3 or 99+.
 */

export type HugeIcon = readonly (readonly [string, { readonly [key: string]: string | number }])[];

export type BadgeTone = "neutral" | "info" | "success" | "warning" | "danger" | "purple";

export type BadgeProps = ComponentPropsWithRef<"span"> & {
  /** neutral: warm gray · info: emerald info · success: pharmacy emerald · warning: amber · danger: crimson · purple: accent tag */
  tone?: BadgeTone;
  /** sm: 20px high, 11px text · md: 24px high, 12px text */
  size?: "sm" | "md";
  /** A small dot in the tone's color before the text */
  dot?: boolean;
  /** The dot pulses softly – for running, live and active states */
  live?: boolean;
  /** An icon before the text: any element (e.g. Lucide SVG) or a Hugeicons icon object */
  icon?: ReactNode | HugeIcon;
  /** Makes it a round count: the number in place of the text, "99+" above max */
  count?: number;
  /** The highest count shown in full – above it the badge reads max+ */
  max?: number;
};

export function Badge({
  tone = "neutral",
  size = "sm",
  dot,
  live,
  icon,
  count,
  max = 99,
  className,
  children,
  ...rest
}: BadgeProps) {
  const hue = TONES.includes(tone) ? tone : "neutral";
  const scale = size === "md" ? "md" : "sm";
  const isCount = typeof count === "number" && Number.isFinite(count);
  const lead = isCount ? null : live || dot ? "dot" : icon != null && icon !== false ? "icon" : null;
  const empty = !isCount && !lead && (children == null || children === false || children === "");
  if (empty) return null;

  return (
    <>
      <style href="ui-badge-clean" precedence="default">
        {css}
      </style>
      <span
        className={["ui-bdgc", className].filter(Boolean).join(" ")}
        data-tone={hue}
        data-size={scale}
        data-count={isCount ? "" : undefined}
        data-lead={lead ?? undefined}
        {...rest}
      >
        {lead === "dot" && <span className="ui-bdgc__dot" data-live={live ? "" : undefined} aria-hidden="true" />}
        {lead === "icon" && (
          <span className="ui-bdgc__icon" aria-hidden="true">
            <Glyph icon={icon} />
          </span>
        )}
        {isCount ? formatCount(count, max) : <span className="ui-bdgc__label">{children}</span>}
      </span>
    </>
  );
}

const TONES: BadgeTone[] = ["neutral", "info", "success", "warning", "danger", "purple"];

const formatCount = (count: number, max: number) => {
  const n = Math.max(0, Math.floor(count));
  const top = Math.max(0, Math.floor(Number.isFinite(max) ? max : 99));
  const format = (v: number) => new Intl.NumberFormat().format(v);
  return n > top ? `${format(top)}+` : format(n);
};

const isHugeIcon = (icon: unknown): icon is HugeIcon =>
  Array.isArray(icon) && icon.length > 0 && icon.every((part) => Array.isArray(part) && typeof part[0] === "string");

function Glyph({ icon }: { icon: ReactNode | HugeIcon }) {
  if (!isHugeIcon(icon)) return <>{icon}</>;
  return (
    <svg viewBox="0 0 24 24" fill="none" focusable="false">
      {icon.map(([tag, { key, ...attrs }], i) =>
        createElement(tag, { ...attrs, key: String(key ?? i), ...("strokeWidth" in attrs ? { strokeWidth: STROKE } : null) }),
      )}
    </svg>
  );
}
const STROKE = 2;

const css = /* css */ `
@layer theme, base, components, utilities;
@layer components {
.ui-bdgc {
  --ui-bdgc-neutral-bg: var(--aui-subtle, #f3f1eb);
  --ui-bdgc-neutral-fg: var(--aui-muted, #5a6c64);
  --ui-bdgc-neutral-dot: var(--aui-border-strong, #d4cfc3);
  --ui-bdgc-info-bg: var(--aui-info-soft, #e6f4ef);
  --ui-bdgc-info-fg: var(--aui-info, #0a5f49);
  --ui-bdgc-success-bg: var(--aui-success-soft, #e6f4ef);
  --ui-bdgc-success-fg: var(--aui-success, #0a5f49);
  --ui-bdgc-warning-bg: var(--aui-warning-soft, #fef9ec);
  --ui-bdgc-warning-fg: var(--aui-warning, #b45309);
  --ui-bdgc-danger-bg: var(--aui-danger-soft, #fdf2f2);
  --ui-bdgc-danger-fg: var(--aui-danger, #c0292b);
  --ui-bdgc-purple-bg: color-mix(in srgb, var(--aui-purple, #6d4c9c) 11%, transparent);
  --ui-bdgc-purple-fg: var(--aui-purple, #6d4c9c);

  --bg: var(--ui-bdgc-neutral-bg);
  --fg: var(--ui-bdgc-neutral-fg);
  --dot: currentColor;
  --h: 24px;
  --pad: 10px;
  --lead: 8px;
  --mark: 13px;

  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 6px;
  box-sizing: border-box;
  max-width: 100%;
  height: var(--h);
  padding: 0 var(--pad);
  border-radius: 999px;
  background: var(--bg);
  color: var(--fg);
  font-family: var(--aui-font, var(--font-body, "Instrument Sans", ui-sans-serif, system-ui, sans-serif));
  font-size: 12.5px;
  font-weight: 500;
  line-height: 18px;
  letter-spacing: 0;
  white-space: nowrap;
  vertical-align: middle;
  font-variant-numeric: tabular-nums;
  -webkit-font-smoothing: antialiased;
}
.ui-bdgc[data-size="md"] {
  --h: 30px;
  --pad: 12px;
  --lead: 9px;
  --mark: 14px;
  gap: 6px;
  font-size: 13.5px;
}
.ui-bdgc[data-lead] { padding-inline-start: var(--lead); }

.ui-bdgc[data-tone="neutral"] { --dot: var(--ui-bdgc-neutral-dot); }
.ui-bdgc[data-tone="info"] { --bg: var(--ui-bdgc-info-bg); --fg: var(--ui-bdgc-info-fg); }
.ui-bdgc[data-tone="success"] { --bg: var(--ui-bdgc-success-bg); --fg: var(--ui-bdgc-success-fg); }
.ui-bdgc[data-tone="warning"] { --bg: var(--ui-bdgc-warning-bg); --fg: var(--ui-bdgc-warning-fg); }
.ui-bdgc[data-tone="danger"] { --bg: var(--ui-bdgc-danger-bg); --fg: var(--ui-bdgc-danger-fg); }
.ui-bdgc[data-tone="purple"] { --bg: var(--ui-bdgc-purple-bg); --fg: var(--ui-bdgc-purple-fg); }

.ui-bdgc__label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ui-bdgc__dot {
  position: relative;
  flex: none;
  width: 6px;
  height: 6px;
  margin: 0 1px;
  border-radius: 50%;
  background: var(--dot);
}
.ui-bdgc__dot[data-live]::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: var(--dot);
  animation: ui-bdgc-live 1.8s cubic-bezier(0.22, 1, 0.36, 1) infinite;
}

.ui-bdgc__icon {
  display: grid;
  flex: none;
  place-items: center;
  width: var(--mark);
  height: var(--mark);
}
.ui-bdgc__icon > svg,
.ui-bdgc__icon > img { display: block; width: 100%; height: 100%; }

.ui-bdgc[data-count] {
  justify-content: center;
  min-width: var(--h);
  padding: 0 6px;
  border-radius: 999px;
}
}

@keyframes ui-bdgc-live {
  0% { transform: scale(1); opacity: 0.5; }
  70%, 100% { transform: scale(2.6); opacity: 0; }
}

@media (prefers-reduced-motion: reduce) {
  .ui-bdgc__dot[data-live]::after { animation: none; opacity: 0; }
}
`;
