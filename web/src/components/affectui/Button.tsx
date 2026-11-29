// Adapted from AffectUI (https://github.com/flohoeller/affectui)
// MIT License — Copyright (c) 2026 Florian Höller (adfects)

import {
  isValidElement,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentPropsWithRef,
  type ReactNode,
  type SyntheticEvent,
} from "react";

/*
 * Button – a single self-contained file, clean style.
 * Clean style: a pharmacy-emerald primary chip, a white button with hairline shadows,
 * a quiet ghost and a minimal danger fill. Styles are hoisted once in React 19.
 */

export type ButtonProps = ComponentPropsWithRef<"button"> & {
  /** primary: pharmacy emerald chip · secondary: white with a hairline shadow · ghost: text only · destructive: soft danger fill */
  variant?: "primary" | "secondary" | "ghost" | "destructive";
  size?: "sm" | "md" | "lg";
  /** Shows a shimmer over the label and blocks clicks */
  loading?: boolean;
  /** Icon before the label, e.g. a Lucide icon */
  icon?: ReactNode;
  /** Icon after the label */
  iconRight?: ReactNode;
};

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  icon,
  iconRight,
  children,
  className,
  disabled,
  onClick,
  onPointerEnter,
  type = "button",
  ref,
  ...rest
}: ButtonProps) {
  const text = typeof children === "string" ? children : undefined;
  const hasLabel = children != null && children !== false && children !== "";
  const iconOnly = !hasLabel && Boolean(icon || iconRight);
  const tone = VARIANTS.includes(variant) ? variant : "primary";
  const scale = SIZES.includes(size) ? size : "md";

  const inner = useRef<HTMLButtonElement | null>(null);
  const lastWidth = useRef(0);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const labelKey = text ?? "label";
  const iconKey = loading && icon ? "spinner" : contentKey(icon);
  const iconRightKey = contentKey(iconRight);

  const content = `${labelKey}|${iconKey}|${iconRightKey}`;
  const lastContent = useRef(content);

  useLayoutEffect(() => {
    const el = inner.current;
    if (!el) return;
    const width = el.getBoundingClientRect().width;
    const from = lastWidth.current;
    const changed = lastContent.current !== content;
    lastWidth.current = width;
    lastContent.current = content;
    if (!changed || !from || Math.abs(from - width) < 0.5) return;
    if (
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    if (typeof el.animate === "function") {
      el.animate([{ width: `${from}px` }, { width: `${width}px` }], {
        duration: 420,
        easing: "cubic-bezier(0.25, 1, 0.5, 1)",
      });
    }
  });

  return (
    <>
      <style href="ui-button-clean" precedence="default">
        {css}
      </style>
      <button
        type={type}
        className={["ui-buttonc", className].filter(Boolean).join(" ")}
        data-variant={tone}
        data-size={scale}
        data-loading={loading || undefined}
        data-icon-only={iconOnly || undefined}
        data-icon-left={(!iconOnly && Boolean(icon)) || undefined}
        data-icon-right={(!iconOnly && Boolean(iconRight)) || undefined}
        data-ready={ready || undefined}
        ref={(el) => {
          inner.current = el;
          if (typeof ref === "function") ref(el);
          else if (ref) ref.current = el;
        }}
        disabled={disabled}
        aria-busy={loading || undefined}
        aria-disabled={loading || undefined}
        onClick={(event) => {
          if (loading) {
            event.preventDefault();
            return;
          }
          onClick?.(event);
        }}
        onPointerEnter={(event) => {
          const label = event.currentTarget.querySelector<HTMLElement>(".ui-buttonc__label");
          if (label && text && !rest.title) label.title = label.scrollWidth > label.clientWidth + 1 ? text : "";
          onPointerEnter?.(event);
        }}
        {...rest}
      >
        {icon && (
          <span className="ui-buttonc__icon" aria-hidden="true" key={`icon-${iconKey}`} onErrorCapture={hideBroken}>
            {loading ? <Spinner /> : icon}
          </span>
        )}
        {hasLabel && (
          <span className="ui-buttonc__label" data-text={text} dir="auto" key={`label-${labelKey}`}>
            {children}
          </span>
        )}
        {iconRight && (
          <span className="ui-buttonc__icon" aria-hidden="true" key={`icon-right-${iconRightKey}`} onErrorCapture={hideBroken}>
            {iconRight}
          </span>
        )}
      </button>
    </>
  );
}

const VARIANTS = ["primary", "secondary", "ghost", "destructive"];
const SIZES = ["sm", "md", "lg"];

const hideBroken = (event: SyntheticEvent<HTMLElement>) => {
  if (event.target instanceof HTMLImageElement) event.target.style.visibility = "hidden";
};

const Spinner = () => (
  <svg
    className="ui-buttonc__spinner"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
  >
    <circle cx="12" cy="12" r="8.5" opacity={0.2} />
    <path d="M12 3.5a8.5 8.5 0 0 1 8.5 8.5" />
  </svg>
);

const ids = new WeakMap<object, number>();
let nextId = 1;
function contentKey(node: ReactNode) {
  if (!isValidElement(node) || typeof node.type === "string") return 0;
  const type = node.type as object;
  if (!ids.has(type)) ids.set(type, nextId++);
  return ids.get(type)!;
}

const css = /* css */ `
@layer theme, base, components, utilities;
@layer components {
.ui-buttonc {
  --ui-btnc-title: var(--aui-ink, #15221e);
  --ui-btnc-ink: var(--aui-ink, #15221e);
  --ui-btnc-muted: var(--aui-muted, #5a6c64);
  --ui-btnc-icon: var(--aui-muted, #5a6c64);
  --ui-btnc-solid: var(--aui-primary, #0e7a5f);
  --ui-btnc-solid-hover: var(--color-accent-deep, #0a5f49);
  --ui-btnc-on-solid: var(--aui-on-primary, #ffffff);
  --ui-btnc-surface: var(--aui-surface, #ffffff);
  --ui-btnc-shadow: 0 0 0 1px var(--aui-border, #e5e2d9), 0 1px 2px 0 rgba(21, 34, 30, 0.05);
  --ui-btnc-shadow-hover: 0 0 0 1px var(--aui-border-strong, #d4cfc3), 0 2px 4px 0 rgba(21, 34, 30, 0.07);
  --ui-btnc-wash: var(--aui-subtle, #f3f1eb);
  --ui-btnc-danger: var(--aui-danger, #c0292b);
  --ui-btnc-danger-bg: var(--aui-danger-soft, #fdf2f2);
  --ui-btnc-danger-bg-hover: color-mix(in srgb, var(--aui-red, #c0292b) 14%, transparent);
  --ui-btnc-shine: rgba(255, 255, 255, 0.82);
  --ui-btnc-shine-on-solid: #ffffff;
  --ui-btnc-focus: var(--aui-focus, rgba(14, 122, 95, 0.35));
  --ui-btnc-ease: cubic-bezier(0.22, 1, 0.36, 1);
  --ui-btnc-load: 650ms;

  --h: 42px;
  --px: 16px;
  --gap: 7px;
  --fs: 14.5px;
  --lh: 20px;
  --icon: 16px;
  --radius: var(--aui-radius, 10px);

  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--gap);
  box-sizing: border-box;
  min-height: var(--h);
  padding: 0 var(--px);
  margin: 0;
  border: 0;
  border-radius: var(--radius);
  font-family: var(--aui-font, var(--font-body, "Instrument Sans", ui-sans-serif, system-ui, sans-serif));
  font-size: var(--fs);
  font-weight: 500;
  line-height: var(--lh);
  letter-spacing: 0;
  max-width: 100%;
  min-width: 0;
  white-space: nowrap;
  text-decoration: none;
  cursor: pointer;
  user-select: none;
  overflow: clip;
  -webkit-tap-highlight-color: transparent;
  -webkit-font-smoothing: antialiased;
  transition:
    background-color 140ms ease,
    color 140ms ease,
    box-shadow 140ms ease,
    transform 160ms var(--ui-btnc-ease),
    opacity 140ms ease;
}

.ui-buttonc[data-size="sm"] {
  --h: 36px;
  --px: 12px;
  --gap: 6px;
  --fs: 13.5px;
  --lh: 18px;
  --icon: 15px;
  --radius: calc(var(--aui-radius, 10px) - 1px);
}
.ui-buttonc[data-size="lg"] {
  --h: 48px;
  --px: 20px;
  --gap: 8px;
  --fs: 15.5px;
  --lh: 22px;
  --icon: 17px;
  --radius: calc(var(--aui-radius, 10px) + 2px);
}
@media (pointer: coarse) {
  .ui-buttonc[data-size="sm"] { --h: 40px; }
  .ui-buttonc[data-size="md"] { --h: 44px; }
  .ui-buttonc[data-size="lg"] { --h: 48px; }
}
.ui-buttonc[data-icon-left] { padding-left: calc(var(--px) - 2px); }
.ui-buttonc[data-icon-right] { padding-right: calc(var(--px) - 2px); }
.ui-buttonc[data-icon-only] { width: var(--h); padding: 0; }

.ui-buttonc[data-variant="primary"] {
  background: var(--ui-btnc-solid);
  color: var(--ui-btnc-on-solid);
  font-weight: 600;
}
.ui-buttonc[data-variant="primary"]:hover:not(:disabled) {
  background: var(--ui-btnc-solid-hover);
}

.ui-buttonc[data-variant="secondary"] {
  background: var(--ui-btnc-surface);
  color: var(--ui-btnc-title);
  box-shadow: var(--ui-btnc-shadow);
}
.ui-buttonc[data-variant="secondary"] .ui-buttonc__icon {
  color: var(--ui-btnc-icon);
}
.ui-buttonc[data-variant="secondary"]:hover:not(:disabled) {
  background: var(--color-surface-tint, #f3f7f5);
  box-shadow: var(--ui-btnc-shadow-hover);
}

.ui-buttonc[data-variant="ghost"] {
  background: transparent;
  color: var(--ui-btnc-muted);
}
.ui-buttonc[data-variant="ghost"] .ui-buttonc__icon {
  color: var(--ui-btnc-icon);
}
.ui-buttonc[data-variant="ghost"]:hover:not(:disabled) {
  background: var(--ui-btnc-wash);
  color: var(--ui-btnc-ink);
}
.ui-buttonc[data-variant="ghost"]:hover:not(:disabled) .ui-buttonc__icon {
  color: var(--ui-btnc-ink);
}

.ui-buttonc[data-variant="destructive"] {
  background: var(--ui-btnc-danger-bg);
  color: var(--ui-btnc-danger);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--ui-btnc-danger) 24%, transparent);
}
.ui-buttonc[data-variant="destructive"]:hover:not(:disabled) {
  background: var(--ui-btnc-danger-bg-hover);
}

.ui-buttonc .ui-buttonc__icon { transition: color 140ms ease; }
.ui-buttonc:active:not(:disabled):not([data-loading]) { transform: scale(0.96); }
.ui-buttonc:focus-visible { outline: 2px solid var(--ui-btnc-focus); outline-offset: 2px; }
.ui-buttonc:disabled { opacity: 0.45; cursor: not-allowed; }
.ui-buttonc[data-loading] { cursor: wait; }

.ui-buttonc__icon {
  display: grid;
  place-items: center;
  flex: none;
  width: var(--icon);
  height: var(--icon);
  overflow: hidden;
}
.ui-buttonc__icon > svg,
.ui-buttonc__icon > img { display: block; width: 100%; height: 100%; }
.ui-buttonc__icon > img { object-fit: contain; }

.ui-buttonc[data-ready] .ui-buttonc__label {
  animation: ui-buttonc-label-in 380ms cubic-bezier(0.25, 1, 0.5, 1) both;
}
.ui-buttonc[data-ready] .ui-buttonc__icon {
  animation: ui-buttonc-icon-in 420ms cubic-bezier(0.25, 1, 0.5, 1) both;
}

.ui-buttonc__label {
  position: relative;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ui-buttonc__label::after {
  content: attr(data-text);
  content: attr(data-text) / "";
  position: absolute;
  inset: 0;
  white-space: nowrap;
  color: transparent;
  background: linear-gradient(90deg, transparent 38%, var(--ui-btnc-shine) 50%, transparent 62%) 100% 0 / 300% 100% no-repeat;
  -webkit-background-clip: text;
  background-clip: text;
  opacity: 0;
  pointer-events: none;
}
.ui-buttonc[data-variant="primary"] .ui-buttonc__label::after {
  --ui-btnc-shine: var(--ui-btnc-shine-on-solid);
}
.ui-buttonc[data-loading] .ui-buttonc__label {
  color: color-mix(in srgb, currentColor 55%, transparent);
}
.ui-buttonc[data-loading] .ui-buttonc__label::after {
  opacity: 1;
  animation: ui-buttonc-sweep calc(var(--ui-btnc-load) * 1.6) linear infinite;
}
.ui-buttonc__spinner { animation: ui-buttonc-spin 900ms linear infinite; }
}

@keyframes ui-buttonc-label-in {
  from { opacity: 0; filter: blur(2px); transform: translateY(20%); }
}
@keyframes ui-buttonc-icon-in {
  from { opacity: 0; filter: blur(2px); transform: scale(0.75); }
}
@keyframes ui-buttonc-spin { to { transform: rotate(1turn); } }
@keyframes ui-buttonc-sweep {
  from { background-position: 100% 0; }
  to { background-position: 0% 0; }
}

@media (prefers-reduced-motion: reduce) {
  .ui-buttonc[data-ready] .ui-buttonc__label,
  .ui-buttonc[data-ready] .ui-buttonc__icon { animation: none; }
  .ui-buttonc { transition-duration: 1ms; }
  .ui-buttonc[data-loading] .ui-buttonc__label::after { animation: none; opacity: 0; }
}
`;
