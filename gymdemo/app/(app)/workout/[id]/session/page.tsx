"use client";

import { useRouter } from "next/navigation";
import { use, useEffect, useRef, useState } from "react";
import { caloriesBurned } from "@/lib/calc";
import { MUSCLE_LABEL, findAlternatives, getExercise } from "@/lib/exercises";
import { formatClock, formatDuration, todayISO } from "@/lib/stats";
import { useStore, useUnits } from "@/components/store";
import { ExerciseFigure } from "@/components/ExerciseFigure";
import { Icon } from "@/components/icons";
import { Button, CountUp, Modal, NumberInput, Panel, ProgressBar, Ring, cn } from "@/components/ui";
import { Burst, LoadingDots, SuccessCheck, staggerAt, useReducedMotion } from "@/components/motion";
import type { LoggedExercise, LoggedSet, SetFeel } from "@/lib/types";

/**
 * Interactive workout mode.
 *
 * One exercise at a time, one set at a time, with an automatic rest timer
 * between sets. Every completed set records how it felt — that rating is what
 * drives the next session's weights in `lib/adaptive.ts`, so it is a required
 * part of the flow rather than an optional extra.
 */

/**
 * Short tone when the rest timer ends. Generated, so no audio asset is needed.
 * Only ever called when the user has sounds enabled in Settings.
 */
function chime() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const gain = ctx.createGain();
    gain.connect(ctx.destination);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.16, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.7);

    [880, 1320].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = freq;
      osc.connect(gain);
      osc.start(ctx.currentTime + i * 0.12);
      osc.stop(ctx.currentTime + 0.7);
    });
    setTimeout(() => void ctx.close(), 1200);
  } catch {
    /* audio is a nicety, never a failure */
  }
  try {
    navigator.vibrate?.([120, 60, 120]);
  } catch {
    /* not supported */
  }
}

