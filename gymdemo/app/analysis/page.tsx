"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  GOAL_LABEL,
  bmi,
  bmiBand,
  goalCalories,
  goalTimeline,
  healthyWeightRange,
  macroTargets,
  suggestedFrequency,
  waterTargetMl,
} from "@/lib/calc";
import { DOW_SHORT } from "@/lib/planner";
import { useStore, useUnits } from "@/components/store";
import { Icon, Logo } from "@/components/icons";
import { Button, Callout, CountUp, Panel, ProgressBar, Ring, WhyNote, cn } from "@/components/ui";

const BUILD_STEPS = [
  "Reading your profile",
  "Estimating your energy needs",
  "Choosing your training split",
  "Selecting exercises for your equipment",
  "Setting your starting weights",
  "Balancing your week",
];

export default function AnalysisPage() {
  const router = useRouter();
  const { state, hydrated } = useStore();
  const units = useUnits();
  const [stage, setStage] = useState(0);
  const [done, setDone] = useState(false);

  const profile = state.profile;

  useEffect(() => {
    if (!hydrated) return;
    if (!profile) {
      router.replace("/onboarding");
      return;
    }
    // Staged reveal — the work is instant, but showing it builds confidence
    // in what the app just did rather than dumping numbers with no context.
    const timers = BUILD_STEPS.map((_, i) => setTimeout(() => setStage(i + 1), 380 * (i + 1)));
    const finish = setTimeout(() => setDone(true), 380 * BUILD_STEPS.length + 500);
    return () => {
      timers.forEach(clearTimeout);
      clearTimeout(finish);
    };
  }, [hydrated, profile, router]);

  const analysis = useMemo(() => {
    if (!profile) return null;
    const cals = goalCalories(profile);
    const macros = macroTargets(profile, cals.target);
    const timeline = goalTimeline(profile);
    const freq = suggestedFrequency(profile);
    const value = bmi(profile.weightKg, profile.heightCm);
    return {
      cals,
      macros,
      timeline,
      freq,
      bmi: value,
      band: bmiBand(value),
      range: healthyWeightRange(profile.heightCm),
      water: waterTargetMl(profile),
    };
  }, [profile]);

  if (!hydrated || !profile || !analysis) {
    return (
      <div className="grid min-h-screen place-items-center">
        <Logo />
      </div>
    );
  }

  /* ------------------------------------------------------ building */
  if (!done) {
    return (
      <div className="relative z-10 grid min-h-screen place-items-center px-6">
        <div className="w-full max-w-md text-center">
          <div className="relative mx-auto mb-8 grid h-24 w-24 place-items-center">
            <div className="absolute inset-0 animate-glow rounded-full bg-primary/20 blur-2xl" />
            <Ring value={stage} max={BUILD_STEPS.length} size={96} stroke={5}>
              <Icon name="sparkle" size={26} className="text-primary" />
            </Ring>
          </div>

          <h1 className="display text-2xl">Building your personal plan…</h1>
          <p className="mt-2 text-sm text-muted">This takes a moment.</p>

          <div className="mt-8 space-y-2 text-left">
            {BUILD_STEPS.map((s, i) => (
              <div
                key={s}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-all duration-300",
                  i < stage ? "text-text" : "text-faint/50",
                )}
              >
                <span
                  className={cn(
                    "grid h-4 w-4 shrink-0 place-items-center rounded-full border transition-colors",
                    i < stage ? "border-primary bg-primary-dim text-primary-ink" : "border-line-strong",
                  )}
                >
                  {i < stage && <Icon name="check" size={9} strokeWidth={3.5} />}
                </span>
                {s}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  /* ------------------------------------------------------- results */
  const { cals, macros, timeline, freq, band } = analysis;
  const trainingDays = state.plan?.days.filter((day) => day.workoutId) ?? [];

  return (
    <div className="relative z-10 min-h-screen pb-24">
      <header className="border-b border-line px-4 py-4 sm:px-6">
        <div className="mx-auto max-w-3xl">
          <Logo />
        </div>
      </header>

      <main className="mx-auto max-w-3xl animate-fade-up space-y-5 px-4 py-8 sm:px-6">
        <div className="text-center">
          <div className="eyebrow mb-2">Your plan is ready</div>
          <h1 className="display text-3xl sm:text-4xl">
            Here&apos;s what we built for you, {profile.name.split(" ")[0]}.
          </h1>
        </div>

        {/* ------------------------------------------ fitness profile */}
        <Panel>
          <h2 className="display mb-4 text-lg">Your Fitness Profile</h2>
          <dl className="grid gap-x-6 gap-y-3.5 sm:grid-cols-2">
            {[
              ["Goal", GOAL_LABEL[profile.primaryGoal]],
              ["Experience", profile.experience[0].toUpperCase() + profile.experience.slice(1)],
              ["Training", `${trainingDays.length} days/week`],
              ["Workout length", `${profile.sessionMinutes} minutes`],
              ["Current weight", units.formatWeight(profile.weightKg)],
              ["Target weight", units.formatWeight(profile.targetWeightKg)],
              ["Split", state.plan?.splitName ?? "—"],
              [
                "Training where",
                profile.location === "both" ? "Gym and home" : profile.location === "gym" ? "Gym" : "Home",
              ],
            ].map(([k, v]) => (
              <div key={k} className="flex items-baseline justify-between gap-3 border-b border-line pb-2.5">
                <dt className="text-sm text-muted">{k}</dt>
                <dd className="text-sm font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
        </Panel>

        {/* ------------------------------------------------- estimates */}
        <div>
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="display text-lg">Your Estimates</h2>
            <span className="text-xs text-faint">Standard formulas, not measurements</span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {/* Calories */}
            <Panel className="sm:col-span-2">
              <div className="flex flex-wrap items-center gap-5">
                <Ring value={cals.target} max={Math.max(cals.target, cals.maintenance)} size={104} stroke={9}>
                  <div>
                    <div className="numeric text-xl font-bold">
                      <CountUp to={cals.target} />
                    </div>
                    <div className="text-[10px] text-faint">kcal/day</div>
                  </div>
                </Ring>

                <div className="min-w-[200px] flex-1">
                  <div className="eyebrow mb-1">Daily calorie target</div>
                  <p className="text-sm leading-relaxed text-muted">{cals.note}</p>
                  <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">
                    <span className="text-muted">
                      Maintenance <span className="numeric font-semibold text-text">{cals.maintenance}</span>
                    </span>
                    <span className="text-muted">
                      Difference{" "}
                      <span
                        className={cn(
                          "numeric font-semibold",
                          cals.delta < 0 ? "text-warn" : cals.delta > 0 ? "text-success" : "text-text",
                        )}
                      >
                        {cals.delta > 0 ? "+" : ""}
                        {cals.delta}
                      </span>
                    </span>
                  </div>
                </div>
              </div>

              {cals.capped && (
                <div className="mt-4">
                  <Callout tone="warn" title="We capped this deliberately">
                    A 20% deficit would have put you below your estimated BMR. We will not recommend eating
                    less than your body needs at rest.
                  </Callout>
                </div>
              )}
            </Panel>

            {/* Macros */}
            <Panel>
              <div className="eyebrow mb-3">Daily macros</div>
              <div className="space-y-3">
                {[
                  { label: "Protein", value: macros.proteinG, kcal: macros.proteinG * 4, tone: "primary" as const },
                  { label: "Carbohydrate", value: macros.carbsG, kcal: macros.carbsG * 4, tone: "info" as const },
                  { label: "Fat", value: macros.fatG, kcal: macros.fatG * 9, tone: "warn" as const },
                ].map((m) => (
                  <div key={m.label}>
                    <div className="mb-1.5 flex items-baseline justify-between text-sm">
                      <span className="text-muted">{m.label}</span>
                      <span className="numeric font-semibold">{m.value} g</span>
                    </div>
                    <ProgressBar value={m.kcal} max={cals.target} size="sm" tone={m.tone} />
                  </div>
                ))}
              </div>
              <p className="mt-3 text-xs leading-relaxed text-faint">
                Protein is set at {(macros.proteinG / profile.weightKg).toFixed(1)} g per kg of bodyweight —
                the range that best supports {profile.primaryGoal === "lose_weight" ? "retaining muscle in a deficit" : "muscle growth"}.
              </p>
            </Panel>

            {/* Body */}
            <Panel>
              <div className="eyebrow mb-3">Body</div>
              <div className="space-y-3.5">
                <div className="flex items-baseline justify-between">
                  <span className="text-sm text-muted">BMI</span>
                  <span className="flex items-baseline gap-2">
                    <span className="numeric text-lg font-bold">{analysis.bmi.toFixed(1)}</span>
                    <span
                      className={cn(
                        "text-xs font-medium",
                        band.tone === "success"
                          ? "text-success"
                          : band.tone === "warn"
                            ? "text-warn"
                            : "text-danger",
                      )}
                    >
                      {band.label}
                    </span>
                  </span>
                </div>

                <div className="flex items-baseline justify-between">
                  <span className="text-sm text-muted">Healthy range for your height</span>
                  <span className="numeric text-sm font-semibold">
                    {units.formatWeight(analysis.range.min, 0)} – {units.formatWeight(analysis.range.max, 0)}
                  </span>
                </div>

                <div className="flex items-baseline justify-between">
                  <span className="text-sm text-muted">Water target</span>
                  <span className="numeric text-sm font-semibold">{(analysis.water / 1000).toFixed(1)} L</span>
                </div>

                <div className="flex items-baseline justify-between">
                  <span className="text-sm text-muted">Suggested frequency</span>
                  <span className="numeric text-sm font-semibold">{freq.days} days/week</span>
                </div>
              </div>

              <p className="mt-3 text-xs leading-relaxed text-faint">
                BMI ignores muscle mass, so it reads high for many trained people. Treat it as one rough signal,
                not a verdict.
              </p>
            </Panel>
          </div>
        </div>

        {/* -------------------------------------------------- timeline */}
        {timeline.weeks && (
          <Panel>
            <div className="eyebrow mb-2">Timeline</div>
            <p className="text-lg">
              At a safe pace of{" "}
              <span className="numeric font-bold text-primary">
                {Math.abs(timeline.ratePerWeekKg).toFixed(2)} kg
              </span>{" "}
              per week, reaching {units.formatWeight(profile.targetWeightKg, 0)} takes about{" "}
              <span className="numeric font-bold text-primary">{timeline.weeks} weeks</span>.
            </p>
            <WhyNote className="mt-3">
              {timeline.direction === "lose"
                ? "Capped at 0.75% of bodyweight per week. Losing faster than that means an increasing share of what you lose is muscle rather than fat."
                : "Lean gain is slow. Faster surpluses mostly add fat, which you would then have to lose again."}
            </WhyNote>
            {timeline.caution && (
              <div className="mt-3">
                <Callout tone="warn" title="Worth a professional opinion">
                  {timeline.caution}
                </Callout>
              </div>
            )}
          </Panel>
        )}

        {/* -------------------------------------- recommended approach */}
        <Panel>
          <h2 className="display mb-2 text-lg">Your Recommended Approach</h2>
          <p className="mb-4 text-sm leading-relaxed text-muted">{state.plan?.splitRationale}</p>

          {freq.note && (
            <div className="mb-4">
              <Callout tone="info" title="We adjusted your frequency">
                {freq.note}
              </Callout>
            </div>
          )}

          <div className="grid grid-cols-7 gap-1.5">
            {(state.plan?.days ?? []).map((day) => (
              <div
                key={day.dow}
                className={cn(
                  "rounded-xl border p-2 text-center",
                  day.workoutId
                    ? day.kind === "recovery"
                      ? "border-info/25 bg-info/8"
                      : "border-primary/30 bg-primary-soft"
                    : "border-line bg-surface-2",
                )}
              >
                <div className="text-[10px] font-semibold text-faint">{DOW_SHORT[day.dow]}</div>
                <div
                  className={cn(
                    "mt-1.5 text-[10px] leading-tight",
                    day.workoutId ? "font-medium text-text" : "text-faint",
                  )}
                >
                  {day.workoutId ? day.label.split(" ")[0] : "Rest"}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
            {[
              {
                icon: "dumbbell" as const,
                title: "Progressive overload",
                body: "Log how each set felt and the next session adjusts the weight automatically.",
              },
              {
                icon: "swap" as const,
                title: "Swap anything",
                body: "Every exercise has alternatives matched to the same muscles and your equipment.",
              },
              {
                icon: "heart" as const,
                title: "Recovery aware",
                body: "Train four hard days in a week and the app will suggest backing off.",
              },
              {
                icon: "chat" as const,
                title: "Ask anything",
                body: "The coach answers using your own logged history, not generic advice.",
              },
            ].map((f) => (
              <div key={f.title} className="flex gap-3 rounded-xl border border-line bg-surface-2 p-3">
                <span className="mt-0.5 shrink-0 text-primary">
                  <Icon name={f.icon} size={16} />
                </span>
                <div>
                  <div className="text-sm font-semibold">{f.title}</div>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted">{f.body}</p>
                </div>
              </div>
            ))}
          </div>
        </Panel>

        <Callout tone="info" icon="info" title="These numbers are estimates">
          Every figure above comes from population-level equations, not from measuring you. They are a starting
          point — adjust based on what actually happens over two to three weeks. If you have a medical
          condition, an injury, are pregnant, or take medication, speak to a qualified healthcare professional
          before starting.
        </Callout>

        <Button variant="primary" size="lg" className="w-full" iconRight="right" onClick={() => router.push("/dashboard")}>
          Go to my dashboard
        </Button>
      </main>
    </div>
  );
}
