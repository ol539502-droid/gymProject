"use client";

import { useMemo, useState } from "react";
import { recoveryStatus } from "@/lib/adaptive";
import { MUSCLE_LABEL } from "@/lib/exercises";
import { addDays, formatDay, formatDuration, toISO } from "@/lib/stats";
import { useStore } from "@/components/store";
import { Icon } from "@/components/icons";
import { Callout, Chip, NumberInput, Panel, ProgressBar, Ring, SectionHead, Stat, WhyNote, cn } from "@/components/ui";

export default function RecoveryPage() {
  const { state, updateProfile } = useStore();
  const profile = state.profile!;
  // Captured once at mount so the memos below have a stable dependency.
  const [now] = useState(() => new Date());

  const recovery = useMemo(() => recoveryStatus(state, now), [state, now]);

  const last7 = useMemo(
    () => state.sessions.filter((s) => s.endedAt >= now.getTime() - 7 * 86400000),
    [state.sessions, now],
  );

  const daysSinceLast = state.sessions.length
    ? Math.floor((now.getTime() - Math.max(...state.sessions.map((s) => s.endedAt))) / 86400000)
    : null;

  /** Days since each major muscle group was last trained. */
  const muscleFreshness = useMemo(() => {
    const majors = ["chest", "back", "shoulders", "quads", "hamstrings", "glutes"] as const;
    return majors.map((m) => {
      const last = [...state.sessions]
        .sort((a, b) => b.endedAt - a.endedAt)
        .find((s) => s.focus.includes(m));
      const days = last ? Math.floor((now.getTime() - last.endedAt) / 86400000) : null;
      return { muscle: m, days };
    });
  }, [state.sessions, now]);

  const restDaysThisWeek = useMemo(() => {
    const trained = new Set(last7.map((s) => s.date));
    return Array.from({ length: 7 }, (_, i) => toISO(addDays(now, -i))).filter((d) => !trained.has(d)).length;
  }, [last7, now]);

  const avgIntensity = last7.length
    ? Math.round(last7.reduce((t, s) => t + s.score, 0) / last7.length)
    : 0;

  return (
    <div className="space-y-5">
      <SectionHead
        eyebrow="Readiness"
        title="Recovery"
        sub="A guide to how ready you are to train hard, from your sleep, training density, and rest."
      />

      {/* ------------------------------------------------------- score */}
      <Panel>
        <div className="grid gap-6 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center">
          <div className="flex justify-center">
            <Ring
              value={recovery.score}
              size={168}
              stroke={13}
              tone={recovery.tone === "success" ? "success" : recovery.tone === "warn" ? "warn" : "danger"}
            >
              <div>
                <div className="numeric text-4xl font-bold">{recovery.score}</div>
                <div className="text-[10px] text-faint">out of 100</div>
              </div>
            </Ring>
          </div>

          <div>
            <div className="flex items-center gap-2">
              <h2 className="display text-2xl">Recovery: {recovery.label}</h2>
              <Chip tone={recovery.tone === "success" ? "success" : recovery.tone === "warn" ? "warn" : "danger"}>
                {recovery.score >= 68 ? "Ready" : recovery.score >= 45 ? "Caution" : "Back off"}
              </Chip>
            </div>
            <p className="mt-3 leading-relaxed text-muted">{recovery.advice}</p>
          </div>
        </div>
      </Panel>

      {/* ----------------------------------------------------- factors */}
      <div>
        <h2 className="display mb-3 text-xl">What&apos;s driving this</h2>
        <div className="space-y-2.5">
          {recovery.factors.map((f) => (
            <Panel key={f.label} className="p-4">
              <div className="flex items-start gap-3">
                <span
                  className={cn(
                    "mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg",
                    f.delta > 0 ? "bg-success/12 text-success" : f.delta < 0 ? "bg-warn/12 text-warn" : "bg-surface-3 text-muted",
                  )}
                >
                  <Icon
                    name={
                      f.label === "Sleep"
                        ? "bed"
                        : f.label === "Training load"
                          ? "dumbbell"
                          : f.label === "Daily movement"
                            ? "steps"
                            : "clock"
                    }
                    size={16}
                  />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{f.label}</span>
                    <span
                      className={cn(
                        "numeric text-xs font-semibold",
                        f.delta > 0 ? "text-success" : f.delta < 0 ? "text-warn" : "text-faint",
                      )}
                    >
                      {f.delta > 0 ? "+" : ""}
                      {f.delta}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[13px] text-muted">{f.detail}</p>
                </div>
              </div>
            </Panel>
          ))}
        </div>
      </div>

      {/* ------------------------------------------------------- stats */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Sessions (7 days)" value={last7.length} icon="dumbbell" />
        <Stat label="Rest days (7 days)" value={restDaysThisWeek} icon="bed" />
        <Stat
          label="Days since last session"
          value={daysSinceLast ?? "—"}
          icon="clock"
          tone={daysSinceLast !== null && daysSinceLast >= 3 ? "primary" : "default"}
        />
        <Stat label="Avg session intensity" value={avgIntensity || "—"} unit="/100" icon="zap" />
      </div>

      {/* ------------------------------------------------------- sleep */}
      <Panel>
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="min-w-[220px] flex-1">
            <h3 className="text-sm font-semibold">Sleep</h3>
            <p className="mt-1 text-sm text-muted">
              The single biggest lever on this score. Update it here and your readiness recalculates.
            </p>
          </div>
          <div className="w-full sm:w-56">
            <NumberInput
              value={profile.sleepHours}
              onChange={(v) => updateProfile({ sleepHours: v })}
              step={0.5}
              min={3}
              max={12}
              suffix="hrs"
            />
          </div>
        </div>

        <div className="mt-4">
          <div className="mb-1.5 flex items-baseline justify-between text-xs">
            <span className="text-muted">Against a 8h reference</span>
            <span className="numeric text-faint">{profile.sleepHours}h</span>
          </div>
          <ProgressBar
            value={profile.sleepHours}
            max={9}
            tone={profile.sleepHours >= 7 ? "success" : profile.sleepHours >= 6 ? "warn" : "danger"}
          />
        </div>
      </Panel>

      {/* --------------------------------------------------- freshness */}
      <Panel>
        <h3 className="mb-1 text-sm font-semibold">Muscle group freshness</h3>
        <p className="mb-4 text-xs text-muted">
          Most muscle groups are ready again after roughly 48 hours.
        </p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {muscleFreshness.map((m) => (
            <div
              key={m.muscle}
              className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface-2 px-3.5 py-2.5"
            >
              <span className="text-[13px]">{MUSCLE_LABEL[m.muscle]}</span>
              {m.days === null ? (
                <Chip>Not trained yet</Chip>
              ) : m.days >= 2 ? (
                <Chip tone="success">Ready · {m.days}d</Chip>
              ) : (
                <Chip tone="warn">{m.days === 0 ? "Trained today" : "1 day ago"}</Chip>
              )}
            </div>
          ))}
        </div>
      </Panel>

      {/* ------------------------------------------------ recent load */}
      {last7.length > 0 && (
        <Panel padded={false}>
          <div className="border-b border-line px-5 py-3.5">
            <h3 className="text-sm font-semibold">Last 7 days</h3>
          </div>
          <div className="divide-y divide-line">
            {[...last7]
              .sort((a, b) => b.endedAt - a.endedAt)
              .map((s) => (
                <div key={s.id} className="flex items-center gap-3 px-5 py-3">
                  <span className="numeric w-16 shrink-0 text-xs text-faint">{formatDay(s.date)}</span>
                  <span className="min-w-0 flex-1 truncate text-sm">{s.workoutName}</span>
                  <span className="numeric shrink-0 text-xs text-muted">{formatDuration(s.durationSec)}</span>
                  <span className="numeric w-10 shrink-0 text-right text-xs font-semibold">{s.score}</span>
                </div>
              ))}
          </div>
        </Panel>
      )}

      <WhyNote>
        This reading combines your reported sleep, how many sessions you have done in the last 7 days, how long
        since your last one, and your daily step count. It is a guide built from what you have told the app —
        not a physiological measurement.
      </WhyNote>

      <Callout tone="info" icon="info">
        Soreness alone is not a reason to skip a session, and light training often helps it. Sharp pain, joint
        pain, or pain that worsens during a set is different — stop, and speak to a qualified professional
        rather than working through it.
      </Callout>
    </div>
  );
}
