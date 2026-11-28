// Adapted from AffectUI (https://github.com/flohoeller/affectui)
// MIT License — Copyright (c) 2026 Florian Höller (adfects)

import { useId, type ComponentPropsWithRef, type ReactNode } from "react";

/*
 * Switch – a single self-contained file, clean style.
 * Native checkbox with role="switch", smooth stretching thumb, pharmacy emerald ON state.
 */

export type SwitchProps = Omit<ComponentPropsWithRef<"input">, "type" | "size" | "role"> & {
  /** Shown next to the switch; clicking it toggles */
  label?: ReactNode;
  /** A quiet second line under the label */
  description?: ReactNode;
  /** start: the switch before the text · end: after it, across the row – the settings look */
  placement?: "start" | "end";
  /** sm 16 · md 20 high */
  size?: "sm" | "md";
};

export function Switch({
  label,
  description,
  placement = "start",
  size = "md",
  className,
  id,
  disabled,
  ref,
  "aria-describedby": describedBy,
  ...rest
}: SwitchProps) {
  const autoId = useId();
  const inputId = id ?? `${autoId}-input`;
  const descId = `${autoId}-desc`;

  return (
    <div
      className={["ui-swc", className].filter(Boolean).join(" ")}
      data-placement={placement === "end" ? "end" : "start"}
      data-size={size === "sm" ? "sm" : "md"}
      data-disabled={disabled || undefined}
    >
      <style href="ui-switch-clean" precedence="default">
        {css}
      </style>
      <label className="ui-swc__row" htmlFor={inputId}>
        <span className="ui-swc__control">
          <input
            {...rest}
            ref={ref}
            id={inputId}
            type="checkbox"
            role="switch"
            className="ui-swc__input"
            disabled={disabled}
            aria-describedby={[describedBy, description ? descId : null].filter(Boolean).join(" ") || undefined}
          />
          <span className="ui-swc__track" aria-hidden="true">
            <span className="ui-swc__thumb" />
          </span>
        </span>
        {(label != null || description != null) && (
          <span className="ui-swc__text">
            {label != null && <span className="ui-swc__label">{label}</span>}
            {description != null && (
              <span className="ui-swc__desc" id={descId}>
                {description}
              </span>
            )}
          </span>
        )}
      </label>
    </div>
  );
}

const css = /* css */ `
@layer theme, base, components, utilities;
@layer components {
.ui-swc {
  --ui-swc-ink: var(--aui-ink, #15221e);
  --ui-swc-subtle: var(--aui-muted, #5a6c64);
  --ui-swc-off: rgba(21, 34, 30, 0.16);
  --ui-swc-off-hover: rgba(21, 34, 30, 0.24);
  --ui-swc-on: var(--aui-primary, #0e7a5f);
  --ui-swc-on-hover: var(--color-accent-deep, #0a5f49);
  --ui-swc-thumb: #ffffff;
  --ui-swc-thumb-shadow: 0 1px 2px rgba(21, 34, 30, 0.18), 0 0 0 0.5px rgba(21, 34, 30, 0.05);
  --ui-swc-focus: var(--aui-focus, rgba(14, 122, 95, 0.35));
  --ui-swc-ease: cubic-bezier(0.22, 1, 0.36, 1);

  --w: 34px;
  --h: 20px;

  min-width: 0;
  font-family: var(--aui-font, var(--font-body, "Instrument Sans", ui-sans-serif, system-ui, sans-serif));
  font-size: 13px;
  line-height: 20px;
  color: var(--ui-swc-ink);
  -webkit-font-smoothing: antialiased;
}
.ui-swc[data-size="sm"] { --w: 28px; --h: 16px; }

.ui-swc__row { display: flex; align-items: center; gap: 8px; min-width: 0; cursor: pointer; -webkit-tap-highlight-color: transparent; }
.ui-swc[data-placement="end"] .ui-swc__row { flex-direction: row-reverse; justify-content: space-between; gap: 14px; }
.ui-swc[data-disabled] .ui-swc__row { cursor: not-allowed; opacity: 0.5; }

.ui-swc__control { position: relative; display: grid; flex: none; place-items: center; height: max(var(--h), 20px); }
.ui-swc__input { position: absolute; inset: -6px; width: calc(100% + 12px); height: calc(100% + 12px); margin: 0; opacity: 0; cursor: inherit; }
.ui-swc__track {
  position: relative;
  display: block;
  width: var(--w);
  height: var(--h);
  border-radius: 999px;
  background: var(--ui-swc-off);
  pointer-events: none;
  transition: background-color 200ms ease;
}
.ui-swc__thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: calc(var(--h) - 4px);
  height: calc(var(--h) - 4px);
  border-radius: 999px;
  background: var(--ui-swc-thumb);
  box-shadow: var(--ui-swc-thumb-shadow);
  transition: transform 260ms var(--ui-swc-ease), width 160ms var(--ui-swc-ease);
}
.ui-swc__row:hover .ui-swc__input:not(:disabled):not(:checked) + .ui-swc__track { background: var(--ui-swc-off-hover); }
.ui-swc__input:checked + .ui-swc__track { background: var(--ui-swc-on); }
.ui-swc__row:hover .ui-swc__input:not(:disabled):checked + .ui-swc__track { background: var(--ui-swc-on-hover); }
.ui-swc__input:checked + .ui-swc__track .ui-swc__thumb { transform: translateX(calc(var(--w) - var(--h))); }
.ui-swc__input:active:not(:disabled) + .ui-swc__track .ui-swc__thumb { width: calc(var(--h) + 1px); }
.ui-swc__input:active:not(:disabled):checked + .ui-swc__track .ui-swc__thumb { transform: translateX(calc(var(--w) - var(--h) - 5px)); }
.ui-swc__input:focus-visible + .ui-swc__track { outline: 2px solid var(--ui-swc-focus); outline-offset: 2px; }

.ui-swc__text { display: grid; flex: 1; min-width: 0; }
.ui-swc__label { color: var(--ui-swc-ink); font-weight: 500; overflow-wrap: anywhere; }
.ui-swc__desc { font-size: 12px; line-height: 16px; color: var(--ui-swc-subtle); overflow-wrap: anywhere; }
}

@media (pointer: coarse) {
  .ui-swc { --w: 38px; --h: 22px; }
  .ui-swc[data-size="sm"] { --w: 32px; --h: 18px; }
  .ui-swc__control { height: max(var(--h), 22px); }
}

@media (prefers-reduced-motion: reduce) {
  .ui-swc__track, .ui-swc__thumb { transition-duration: 1ms; }
}
`;
