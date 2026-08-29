"use client";

import { useMemo, useState } from "react";
import { EXERCISES, getExercise } from "@/lib/exercises";
import { daysBetween, formatDay, todayISO } from "@/lib/stats";
import { useStore } from "@/components/store";
import { Icon } from "@/components/icons";
import {
  Button,
  Chip,
  EmptyState,
  Field,
  Input,
  Modal,
  NumberInput,
  Panel,
  ProgressBar,
  SectionHead,
  Select,
  WhyNote,
  cn,
} from "@/components/ui";
import type { GoalMetric, UserGoal } from "@/lib/types";

const METRICS: { value: GoalMetric; label: string; unit: string; hint: string }[] = [
  { value: "body_weight", label: "Body weight", unit: "kg", hint: "Updates automatically when you log a weigh-in." },
  { value: "lift_1rm", label: "Lift a weight", unit: "kg", hint: "Tracked from your estimated one-rep max on that lift." },
  { value: "reps", label: "Reps in a set", unit: "reps", hint: "For bodyweight movements like pull-ups." },
  { value: "weekly_sessions", label: "Train per week", unit: "sessions", hint: "Counts completed sessions this week." },
  { value: "distance_km", label: "Run a distance", unit: "km", hint: "Update this one manually as you progress." },
  { value: "streak_days", label: "Training streak", unit: "days", hint: "Consecutive days trained." },
];

