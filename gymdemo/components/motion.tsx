"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react";
import { cn } from "@/lib/cn";

/**
 * Motion primitives.
 *
 * Deliberately small. Almost every animation in this app is CSS — the classes
 * in globals.css — because CSS transitions run on the compositor and cost
 * nothing in JavaScript. This file covers only the three things CSS cannot do
 * on its own:
 *
 *   1. Keep an element mounted long enough to play an exit animation.
 *   2. Tween a number between two values.
 *   3. Know when an element has scrolled into view.
 *
 * Everything here respects `prefers-reduced-motion` by short-circuiting to the
 * final state rather than by animating faster.
 */

/* ------------------------------------------------------------------ */
/* Reduced motion                                                      */
/* ------------------------------------------------------------------ */

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReduced(onChange: () => void) {
  if (typeof window === "undefined") return () => {};
  const mq = window.matchMedia(REDUCED_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

/**
 * Reads the OS-level motion preference and re-renders when it changes.
 * `useSyncExternalStore` keeps this SSR-safe with no effect and no flash.
 */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(REDUCED_QUERY).matches,
    () => false,
  );
}

/* ------------------------------------------------------------------ */
/* Presence — exit animations before unmount                           */
/* ------------------------------------------------------------------ */

export interface Presence {
  /** Whether the element should be in the tree at all. */
  mounted: boolean;
  /** True while the exit animation is playing. */
  exiting: boolean;
}

/**
 * Keeps content mounted for `exitMs` after `open` flips to false, so it can
 * animate out instead of vanishing.
 *
 * The open transition is handled by adjusting state during render — a pattern
 * React supports for prop-derived state — which avoids the extra paint that a
 * `useEffect` would cause.
 */
export function usePresence(open: boolean, exitMs = 220): Presence {
  const [mounted, setMounted] = useState(open);
  const [prevOpen, setPrevOpen] = useState(open);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) setMounted(true);
  }

  useEffect(() => {
    if (open || !mounted) return;
    const t = setTimeout(() => setMounted(false), exitMs);
    return () => clearTimeout(t);
  }, [open, mounted, exitMs]);

  return { mounted, exiting: mounted && !open };
}

/* ------------------------------------------------------------------ */
/* Number tweening                                                     */
/* ------------------------------------------------------------------ */

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

/**
 * Animates towards `target`, continuing smoothly from wherever it currently
 * is if the target changes mid-flight.
 *
 * Pass `from` to force a starting point — that is what makes a stat count up
 * from zero on first paint. Omit it and the value simply transitions from its
 * previous number, which is what you want when data updates.
 */
export function useTween(target: number, { duration = 850, from }: { duration?: number; from?: number } = {}) {
  const reduced = useReducedMotion();
  const [display, setDisplay] = useState(from ?? target);
  const currentRef = useRef(from ?? target);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (reduced) return;

    const begin = currentRef.current;
    if (begin === target) return;

    const startedAt = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - startedAt) / duration);
      const value = begin + (target - begin) * easeOutCubic(t);
      currentRef.current = value;
      setDisplay(value);
      if (t < 1) rafRef.current = requestAnimationFrame(step);
      else currentRef.current = target;
    };

    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [target, duration, reduced]);

  // Reduced motion never animates — it reports the destination immediately.
  return reduced ? target : display;
}

/**
 * A number that counts up on first paint. Used for result screens and
 * dashboard stats, where the count is part of the reward.
 */
export function CountUp({
  to,
  duration = 850,
  decimals = 0,
  prefix = "",
  suffix = "",
  className,
}: {
  to: number;
  duration?: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
}) {
  const value = useTween(to, { duration, from: 0 });
  return (
    <span className={cn("numeric tabular-nums", className)}>
      {prefix}
      {value.toFixed(decimals)}
      {suffix}
    </span>
  );
}

/**
 * A number that transitions when its value changes — 75.0 kg → 74.6 kg — but
 * does not count up from zero on load. The right choice for live values.
 */
