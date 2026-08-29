"use client";

import { useRouter } from "next/navigation";
import { use, useMemo, useState } from "react";
import { caloriesBurned } from "@/lib/calc";
import { EQUIPMENT_LABEL, MUSCLE_LABEL, findAlternatives, getExercise } from "@/lib/exercises";
import { formatClock } from "@/lib/stats";
import { useStore, useUnits } from "@/components/store";
import { ExerciseFigure } from "@/components/ExerciseFigure";
import { Icon } from "@/components/icons";
import { Button, Callout, Chip, Modal, Panel, WhyNote, cn } from "@/components/ui";

export default function WorkoutDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { state, progressedWorkout, swapExercise, makeExpress } = useStore();
  const units = useUnits();

  const [expanded, setExpanded] = useState<string | null>(null);
  const [replacing, setReplacing] = useState<string | null>(null);

  const profile = state.profile!;
  const workout = progressedWorkout(id);

  const calories = useMemo(() => {
    if (!workout) return 0;
    const avgMet =
      workout.exercises.reduce((t, we) => t + (getExercise(we.exerciseId)?.met ?? 5), 0) /
      Math.max(1, workout.exercises.length);
    return caloriesBurned(avgMet, profile.weightKg, workout.durationMin);
  }, [workout, profile.weightKg]);

  if (!workout) {
    return (
      <Panel>
        <p className="text-sm text-muted">That workout no longer exists.</p>
        <Button variant="primary" className="mt-3" onClick={() => router.push("/plan")}>
          Back to plan
        </Button>
      </Panel>
    );
  }

  const replacingEntry = workout.exercises.find((e) => e.uid === replacing);
  const replacingExercise = replacingEntry ? getExercise(replacingEntry.exerciseId) : null;
  const alternatives = replacingExercise ? findAlternatives(replacingExercise, profile.equipment, 6) : [];

  const startExpress = (minutes: number) => {
    const short = makeExpress(workout.id, minutes);
    if (short) router.push(`/workout/${short.id}/session`);
  };

  return (
    <div className="space-y-5">
      <button
        onClick={() => router.back()}
        className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-text"
      >
        <Icon name="left" size={15} />
        Back
      </button>

      {/* ------------------------------------------------------ header */}
      <Panel className="relative overflow-hidden" padded={false}>
        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: "radial-gradient(50rem 18rem at 10% 0%, var(--primary-soft), transparent 62%)" }}
        />
        <div className="relative p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="eyebrow mb-1.5">{workout.kind === "cardio" ? "Conditioning" : "Strength session"}</div>
              <h1 className="display text-3xl">{workout.name}</h1>
              <div className="mt-3 flex flex-wrap gap-2">
                {workout.focus.map((m) => (
                  <Chip key={m} tone="primary">
                    {MUSCLE_LABEL[m]}
                  </Chip>
                ))}
                <Chip>{workout.difficulty}</Chip>
              </div>
            </div>

            <Button
              variant="primary"
              size="lg"
              icon="play"
              onClick={() => router.push(`/workout/${workout.id}/session`)}
            >
              Start Workout
            </Button>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: "Duration", value: `${workout.durationMin}`, unit: "min", icon: "clock" as const },
              { label: "Exercises", value: `${workout.exercises.length}`, unit: "", icon: "dumbbell" as const },
              {
                label: "Total sets",
                value: `${workout.exercises.reduce((t, e) => t + e.sets, 0)}`,
                unit: "",
                icon: "library" as const,
              },
              { label: "Est. burn", value: `${calories}`, unit: "kcal", icon: "flame" as const },
            ].map((s) => (
              <div key={s.label} className="rounded-xl border border-line bg-surface-2/70 p-3">
                <div className="flex items-center gap-1.5 text-faint">
                  <Icon name={s.icon} size={13} />
                  <span className="eyebrow">{s.label}</span>
                </div>
                <div className="mt-1 flex items-baseline gap-1">
                  <span className="numeric text-xl font-bold">{s.value}</span>
                  {s.unit && <span className="text-[11px] text-faint">{s.unit}</span>}
                </div>
              </div>
            ))}
          </div>

          <WhyNote className="mt-4">{workout.why}</WhyNote>
        </div>
      </Panel>

      {/* ------------------------------------------------ express mode */}
      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold">Short on time?</h3>
            <p className="mt-1 text-sm text-muted">
              Express mode keeps the compound lifts — the ones that produce most of the result — and drops the
              accessory work.
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => startExpress(20)}>
              20 min
            </Button>
            <Button variant="outline" size="sm" onClick={() => startExpress(30)}>
              30 min
            </Button>
            <Button variant="outline" size="sm" onClick={() => startExpress(45)}>
              45 min
            </Button>
          </div>
        </div>
      </Panel>

      {/* --------------------------------------------------- exercises */}
      <div className="space-y-3">
        {workout.exercises.map((we, i) => {
          const ex = getExercise(we.exerciseId);
          if (!ex) return null;
          const open = expanded === we.uid;

          return (
            <Panel key={we.uid} padded={false} className={cn("group", open && "border-line-strong")}>
              <div className="flex flex-col gap-4 p-4 sm:flex-row sm:p-5">
                <ExerciseFigure exerciseId={ex.id} pattern={ex.pattern} className="h-32 w-full shrink-0 sm:h-28 sm:w-40" compact />

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="numeric grid h-6 w-6 shrink-0 place-items-center rounded-md bg-surface-3 text-[11px] font-bold text-faint">
                          {i + 1}
                        </span>
                        <h3 className="text-lg font-semibold">{ex.name}</h3>
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {ex.primary.map((m) => (
                          <Chip key={m}>{MUSCLE_LABEL[m]}</Chip>
                        ))}
                        <Chip tone="info">{ex.type}</Chip>
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="numeric text-xl font-bold">
                        {we.sets} × {we.reps}
                      </div>
                      {we.weightKg != null && (
                        <div className="numeric text-sm text-primary">{units.formatWeight(we.weightKg, 1)}</div>
                      )}
                      <div className="numeric mt-0.5 text-[11px] text-faint">
                        Rest {formatClock(we.restSec)}
                      </div>
                    </div>
                  </div>

                  {we.note && <WhyNote className="mt-3">{we.note}</WhyNote>}

                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button size="sm" variant="ghost" icon={open ? "up" : "down"} onClick={() => setExpanded(open ? null : we.uid)}>
                      {open ? "Hide guidance" : "How to do it"}
                    </Button>
                    {/* Reveals on hover on desktop; always visible on touch,
                        where there is no hover state to discover it with. */}
                    <Button
                      size="sm"
                      variant="ghost"
                      icon="swap"
                      className="hover-reveal"
                      onClick={() => setReplacing(we.uid)}
                    >
                      Replace exercise
                    </Button>
                    <Button size="sm" variant="ghost" icon="right" onClick={() => router.push(`/exercises/${ex.id}`)}>
                      Full details
                    </Button>
                  </div>

                  {open && (
                    <div className="mt-4 grid animate-fade-up gap-4 border-t border-line pt-4 lg:grid-cols-3">
                      <div>
                        <div className="eyebrow mb-2">Instructions</div>
                        <ol className="space-y-1.5">
                          {ex.instructions.map((s, k) => (
                            <li key={k} className="flex gap-2 text-[13px] leading-relaxed text-muted">
                              <span className="numeric shrink-0 text-primary">{k + 1}.</span>
                              {s}
                            </li>
                          ))}
                        </ol>
                      </div>

                      <div>
                        <div className="eyebrow mb-2 text-success">Form tips</div>
                        <ul className="space-y-1.5">
                          {ex.formTips.map((s, k) => (
                            <li key={k} className="flex gap-2 text-[13px] leading-relaxed text-muted">
                              <span className="mt-0.5 shrink-0 text-success">
                                <Icon name="check" size={12} />
                              </span>
                              {s}
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div>
                        <div className="eyebrow mb-2 text-warn">Common mistakes</div>
                        <ul className="space-y-1.5">
                          {ex.mistakes.map((s, k) => (
                            <li key={k} className="flex gap-2 text-[13px] leading-relaxed text-muted">
                              <span className="mt-0.5 shrink-0 text-warn">
                                <Icon name="alert" size={12} />
                              </span>
                              {s}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </Panel>
          );
        })}
      </div>

      <Callout tone="info" icon="info">
        Recommended weights are estimates based on your bodyweight, experience and logged history. Treat your
        first set as a feeler and adjust — good form at a lighter weight beats poor form at a heavier one.
      </Callout>

      <Button
        variant="primary"
        size="lg"
        className="w-full"
        icon="play"
        onClick={() => router.push(`/workout/${workout.id}/session`)}
      >
        Start Workout
      </Button>

      {/* ------------------------------------------------ replace modal */}
      <Modal
        open={replacing !== null}
        onClose={() => setReplacing(null)}
        title={`Replace ${replacingExercise?.name ?? "exercise"}`}
        sub="These train the same movement pattern and primary muscles with the equipment on your profile."
      >
        {alternatives.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted">
            No suitable alternatives for your current equipment. Adding equipment in your profile widens the
            options.
          </p>
        ) : (
          <div className="space-y-2">
            {alternatives.map((alt) => (
              <button
                key={alt.id}
                onClick={() => {
                  if (replacing) swapExercise(workout.id, replacing, alt.id);
                  setReplacing(null);
                }}
                className="flex w-full items-center gap-3 rounded-xl border border-line bg-surface-2 p-3 text-left transition-colors hover:border-primary hover:bg-primary-soft"
              >
                <ExerciseFigure exerciseId={alt.id} pattern={alt.pattern} className="h-14 w-16 shrink-0" compact animated={false} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{alt.name}</span>
                  <span className="mt-0.5 block truncate text-xs text-muted">
                    {alt.primary.map((m) => MUSCLE_LABEL[m]).join(", ")} · {alt.difficulty}
                  </span>
                  <span className="mt-0.5 block truncate text-[11px] text-faint">
                    {alt.equipment
                      .filter((e) => e !== "full_gym")
                      .map((e) => EQUIPMENT_LABEL[e])
                      .join(", ")}
                  </span>
                </span>
                <Icon name="right" size={15} className="shrink-0 text-faint" />
              </button>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