export default function GoalsPage() {
  const { state, addGoal, updateGoal, removeGoal } = useStore();
  const profile = state.profile!;

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<UserGoal | null>(null);

  const [metric, setMetric] = useState<GoalMetric>("lift_1rm");
  const [title, setTitle] = useState("");
  const [exerciseId, setExerciseId] = useState("bench-press");
  const [target, setTarget] = useState(100);
  const [deadline, setDeadline] = useState("");

  const active = state.goals.filter((g) => !g.completedAt);
  const done = state.goals.filter((g) => g.completedAt);

  const metricDef = METRICS.find((m) => m.value === metric)!;

  /** Live current value for goals the app can compute itself. */
  const currentFor = useMemo(
    () => (g: UserGoal) => {
      if (g.metric === "body_weight") return state.weights.at(-1)?.kg ?? profile.weightKg;
      if (g.metric === "lift_1rm" && g.exerciseId) return Math.round(state.records[g.exerciseId]?.e1rm ?? 0);
      if (g.metric === "reps" && g.exerciseId) return state.records[g.exerciseId]?.value ?? 0;
      if (g.metric === "weekly_sessions") {
        const weekAgo = Date.now() - 7 * 86400000;
        return state.sessions.filter((s) => s.endedAt >= weekAgo).length;
      }
      return g.currentValue;
    },
    [state, profile.weightKg],
  );

  const progressOf = (g: UserGoal) => {
    const current = currentFor(g);
    const span = g.targetValue - g.startValue;
    if (Math.abs(span) < 0.001) return current >= g.targetValue ? 100 : 0;
    return Math.max(0, Math.min(100, ((current - g.startValue) / span) * 100));
  };

  const resetForm = () => {
    setMetric("lift_1rm");
    setTitle("");
    setExerciseId("bench-press");
    setTarget(100);
    setDeadline("");
    setEditing(null);
  };

  const save = () => {
    const def = METRICS.find((m) => m.value === metric)!;
    const start =
      metric === "body_weight"
        ? (state.weights.at(-1)?.kg ?? profile.weightKg)
        : metric === "lift_1rm" && exerciseId
          ? Math.round(state.records[exerciseId]?.e1rm ?? 0)
          : metric === "reps" && exerciseId
            ? (state.records[exerciseId]?.value ?? 0)
            : 0;

    const auto =
      metric === "lift_1rm"
        ? `${getExercise(exerciseId)?.name} ${target} ${def.unit}`
        : metric === "body_weight"
          ? `Reach ${target} ${def.unit}`
          : metric === "reps"
            ? `${target} ${getExercise(exerciseId)?.name ?? "reps"} in a set`
            : `${def.label} ${target} ${def.unit}`;

    if (editing) {
      updateGoal(editing.id, {
        title: title.trim() || auto,
        targetValue: target,
        deadline: deadline || null,
        exerciseId: metric === "lift_1rm" || metric === "reps" ? exerciseId : undefined,
      });
    } else {
      addGoal({
        id: `g-${Date.now()}`,
        title: title.trim() || auto,
        metric,
        exerciseId: metric === "lift_1rm" || metric === "reps" ? exerciseId : undefined,
        startValue: start,
        currentValue: start,
        targetValue: target,
        unit: def.unit,
        deadline: deadline || null,
        createdAt: Date.now(),
        completedAt: null,
        history: [{ date: todayISO(), value: start }],
      });
    }
    setOpen(false);
    resetForm();
  };

  return (
    <div className="space-y-5">
      <SectionHead
        eyebrow="Targets"
        title="Goals"
        sub="A goal with a number and a date is the only kind that actually gets tracked."
        action={
          <Button
            variant="primary"
            icon="plus"
            onClick={() => {
              resetForm();
              setOpen(true);
            }}
          >
            New goal
          </Button>
        }
      />

      {active.length === 0 && done.length === 0 ? (
        <EmptyState
          icon="target"
          title="No goals set"
          body="Something specific and measurable — bench 100 kg, reach 78 kg, do 10 pull-ups, train 4 times a week."
          action={
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                resetForm();
                setOpen(true);
              }}
            >
              Create your first goal
            </Button>
          }
        />
      ) : (
        <div className="stagger grid gap-3 lg:grid-cols-2">
          {active.map((g) => {
            const current = currentFor(g);
            const pct = progressOf(g);
            const daysLeft = g.deadline ? daysBetween(todayISO(), g.deadline) : null;
            const reached = pct >= 100;

            return (
              <Panel key={g.id} className={cn(reached && "border-primary/40")}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-semibold leading-snug">{g.title}</h3>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <Chip>{METRICS.find((m) => m.value === g.metric)?.label}</Chip>
                      {daysLeft !== null && (
                        <Chip tone={daysLeft < 0 ? "danger" : daysLeft < 14 ? "warn" : "default"}>
                          {daysLeft < 0
                            ? `${Math.abs(daysLeft)} days overdue`
                            : daysLeft === 0
                              ? "Due today"
                              : `${daysLeft} days left`}
                        </Chip>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 gap-1">
                    <button
                      onClick={() => {
                        setEditing(g);
                        setMetric(g.metric);
                        setTitle(g.title);
                        setExerciseId(g.exerciseId ?? "bench-press");
                        setTarget(g.targetValue);
                        setDeadline(g.deadline ?? "");
                        setOpen(true);
                      }}
                      aria-label="Edit goal"
                      className="grid h-7 w-7 place-items-center rounded-lg text-faint transition-colors hover:bg-surface-3 hover:text-text"
                    >
                      <Icon name="edit" size={13} />
                    </button>
                    <button
                      onClick={() => removeGoal(g.id)}
                      aria-label="Delete goal"
                      className="grid h-7 w-7 place-items-center rounded-lg text-faint transition-colors hover:bg-surface-3 hover:text-danger"
                    >
                      <Icon name="trash" size={13} />
                    </button>
                  </div>
                </div>

                <div className="mt-4 flex items-baseline justify-between">
                  <span className="numeric text-2xl font-bold">
                    {typeof current === "number" ? Math.round(current * 10) / 10 : current}
                    <span className="ml-1 text-sm font-normal text-faint">{g.unit}</span>
                  </span>
                  <span className="numeric text-sm text-muted">
                    of {g.targetValue} {g.unit}
                  </span>
                </div>

                <ProgressBar value={pct} className="mt-2" tone={reached ? "success" : "primary"} />

                <div className="mt-2 flex items-center justify-between text-xs">
                  <span className="text-faint">
                    Started at {g.startValue} {g.unit}
                  </span>
                  <span className={cn("numeric font-semibold", reached ? "text-success" : "text-muted")}>
                    {Math.round(pct)}%
                  </span>
                </div>

                {reached && !g.completedAt && (
                  <Button
                    variant="primary"
                    size="sm"
                    className="mt-3 w-full"
                    icon="trophy"
                    onClick={() => updateGoal(g.id, { completedAt: Date.now() })}
                  >
                    Mark as achieved
                  </Button>
                )}

                {g.metric === "distance_km" && !reached && (
                  <div className="mt-3 flex items-center gap-2">
                    <span className="text-xs text-muted">Update:</span>
                    <NumberInput
                      className="flex-1"
                      value={g.currentValue}
                      onChange={(v) =>
                        updateGoal(g.id, {
                          currentValue: v,
                          history: [...g.history, { date: todayISO(), value: v }],
                        })
                      }
                      step={0.5}
                      min={0}
                      suffix={g.unit}
                    />
                  </div>
                )}
              </Panel>
            );
          })}
        </div>
      )}

      {done.length > 0 && (
        <div>
          <h2 className="display mb-3 text-xl">Achieved</h2>
          <div className="space-y-2">
            {done.map((g) => (
              <Panel key={g.id} className="flex items-center gap-3 p-4">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary">
                  <Icon name="trophy" size={17} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold">{g.title}</div>
                  <div className="text-xs text-faint">
                    Completed {formatDay(new Date(g.completedAt!).toISOString().slice(0, 10))}
                  </div>
                </div>
                <button
                  onClick={() => removeGoal(g.id)}
                  aria-label="Delete"
                  className="shrink-0 text-faint transition-colors hover:text-danger"
                >
                  <Icon name="trash" size={14} />
                </button>
              </Panel>
            ))}
          </div>
        </div>
      )}

      <WhyNote>
        Body weight, lift and consistency goals update themselves as you log training and weigh-ins — you do not
        have to maintain them by hand.
      </WhyNote>

      {/* -------------------------------------------------- goal modal */}
      <Modal
        open={open}
        onClose={() => {
          setOpen(false);
          resetForm();
        }}
        title={editing ? "Edit goal" : "New goal"}
        footer={
          <Button variant="primary" className="w-full" onClick={save}>
            {editing ? "Save changes" : "Create goal"}
          </Button>
        }
      >
        <div className="space-y-4">
          <Field label="What kind of goal?" hint={metricDef.hint}>
            <Select
              value={metric}
              onChange={(v) => setMetric(v as GoalMetric)}
              options={METRICS.map((m) => ({ value: m.value, label: m.label }))}
            />
          </Field>

          {(metric === "lift_1rm" || metric === "reps") && (
            <Field label="Which exercise?">
              <Select
                value={exerciseId}
                onChange={setExerciseId}
                options={EXERCISES.filter((e) => (metric === "reps" ? !e.loaded : e.loaded)).map((e) => ({
                  value: e.id,
                  label: e.name,
                }))}
              />
            </Field>
          )}

          <Field label={`Target (${metricDef.unit})`}>
            <NumberInput
              value={target}
              onChange={setTarget}
              step={metric === "weekly_sessions" || metric === "reps" ? 1 : 2.5}
              min={0}
              suffix={metricDef.unit}
            />
          </Field>

          <Field label="Deadline (optional)" hint="A date makes a goal considerably more likely to happen.">
            <Input type="date" value={deadline} min={todayISO()} onChange={(e) => setDeadline(e.target.value)} />
          </Field>

          <Field label="Title (optional)" hint="Leave blank and we will name it for you.">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Bench press 100 kg" />
          </Field>
        </div>
      </Modal>
    </div>
  );
}
