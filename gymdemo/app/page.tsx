"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon, Logo, type IconName } from "@/components/icons";
import { Button, Chip, ProgressBar, Ring, cn } from "@/components/ui";
import { Sparkline } from "@/components/charts";
import { Reveal, staggerAt } from "@/components/motion";
import { ExerciseFigure } from "@/components/ExerciseFigure";
import { useStore } from "@/components/store";

/* ------------------------------------------------------------------ */
/* Dashboard preview                                                   */
/* ------------------------------------------------------------------ */

const PREVIEW_WEIGHT = [75.4, 75.1, 74.6, 74.8, 74.2, 73.9, 73.4, 73.1, 72.6, 72.2, 71.8];
const PREVIEW_WEEK = [1, 0, 1, 1, 0, 1, 0];

function DashboardPreview() {
  return (
    <div className="panel panel-hi grain relative overflow-hidden p-4 sm:p-5">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <div className="text-[13px] text-muted">Good morning, Alex.</div>
          <div className="display text-lg">Here&apos;s your plan for today.</div>
        </div>
        <Chip tone="primary">
          <Icon name="flame" size={12} />6 day streak
        </Chip>
      </div>

      <div className="grid gap-3 sm:grid-cols-5">
        {/* Today's workout */}
        <div className="relative overflow-hidden rounded-xl border border-primary/25 bg-primary-soft p-4 sm:col-span-3">
          <div className="eyebrow text-primary/70">Today&apos;s workout</div>
          <div className="display mt-1 text-xl">Upper Body Strength</div>
          <div className="mt-1 text-xs text-muted">45–60 min · 6 exercises · Chest, Back, Shoulders</div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {["Bench Press", "Lat Pulldown", "Shoulder Press", "Seated Row", "Bicep Curl", "Tricep Pushdown"].map(
              (n) => (
                <span
                  key={n}
                  className="rounded-md border border-line bg-bg/50 px-2 py-1 text-[11px] text-muted"
                >
                  {n}
                </span>
              ),
            )}
          </div>

          <div className="mt-4 flex h-10 items-center justify-center gap-2 rounded-xl bg-primary-dim text-sm font-semibold text-primary-ink">
            <Icon name="play" size={16} />
            Start Workout
          </div>
        </div>

        <div className="grid gap-3 sm:col-span-2">
          {/* Calories */}
          <div className="rounded-xl border border-line bg-surface-2 p-4">
            <div className="flex items-center gap-3">
              <Ring value={1740} max={2680} size={54} stroke={6}>
                <span className="numeric text-[11px] font-bold">65%</span>
              </Ring>
              <div className="min-w-0">
                <div className="eyebrow">Calories</div>
                <div className="numeric text-lg font-bold">
                  1,740 <span className="text-xs font-normal text-faint">/ 2,680</span>
                </div>
                <div className="mt-1 text-[11px] text-muted">940 remaining</div>
              </div>
            </div>
          </div>

          {/* Weight */}
          <div className="rounded-xl border border-line bg-surface-2 p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="eyebrow">Weight progress</div>
                <div className="numeric mt-0.5 text-lg font-bold">71.8 kg</div>
                <div className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-success">
                  <Icon name="down" size={11} />
                  3.6 kg from start
                </div>
              </div>
              <Sparkline values={PREVIEW_WEIGHT} width={80} height={38} />
            </div>
          </div>
        </div>
      </div>

      {/* Weekly activity + recommendation */}
      <div className="mt-3 grid gap-3 sm:grid-cols-5">
        <div className="rounded-xl border border-line bg-surface-2 p-4 sm:col-span-2">
          <div className="eyebrow mb-2.5">Weekly activity</div>
          <div className="flex items-end justify-between gap-1.5">
            {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
              <div key={i} className="flex flex-1 flex-col items-center gap-1.5">
                <div
                  className={cn(
                    "w-full rounded-[4px]",
                    PREVIEW_WEEK[i] ? "bg-primary-dim" : "bg-surface-3",
                  )}
                  style={{ height: PREVIEW_WEEK[i] ? 26 : 10 }}
                />
                <span className="text-[10px] text-faint">{d}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-line bg-surface-2 p-4 sm:col-span-3">
          <div className="eyebrow mb-2">Recommended for you</div>
          <div className="flex gap-2.5">
            <span className="mt-0.5 shrink-0 text-primary">
              <Icon name="sparkle" size={15} />
            </span>
            <p className="text-[12.5px] leading-relaxed text-muted">
              <span className="font-medium text-text">Today is a good day for upper body.</span> You trained
              legs 3 days ago and haven&apos;t pressed since Monday.
            </p>
          </div>
          <div className="mt-3">
            <div className="mb-1.5 flex items-center justify-between text-[11px]">
              <span className="text-muted">Protein</span>
              <span className="numeric text-faint">104 / 150 g</span>
            </div>
            <ProgressBar value={104} max={150} size="sm" tone="warn" />
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Content                                                             */
/* ------------------------------------------------------------------ */

const STEPS: { icon: IconName; title: string; body: string }[] = [
  {
    icon: "user",
    title: "Tell us about you",
    body: "Seven short steps covering your body, goals, experience, schedule, equipment, lifestyle and nutrition. Two minutes, not twenty.",
  },
  {
    icon: "sparkle",
    title: "We build your plan",
    body: "Your split, your exercises, your sets, reps and starting weights — chosen from what you actually have access to and can recover from.",
  },
  {
    icon: "play",
    title: "Train with guidance",
    body: "One exercise at a time, automatic rest timers, form cues, and a one-tap swap if a movement isn't working for you.",
  },
  {
    icon: "trending",
    title: "The plan adapts",
    body: "Log how the sets felt and the next session changes. Easy sets add weight. Hard ones back off. Missed days get rescheduled.",
  },
];

const FEATURES: { icon: IconName; title: string; body: string }[] = [
  {
    icon: "dumbbell",
    title: "Workouts built for you",
    body: "A split chosen for your available days and experience, filled with exercises you can actually perform with your equipment.",
  },
  {
    icon: "refresh",
    title: "Adaptive progression",
    body: "Every logged set feeds the next prescription. Three easy sessions in a row and the weight goes up automatically.",
  },
  {
    icon: "nutrition",
    title: "Calories and macros",
    body: "Targets from your body and goal, with a food log, meal recommendations that respect your diet and allergies, and hydration tracking.",
  },
  {
    icon: "chart",
    title: "Progress you can see",
    body: "Weight trends, body measurements, estimated one-rep maxes per lift, training volume, streaks and personal records.",
  },
  {
    icon: "chat",
    title: "A coach that knows your data",
    body: "Ask why you've stalled, what to eat after training, or how to fit a session into 30 minutes — answered from your own history.",
  },
  {
    icon: "heart",
    title: "Recovery awareness",
    body: "Sleep, training density and rest days combine into a readiness reading that tells you when to push and when to back off.",
  },
];

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function LandingPage() {
  const router = useRouter();
  const { state, hydrated, loadDemo } = useStore();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const hasProfile = hydrated && state.profile;

  const tryDemo = () => {
    loadDemo();
    router.push("/dashboard");
  };

  return (
    <div className="relative z-10">
      {/* --------------------------------------------------------- nav */}
      <header
        className={cn(
          "sticky top-0 z-40 border-b transition-colors duration-300",
          scrolled ? "border-line bg-bg/85 backdrop-blur-xl" : "border-transparent",
        )}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Logo />
          <nav className="hidden items-center gap-7 text-sm text-muted md:flex">
            <a href="#how" className="transition-colors hover:text-text">
              How it works
            </a>
            <a href="#features" className="transition-colors hover:text-text">
              Features
            </a>
            <Link href="/exercises" className="transition-colors hover:text-text">
              Exercise library
            </Link>
          </nav>
          <div className="flex items-center gap-2">
            {hasProfile ? (
              <Button variant="primary" size="sm" onClick={() => router.push("/dashboard")}>
                Open dashboard
              </Button>
            ) : (
              <>
                <Button variant="ghost" size="sm" className="hidden sm:inline-flex" onClick={tryDemo}>
                  View demo
                </Button>
                <Button variant="primary" size="sm" onClick={() => router.push("/onboarding")}>
                  Build my plan
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* ------------------------------------------------------- hero */}
      <section className="relative overflow-hidden px-4 pb-16 pt-12 sm:px-6 sm:pb-24 sm:pt-20">
        <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
          <div>
            <Chip tone="primary" className="mb-6 enter">
              <Icon name="sparkle" size={12} />
              Personalised from your first answer
            </Chip>

            <h1
              className="display text-[2.6rem] leading-[0.95] enter sm:text-6xl lg:text-[4.2rem]"
              style={staggerAt(1)}
            >
              Your Personal
              <br />
              Trainer.{" "}
              <span className="relative inline-block text-primary">
                Built
                <span className="absolute inset-x-0 -bottom-1 h-[3px] rounded-full bg-primary/30" />
              </span>
              <br />
              Around You.
            </h1>

            <p className="mt-6 max-w-lg text-[17px] leading-relaxed text-muted enter" style={staggerAt(2)}>
              Get personalised workouts, fitness recommendations, progress tracking, and guidance based on your
              body, goals, and lifestyle.
            </p>

            <div className="mt-8 flex flex-col gap-3 enter sm:flex-row" style={staggerAt(3)}>
              <Button variant="primary" size="lg" icon="zap" onClick={() => router.push("/onboarding")}>
                Build My Plan
              </Button>
              <Button variant="outline" size="lg" icon="library" onClick={() => router.push("/exercises")}>
                Explore Workouts
              </Button>
            </div>

            <button
              onClick={tryDemo}
              className="mt-5 inline-flex items-center gap-1.5 text-sm text-faint transition-colors enter hover:text-text"
              style={staggerAt(4)}
            >
              <Icon name="eye" size={14} />
              Or look around a demo account with 10 weeks of history
            </button>

            <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3 text-xs text-faint enter" style={staggerAt(5)}>
              {[
                { icon: "lock" as IconName, label: "Your data stays in your browser" },
                { icon: "check" as IconName, label: "No account required" },
                { icon: "dumbbell" as IconName, label: "70+ exercises" },
              ].map((t) => (
                <span key={t.label} className="inline-flex items-center gap-1.5">
                  <Icon name={t.icon} size={13} />
                  {t.label}
                </span>
              ))}
            </div>
          </div>

          <div className="relative enter" style={staggerAt(3)}>
            <div className="pointer-events-none absolute -inset-8 -z-10 rounded-[40px] bg-primary/[0.07] blur-3xl" />
            <DashboardPreview />
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ how it works */}
      <section id="how" className="border-t border-line px-4 py-16 sm:px-6 sm:py-24">
        <div className="mx-auto max-w-6xl">
          <div className="max-w-2xl">
            <div className="eyebrow mb-3">How it works</div>
            <h2 className="display text-3xl sm:text-4xl">
              Answer once. Get a system that guides you every day.
            </h2>
          </div>

          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <Reveal key={s.title} delayIndex={i} className="panel panel-hi lift relative p-5">
                <div className="numeric absolute right-4 top-4 text-[42px] font-bold leading-none text-line-strong/40">
                  {i + 1}
                </div>
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary-soft text-primary">
                  <Icon name={s.icon} size={19} />
                </span>
                <h3 className="mt-4 font-semibold">{s.title}</h3>
                <p className="mt-2 text-[13.5px] leading-relaxed text-muted">{s.body}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* -------------------------------------------------- the "why" */}
      <section className="border-t border-line px-4 py-16 sm:px-6 sm:py-24">
        <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-2">
          <div>
            <div className="eyebrow mb-3">What makes it different</div>
            <h2 className="display text-3xl sm:text-4xl">
              It always tells you <span className="text-primary">why</span>.
            </h2>
            <p className="mt-5 max-w-md leading-relaxed text-muted">
              Most apps hand you a workout and expect you to trust it. Every recommendation here comes with the
              reason behind it, drawn from what you actually did — so you learn the logic instead of just
              following instructions.
            </p>
          </div>

          <div className="space-y-3">
            <div className="panel p-4 opacity-50">
              <div className="eyebrow mb-2 text-danger/70">Most apps</div>
              <div className="text-sm">Do this workout.</div>
              <div className="mt-3 text-sm">Eat more protein.</div>
            </div>

            <div className="panel panel-hi border-primary/25 p-4">
              <div className="eyebrow mb-2 text-primary">Pulse</div>
              <div className="flex gap-2.5">
                <span className="mt-0.5 shrink-0 text-primary">
                  <Icon name="sparkle" size={14} />
                </span>
                <p className="text-sm leading-relaxed">
                  Recommended because you trained chest 3 days ago and haven&apos;t trained legs this week.
                </p>
              </div>
              <div className="mt-3 flex gap-2.5">
                <span className="mt-0.5 shrink-0 text-primary">
                  <Icon name="sparkle" size={14} />
                </span>
                <p className="text-sm leading-relaxed">
                  Your current protein intake is 46g below target for your muscle-building goal.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ----------------------------------------------------- features */}
      <section id="features" className="border-t border-line px-4 py-16 sm:px-6 sm:py-24">
        <div className="mx-auto max-w-6xl">
          <div className="max-w-2xl">
            <div className="eyebrow mb-3">Everything included</div>
            <h2 className="display text-3xl sm:text-4xl">A complete training system, not a workout list.</h2>
          </div>

          <div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f, i) => (
              <Reveal
                key={f.title}
                delayIndex={i}
                className="panel panel-hi group lift p-5 hover:border-line-strong"
              >
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-surface-3 text-muted transition-colors group-hover:bg-primary-soft group-hover:text-primary">
                  <Icon name={f.icon} size={19} />
                </span>
                <h3 className="mt-4 font-semibold">{f.title}</h3>
                <p className="mt-2 text-[13.5px] leading-relaxed text-muted">{f.body}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------- library */}
      <section className="border-t border-line px-4 py-16 sm:px-6 sm:py-24">
        <div className="mx-auto max-w-6xl">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-xl">
              <div className="eyebrow mb-3">Exercise library</div>
              <h2 className="display text-3xl sm:text-4xl">Every movement, properly explained.</h2>
              <p className="mt-4 leading-relaxed text-muted">
                Instructions, form cues, the mistakes people actually make, and alternatives for when equipment
                is busy or a movement doesn&apos;t suit you.
              </p>
            </div>
            <Button variant="outline" iconRight="right" onClick={() => router.push("/exercises")}>
              Browse the library
            </Button>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {(
              [
                { pattern: "squat", id: "back-squat", name: "Barbell Back Squat", muscle: "Quads · Glutes" },
                { pattern: "horizontal_push", id: "bench-press", name: "Bench Press", muscle: "Chest · Triceps" },
                { pattern: "vertical_pull", id: "pull-up", name: "Pull-Up", muscle: "Lats · Biceps" },
                { pattern: "hinge", id: "romanian-deadlift", name: "Romanian Deadlift", muscle: "Hamstrings" },
              ] as const
).map((e, i) => (
              <Reveal key={e.name} delayIndex={i} className="panel panel-hi lift zoom-host overflow-hidden p-3">
                <ExerciseFigure exerciseId={e.id} pattern={e.pattern} className="h-36" compact />
                <div className="px-1 pb-1 pt-3">
                  <div className="text-sm font-semibold">{e.name}</div>
                  <div className="mt-0.5 text-xs text-faint">{e.muscle}</div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* -------------------------------------------------------- CTA */}
      <section className="border-t border-line px-4 py-16 sm:px-6 sm:py-24">
        <div className="mx-auto max-w-3xl text-center">
          <h2 className="display text-3xl sm:text-5xl">
            Stop guessing.
            <br />
            Start <span className="text-primary">progressing</span>.
          </h2>
          <p className="mx-auto mt-5 max-w-lg leading-relaxed text-muted">
            Two minutes of questions and you have a plan that knows your equipment, your schedule, and what you
            can recover from — and keeps adjusting as you go.
          </p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Button variant="primary" size="lg" icon="zap" onClick={() => router.push("/onboarding")}>
              Build My Plan
            </Button>
            <Button variant="outline" size="lg" icon="eye" onClick={tryDemo}>
              View the demo account
            </Button>
          </div>

          <div className="mx-auto mt-12 max-w-xl rounded-xl border border-line bg-surface-2/60 p-4 text-left">
            <div className="flex gap-2.5">
              <span className="mt-0.5 shrink-0 text-muted">
                <Icon name="info" size={15} />
              </span>
              <p className="text-[12.5px] leading-relaxed text-muted">
                Pulse gives general fitness and nutrition guidance. Its calculations are estimates from standard
                formulas, not medical assessments. If you have a health condition, an injury, are pregnant, or
                take medication, speak to a qualified healthcare professional before starting or changing a
                training programme.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ----------------------------------------------------- footer */}
      <footer className="border-t border-line px-4 py-10 sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 sm:flex-row">
          <Logo />
          <p className="text-xs text-faint">
            Built as a demonstration. All data stays in your browser and never leaves this device.
          </p>
        </div>
      </footer>
    </div>
  );
}
