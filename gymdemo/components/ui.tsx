"use client";

import {
  useEffect,
  useId,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";
import { cn } from "@/lib/cn";
import { Icon, type IconName } from "./icons";
import { LoadingDots, SuccessCheck, usePresence } from "./motion";

export { cn };
// Number animations live in ./motion; re-exported so existing imports of
// CountUp from this module keep working.
export { CountUp, AnimatedNumber } from "./motion";

/* ------------------------------------------------------------------ */
/* Button                                                              */
/* ------------------------------------------------------------------ */

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "outline";
type ButtonSize = "sm" | "md" | "lg";

const VARIANT: Record<ButtonVariant, string> = {
  /**
   * bg-primary-dim, not bg-primary — the ink/surface rule documented on the
   * palette tokens in globals.css. Every solid lime control in the app follows
   * it, so this stays visually identical to the segmented controls and toggles.
   *
   * The drop shadow is a whisper of --primary-edge rather than opaque
   * --primary, which is what produced the neon halo.
   */
  primary:
    "bg-primary-dim text-primary-ink font-semibold hover:bg-primary active:bg-primary-dim shadow-[0_6px_20px_-12px_var(--primary-edge)] disabled:shadow-none",
  secondary: "bg-surface-3 text-text hover:bg-line-strong border border-line",
  outline: "border border-line-strong text-text hover:bg-surface-2 hover:border-faint",
  ghost: "text-muted hover:text-text hover:bg-surface-2",
  danger: "bg-danger/15 text-danger border border-danger/30 hover:bg-danger/25",
};

const SIZE: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-[13px] rounded-lg gap-1.5",
  md: "h-10 px-4 text-sm rounded-xl gap-2",
  lg: "h-12 px-6 text-[15px] rounded-xl gap-2",
};

/**
 * `status` drives the button's own feedback: a loading state that keeps the
 * label in place so the layout never shifts, and a success state that draws a
 * check and sweeps a single highlight across the button.
 */
export type ButtonStatus = "idle" | "loading" | "success";

