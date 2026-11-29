// Adapted from AffectUI (https://github.com/flohoeller/affectui)
// MIT License — Copyright (c) 2026 Florian Höller (adfects)

import type { ComponentPropsWithRef, ElementType, ReactNode } from "react";

/*
 * Card – a single self-contained file, clean style adapted to Dose warm morning paper.
 * Pure white surface, warm hairline + gentle lift, header/content/footer primitives,
 * optional interactive whole-card hover lift and selected state.
 */

type CardElement = "div" | "section" | "article" | "li";

export type CardProps = ComponentPropsWithRef<"div"> & {
  /** The element it renders as – section or article for a landmark-like card, li inside a list of cards */
  as?: CardElement;
  /** Whole card lifts gently on hover; a button or link in CardHeader title stretches over the card */
  interactive?: boolean;
  /** Shown as picked: warm tint fill and firmer hairline */
  selected?: boolean;
};

export function Card({ as = "div", interactive, selected, className, children, ...rest }: CardProps) {
  const Tag = (["div", "section", "article", "li"].includes(as) ? as : "div") as ElementType;
  return (
    <>
      <style href="ui-card-clean" precedence="default">
        {css}
      </style>
      <Tag
        className={["ui-crdc", className].filter(Boolean).join(" ")}
        data-interactive={interactive ? "" : undefined}
        data-selected={selected ? "" : undefined}
        {...rest}
      >
        {children}
      </Tag>
    </>
  );
}

export type CardHeaderProps = Omit<ComponentPropsWithRef<"div">, "title"> & {
  title?: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  titleAs?: "h2" | "h3" | "h4" | "p";
};

export function CardHeader({ title, description, icon, action, titleAs = "h3", className, children, ...rest }: CardHeaderProps) {
  const Title = (["h2", "h3", "h4", "p"].includes(titleAs) ? titleAs : "h3") as ElementType;
  const has = (n: ReactNode) => n != null && n !== false && n !== "";
  return (
    <div className={["ui-crdc__head", className].filter(Boolean).join(" ")} {...rest}>
      {has(icon) && <span className="ui-crdc__icon">{icon}</span>}
      <div className="ui-crdc__titles">
        {has(title) && <Title className="ui-crdc__title">{title}</Title>}
        {has(description) && <p className="ui-crdc__desc">{description}</p>}
        {children}
      </div>
      {has(action) && <div className="ui-crdc__action">{action}</div>}
    </div>
  );
}

export type CardContentProps = ComponentPropsWithRef<"div">;

export function CardContent({ className, ...rest }: CardContentProps) {
  return <div className={["ui-crdc__body", className].filter(Boolean).join(" ")} {...rest} />;
}

export type CardFooterProps = ComponentPropsWithRef<"div">;

export function CardFooter({ className, ...rest }: CardFooterProps) {
  return <div className={["ui-crdc__foot", className].filter(Boolean).join(" ")} {...rest} />;
}