export function AnimatedNumber({
  value,
  decimals = 0,
  duration = 550,
  prefix = "",
  suffix = "",
  className,
}: {
  value: number;
  decimals?: number;
  duration?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
}) {
  const display = useTween(value, { duration });
  return (
    <span className={cn("numeric tabular-nums", className)}>
      {prefix}
      {display.toFixed(decimals)}
      {suffix}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Scroll reveal                                                       */
/* ------------------------------------------------------------------ */

/**
 * Reveals its children once, when they scroll into view.
 *
 * Uses IntersectionObserver rather than scroll listeners, so it costs nothing
 * per frame. `rootMargin` fires slightly before the element reaches the
 * viewport, which stops the animation being noticed as a delay.
 */
export function Reveal({
  children,
  className,
  delayIndex = 0,
  threshold = 0.12,
  style,
}: {
  children: ReactNode;
  className?: string;
  /** Stagger position within a group. */
  delayIndex?: number;
  threshold?: number;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || shown) return;

    if (typeof IntersectionObserver === "undefined") {
      // Old browser: show immediately rather than hiding content forever.
      const raf = requestAnimationFrame(() => setShown(true));
      return () => cancelAnimationFrame(raf);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShown(true);
          observer.disconnect();
        }
      },
      { threshold, rootMargin: "0px 0px -8% 0px" },
    );
    observer.observe(el);

    // Safety net: if the observer never fires (element hidden in a collapsed
    // parent, for instance) the content must still become visible.
    const fallback = setTimeout(() => setShown(true), 1600);

    return () => {
      observer.disconnect();
      clearTimeout(fallback);
    };
  }, [shown, threshold]);

  return (
    <div
      ref={ref}
      data-shown={shown}
      className={cn("reveal", className)}
      style={{ ...style, "--i": delayIndex } as CSSProperties}
    >
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Small pieces                                                        */
/* ------------------------------------------------------------------ */

/** Inline style that positions an element within a stagger sequence. */
export const staggerAt = (index: number): CSSProperties => ({ "--i": index }) as CSSProperties;

/**
 * A checkmark that draws itself. Used for set completion, where the point is
 * instant comprehension: "that set is done."
 */
export function SuccessCheck({ size = 20, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={3}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d="M5 12.5 10 17.5 19 7" strokeDasharray="28" className="animate-check" />
    </svg>
  );
}

/** A single expanding ring behind a success moment. Plays once. */
export function Burst({ className, color = "var(--primary)" }: { className?: string; color?: string }) {
  return (
    <span
      aria-hidden
      data-decorative="true"
      className={cn("pointer-events-none absolute inset-0 rounded-full animate-burst", className)}
      style={{ border: `2px solid ${color}` }}
    />
  );
}

/** Three pulsing dots — the app's one loading indicator for short waits. */
export function LoadingDots({ className, size = 6 }: { className?: string; size?: number }) {
  return (
    <span className={cn("inline-flex items-center gap-1", className)} aria-hidden>
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="animate-dot rounded-full bg-current"
          style={{ width: size, height: size, animationDelay: `${i * 140}ms` }}
        />
      ))}
    </span>
  );
}

/**
 * Runs through a list of short status lines, then calls `onDone`.
 *
 * Used for the coach's "Analysing your progress…" sequence. The engine itself
 * is instant, so this is capped deliberately short — it exists to show what is
 * being considered, not to fake work. `minMs` per step keeps each line
 * readable without padding the total.
 */
export function StatusSequence({
  steps,
  stepMs = 420,
  onDone,
  className,
}: {
  steps: string[];
  stepMs?: number;
  onDone?: () => void;
  className?: string;
}) {
  const [index, setIndex] = useState(0);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (reduced) {
      const t = setTimeout(() => onDone?.(), 60);
      return () => clearTimeout(t);
    }
    if (index >= steps.length) {
      const t = setTimeout(() => onDone?.(), 120);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setIndex((i) => i + 1), stepMs);
    return () => clearTimeout(t);
  }, [index, steps.length, stepMs, onDone, reduced]);

  return (
    <div className={cn("space-y-1.5", className)}>
      {steps.slice(0, Math.max(1, index + 1)).map((s, i) => (
        <div
          key={s}
          className={cn(
            "flex items-center gap-2 text-sm transition-colors",
            i < index ? "text-faint" : "text-text",
          )}
          style={staggerAt(0)}
        >
          <span className={cn("shrink-0", i < index ? "text-primary" : "text-muted")}>
            {i < index ? (
              <SuccessCheck size={13} />
            ) : (
              <LoadingDots size={4} />
            )}
          </span>
          <span className="enter-fade">{s}</span>
        </div>
      ))}
    </div>
  );
}