export function Button({
  variant = "secondary",
  size = "md",
  icon,
  iconRight,
  status = "idle",
  className,
  children,
  disabled,
  ...rest
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  iconRight?: IconName;
  status?: ButtonStatus;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  const busy = status === "loading";
  const iconSize = size === "sm" ? 15 : 17;

  return (
    <button
      className={cn(
        "btn-motion relative inline-flex items-center justify-center whitespace-nowrap",
        "disabled:opacity-40 disabled:pointer-events-none select-none",
        status === "success" && "sheen-host",
        VARIANT[variant],
        SIZE[size],
        className,
      )}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      {...rest}
    >
      {status === "success" && <span className="sheen" aria-hidden />}

      {status === "loading" ? (
        <LoadingDots size={size === "sm" ? 4 : 5} />
      ) : status === "success" ? (
        <SuccessCheck size={iconSize} />
      ) : (
        icon && <Icon name={icon} size={iconSize} />
      )}

      {/* The label stays mounted while loading so the button keeps its width. */}
      <span className={cn(busy && "opacity-60")}>{children}</span>

      {iconRight && status === "idle" && <Icon name={iconRight} size={iconSize} />}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Surfaces                                                            */
/* ------------------------------------------------------------------ */

export function Panel({
  children,
  className,
  hi = true,
  padded = true,
  /** Adds the hover lift. Only for panels that are actually clickable. */
  interactive = false,
  style,
}: {
  children: ReactNode;
  className?: string;
  hi?: boolean;
  padded?: boolean;
  interactive?: boolean;
  style?: CSSProperties;
}) {
  return (
    <div
      className={cn(
        "panel overflow-hidden",
        hi && "panel-hi",
        padded && "p-5",
        interactive && "lift",
        className,
      )}
      style={style}
    >
      {children}
    </div>
  );
}

export function SectionHead({
  eyebrow,
  title,
  sub,
  action,
  className,
}: {
  eyebrow?: string;
  title: ReactNode;
  sub?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-end justify-between gap-4 mb-4", className)}>
      <div className="min-w-0">
        {eyebrow && <div className="eyebrow mb-1.5">{eyebrow}</div>}
        <h2 className="display text-xl sm:text-2xl">{title}</h2>
        {sub && <p className="text-sm text-muted mt-1.5 max-w-prose">{sub}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Data display                                                        */
/* ------------------------------------------------------------------ */

export function Stat({
  label,
  value,
  unit,
  delta,
  icon,
  tone = "default",
  className,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  delta?: { value: string; direction: "up" | "down" | "flat" };
  icon?: IconName;
  tone?: "default" | "primary";
  className?: string;
}) {
  return (
    <div className={cn("panel panel-hi p-4 flex flex-col gap-2 min-w-0", className)}>
      <div className="flex items-center gap-2 min-w-0">
        {icon && (
          <span className={cn("shrink-0", tone === "primary" ? "text-primary" : "text-faint")}>
            <Icon name={icon} size={15} />
          </span>
        )}
        <span className="eyebrow truncate">{label}</span>
      </div>
      <div className="flex items-baseline gap-1.5 min-w-0">
        <span className={cn("numeric text-2xl font-bold truncate", tone === "primary" && "text-primary")}>
          {value}
        </span>
        {unit && <span className="text-xs text-faint shrink-0">{unit}</span>}
      </div>
      {delta && (
        <div
          className={cn(
            "flex items-center gap-1 text-xs font-medium",
            delta.direction === "up" ? "text-success" : delta.direction === "down" ? "text-danger" : "text-faint",
          )}
        >
          {delta.direction !== "flat" && <Icon name={delta.direction} size={13} />}
          {delta.value}
        </div>
      )}
    </div>
  );
}

export function ProgressBar({
  value,
  max = 100,
  tone = "primary",
  size = "md",
  className,
}: {
  value: number;
  max?: number;
  tone?: "primary" | "success" | "warn" | "danger" | "info";
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  const bg = {
    primary: "bg-primary-dim",
    success: "bg-success",
    warn: "bg-warn",
    danger: "bg-danger",
    info: "bg-info",
  }[tone];
  const h = { sm: "h-1.5", md: "h-2.5", lg: "h-3.5" }[size];

  return (
    <div
      className={cn("w-full rounded-full bg-surface-3 overflow-hidden", h, className)}
      role="progressbar"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={cn("h-full rounded-full", bg)}
        style={{
          width: `${pct}%`,
          // Width is the one layout property worth animating here: the bar is
          // small, isolated, and the fill needs to read as progress.
          transition: "width var(--dur-slower) var(--ease-out)",
        }}
      />
    </div>
  );
}

export function Ring({
  value,
  max = 100,
  size = 88,
  stroke = 8,
  tone = "primary",
  children,
  label,
  /** Sweep round from empty on mount. Off for rings that update constantly. */
  sweep = true,
}: {
  value: number;
  max?: number;
  size?: number;
  stroke?: number;
  tone?: "primary" | "success" | "warn" | "danger" | "info" | "s2" | "s3";
  children?: ReactNode;
  label?: string;
  sweep?: boolean;
}) {
  const pct = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const color = {
    primary: "var(--primary)",
    success: "var(--success)",
    warn: "var(--warn)",
    danger: "var(--danger)",
    info: "var(--info)",
    s2: "var(--s2)",
    s3: "var(--s3)",
  }[tone];

  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" role="img" aria-label={label}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-3)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          style={
            {
              // Sweeps round from empty on mount, then transitions on every
              // later value change. `animation-fill-mode` is deliberately left
              // at `none`: once the sweep ends the element falls back to the
              // inline strokeDashoffset, which holds the identical value, so
              // there is no jump and subsequent updates still transition.
              "--ring-circumference": c,
              "--ring-offset": c * (1 - pct),
              transition: "stroke-dashoffset var(--dur-slower) var(--ease-out)",
              animation: sweep ? "ring-sweep var(--dur-chart) var(--ease-out)" : undefined,
            } as CSSProperties
          }
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center leading-none">{children}</div>
    </div>
  );
}

export function Chip({
  children,
  tone = "default",
  active,
  onClick,
  className,
}: {
  children: ReactNode;
  tone?: "default" | "primary" | "success" | "warn" | "danger" | "info";
  active?: boolean;
  onClick?: () => void;
  className?: string;
}) {
  const tones = {
    default: "bg-surface-3 text-muted border-line",
    primary: "bg-primary-soft text-primary border-primary/30",
    success: "bg-success/12 text-success border-success/25",
    warn: "bg-warn/12 text-warn border-warn/25",
    danger: "bg-danger/12 text-danger border-danger/25",
    info: "bg-info/12 text-info border-info/25",
  }[tone];

  const Tag = onClick ? "button" : "span";
  return (
    <Tag
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-medium whitespace-nowrap",
        "transition-colors duration-[var(--dur-fast)]",
        active ? "bg-primary-dim text-primary-ink border-primary" : tones,
        onClick && "press cursor-pointer hover:brightness-110",
        className,
      )}
    >
      {children}
    </Tag>
  );
}

/**
 * The "recommended because …" note.
 *
 * Used everywhere the app makes a suggestion. Having it as a primitive is what
 * keeps the product rule enforced rather than aspirational.
 */
export function WhyNote({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "flex gap-2.5 rounded-xl border border-line bg-bg/40 px-3 py-2.5 text-[13px] leading-relaxed text-muted",
        className,
      )}
    >
      <span className="mt-0.5 shrink-0 text-primary">
        <Icon name="sparkle" size={14} />
      </span>
      <span className="min-w-0">{children}</span>
    </div>
  );
}

export function Callout({
  tone = "info",
  title,
  children,
  icon,
  className,
}: {
  tone?: "info" | "warn" | "danger" | "success";
  title?: string;
  children: ReactNode;
  icon?: IconName;
  className?: string;
}) {
  const styles = {
    info: "border-info/25 bg-info/8 text-info",
    warn: "border-warn/25 bg-warn/8 text-warn",
    danger: "border-danger/25 bg-danger/8 text-danger",
    success: "border-success/25 bg-success/8 text-success",
  }[tone];
  const fallback: IconName = tone === "info" ? "info" : tone === "success" ? "check" : "alert";

  return (
    <div className={cn("rounded-xl border px-4 py-3", styles, className)}>
      <div className="flex gap-2.5">
        <span className="mt-0.5 shrink-0">
          <Icon name={icon ?? fallback} size={16} />
        </span>
        <div className="min-w-0 text-[13px] leading-relaxed">
          {title && <div className="font-semibold mb-0.5">{title}</div>}
          <div className="text-text/85">{children}</div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Feedback states                                                     */
/* ------------------------------------------------------------------ */

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton", className)} />;
}

export function EmptyState({
  icon = "info",
  title,
  body,
  action,
}: {
  icon?: IconName;
  title: string;
  body?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-line px-6 py-12 text-center">
      <span className="grid h-11 w-11 place-items-center rounded-xl bg-surface-2 text-faint">
        <Icon name={icon} size={20} />
      </span>
      <div>
        <div className="font-semibold">{title}</div>
        {body && <p className="mt-1 max-w-sm text-sm text-muted">{body}</p>}
      </div>
      {action}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Modal                                                               */
/* ------------------------------------------------------------------ */

export function Modal({
  open,
  onClose,
  title,
  sub,
  children,
  footer,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  sub?: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  // Stays mounted through the exit animation rather than vanishing.
  const { mounted, exiting } = usePresence(open, 200);

  useEffect(() => {
    if (!mounted) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [mounted, onClose]);

  if (!mounted) return null;

  return (
    <div
      className={cn(
        "fixed inset-0 z-50 flex items-end justify-center sm:items-center",
        // Clicks must not land on a modal that is on its way out.
        exiting && "pointer-events-none",
      )}
    >
      <div
        className={cn(
          "absolute inset-0 bg-black/70 backdrop-blur-sm",
          exiting ? "animate-backdrop-out" : "animate-backdrop-in",
        )}
        onClick={onClose}
        aria-hidden
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cn(
          "relative z-10 w-full panel panel-hi",
          exiting ? "animate-modal-out" : "animate-modal-in",
          "max-h-[90vh] flex flex-col rounded-b-none sm:rounded-b-[18px]",
          wide ? "sm:max-w-3xl" : "sm:max-w-lg",
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line p-5">
          <div className="min-w-0">
            <h3 className="display text-lg">{title}</h3>
            {sub && <p className="mt-1 text-sm text-muted">{sub}</p>}
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="-mr-1 -mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-faint transition-colors hover:bg-surface-3 hover:text-text"
          >
            <Icon name="x" size={17} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
        {footer && <div className="border-t border-line p-4">{footer}</div>}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Form controls                                                       */
/* ------------------------------------------------------------------ */

export function Field({
  label,
  hint,
  error,
  children,
  className,
}: {
  label?: string;
  hint?: string;
  error?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("block", className)}>
      {label && <span className="mb-1.5 block text-[13px] font-medium text-muted">{label}</span>}
      {children}
      {hint && !error && <span className="mt-1.5 block text-xs text-faint">{hint}</span>}
      {error && <span className="mt-1.5 block text-xs text-danger">{error}</span>}
    </label>
  );
}

const INPUT_BASE =
  "w-full rounded-xl border border-line bg-bg/60 px-3.5 h-11 text-[15px] outline-none transition-colors placeholder:text-faint focus:border-primary/60 focus:bg-bg";

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(INPUT_BASE, className)} {...rest} />;
}

export function TextArea({
  className,
  ...rest
}: InputHTMLAttributes<HTMLTextAreaElement> & { rows?: number }) {
  return (
    <textarea
      className={cn(INPUT_BASE, "h-auto min-h-[88px] resize-y py-2.5 leading-relaxed", className)}
      {...rest}
    />
  );
}

export function NumberInput({
  value,
  onChange,
  step = 1,
  min,
  max,
  suffix,
  className,
}: {
  value: number;
  onChange: (v: number) => void;
  step?: number;
  min?: number;
  max?: number;
  suffix?: string;
  className?: string;
}) {
  const clamp = (v: number) => {
    let n = v;
    if (min !== undefined) n = Math.max(min, n);
    if (max !== undefined) n = Math.min(max, n);
    return Math.round(n * 100) / 100;
  };

  return (
    <div className={cn("flex items-center gap-2", className)}>
      <button
        type="button"
        aria-label="Decrease"
        onClick={() => onChange(clamp(value - step))}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-line bg-surface-2 text-muted transition-colors hover:border-faint hover:text-text active:scale-95"
      >
        <Icon name="minus" size={16} />
      </button>
      <div className="relative flex-1">
        <input
          type="number"
          inputMode="decimal"
          value={Number.isFinite(value) ? value : ""}
          step={step}
          onChange={(e) => onChange(clamp(parseFloat(e.target.value) || 0))}
          className={cn(INPUT_BASE, "numeric text-center text-base font-semibold", suffix && "pr-10")}
        />
        {suffix && (
          <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-faint">
            {suffix}
          </span>
        )}
      </div>
      <button
        type="button"
        aria-label="Increase"
        onClick={() => onChange(clamp(value + step))}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-line bg-surface-2 text-muted transition-colors hover:border-faint hover:text-text active:scale-95"
      >
        <Icon name="plus" size={16} />
      </button>
    </div>
  );
}

export function Select({
  value,
  onChange,
  options,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  className?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(INPUT_BASE, "cursor-pointer appearance-none pr-10")}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value} className="bg-surface text-text">
            {o.label}
          </option>
        ))}
      </select>
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-faint">
        <Icon name="down" size={16} />
      </span>
    </div>
  );
}

/** Card-style option picker — the main input type in onboarding. */
export function OptionCards<T extends string>({
  value,
  onChange,
  options,
  columns = 2,
  multi = false,
  values = [],
}: {
  value?: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; description?: string; icon?: IconName }[];
  columns?: 1 | 2 | 3;
  multi?: boolean;
  values?: T[];
}) {
  const cols = { 1: "grid-cols-1", 2: "grid-cols-1 sm:grid-cols-2", 3: "grid-cols-2 sm:grid-cols-3" }[columns];

  return (
    <div className={cn("grid gap-2.5", cols)}>
      {options.map((o) => {
        const active = multi ? values.includes(o.value) : value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            aria-pressed={active}
            className={cn(
              "group press relative flex items-start gap-3 rounded-xl border p-3.5 text-left",
              "transition-[background-color,border-color] duration-[var(--dur-fast)]",
              active
                ? "border-primary bg-primary-soft"
                : "border-line bg-surface-2 hover:border-line-strong hover:bg-surface-3",
            )}
          >
            {o.icon && (
              <span className={cn("mt-0.5 shrink-0", active ? "text-primary" : "text-faint")}>
                <Icon name={o.icon} size={18} />
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className={cn("block text-sm font-semibold", active && "text-primary")}>{o.label}</span>
              {o.description && (
                <span className="mt-0.5 block text-xs leading-relaxed text-muted">{o.description}</span>
              )}
            </span>
            <span
              className={cn(
                "mt-0.5 grid h-[18px] w-[18px] shrink-0 place-items-center border transition-all",
                multi ? "rounded-[6px]" : "rounded-full",
                active ? "border-primary bg-primary-dim text-primary-ink" : "border-line-strong",
              )}
            >
              {active && <Icon name="check" size={11} strokeWidth={3} />}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  className?: string;
}) {
  return (
    <div className={cn("inline-flex rounded-xl border border-line bg-surface-2 p-1", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cn(
            "press rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors duration-[var(--dur-fast)]",
            value === o.value ? "bg-primary-dim text-primary-ink" : "text-muted hover:text-text",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  description?: string;
}) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div className="min-w-0">
        <label htmlFor={id} className="block text-sm font-medium">
          {label}
        </label>
        {description && <p className="mt-0.5 text-xs leading-relaxed text-muted">{description}</p>}
      </div>
      <button
        id={id}
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn(
          "press relative h-6 w-11 shrink-0 rounded-full transition-colors duration-[var(--dur-base)]",
          checked ? "bg-primary-dim" : "bg-surface-3",
        )}
      >
        {/*
          left-0 is load-bearing. Without a horizontal anchor the knob falls
          back to its static position, and a <button> centres its content by
          default — so the knob started at 12px and the "on" transform pushed
          it to 34px, ten pixels past the end of a 44px track.

          Anchored at 0 the maths is: 44 track − 20 knob − 2 inset = 22.
        */}
        <span
          className={cn(
            "absolute left-0 top-0.5 h-5 w-5 rounded-full bg-white shadow",
            "transition-transform duration-[var(--dur-base)] ease-[var(--ease-spring)]",
            checked ? "translate-x-[22px]" : "translate-x-0.5",
          )}
        />
      </button>
    </div>
  );
}

export function Tabs<T extends string>({
  value,
  onChange,
  tabs,
}: {
  value: T;
  onChange: (v: T) => void;
  tabs: { value: T; label: string; count?: number }[];
}) {
  return (
    <div className="hide-scrollbar -mx-1 flex gap-1 overflow-x-auto border-b border-line px-1">
      {tabs.map((t) => (
        <button
          key={t.value}
          onClick={() => onChange(t.value)}
          className={cn(
            "relative whitespace-nowrap px-3.5 py-2.5 text-sm font-medium transition-colors",
            value === t.value ? "text-text" : "text-muted hover:text-text",
          )}
        >
          {t.label}
          {t.count !== undefined && <span className="ml-1.5 text-xs text-faint">{t.count}</span>}
          {value === t.value && (
            <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-primary" />
          )}
        </button>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Toaster                                                             */
/* ------------------------------------------------------------------ */

export function Toaster({
  toasts,
  onDismiss,
}: {
  toasts: {
    id: string;
    title: string;
    body?: string;
    tone: "default" | "success" | "warn";
    /** Set by the store shortly before removal so the toast can animate out. */
    leaving?: boolean;
  }[];
  onDismiss: (id: string) => void;
}) {
  if (!toasts.length) return null;
  return (
    <div className="pointer-events-none fixed bottom-24 left-1/2 z-[60] flex w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 flex-col gap-2 sm:bottom-6 sm:left-auto sm:right-6 sm:translate-x-0">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={cn(
            "pointer-events-auto flex items-start gap-3 rounded-xl border border-line bg-surface-2/95 p-3.5 shadow-[var(--shadow-lg)] backdrop-blur",
            t.leaving ? "animate-toast-out" : "animate-toast-in",
          )}
        >
          <span
            className={cn(
              "mt-0.5 shrink-0",
              t.tone === "success" ? "text-primary" : t.tone === "warn" ? "text-warn" : "text-muted",
            )}
          >
            <Icon name={t.tone === "success" ? "check" : t.tone === "warn" ? "alert" : "info"} size={16} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold">{t.title}</div>
            {t.body && <div className="mt-0.5 text-xs leading-relaxed text-muted">{t.body}</div>}
          </div>
          <button
            onClick={() => onDismiss(t.id)}
            aria-label="Dismiss"
            className="shrink-0 text-faint transition-colors hover:text-text"
          >
            <Icon name="x" size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Misc                                                                */
/* ------------------------------------------------------------------ */

/* CountUp and AnimatedNumber are re-exported from ./motion at the top of this
   file — both build on the same tween, so they stay in one place. */

export function Divider({ label }: { label?: string }) {
  if (!label) return <div className="h-px w-full bg-line" />;
  return (
    <div className="flex items-center gap-3">
      <div className="h-px flex-1 bg-line" />
      <span className="eyebrow">{label}</span>
      <div className="h-px flex-1 bg-line" />
    </div>
  );
}