const css = /* css */ `
@layer theme, base, components, utilities;
@layer components {
.ui-crdc {
  --ui-crdc-surface: var(--aui-surface, #ffffff);
  --ui-crdc-strong: var(--aui-ink, #15221e);
  --ui-crdc-ink: var(--aui-ink, #15221e);
  --ui-crdc-muted: var(--aui-muted, #5a6c64);
  --ui-crdc-shadow: var(--shadow-card, var(--aui-shadow-card, 0 1px 2px rgba(21, 34, 30, 0.05), 0 0 0 1px #e5e2d9));
  --ui-crdc-shadow-hover: var(--shadow-lift, 0 2px 6px rgba(21, 34, 30, 0.08), 0 0 0 1px #d4cfc3);
  --ui-crdc-selected: var(--color-surface-tint, #f3f7f5);
  --ui-crdc-shadow-selected: 0 0 0 1px var(--aui-blue, #0e7a5f), 0 2px 6px rgba(14, 122, 95, 0.08);
  --ui-crdc-focus: var(--aui-focus, rgba(14, 122, 95, 0.35));
  --ui-crdc-radius: var(--aui-radius-lg, 20px);
  --ui-crdc-pad: 24px;

  position: relative;
  display: flex;
  flex-direction: column;
  gap: 16px;
  box-sizing: border-box;
  min-width: 0;
  margin: 0;
  padding: var(--ui-crdc-pad);
  border-radius: var(--ui-crdc-radius);
  background: var(--ui-crdc-surface);
  box-shadow: var(--ui-crdc-shadow);
  color: var(--ui-crdc-ink);
  font-family: var(--aui-font, var(--font-body, "Instrument Sans", ui-sans-serif, system-ui, sans-serif));
  font-size: 15px;
  line-height: 23px;
  text-align: start;
  list-style: none;
  -webkit-font-smoothing: antialiased;
  transition: box-shadow 180ms ease, background-color 160ms ease, transform 160ms cubic-bezier(0.22, 1, 0.36, 1);
}
.ui-crdc *, .ui-crdc *::before, .ui-crdc *::after { box-sizing: border-box; }

.ui-crdc__head { display: flex; align-items: flex-start; gap: 14px; min-width: 0; }
.ui-crdc__icon { display: flex; flex: none; align-items: center; justify-content: center; min-width: 22px; min-height: 22px; color: var(--ui-crdc-muted); }
.ui-crdc__titles { display: grid; flex: 1; gap: 5px; min-width: 0; }
.ui-crdc__title { margin: 0; font-family: var(--font-display, inherit); font-size: 19px; line-height: 26px; font-weight: 700; letter-spacing: -0.02em; color: var(--ui-crdc-strong); overflow-wrap: anywhere; }
.ui-crdc__desc { margin: 0; font-size: 15px; line-height: 23px; color: var(--ui-crdc-muted); overflow-wrap: anywhere; }
.ui-crdc__action { display: flex; flex: none; align-items: center; gap: 8px; }

.ui-crdc__body { min-width: 0; overflow-wrap: anywhere; }
.ui-crdc__foot { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; min-width: 0; min-height: 32px; font-size: 14px; line-height: 20px; color: var(--ui-crdc-muted); }

.ui-crdc[data-interactive] { cursor: pointer; }
.ui-crdc[data-interactive]:hover { box-shadow: var(--ui-crdc-shadow-hover); transform: translateY(-1px); }
.ui-crdc[data-interactive]:active { transform: scale(0.985); }
.ui-crdc[data-interactive] .ui-crdc__title :is(a, button) {
  margin: 0; padding: 0; border: 0; background: none; font: inherit; color: inherit;
  text-align: inherit; text-decoration: none; cursor: pointer; -webkit-tap-highlight-color: transparent;
}
.ui-crdc[data-interactive] .ui-crdc__title :is(a, button)::after {
  content: ""; position: absolute; inset: 0; z-index: 0; border-radius: var(--ui-crdc-radius);
}
.ui-crdc[data-interactive] :is(a, button, input, select, textarea, label, summary, [tabindex]):not(.ui-crdc__title *) {
  position: relative; z-index: 1;
}
.ui-crdc[data-interactive] .ui-crdc__title :is(a, button):focus-visible { outline: none; }
.ui-crdc[data-interactive] .ui-crdc__title :is(a, button):focus-visible::after {
  outline: 2px solid var(--ui-crdc-focus); outline-offset: 2px;
}

.ui-crdc[data-selected] { background: var(--ui-crdc-selected); box-shadow: var(--ui-crdc-shadow-selected); }
.ui-crdc[data-selected][data-interactive]:hover { box-shadow: var(--ui-crdc-shadow-selected); }
}

@media (hover: none) {
  .ui-crdc[data-interactive]:hover:not([data-selected]) { box-shadow: var(--ui-crdc-shadow); transform: none; }
}
@media (prefers-reduced-motion: reduce) {
  .ui-crdc { transition: none; }
}
@media (forced-colors: active) {
  .ui-crdc { border: 1px solid CanvasText; }
  .ui-crdc[data-selected] { border: 2px solid Highlight; }
}
`;
