"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ACTIVITY_LABEL, GOAL_LABEL, cmToFtIn, inToCm } from "@/lib/calc";
import { DIET_LABEL } from "@/lib/foods";
import { EQUIPMENT_LABEL, MUSCLE_LABEL } from "@/lib/exercises";
import { DOW_SHORT } from "@/lib/planner";
import { currentStreak, trainingTotals } from "@/lib/stats";
import { useStore, useUnits } from "@/components/store";
import { Icon } from "@/components/icons";
import {
  Button,
  Callout,
  Chip,
  Field,
  Input,
  NumberInput,
  Panel,
  SectionHead,
  Select,
  Stat,
  TextArea,
  WhyNote,
  cn,
} from "@/components/ui";
import type {
  ActivityLevel,
  DietKey,
  EquipmentKey,
  Experience,
  Gender,
  GoalKey,
  Muscle,
  TrainingLocation,
} from "@/lib/types";

export default function ProfilePage() {
  const router = useRouter();
  const { state, updateProfile, rebuildPlan } = useStore();
  const units = useUnits();
  const profile = state.profile!;

  const [draft, setDraft] = useState(profile);
  const [dirty, setDirty] = useState(false);

  const totals = trainingTotals(state.sessions);
  const streak = currentStreak(state.sessions);

  const set = <K extends keyof typeof draft>(key: K, value: (typeof draft)[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setDirty(true);
  };

  const toggle = <T,>(list: T[], value: T): T[] =>
    list.includes(value) ? list.filter((x) => x !== value) : [...list, value];

  /* Fields whose change forces a plan rebuild — worth flagging before saving. */
  const structuralChanged =
    draft.daysPerWeek !== profile.daysPerWeek ||
    draft.sessionMinutes !== profile.sessionMinutes ||
    draft.primaryGoal !== profile.primaryGoal ||
    draft.experience !== profile.experience ||
    draft.location !== profile.location ||
    JSON.stringify(draft.equipment) !== JSON.stringify(profile.equipment) ||
    JSON.stringify(draft.preferredDays) !== JSON.stringify(profile.preferredDays) ||
    JSON.stringify(draft.focusMuscles) !== JSON.stringify(profile.focusMuscles);

  const save = () => {
    updateProfile(draft);
    setDirty(false);
  };

  return (
    <div className="space-y-5 pb-24">
      <SectionHead eyebrow="Account" title="Profile" sub="Change anything here and your plan updates to match." />

      {/* ------------------------------------------------------ header */}
      <Panel>
        <div className="flex flex-wrap items-center gap-5">
          <span className="grid h-20 w-20 shrink-0 place-items-center rounded-2xl bg-primary-dim text-3xl font-bold text-primary-ink">
            {profile.name.charAt(0).toUpperCase()}
          </span>

          <div className="min-w-0 flex-1">
            <h2 className="display text-2xl">{profile.name}</h2>
            <div className="mt-1.5 flex flex-wrap gap-2">
              <Chip tone="primary">{GOAL_LABEL[profile.primaryGoal]}</Chip>
              <Chip>{profile.experience}</Chip>
              <Chip>{profile.daysPerWeek} days/week</Chip>
              {streak > 0 && (
                <Chip tone="success">
                  <Icon name="flame" size={11} />
                  {streak} day streak
                </Chip>
              )}
            </div>
            <p className="mt-2 text-xs text-faint">
              Training since {new Date(profile.createdAt).toLocaleDateString(undefined, { month: "long", year: "numeric" })}
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Workouts" value={totals.workouts} icon="dumbbell" />
          <Stat label="Hours trained" value={(totals.minutes / 60).toFixed(1)} icon="clock" />
          <Stat label="Records" value={Object.keys(state.records).length} icon="trophy" />
          <Stat label="Achievements" value={state.achievements.length} icon="medal" />
        </div>
      </Panel>

      {/* -------------------------------------------------------- body */}
      <Panel>
        <h3 className="display mb-4 text-lg">Your body</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name">
            <Input value={draft.name} onChange={(e) => set("name", e.target.value)} />
          </Field>

          <Field label="Age">
            <NumberInput value={draft.age} onChange={(v) => set("age", v)} min={14} max={100} suffix="yrs" />
          </Field>

          <Field label="Height">
            {units.imperial ? (
              <div className="flex gap-2">
                <NumberInput
                  value={cmToFtIn(draft.heightCm).ft}
                  onChange={(v) => set("heightCm", inToCm(v * 12 + cmToFtIn(draft.heightCm).inches))}
                  min={3}
                  max={7}
                  suffix="ft"
                />
                <NumberInput
                  value={cmToFtIn(draft.heightCm).inches}
                  onChange={(v) => set("heightCm", inToCm(cmToFtIn(draft.heightCm).ft * 12 + v))}
                  min={0}
                  max={11}
                  suffix="in"
                />
              </div>
            ) : (
              <NumberInput
                value={Math.round(draft.heightCm)}
                onChange={(v) => set("heightCm", v)}
                min={120}
                max={230}
                suffix="cm"
              />
            )}
          </Field>

          <Field label="Gender" hint="Used only in the calorie equation.">
            <Select
              value={draft.gender}
              onChange={(v) => set("gender", v as Gender)}
              options={[
                { value: "male", label: "Male" },
                { value: "female", label: "Female" },
                { value: "other", label: "Prefer not to say" },
              ]}
            />
          </Field>

          <Field label={`Current weight (${units.weightUnit})`} hint="Logging a weigh-in on the Progress page also updates this.">
            <NumberInput
              value={Math.round(units.toDisplayWeight(draft.weightKg) * 10) / 10}
              onChange={(v) => set("weightKg", units.fromDisplayWeight(v))}
              step={units.imperial ? 1 : 0.5}
              min={0}
              suffix={units.weightUnit}
            />
          </Field>

          <Field label={`Target weight (${units.weightUnit})`}>
            <NumberInput
              value={Math.round(units.toDisplayWeight(draft.targetWeightKg) * 10) / 10}
              onChange={(v) => set("targetWeightKg", units.fromDisplayWeight(v))}
              step={units.imperial ? 1 : 0.5}
              min={0}
              suffix={units.weightUnit}
            />
          </Field>
        </div>
      </Panel>

      {/* ------------------------------------------------------ goals */}
      <Panel>
        <h3 className="display mb-4 text-lg">Goal and experience</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Primary goal">
            <Select
              value={draft.primaryGoal}
              onChange={(v) => set("primaryGoal", v as GoalKey)}
              options={(Object.keys(GOAL_LABEL) as GoalKey[]).map((k) => ({ value: k, label: GOAL_LABEL[k] }))}
            />
          </Field>

          <Field label="Secondary goal">
            <Select
              value={draft.secondaryGoal ?? ""}
              onChange={(v) => set("secondaryGoal", (v || null) as GoalKey | null)}
              options={[
                { value: "", label: "None" },
                ...(Object.keys(GOAL_LABEL) as GoalKey[])
                  .filter((k) => k !== draft.primaryGoal)
                  .map((k) => ({ value: k, label: GOAL_LABEL[k] })),
              ]}
            />
          </Field>

          <Field label="Experience level">
            <Select
              value={draft.experience}
              onChange={(v) => set("experience", v as Experience)}
              options={[
                { value: "beginner", label: "Beginner" },
                { value: "intermediate", label: "Intermediate" },
                { value: "advanced", label: "Advanced" },
              ]}
            />
          </Field>

          <Field label="Months training">
            <NumberInput
              value={draft.trainingMonths}
              onChange={(v) => set("trainingMonths", v)}
              min={0}
              max={480}
              suffix="months"
            />
          </Field>
        </div>

        <Field
          label="Muscle groups to prioritise"
          className="mt-4"
          hint="Extra volume goes here where the split allows."
        >
          <div className="flex flex-wrap gap-2">
            {(["chest", "back", "shoulders", "biceps", "triceps", "quads", "glutes", "abs"] as Muscle[]).map((m) => (
              <Chip
                key={m}
                active={draft.focusMuscles.includes(m)}
                onClick={() => set("focusMuscles", toggle(draft.focusMuscles, m))}
              >
                {MUSCLE_LABEL[m]}
              </Chip>
            ))}
          </div>
        </Field>
      </Panel>

      {/* --------------------------------------------------- training */}
      <Panel>
        <h3 className="display mb-4 text-lg">Training</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Days per week">
            <NumberInput
              value={draft.daysPerWeek}
              onChange={(v) => set("daysPerWeek", Math.max(1, Math.min(6, v)))}
              min={1}
              max={6}
              suffix="days"
            />
          </Field>

          <Field label="Session length">
            <Select
              value={String(draft.sessionMinutes)}
              onChange={(v) => set("sessionMinutes", parseInt(v, 10))}
              options={[30, 45, 60, 75, 90].map((m) => ({ value: String(m), label: `${m} minutes` }))}
            />
          </Field>

          <Field label="Where you train">
            <Select
              value={draft.location}
              onChange={(v) => set("location", v as TrainingLocation)}
              options={[
                { value: "gym", label: "Gym" },
                { value: "home", label: "Home" },
                { value: "both", label: "Both" },
              ]}
            />
          </Field>

          <Field label="Activity outside the gym">
            <Select
              value={draft.activityLevel}
              onChange={(v) => set("activityLevel", v as ActivityLevel)}
              options={(Object.keys(ACTIVITY_LABEL) as ActivityLevel[]).map((k) => ({
                value: k,
                label: ACTIVITY_LABEL[k].split(" — ")[0],
              }))}
            />
          </Field>
        </div>

        <Field label="Preferred training days" className="mt-4">
          <div className="grid grid-cols-7 gap-1.5">
            {DOW_SHORT.map((label, dow) => {
              const active = draft.preferredDays.includes(dow);
              return (
                <button
                  key={dow}
                  type="button"
                  onClick={() => set("preferredDays", toggle(draft.preferredDays, dow).sort((a, b) => a - b))}
                  className={cn(
                    "rounded-xl border py-2.5 text-xs font-semibold transition-all",
                    active
                      ? "border-primary bg-primary-dim text-primary-ink"
                      : "border-line bg-surface-2 text-muted hover:border-line-strong",
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </Field>

        <Field label="Available equipment" className="mt-4">
          <div className="flex flex-wrap gap-2">
            {(Object.keys(EQUIPMENT_LABEL) as EquipmentKey[]).map((e) => (
              <Chip
                key={e}
                active={draft.equipment.includes(e)}
                onClick={() => {
                  if (e === "full_gym" || e === "bodyweight") {
                    set("equipment", draft.equipment.includes(e) ? [] : [e]);
                  } else {
                    const without = draft.equipment.filter((x) => x !== "full_gym" && x !== "bodyweight");
                    set("equipment", toggle(without, e));
                  }
                }}
              >
                {EQUIPMENT_LABEL[e]}
              </Chip>
            ))}
          </div>
        </Field>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Average daily steps">
            <NumberInput value={draft.dailySteps} onChange={(v) => set("dailySteps", v)} step={500} min={0} suffix="steps" />
          </Field>
          <Field label="Average sleep">
            <NumberInput value={draft.sleepHours} onChange={(v) => set("sleepHours", v)} step={0.5} min={3} max={12} suffix="hrs" />
          </Field>
        </div>
      </Panel>

      {/* -------------------------------------------------- nutrition */}
      <Panel>
        <h3 className="display mb-4 text-lg">Nutrition preferences</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Diet">
            <Select
              value={draft.diet}
              onChange={(v) => set("diet", v as DietKey)}
              options={(Object.keys(DIET_LABEL) as DietKey[]).map((k) => ({ value: k, label: DIET_LABEL[k] }))}
            />
          </Field>

          <Field label="Meals per day">
            <NumberInput value={draft.mealsPerDay} onChange={(v) => set("mealsPerDay", v)} min={1} max={8} suffix="meals" />
          </Field>

          <Field label="Allergies" hint="Comma separated. Filtered out of every recommendation.">
            <Input
              value={draft.allergies.join(", ")}
              onChange={(e) => set("allergies", e.target.value.split(",").map((s) => s.trim()).filter(Boolean))}
              placeholder="peanuts, shellfish"
            />
          </Field>

          <Field label="Foods to avoid" hint="Comma separated.">
            <Input
              value={draft.avoidFoods.join(", ")}
              onChange={(e) => set("avoidFoods", e.target.value.split(",").map((s) => s.trim()).filter(Boolean))}
              placeholder="mushrooms, olives"
            />
          </Field>
        </div>

        <Field label="Lifestyle notes" className="mt-4">
          <TextArea value={draft.notes} onChange={(e) => set("notes", e.target.value)} />
        </Field>
      </Panel>

      {/* ------------------------------------------------ recalculate */}
      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold">Recalculate My Plan</h3>
            <p className="mt-1 max-w-lg text-sm text-muted">
              Rebuilds your split, exercise selection and starting weights from your current profile and logged
              history. Your training history, records and goals are kept.
            </p>
          </div>
          <Button variant="outline" icon="refresh" onClick={rebuildPlan}>
            Recalculate
          </Button>
        </div>
      </Panel>

      {structuralChanged && dirty && (
        <Callout tone="info" title="This will rebuild your plan">
          You changed something that affects how your training is structured, so saving will regenerate your
          weekly split and exercise selection.
        </Callout>
      )}

      {/* ------------------------------------------------- save bar */}
      {dirty && (
        <div className="fixed inset-x-0 bottom-16 z-40 border-t border-line bg-bg/95 px-4 py-3 backdrop-blur-xl lg:bottom-0 lg:left-[248px]">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
            <span className="text-sm text-muted">You have unsaved changes.</span>
            <div className="flex gap-2">
              <Button
                variant="ghost"
                onClick={() => {
                  setDraft(profile);
                  setDirty(false);
                }}
              >
                Discard
              </Button>
              <Button variant="primary" onClick={save}>
                Save changes
              </Button>
            </div>
          </div>
        </div>
      )}

      <WhyNote>
        Changing your goal, available days, session length or equipment regenerates the plan. Changing your name
        or notes does not — there is no reason to rebuild your training for that.
      </WhyNote>

      <Button variant="ghost" iconRight="right" onClick={() => router.push("/settings")}>
        Open settings
      </Button>
    </div>
  );
}