export default function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { state, progressedWorkout, completeSession, swapExercise } = useStore();
  const units = useUnits();

  const profile = state.profile!;
  const workout = progressedWorkout(id);

  /* ------------------------------------------------------- session state */
  const [startedAt] = useState(() => Date.now());
  const [idx, setIdx] = useState(0);
  const [logged, setLogged] = useState<Record<string, LoggedSet[]>>({});
  const [skipped, setSkipped] = useState<string[]>([]);
  /** Per-set edits, keyed by exercise + set index — see `editKey` below. */
  const [edits, setEdits] = useState<Record<string, { reps: number; weight: number }>>({});

  const [restEndsAt, setRestEndsAt] = useState<number | null>(null);
  const [restLeft, setRestLeft] = useState(0);
  const [paused, setPaused] = useState(false);
  const [pausedLeft, setPausedLeft] = useState(0);

  const [finished, setFinished] = useState(false);
  /** Captured in the event handler, not the effect — Date.now() is impure. */
  const [endedAt, setEndedAt] = useState<number | null>(null);
  const finish = () => {
    setEndedAt(Date.now());
    setFinished(true);
  };
  const [replacing, setReplacing] = useState(false);
  const [confirmQuit, setConfirmQuit] = useState(false);
  const savedRef = useRef(false);

  /**
   * The finished session, captured once when saving. The completion screen
   * renders from this rather than recomputing — reading Date.now() during
   * render would make the component impure and the numbers would drift.
   */
  const [result, setResult] = useState<{
    prs: string[];
    durationSec: number;
    calories: number;
    volumeKg: number;
    score: number;
    completedExercises: number;
    setsDone: number;
    setsPlanned: number;
  } | null>(null);

  /* Elapsed clock in the header — needs its own tick to actually move. */
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setElapsed(Math.round((Date.now() - startedAt) / 1000)), 1000);
    return () => clearInterval(t);
  }, [startedAt]);

  /**
   * Entry transition (spec §8). Rather than the workout interface replacing
   * the page instantly, a short card names the session and the first exercise.
   * Capped at 900ms, skippable by tapping, and skipped entirely under reduced
   * motion — it is a handoff, not a loading screen.
   */
  const reduced = useReducedMotion();
  const [intro, setIntro] = useState(true);
  useEffect(() => {
    // Zero delay rather than a synchronous setState, which would cause a
    // cascading render.
    const t = setTimeout(() => setIntro(false), reduced ? 0 : 900);
    return () => clearTimeout(t);
  }, [reduced]);

  /**
   * Transient confirmation after a set is logged (spec §9). Overlays without
   * blocking, so it never delays the rest timer starting.
   */
  const [flash, setFlash] = useState(false);
  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(false), 700);
    return () => clearTimeout(t);
  }, [flash]);

  /** Set when the rest timer reaches zero, for the "rest complete" pulse. */
  const [restDone, setRestDone] = useState(false);

  const current = workout?.exercises[idx];
  const currentEx = current ? getExercise(current.exerciseId) : null;
  const currentSets = current ? (logged[current.uid] ?? []) : [];
  const setNumber = currentSets.length + 1;

  /**
   * Editable reps/weight derived from the prescription, overridden by any edit
   * the user has made to this specific set. Deriving rather than syncing in an
   * effect avoids a cascading render every time the exercise changes.
   */
  const editKey = current ? `${current.uid}:${currentSets.length}` : "";
  const edit = edits[editKey];
  const reps = edit?.reps ?? current?.reps ?? 0;
  const weight = edit?.weight ?? current?.weightKg ?? 0;
  const setReps = (v: number) => setEdits((prev) => ({ ...prev, [editKey]: { reps: v, weight } }));
  const setWeight = (v: number) => setEdits((prev) => ({ ...prev, [editKey]: { reps, weight: v } }));

  /* ------------------------------------------------------------- timer */
  useEffect(() => {
    if (restEndsAt === null || paused) return;
    const tick = () => {
      const left = Math.max(0, Math.round((restEndsAt - Date.now()) / 1000));
      setRestLeft(left);
      if (left <= 0) {
        setRestEndsAt(null);
        setRestDone(true);
        // Sound is opt-in, per the animation spec.
        if (state.settings.sounds) chime();
      }
    };
    tick();
    const t = setInterval(tick, 250);
    return () => clearInterval(t);
  }, [restEndsAt, paused, state.settings.sounds]);

  const totalPlanned = workout?.exercises.reduce((t, e) => t + e.sets, 0) ?? 0;
  const totalDone = Object.values(logged).reduce((t, s) => t + s.length, 0);

  /* ------------------------------------------------------------ actions */
  const completeSet = (feel: SetFeel = "good") => {
    if (!current) return;
    const entry: LoggedSet = {
      reps,
      weightKg: current.weightKg != null ? weight : null,
      feel,
      completedAt: Date.now(),
    };
    const next = [...(logged[current.uid] ?? []), entry];
    setLogged((prev) => ({ ...prev, [current.uid]: next }));
    setFlash(true);
    setRestDone(false);

    if (next.length >= current.sets) {
      // Last set of this exercise — no rest timer, move straight on.
      if (idx < (workout?.exercises.length ?? 0) - 1) setIdx((i) => i + 1);
      else finish();
    } else if (current.restSec > 0) {
      setRestEndsAt(Date.now() + current.restSec * 1000);
      setPaused(false);
    }
  };

  /** Adjust the rating of the set just completed, from inside the rest screen. */
  const rateLastSet = (feel: SetFeel) => {
    if (!current) return;
    setLogged((prev) => {
      const list = prev[current.uid];
      if (!list?.length) return prev;
      const copy = [...list];
      copy[copy.length - 1] = { ...copy[copy.length - 1], feel };
      return { ...prev, [current.uid]: copy };
    });
  };

  const skipExercise = () => {
    if (!current) return;
    setSkipped((prev) => [...prev, current.uid]);
    setRestEndsAt(null);
    if (idx < (workout?.exercises.length ?? 0) - 1) setIdx((i) => i + 1);
    else finish();
  };

  /* ------------------------------------------------------------- saving */
  useEffect(() => {
    if (!finished || endedAt === null || savedRef.current || !workout) return;
    savedRef.current = true;

    const durationSec = Math.round((endedAt - startedAt) / 1000);

    const exercises: LoggedExercise[] = workout.exercises.map((we) => ({
      uid: we.uid,
      exerciseId: we.exerciseId,
      sets: logged[we.uid] ?? [],
      skipped: skipped.includes(we.uid) || !(logged[we.uid]?.length ?? 0),
    }));

    const volumeKg = exercises.reduce(
      (t, e) => t + e.sets.reduce((st, s) => st + (s.weightKg ?? 0) * s.reps, 0),
      0,
    );
    const avgMet =
      workout.exercises.reduce((t, we) => t + (getExercise(we.exerciseId)?.met ?? 5), 0) /
      Math.max(1, workout.exercises.length);

    const completion = totalPlanned ? totalDone / totalPlanned : 0;
    const allSets = exercises.flatMap((e) => e.sets);
    const effort = allSets.length
      ? allSets.reduce((t, s) => t + (s.feel === "hard" ? 1 : s.feel === "good" ? 0.8 : 0.55), 0) / allSets.length
      : 0;
    const score = Math.round(Math.min(100, completion * 72 + effort * 28));

    const calories = caloriesBurned(avgMet, profile.weightKg, durationSec / 60);

    const { prs } = completeSession({
      id: `s-${endedAt}`,
      workoutId: workout.id,
      workoutName: workout.name,
      focus: workout.focus,
      date: todayISO(),
      startedAt,
      endedAt,
      durationSec,
      exercises,
      calories,
      score,
      volumeKg: Math.round(volumeKg),
    });

    setResult({
      prs,
      durationSec,
      calories,
      volumeKg: Math.round(volumeKg),
      score,
      completedExercises: exercises.filter((e) => e.sets.length > 0).length,
      setsDone: totalDone,
      setsPlanned: totalPlanned,
    });
  }, [finished, endedAt, workout, logged, skipped, startedAt, totalDone, totalPlanned, completeSession, profile.weightKg]);

  /* ------------------------------------------------------------ guards */
  if (!workout) {
    return (
      <div className="fixed inset-0 z-[80] grid place-items-center bg-bg p-6">
        <Panel>
          <p className="text-sm text-muted">That workout no longer exists.</p>
          <Button variant="primary" className="mt-3" onClick={() => router.push("/plan")}>
            Back to plan
          </Button>
        </Panel>
      </div>
    );
  }

  /* -------------------------------------------------- completion screen */
  if (finished) {
    // Everything below comes from the snapshot captured at save time.
    const durationSec = result?.durationSec ?? 0;
    const completedExercises = result?.completedExercises ?? 0;
    const volumeKg = result?.volumeKg ?? 0;
    const kcal = result?.calories ?? 0;
    const score = result?.score ?? 0;

    return (
      <div className="fixed inset-0 z-[80] overflow-y-auto bg-bg">
        <div className="mx-auto max-w-lg px-5 py-10">
          <div className="text-center">
            <div className="relative mx-auto mb-6 grid h-24 w-24 place-items-center enter-pop">
              <div
                className="absolute inset-0 animate-glow rounded-full bg-primary/25 blur-2xl"
                data-decorative="true"
              />
              <Ring value={score} size={96} stroke={7}>
                <div>
                  <div className="numeric text-2xl font-bold">
                    <CountUp to={score} />
                  </div>
                  <div className="text-[9px] text-faint">SCORE</div>
                </div>
              </Ring>
            </div>

            <h1 className="display text-3xl enter" style={staggerAt(1)}>
              Workout Complete!
            </h1>
            <p className="mt-2 text-sm text-muted enter" style={staggerAt(2)}>
              {workout.name}
            </p>
          </div>

          {/* A record gets the stronger celebration — one ring, no confetti. */}
          {result && result.prs.length > 0 && (
            <div
              className="relative mt-6 overflow-hidden rounded-2xl border border-primary/40 bg-primary-soft p-5 text-center enter-pop"
              style={staggerAt(3)}
            >
              <div className="relative mx-auto mb-2 grid h-12 w-12 place-items-center rounded-full bg-primary-dim text-primary-ink">
                <Burst color="var(--primary)" />
                <Icon name="trophy" size={22} />
              </div>
              <div className="eyebrow text-primary">New personal record</div>
              <div className="display mt-1 text-xl">
                {result.prs.map((pid) => getExercise(pid)?.name).join(", ")}
              </div>
              <p className="mt-2 text-[13px] text-muted">
                You beat your previous best. That is measurable progress, not a good feeling.
              </p>
            </div>
          )}

          <div className="mt-6 grid grid-cols-2 gap-3">
            {[
              { label: "Total time", value: formatDuration(durationSec), icon: "clock" as const, count: null },
              {
                label: "Exercises",
                value: `${completedExercises}/${workout.exercises.length}`,
                icon: "dumbbell" as const,
                count: null,
              },
              {
                label: "Sets completed",
                value: `${result?.setsDone ?? 0}/${result?.setsPlanned ?? 0}`,
                icon: "check" as const,
                count: null,
              },
              { label: "Est. calories", value: null, icon: "flame" as const, count: kcal },
            ].map((s, i) => (
              <Panel key={s.label} className="p-4 enter" style={staggerAt(4 + i)}>
                <div className="flex items-center gap-1.5 text-faint">
                  <Icon name={s.icon} size={13} />
                  <span className="eyebrow">{s.label}</span>
                </div>
                <div className="numeric mt-1 text-xl font-bold">
                  {s.count !== null ? (
                    <>
                      <CountUp to={s.count} duration={1000} /> kcal
                    </>
                  ) : (
                    s.value
                  )}
                </div>
              </Panel>
            ))}
          </div>

          {volumeKg > 0 && (
            <Panel className="mt-3 enter" style={staggerAt(8)}>
              <div className="flex items-baseline justify-between">
                <span className="text-sm text-muted">Total volume lifted</span>
                <span className="numeric text-xl font-bold">
                  <CountUp to={volumeKg} duration={1200} /> kg
                </span>
              </div>
            </Panel>
          )}

          <div className="mt-3 space-y-2">
            {workout.exercises.map((we) => {
              const sets = logged[we.uid] ?? [];
              const ex = getExercise(we.exerciseId);
              return (
                <div
                  key={we.uid}
                  className={cn(
                    "flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5",
                    sets.length ? "border-line bg-surface-2" : "border-line bg-surface-2/40 opacity-60",
                  )}
                >
                  <span className="min-w-0 truncate text-[13px]">{ex?.name}</span>
                  <span className="numeric shrink-0 text-xs text-muted">
                    {sets.length ? `${sets.length} × ${sets.map((s) => s.reps).join(", ")}` : "Skipped"}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="mt-6 flex flex-col gap-2">
            <Button variant="primary" size="lg" onClick={() => router.push("/dashboard")}>
              Back to dashboard
            </Button>
            <Button variant="ghost" onClick={() => router.push("/progress")}>
              See my progress
            </Button>
          </div>
        </div>
      </div>
    );
  }

  /* ------------------------------------------------------- resting view */
  if (restEndsAt !== null || (paused && pausedLeft > 0)) {
    const shown = paused ? pausedLeft : restLeft;
    const total = current?.restSec ?? 90;
    const lastFeel = currentSets[currentSets.length - 1]?.feel;

    return (
      <div className="fixed inset-0 z-[80] flex flex-col bg-bg animate-fade-in">
        <div className="flex items-center justify-between px-5 py-4">
          <span className="eyebrow">Rest</span>
          <button
            onClick={() => {
              setRestEndsAt(null);
              setPaused(false);
              setPausedLeft(0);
            }}
            className="press text-sm text-muted transition-colors hover:text-text"
          >
            Skip rest
          </button>
        </div>

        <div className="flex flex-1 flex-col items-center justify-center px-6">
          {/* Confirms the set that was just logged, then gets out of the way. */}
          <div className="enter mb-6 flex items-center gap-2 text-primary">
            <SuccessCheck size={16} />
            <span className="text-sm font-semibold">
              Set {currentSets.length} of {current?.sets} complete
            </span>
          </div>

          <div className="relative enter-pop" style={staggerAt(1)}>
            <div
              className="absolute inset-0 animate-glow rounded-full bg-primary/20 blur-3xl"
              data-decorative="true"
            />
            {/* The ring is driven by the countdown, so it must not also sweep
                from empty on mount — that would fight the live value. */}
            <Ring value={total - shown} max={total} size={228} stroke={10} sweep={false}>
              <div>
                <div className="numeric text-6xl font-bold">{formatClock(shown)}</div>
                <div className="mt-1 text-xs text-faint">
                  {paused ? "Paused" : `until set ${setNumber} of ${current?.sets}`}
                </div>
              </div>
            </Ring>
          </div>

          <div className="mt-8 flex gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                if (paused) setPausedLeft((v) => v + 15);
                else setRestEndsAt((v) => (v ?? Date.now()) + 15000);
              }}
            >
              +15 sec
            </Button>
            <Button
              variant="secondary"
              icon={paused ? "play" : "pause"}
              onClick={() => {
                if (paused) {
                  setRestEndsAt(Date.now() + pausedLeft * 1000);
                  setPaused(false);
                } else {
                  setPausedLeft(restLeft);
                  setPaused(true);
                  setRestEndsAt(null);
                }
              }}
            >
              {paused ? "Resume" : "Pause"}
            </Button>
            <Button
              variant="secondary"
              icon="skip"
              onClick={() => {
                setRestEndsAt(null);
                setPaused(false);
                setPausedLeft(0);
              }}
            >
              Skip
            </Button>
          </div>

          {/* Feel rating — this is what makes the next session adapt. */}
          <div className="mt-10 w-full max-w-sm text-center">
            <div className="eyebrow mb-3">How did that set feel?</div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { key: "easy", label: "Easy", hint: "Could do more" },
                  { key: "good", label: "Good", hint: "About right" },
                  { key: "hard", label: "Hard", hint: "Near my limit" },
                ] as { key: SetFeel; label: string; hint: string }[]
              ).map((f) => (
                <button
                  key={f.key}
                  onClick={() => rateLastSet(f.key)}
                  className={cn(
                    "rounded-xl border p-3 transition-all",
                    lastFeel === f.key
                      ? "border-primary bg-primary-soft"
                      : "border-line bg-surface-2 hover:border-line-strong",
                  )}
                >
                  <div className={cn("text-sm font-semibold", lastFeel === f.key && "text-primary")}>
                    {f.label}
                  </div>
                  <div className="mt-0.5 text-[10.5px] text-muted">{f.hint}</div>
                </button>
              ))}
            </div>
            <p className="mt-3 text-xs text-faint">
              This is what decides next session&apos;s weight — it is worth being honest.
            </p>
          </div>
        </div>
      </div>
    );
  }

  /* ------------------------------------------------- entry transition */
  if (intro && currentEx) {
    return (
      <button
        type="button"
        onClick={() => setIntro(false)}
        aria-label="Skip intro"
        className="fixed inset-0 z-[80] flex w-full flex-col items-center justify-center gap-6 bg-bg px-8 text-center"
      >
        <div className="enter-fade">
          <div className="eyebrow">Starting</div>
          <h1 className="display mt-2 text-4xl">{workout.name}</h1>
        </div>

        <div className="enter" style={staggerAt(2)}>
          <div className="text-sm text-muted">
            {workout.exercises.length} exercises · about {workout.durationMin} min
          </div>
        </div>

        <div className="enter flex items-center gap-2 text-primary" style={staggerAt(4)}>
          <LoadingDots />
        </div>

        <div className="enter absolute bottom-16" style={staggerAt(6)}>
          <div className="eyebrow">First up</div>
          <div className="mt-1 text-lg font-semibold">{currentEx.name}</div>
        </div>
      </button>
    );
  }

  /* --------------------------------------------------------- main view */
  return (
    <div className="fixed inset-0 z-[80] flex flex-col overflow-y-auto bg-bg">
      {/* Set-complete confirmation — overlays, never blocks. */}
      {flash && (
        <div
          className="pointer-events-none fixed inset-0 z-20 grid place-items-center"
          aria-live="polite"
        >
          <div className="relative grid h-20 w-20 place-items-center rounded-full bg-primary-dim text-primary-ink animate-pop">
            <Burst color="var(--primary)" />
            <SuccessCheck size={38} />
          </div>
          <span className="sr-only">Set complete</span>
        </div>
      )}

      {/* Header */}
      <header className="sticky top-0 z-10 border-b border-line bg-bg/90 backdrop-blur-xl">
        <div className="flex items-center justify-between gap-3 px-5 py-3.5">
          <button
            onClick={() => setConfirmQuit(true)}
            aria-label="End workout"
            className="grid h-9 w-9 place-items-center rounded-xl border border-line text-muted transition-colors hover:text-text"
          >
            <Icon name="x" size={17} />
          </button>

          <div className="min-w-0 flex-1 text-center">
            <div className="numeric text-xs text-faint">
              Exercise {idx + 1} / {workout.exercises.length}
            </div>
            <div className="truncate text-sm font-semibold">{workout.name}</div>
          </div>

          <div className="numeric w-9 shrink-0 text-right text-xs text-faint">{formatClock(elapsed)}</div>
        </div>
        <ProgressBar value={totalDone} max={totalPlanned} size="sm" className="rounded-none" />
      </header>

      {/* Visual notification that rest has finished, for anyone with sound off. */}
      {restDone && (
        <div
          role="status"
          className="enter mx-auto mt-3 flex w-fit items-center gap-2 rounded-full border border-primary/30 bg-primary-soft px-3.5 py-1.5 text-[13px] font-semibold text-primary"
        >
          <SuccessCheck size={14} />
          Rest complete — ready for set {setNumber}
        </div>
      )}

      {currentEx && current && (
        <div className="mx-auto w-full max-w-lg flex-1 px-5 py-6">
          <ExerciseFigure exerciseId={currentEx.id} pattern={currentEx.pattern} className="h-44 w-full" />

          <div className="mt-5 text-center">
            <h1 className="display text-3xl">{currentEx.name}</h1>
            <div className="numeric mt-1.5 text-sm text-muted">
              {current.sets} × {current.reps}
              {current.weightKg != null && ` · ${units.formatWeight(current.weightKg, 1)}`}
            </div>
            <div className="mt-2 flex flex-wrap justify-center gap-1.5">
              {currentEx.primary.map((m) => (
                <span key={m} className="rounded-full bg-surface-3 px-2 py-0.5 text-[11px] text-muted">
                  {MUSCLE_LABEL[m]}
                </span>
              ))}
            </div>
          </div>

          {/* Set tracker */}
          <div className="mt-6 flex justify-center gap-2">
            {Array.from({ length: current.sets }, (_, i) => {
              const done = i < currentSets.length;
              const active = i === currentSets.length;
              return (
                <div
                  key={i}
                  className={cn(
                    "grid h-10 flex-1 place-items-center rounded-xl border text-sm font-semibold transition-all",
                    done
                      ? "border-primary bg-primary-dim text-primary-ink"
                      : active
                        ? "border-primary bg-primary-soft text-primary"
                        : "border-line bg-surface-2 text-faint",
                  )}
                >
                  {done ? <Icon name="check" size={15} strokeWidth={3} /> : i + 1}
                </div>
              );
            })}
          </div>

          <div className="mt-6 text-center">
            <div className="eyebrow">
              Set {setNumber} of {current.sets}
            </div>
          </div>

          {/* Inputs */}
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-center text-[13px] text-muted">Reps</label>
              <NumberInput value={reps} onChange={setReps} min={0} max={100} />
            </div>
            {current.weightKg != null && (
              <div>
                <label className="mb-1.5 block text-center text-[13px] text-muted">
                  Weight ({units.weightUnit})
                </label>
                <NumberInput
                  value={Math.round(units.toDisplayWeight(weight) * 10) / 10}
                  onChange={(v) => setWeight(units.fromDisplayWeight(v))}
                  step={units.imperial ? 5 : 2.5}
                  min={0}
                />
              </div>
            )}
          </div>

          {current.note && (
            <div className="mt-3 flex gap-2.5 rounded-xl border border-line bg-surface-2 px-3 py-2.5">
              <span className="mt-0.5 shrink-0 text-primary">
                <Icon name="sparkle" size={14} />
              </span>
              <p className="text-[12.5px] leading-relaxed text-muted">{current.note}</p>
            </div>
          )}

          <Button variant="primary" size="lg" className="mt-5 w-full" onClick={() => completeSet("good")}>
            Complete Set
          </Button>

          <div className="mt-3 flex gap-2">
            <Button variant="ghost" size="sm" className="flex-1" icon="swap" onClick={() => setReplacing(true)}>
              Replace
            </Button>
            <Button variant="ghost" size="sm" className="flex-1" icon="skip" onClick={skipExercise}>
              Skip exercise
            </Button>
            {idx > 0 && (
              <Button variant="ghost" size="sm" className="flex-1" icon="left" onClick={() => setIdx((i) => i - 1)}>
                Previous
              </Button>
            )}
          </div>

          {/* Form reminder */}
          <div className="mt-6 rounded-xl border border-line bg-surface-2 p-4">
            <div className="eyebrow mb-2">Form cue</div>
            <p className="text-[13px] leading-relaxed text-muted">{currentEx.formTips[0]}</p>
            <div className="mt-2.5 flex gap-2 text-warn">
              <span className="mt-0.5 shrink-0">
                <Icon name="alert" size={13} />
              </span>
              <p className="text-[12.5px] leading-relaxed text-text/80">{currentEx.mistakes[0]}</p>
            </div>
          </div>
        </div>
      )}

      {/* Replace during a session */}
      <Modal
        open={replacing}
        onClose={() => setReplacing(false)}
        title={`Replace ${currentEx?.name ?? ""}`}
        sub="Same movement pattern, same muscles, your equipment."
      >
        <div className="space-y-2">
          {currentEx &&
            findAlternatives(currentEx, profile.equipment, 6).map((alt) => (
              <button
                key={alt.id}
                onClick={() => {
                  if (current) swapExercise(workout.id, current.uid, alt.id);
                  setReplacing(false);
                }}
                className="flex w-full items-center gap-3 rounded-xl border border-line bg-surface-2 p-3 text-left transition-colors hover:border-primary hover:bg-primary-soft"
              >
                <ExerciseFigure exerciseId={alt.id} pattern={alt.pattern} className="h-14 w-16 shrink-0" compact animated={false} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{alt.name}</span>
                  <span className="block truncate text-xs text-muted">
                    {alt.primary.map((m) => MUSCLE_LABEL[m]).join(", ")}
                  </span>
                </span>
              </button>
            ))}
        </div>
      </Modal>

      {/* Quit confirmation */}
      <Modal
        open={confirmQuit}
        onClose={() => setConfirmQuit(false)}
        title="End this workout?"
        sub={
          totalDone > 0
            ? `You have completed ${totalDone} of ${totalPlanned} sets. Finishing now saves what you have done.`
            : "You have not logged any sets yet, so nothing will be saved."
        }
        footer={
          <div className="flex gap-2">
            <Button variant="ghost" className="flex-1" onClick={() => setConfirmQuit(false)}>
              Keep going
            </Button>
            {totalDone > 0 ? (
              <Button
                variant="primary"
                className="flex-1"
                onClick={() => {
                  setConfirmQuit(false);
                  finish();
                }}
              >
                Finish and save
              </Button>
            ) : (
              <Button variant="danger" className="flex-1" onClick={() => router.push("/dashboard")}>
                Discard
              </Button>
            )}
          </div>
        }
      >
        <p className="text-sm text-muted">
          A partial session still counts. It is logged, it feeds your progression, and it keeps your streak
          alive.
        </p>
      </Modal>
    </div>
  );
}
