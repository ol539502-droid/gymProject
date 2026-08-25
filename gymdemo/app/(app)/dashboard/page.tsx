"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { recoveryStatus } from "@/lib/adaptive";
import { getExercise, MUSCLE_LABEL } from "@/lib/exercises";
import { waterTargetMl } from "@/lib/calc";
import { DOW_SHORT } from "@/lib/planner";
import { buildRecommendations } from "@/lib/recommendations";
import { recordHistory } from "@/lib/records";
import {
  addDays,
  currentStreak,
  greeting,
  nutritionTargets,
  nutritionTotals,
  startOfWeek,
  strengthSeries,
  toISO,
  todayISO,
  trackedLifts,
  weeklySummary,
} from "@/lib/stats";
import { useStore, useUnits } from "@/components/store";
import { Icon } from "@/components/icons";
import { CountUp, staggerAt } from "@/components/motion";
import { Button, Chip, EmptyState, Panel, ProgressBar, Ring, Stat, WhyNote, cn } from "@/components/ui";
import { LineChart, Sparkline } from "@/components/charts";

export default function DashboardPage() {
  const router = useRouter();
  const { state, progressedWorkout, dismissRec, addWater } = useStore();
  const units = useUnits();

  const profile = state.profile!;
  const today = todayISO();
  // Captured once at mount so the memos below have a stable dependency.
  const [now] = useState(() => new Date());

  const planDay = state.plan?.days.find((d) => d.dow === now.getDay());
  const workout = planDay?.workoutId ? progressedWorkout(planDay.workoutId) : undefined;
  const trainedToday = state.sessions.some((s) => s.date === today);

  const recs = useMemo(() => buildRecommendations(state, now).slice(0, 4), [state, now]);
  const recovery = useMemo(() => recoveryStatus(state, now), [state, now]);
  const targets = useMemo(() => nutritionTargets(state), [state]);
  const totals = nutritionTotals(state.nutrition[today]);
  const water = state.nutrition[today]?.waterMl ?? 0;
  const waterTarget = waterTargetMl(profile);

  const streak = currentStreak(state.sessions, now);
  const summary = useMemo(() => weeklySummary(state, 0, state.settings.weekStartsOn), [state]);

  const weekStart = startOfWeek(now, state.settings.weekStartsOn);
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  const weightPoints = useMemo(
    () =>
      [...state.weights]
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(-30)
        .map((w) => ({ label: w.date.slice(5), value: w.kg, key: w.date })),
    [state.weights],
  );

  const topLift = trackedLifts(state.sessions)[0];
  const liftSeries = topLift ? strengthSeries(state.sessions, topLift) : [];
  const prs = useMemo(() => recordHistory(state.sessions).slice(0, 3), [state.sessions]);

  return (
    <div className="space-y-5">
      {/* --------------------------------------------------- greeting */}
      {/* Heading first, then supporting text — the page-load order from §2. */}
      <div className="lg:hidden">
        <p className="text-sm text-muted enter">
          {greeting(now)}, {profile.name.split(" ")[0]}.
        </p>
        <h1 className="display text-2xl enter" style={staggerAt(1)}>
          Here&apos;s your plan for today.
        </h1>
      </div>
      <div className="hidden lg:block">
        <h1 className="display text-3xl enter">Here&apos;s your plan for today.</h1>
      </div>

      {/* ------------------------------------------- today's workout */}
      {workout && !trainedToday ? (
        <Panel className="relative border-primary/25" padded={false}>
          <div
            className="pointer-events-none absolute inset-0 opacity-60"
            style={{ background: "radial-gradient(60rem 20rem at 0% 0%, var(--primary-soft), transparent 60%)" }}
          />
          <div className="relative p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="eyebrow mb-1.5">Today&apos;s workout</div>
                <h2 className="display text-2xl sm:text-3xl">{workout.name}</h2>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <Icon name="clock" size={14} />
                    {workout.durationMin} min
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Icon name="dumbbell" size={14} />
                    {workout.exercises.length} exercises
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Icon name="target" size={14} />
                    {workout.focus.map((m) => MUSCLE_LABEL[m]).join(", ")}
                  </span>
                </div>
              </div>

              <div className="flex gap-2">
                <Button variant="outline" onClick={() => router.push(`/workout/${workout.id}`)}>
                  View
                </Button>
                <Button variant="primary" icon="play" onClick={() => router.push(`/workout/${workout.id}/session`)}>
                  Start Workout
                </Button>
              </div>
            </div>

            <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {workout.exercises.map((we, i) => {
                const ex = getExercise(we.exerciseId);
                return (
                  <div
                    key={we.uid}
                    className="flex items-center gap-3 rounded-xl border border-line bg-surface-2/60 px-3 py-2.5"
                  >
                    <span className="numeric grid h-6 w-6 shrink-0 place-items-center rounded-md bg-surface-3 text-[11px] font-bold text-faint">
                      {i + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{ex?.name}</span>
                      <span className="numeric block text-xs text-faint">
                        {we.sets} × {we.reps}
                        {we.weightKg ? ` · ${units.formatWeight(we.weightKg, 1)}` : ""}
                      </span>
                    </span>
                  </div>
                );
              })}
            </div>

            <WhyNote className="mt-4">{recs.find((r) => r.id === "today-workout")?.why ?? workout.why}</WhyNote>
          </div>
        </Panel>
      ) : trainedToday ? (
        <Panel className="border-success/25">
          <div className="flex flex-wrap items-center gap-4">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-success/15 text-success">
              <Icon name="check" size={24} />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="display text-xl">Today&apos;s session is done.</h2>
              <p className="mt-1 text-sm text-muted">
                {state.sessions.filter((s) => s.date === today).map((s) => s.workoutName).join(", ")} — nice
                work. Recovery starts now.
              </p>
            </div>
            <Button variant="outline" onClick={() => router.push("/progress")} iconRight="right">
              See progress
            </Button>
          </div>
        </Panel>
      ) : (
        <Panel>
          <div className="flex flex-wrap items-center gap-4">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-info/12 text-info">
              <Icon name="bed" size={22} />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="display text-xl">Today is a rest day.</h2>
              <p className="mt-1 text-sm text-muted">
                Rest is part of the plan, not a break from it — your body adapts while you recover.
              </p>
            </div>
            <Button variant="outline" onClick={() => router.push("/plan")} iconRight="right">
              View plan
            </Button>
          </div>
        </Panel>
      )}

      {/* ------------------------------------------------ quick stats */}
      <div className="stagger grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Streak"
          value={<CountUp to={streak} />}
          unit={streak === 1 ? "day" : "days"}
          icon="flame"
          tone={streak > 0 ? "primary" : "default"}
        />
        <Stat
          label="This week"
          value={`${summary.sessions}/${summary.plannedSessions || profile.daysPerWeek}`}
          unit="sessions"
          icon="calendar"
        />
        <Stat
          label="Calories today"
          value={<CountUp to={totals.kcal} />}
          unit={targets ? `/ ${targets.calories.target}` : "kcal"}
          icon="flame"
        />
        <Stat
          label="Weight"
          value={units.formatWeight(state.weights.at(-1)?.kg ?? profile.weightKg, 1).split(" ")[0]}
          unit={units.weightUnit}
          icon="scale"
          delta={
            state.weights.length >= 2
              ? (() => {
                  const sorted = [...state.weights].sort((a, b) => a.date.localeCompare(b.date));
                  const diff = sorted[sorted.length - 1].kg - sorted[0].kg;
                  return {
                    value: `${diff > 0 ? "+" : ""}${units.toDisplayWeight(diff).toFixed(1)} ${units.weightUnit} total`,
                    direction: diff > 0.05 ? "up" : diff < -0.05 ? "down" : "flat",
                  } as const;
                })()
              : undefined
          }
        />
      </div>

      {/* -------------------------------------------------- main grid */}
      <div className="grid gap-5 lg:grid-cols-3">
        {/* Recommendations */}
        <div className="space-y-5 lg:col-span-2">
          <div>
            <div className="mb-3 flex items-end justify-between gap-3">
              <div>
                <h2 className="display text-xl">Recommendations</h2>
                <p className="mt-1 text-sm text-muted">Generated from what you actually did.</p>
              </div>
            </div>

            {recs.length === 0 ? (
              <EmptyState
                icon="check"
                title="Nothing needs your attention"
                body="Log a few sessions and meals and personalised recommendations will appear here."
              />
            ) : (
              <div className="space-y-2.5">
                {recs.map((r) => (
                  <Panel key={r.id} className="p-4">
                    <div className="flex items-start gap-3">
                      <span
                        className={cn(
                          "mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg",
                          r.tone === "primary"
                            ? "bg-primary-soft text-primary"
                            : r.tone === "success"
                              ? "bg-success/12 text-success"
                              : r.tone === "warn"
                                ? "bg-warn/12 text-warn"
                                : "bg-info/12 text-info",
                        )}
                      >
                        <Icon
                          name={
                            r.kind === "workout"
                              ? "dumbbell"
                              : r.kind === "recovery"
                                ? "heart"
                                : r.kind === "nutrition"
                                  ? "nutrition"
                                  : r.kind === "hydration"
                                    ? "droplet"
                                    : r.kind === "consistency"
                                      ? "calendar"
                                      : "trending"
                          }
                          size={16}
                        />
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-semibold">{r.title}</h3>
                          <button
                            onClick={() => dismissRec(r.id)}
                            aria-label="Dismiss"
                            className="shrink-0 text-faint transition-colors hover:text-text"
                          >
                            <Icon name="x" size={14} />
                          </button>
                        </div>
                        <p className="mt-1 text-[13px] leading-relaxed text-muted">{r.why}</p>
                        {r.action && (
                          <Link
                            href={r.action.href}
                            className="mt-2 inline-flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline"
                          >
                            {r.action.label}
                            <Icon name="right" size={13} />
                          </Link>
                        )}
                      </div>
                    </div>
                  </Panel>
                ))}
              </div>
            )}
          </div>

          {/* Progress snapshot */}
          {weightPoints.length >= 2 && (
            <Panel>
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold">Weight trend</h3>
                  <p className="mt-0.5 text-xs text-muted">Last {weightPoints.length} entries</p>
                </div>
                <Button variant="ghost" size="sm" iconRight="right" onClick={() => router.push("/progress")}>
                  Details
                </Button>
              </div>
              <LineChart
                series={[{ name: "Weight", points: weightPoints }]}
                height={168}
                unit={` ${units.weightUnit === "lb" ? "kg" : "kg"}`}
                decimals={1}
                reference={{ value: profile.targetWeightKg, label: "Target" }}
              />
            </Panel>
          )}
        </div>

        {/* Side column */}
        <div className="space-y-5">
          {/* Nutrition */}
          {targets && (
            <Panel>
              <div className="mb-4 flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold">Today&apos;s nutrition</h3>
                <Button variant="ghost" size="sm" onClick={() => router.push("/nutrition")}>
                  Log
                </Button>
              </div>

              <div className="flex items-center gap-4">
                <Ring value={totals.kcal} max={targets.calories.target} size={92} stroke={8}>
                  <div>
                    <div className="numeric text-base font-bold">{totals.kcal}</div>
                    <div className="text-[9.5px] text-faint">of {targets.calories.target}</div>
                  </div>
                </Ring>
                <div className="min-w-0 flex-1 space-y-2.5">
                  {[
                    { label: "Protein", v: totals.protein, t: targets.proteinG, tone: "primary" as const },
                    { label: "Carbs", v: totals.carbs, t: targets.carbsG, tone: "info" as const },
                    { label: "Fat", v: totals.fat, t: targets.fatG, tone: "warn" as const },
                  ].map((m) => (
                    <div key={m.label}>
                      <div className="mb-1 flex items-baseline justify-between text-[11px]">
                        <span className="text-muted">{m.label}</span>
                        <span className="numeric text-faint">
                          {m.v} / {m.t} g
                        </span>
                      </div>
                      <ProgressBar value={m.v} max={m.t} size="sm" tone={m.tone} />
                    </div>
                  ))}
                </div>
              </div>

              {/* Water */}
              <div className="mt-4 border-t border-line pt-4">
                <div className="mb-2 flex items-baseline justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[13px] text-muted">
                    <Icon name="droplet" size={13} />
                    Water
                  </span>
                  <span className="numeric text-[13px] font-semibold">
                    {(water / 1000).toFixed(1)} / {(waterTarget / 1000).toFixed(1)} L
                  </span>
                </div>
                <ProgressBar value={water} max={waterTarget} size="sm" tone="info" />
                <div className="mt-2.5 flex gap-1.5">
                  {[250, 500, 750].map((ml) => (
                    <Button key={ml} size="sm" variant="secondary" className="flex-1" onClick={() => addWater(ml)}>
                      +{ml}
                    </Button>
                  ))}
                </div>
              </div>
            </Panel>
          )}

          {/* Recovery */}
          <Panel>
            <div className="mb-3 flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold">Recovery</h3>
              <Chip tone={recovery.tone === "success" ? "success" : recovery.tone === "warn" ? "warn" : "danger"}>
                {recovery.label}
              </Chip>
            </div>
            <div className="flex items-center gap-4">
              <Ring
                value={recovery.score}
                size={72}
                stroke={7}
                tone={recovery.tone === "success" ? "success" : recovery.tone === "warn" ? "warn" : "danger"}
              >
                <span className="numeric text-base font-bold">{recovery.score}</span>
              </Ring>
              <p className="min-w-0 flex-1 text-xs leading-relaxed text-muted">{recovery.advice}</p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="mt-3 w-full"
              iconRight="right"
              onClick={() => router.push("/recovery")}
            >
              What&apos;s driving this
            </Button>
          </Panel>

          {/* Week strip */}
          <Panel>
            <div className="mb-3 flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold">This week</h3>
              <Button variant="ghost" size="sm" onClick={() => router.push("/plan")}>
                Edit
              </Button>
            </div>
            <div className="space-y-1.5">
              {weekDays.map((date) => {
                const dow = date.getDay();
                const day = state.plan?.days.find((x) => x.dow === dow);
                const iso = toISO(date);
                const done = state.sessions.some((s) => s.date === iso);
                const isToday = iso === today;

                return (
                  <div
                    key={iso}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-2.5 py-2 text-[13px]",
                      isToday && "bg-primary-soft",
                    )}
                  >
                    <span
                      className={cn(
                        "w-8 shrink-0 text-xs font-semibold",
                        isToday ? "text-primary" : "text-faint",
                      )}
                    >
                      {DOW_SHORT[dow]}
                    </span>
                    <span className={cn("min-w-0 flex-1 truncate", !day?.workoutId && "text-faint")}>
                      {day?.label ?? "Rest"}
                    </span>
                    {done ? (
                      <span className="shrink-0 text-success">
                        <Icon name="check" size={14} />
                      </span>
                    ) : day?.workoutId ? (
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-line-strong" />
                    ) : null}
                  </div>
                );
              })}
            </div>
          </Panel>

          {/* Records */}
          {prs.length > 0 && (
            <Panel>
              <div className="mb-3 flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold">Recent records</h3>
                <Button variant="ghost" size="sm" onClick={() => router.push("/progress")}>
                  All
                </Button>
              </div>
              <div className="space-y-2.5">
                {prs.map((p) => (
                  <div key={p.exerciseId} className="flex items-center justify-between gap-3">
                    <span className="min-w-0 truncate text-[13px]">{p.name}</span>
                    <span className="flex shrink-0 items-baseline gap-1.5">
                      <span className="numeric text-sm font-bold">
                        {p.current}
                        {p.loaded ? " kg" : " reps"}
                      </span>
                      {p.change !== null && p.change > 0 && (
                        <span className="numeric text-[11px] font-medium text-success">+{p.change}</span>
                      )}
                    </span>
                  </div>
                ))}
              </div>
              {liftSeries.length >= 2 && (
                <div className="mt-3 border-t border-line pt-3">
                  <div className="mb-1.5 flex items-center justify-between text-[11px] text-muted">
                    <span>{getExercise(topLift)?.name} estimated max</span>
                  </div>
                  <Sparkline values={liftSeries.map((p) => p.value)} width={220} height={34} />
                </div>
              )}
            </Panel>
          )}

          {/* Weekly summary link */}
          <Panel className="border-line-strong">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 shrink-0 text-primary">
                <Icon name="chart" size={17} />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-semibold">Your week so far</h3>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  {summary.sessions} sessions · {Math.floor(summary.minutes / 60)}h {summary.minutes % 60}m ·{" "}
                  {summary.volumeKg.toLocaleString()} kg lifted
                </p>
                <Button
                  variant="ghost"
                  size="sm"
                  className="mt-2 -ml-3"
                  iconRight="right"
                  onClick={() => router.push("/summary")}
                >
                  Full summary
                </Button>
              </div>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
