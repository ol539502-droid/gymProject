"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { getExercise, MUSCLE_LABEL } from "@/lib/exercises";
import { DOW_LABEL, DOW_SHORT } from "@/lib/planner";
import { addDays, startOfWeek, toISO, todayISO } from "@/lib/stats";
import { useStore } from "@/components/store";
import { Icon } from "@/components/icons";
import { Button, Chip, Modal, Panel, SectionHead, WhyNote, cn } from "@/components/ui";

export default function PlanPage() {
  const router = useRouter();
  const { state, assignDay, moveDay, rebuildPlan } = useStore();
  const [editing, setEditing] = useState<number | null>(null);
  const [mode, setMode] = useState<"actions" | "move" | "swap">("actions");

  const plan = state.plan;
  const today = todayISO();
  const weekStart = startOfWeek(new Date(), state.settings.weekStartsOn);

  // Ordered from the user's chosen week start rather than always Sunday.
  const ordered = useMemo(() => {
    if (!plan) return [];
    return Array.from({ length: 7 }, (_, i) => {
      const date = addDays(weekStart, i);
      const dow = date.getDay();
      return { date, dow, day: plan.days.find((d) => d.dow === dow)! };
    });
  }, [plan, weekStart]);

  const library = useMemo(
    () =>
      Object.values(state.workouts).filter(
        (w) => !w.id.includes("-short") && w.kind !== "rest",
      ),
    [state.workouts],
  );

  if (!plan) {
    return (
      <Panel>
        <p className="text-sm text-muted">No plan yet.</p>
        <Button variant="primary" className="mt-3" onClick={() => router.push("/onboarding")}>
          Build my plan
        </Button>
      </Panel>
    );
  }

  const editingDay = editing !== null ? plan.days.find((d) => d.dow === editing) : null;
  const editingWorkout = editingDay?.workoutId ? state.workouts[editingDay.workoutId] : null;

  const closeModal = () => {
    setEditing(null);
    setMode("actions");
  };

  return (
    <div className="space-y-5">
      <SectionHead
        eyebrow="Your week"
        title="Weekly Plan"
        sub={plan.splitName}
        action={
          <Button variant="outline" size="sm" icon="refresh" onClick={rebuildPlan}>
            Rebuild
          </Button>
        }
      />

      <WhyNote>{plan.splitRationale}</WhyNote>

      {/* -------------------------------------------------- day cards */}
      <div className="stagger grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {ordered.map(({ date, dow, day }) => {
          const iso = toISO(date);
          const isToday = iso === today;
          const isPast = date.getTime() < weekStart.getTime() || iso < today;
          const done = state.sessions.some((s) => s.date === iso);
          const workout = day.workoutId ? state.workouts[day.workoutId] : null;

          return (
            <Panel
              key={dow}
              className={cn(
                "flex flex-col transition-colors",
                isToday && "border-primary/40",
                done && "border-success/30",
              )}
            >
              <div className="mb-3 flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className={cn("text-sm font-bold", isToday ? "text-primary" : "text-text")}>
                      {DOW_LABEL[dow]}
                    </span>
                    {isToday && <Chip tone="primary">Today</Chip>}
                    {done && (
                      <span className="text-success">
                        <Icon name="check" size={15} />
                      </span>
                    )}
                  </div>
                  <div className="numeric mt-0.5 text-[11px] text-faint">
                    {date.toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                  </div>
                </div>

                <button
                  onClick={() => {
                    setEditing(dow);
                    setMode("actions");
                  }}
                  aria-label={`Edit ${DOW_LABEL[dow]}`}
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-faint transition-colors hover:bg-surface-3 hover:text-text"
                >
                  <Icon name="edit" size={14} />
                </button>
              </div>

              {workout ? (
                <>
                  <div
                    className={cn(
                      "rounded-xl border p-3",
                      day.kind === "recovery"
                        ? "border-info/25 bg-info/8"
                        : isPast && !done
                          ? "border-line bg-surface-2"
                          : "border-primary/25 bg-primary-soft",
                    )}
                  >
                    <div className="font-semibold">{workout.name}</div>
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11.5px] text-muted">
                      <span>{workout.durationMin} min</span>
                      <span>{workout.exercises.length} exercises</span>
                    </div>
                    <div className="mt-1.5 text-[11px] text-faint">
                      {workout.focus.map((m) => MUSCLE_LABEL[m]).join(" · ")}
                    </div>
                  </div>

                  <ul className="mt-3 flex-1 space-y-1">
                    {workout.exercises.slice(0, 4).map((we) => (
                      <li key={we.uid} className="flex items-baseline justify-between gap-2 text-[12.5px]">
                        <span className="min-w-0 truncate text-muted">{getExercise(we.exerciseId)?.name}</span>
                        <span className="numeric shrink-0 text-[11px] text-faint">
                          {we.sets}×{we.reps}
                        </span>
                      </li>
                    ))}
                    {workout.exercises.length > 4 && (
                      <li className="text-[11px] text-faint">+{workout.exercises.length - 4} more</li>
                    )}
                  </ul>

                  <div className="mt-3 flex gap-2">
                    <Button variant="secondary" size="sm" className="flex-1" onClick={() => router.push(`/workout/${workout.id}`)}>
                      Open
                    </Button>
                    {!done && (
                      <Button
                        variant="primary"
                        size="sm"
                        icon="play"
                        className="flex-1"
                        onClick={() => router.push(`/workout/${workout.id}/session`)}
                      >
                        Start
                      </Button>
                    )}
                  </div>
                </>
              ) : (
                <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line py-8">
                  <span className="text-faint">
                    <Icon name="bed" size={20} />
                  </span>
                  <span className="text-sm text-faint">Rest day</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    icon="plus"
                    onClick={() => {
                      setEditing(dow);
                      setMode("swap");
                    }}
                  >
                    Add workout
                  </Button>
                </div>
              )}
            </Panel>
          );
        })}
      </div>

      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold">Need a different schedule?</h3>
            <p className="mt-1 text-sm text-muted">
              Changing your available days or session length rebuilds the plan around them.
            </p>
          </div>
          <Button variant="outline" iconRight="right" onClick={() => router.push("/profile")}>
            Change training days
          </Button>
        </div>
      </Panel>

      {/* ------------------------------------------------------ modal */}
      <Modal
        open={editing !== null}
        onClose={closeModal}
        title={editing !== null ? DOW_LABEL[editing] : ""}
        sub={
          mode === "move"
            ? "Pick the day to move this session to. If that day already has a session, the two swap."
            : mode === "swap"
              ? "Pick which session runs on this day."
              : editingWorkout?.name
        }
      >
        {mode === "actions" && (
          <div className="space-y-2">
            {editingWorkout && (
              <>
                <ActionRow
                  icon="play"
                  label="Start this workout"
                  onClick={() => {
                    closeModal();
                    router.push(`/workout/${editingWorkout.id}/session`);
                  }}
                />
                <ActionRow
                  icon="library"
                  label="Open workout details"
                  onClick={() => {
                    closeModal();
                    router.push(`/workout/${editingWorkout.id}`);
                  }}
                />
                <ActionRow icon="swap" label="Move to another day" onClick={() => setMode("move")} />
                <ActionRow icon="refresh" label="Replace with a different session" onClick={() => setMode("swap")} />
                <ActionRow
                  icon="trash"
                  label="Make this a rest day"
                  tone="danger"
                  onClick={() => {
                    if (editing !== null) assignDay(editing, null);
                    closeModal();
                  }}
                />
              </>
            )}
            {!editingWorkout && (
              <ActionRow icon="plus" label="Add a workout to this day" onClick={() => setMode("swap")} />
            )}
          </div>
        )}

        {mode === "move" && (
          <div className="grid grid-cols-2 gap-2">
            {DOW_LABEL.map((label, dow) => {
              const target = plan.days.find((d) => d.dow === dow);
              const disabled = dow === editing;
              return (
                <button
                  key={dow}
                  disabled={disabled}
                  onClick={() => {
                    if (editing !== null) moveDay(editing, dow);
                    closeModal();
                  }}
                  className={cn(
                    "rounded-xl border p-3 text-left transition-colors",
                    disabled
                      ? "cursor-not-allowed border-line bg-surface-2 opacity-40"
                      : "border-line bg-surface-2 hover:border-primary hover:bg-primary-soft",
                  )}
                >
                  <div className="text-sm font-semibold">{DOW_SHORT[dow]}</div>
                  <div className="mt-0.5 truncate text-xs text-muted">{target?.label ?? "Rest"}</div>
                </button>
              );
            })}
          </div>
        )}

        {mode === "swap" && (
          <div className="space-y-2">
            {library.map((w) => (
              <button
                key={w.id}
                onClick={() => {
                  if (editing !== null) assignDay(editing, w.id);
                  closeModal();
                }}
                className="flex w-full items-center gap-3 rounded-xl border border-line bg-surface-2 p-3 text-left transition-colors hover:border-primary hover:bg-primary-soft"
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-surface-3 text-muted">
                  <Icon name={w.kind === "cardio" ? "heart" : w.kind === "recovery" ? "bed" : "dumbbell"} size={17} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{w.name}</span>
                  <span className="block truncate text-xs text-muted">
                    {w.durationMin} min · {w.exercises.length} exercises ·{" "}
                    {w.focus.map((m) => MUSCLE_LABEL[m]).join(", ")}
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

function ActionRow({
  icon,
  label,
  onClick,
  tone,
}: {
  icon: Parameters<typeof Icon>[0]["name"];
  label: string;
  onClick: () => void;
  tone?: "danger";
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-3 rounded-xl border border-line bg-surface-2 p-3 text-left text-sm transition-colors hover:border-line-strong hover:bg-surface-3",
        tone === "danger" && "text-danger hover:border-danger/40",
      )}
    >
      <Icon name={icon} size={16} />
      <span className="flex-1">{label}</span>
      <Icon name="right" size={14} className="text-faint" />
    </button>
  );
}
