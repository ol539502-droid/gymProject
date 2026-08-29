"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ACTIVITY_LABEL, GOAL_BLURB, GOAL_LABEL, cmToFtIn, inToCm, kgToLb, lbToKg } from "@/lib/calc";
import { DIET_LABEL } from "@/lib/foods";
import { MUSCLE_LABEL } from "@/lib/exercises";
import { DOW_SHORT } from "@/lib/planner";
import { useStore } from "@/components/store";
import { Icon, Logo, type IconName } from "@/components/icons";
import {
  Button,
  Callout,
  Chip,
  Field,
  Input,
  NumberInput,
  OptionCards,
  Panel,
  ProgressBar,
  Segmented,
  TextArea,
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
  Profile,
  TrainingLocation,
  WorkoutType,
} from "@/lib/types";

/**
 * Onboarding.
 *
 * Seven short steps rather than one long form. Each step validates
 * independently, so the user is never blocked by a field they cannot see.
 */

const STEP_TITLES = [
  "About You",
  "Your Goal",
  "Experience",
  "Training",
  "Equipment",
  "Lifestyle",
  "Nutrition",
];

interface Draft {
  name: string;
  age: number;
  gender: Gender;
  heightCm: number;
  weightKg: number;
  targetWeightKg: number;
  primaryGoal: GoalKey;
  secondaryGoal: GoalKey | null;
  experience: Experience;
  trainingMonths: number;
  daysPerWeek: number;
  sessionMinutes: number;
  location: TrainingLocation;
  preferredDays: number[];
  equipment: EquipmentKey[];
  workoutTypes: WorkoutType[];
  focusMuscles: Muscle[];
  activityLevel: ActivityLevel;
  dailySteps: number;
  sleepHours: number;
  notes: string;
  diet: DietKey;
  avoidFoods: string;
  allergies: string;
  mealsPerDay: number;
}

const INITIAL: Draft = {
  name: "",
  age: 28,
  gender: "male",
  heightCm: 175,
  weightKg: 75,
  targetWeightKg: 75,
  primaryGoal: "build_muscle",
  secondaryGoal: null,
  experience: "beginner",
  trainingMonths: 0,
  daysPerWeek: 4,
  sessionMinutes: 60,
  location: "gym",
  preferredDays: [1, 2, 4, 5],
  equipment: ["full_gym"],
  workoutTypes: ["strength", "hypertrophy"],
  focusMuscles: [],
  activityLevel: "moderate",
  dailySteps: 7000,
  sleepHours: 7,
  notes: "",
  diet: "no_preference",
  avoidFoods: "",
  allergies: "",
  mealsPerDay: 3,
};

const GOAL_ICONS: Record<GoalKey, IconName> = {
  lose_weight: "trending",
  build_muscle: "dumbbell",
  gain_weight: "up",
  get_stronger: "zap",
  endurance: "heart",
  general_fitness: "sparkle",
  maintain: "check",
};

export default function OnboardingPage() {
  const router = useRouter();
  const { createProfile, updateSettings, state } = useStore();
  const [step, setStep] = useState(0);
  /** Direction of travel, so steps slide in from the side you came from. */
  const [dir, setDir] = useState(1);
  /** Incremented on a blocked Continue; remounts the form to replay the shake. */
  const [shake, setShake] = useState(0);
  const [d, setD] = useState<Draft>(INITIAL);
  const [touchedTarget, setTouchedTarget] = useState(false);

  const imperial = state.settings.units === "imperial";
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setD((prev) => ({ ...prev, [key]: value }));

  /* --------------------------------------------------- validation */
  const errors = useMemo(() => {
    const e: Partial<Record<keyof Draft, string>> = {};
    if (step === 0) {
      if (!d.name.trim()) e.name = "We use this to greet you on the dashboard.";
      if (d.age < 14 || d.age > 100) e.age = "Enter an age between 14 and 100.";
      if (d.heightCm < 120 || d.heightCm > 230) e.heightCm = "That height looks out of range.";
      if (d.weightKg < 30 || d.weightKg > 300) e.weightKg = "That weight looks out of range.";
    }
    if (step === 3) {
      if (d.preferredDays.length < d.daysPerWeek) {
        e.preferredDays = `Pick at least ${d.daysPerWeek} day${d.daysPerWeek === 1 ? "" : "s"}, or we will choose for you.`;
      }
    }
    if (step === 4 && d.equipment.length === 0) {
      e.equipment = "Select at least one option — bodyweight only is a valid answer.";
    }
    return e;
  }, [step, d]);

  // Only the fields on the current step can block progress.
  const blocking = useMemo(() => {
    if (step === 0) return !!(errors.name || errors.age || errors.heightCm || errors.weightKg);
    if (step === 4) return !!errors.equipment;
    return false;
  }, [step, errors]);

  const toggle = <T,>(list: T[], value: T): T[] =>
    list.includes(value) ? list.filter((x) => x !== value) : [...list, value];

  const finish = () => {
    const now = Date.now();
    const profile: Profile = {
      name: d.name.trim(),
      age: d.age,
      gender: d.gender,
      heightCm: Math.round(d.heightCm),
      weightKg: d.weightKg,
      targetWeightKg: touchedTarget ? d.targetWeightKg : d.weightKg,
      experience: d.experience,
      trainingMonths: d.trainingMonths,
      primaryGoal: d.primaryGoal,
      secondaryGoal: d.secondaryGoal,
      daysPerWeek: d.daysPerWeek,
      sessionMinutes: d.sessionMinutes,
      preferredDays: [...d.preferredDays].sort((a, b) => a - b),
      location: d.location,
      equipment: d.equipment,
      workoutTypes: d.workoutTypes.length ? d.workoutTypes : ["strength"],
      focusMuscles: d.focusMuscles,
      activityLevel: d.activityLevel,
      dailySteps: d.dailySteps,
      sleepHours: d.sleepHours,
      diet: d.diet,
      avoidFoods: d.avoidFoods.split(",").map((s) => s.trim()).filter(Boolean),
      allergies: d.allergies.split(",").map((s) => s.trim()).filter(Boolean),
      mealsPerDay: d.mealsPerDay,
      notes: d.notes.trim(),
      createdAt: now,
      updatedAt: now,
    };
    createProfile(profile);
    router.push("/analysis");
  };

  /**
   * Continue stays enabled even when the step is incomplete, so pressing it
   * can give feedback. Previously it was simply disabled, which blocked
   * progress silently and left the user hunting for the problem.
   */
  const next = () => {
    if (blocking) {
      setShake((n) => n + 1);
      return;
    }
    setShake(0);
    setDir(1);
    if (step === STEP_TITLES.length - 1) finish();
    else setStep((s) => s + 1);
  };

  const back = () => {
    setShake(0);
    setDir(-1);
    if (step === 0) router.push("/");
    else setStep((s) => s - 1);
  };

  const pct = ((step + 1) / STEP_TITLES.length) * 100;

  return (
    <div className="relative z-10 flex min-h-screen flex-col">
      <header className="border-b border-line px-4 py-4 sm:px-6">
        <div className="mx-auto flex max-w-2xl items-center justify-between">
          <Link href="/">
            <Logo />
          </Link>
          <span className="numeric text-xs text-faint">
            Step {step + 1} of {STEP_TITLES.length}
          </span>
        </div>
      </header>

      {/* Progress */}
      <div className="border-b border-line px-4 py-4 sm:px-6">
        <div className="mx-auto max-w-2xl">
          <div className="mb-2 flex items-baseline justify-between">
            <h1 className="display text-xl">{STEP_TITLES[step]}</h1>
            <span className="numeric text-xs text-faint">{Math.round(pct)}%</span>
          </div>
          <ProgressBar value={pct} size="sm" />
          <div className="mt-2.5 hide-scrollbar flex gap-1.5 overflow-x-auto">
            {STEP_TITLES.map((t, i) => (
              <button
                key={t}
                onClick={() => i < step && setStep(i)}
                disabled={i > step}
                className={cn(
                  "whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] transition-colors",
                  i === step
                    ? "bg-primary-soft font-semibold text-primary"
                    : i < step
                      ? "text-muted hover:text-text"
                      : "text-faint/50",
                )}
              >
                {i < step && <Icon name="check" size={10} className="mr-1 inline" />}
                {t}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Steps */}
      <main className="flex-1 px-4 py-6 sm:px-6">
        <div
          key={`step-${step}`}
          className={cn(
            "mx-auto max-w-2xl",
            dir >= 0 ? "animate-step-in" : "animate-step-back",
          )}
        >
          <div key={`shake-${shake}`} className={cn("space-y-5", shake > 0 && "shake")}>
          {/* ------------------------------------------ 1. About you */}
          {step === 0 && (
            <>
              <Panel>
                <div className="mb-4 flex items-center justify-between gap-3">
                  <p className="text-sm text-muted">
                    We use these to estimate your calorie needs and starting weights.
                  </p>
                  <Segmented
                    value={state.settings.units}
                    onChange={(v) => updateSettings({ units: v })}
                    options={[
                      { value: "metric", label: "kg / cm" },
                      { value: "imperial", label: "lb / ft" },
                    ]}
                  />
                </div>

                <div className="space-y-4">
                  <Field label="What should we call you?" error={errors.name}>
                    <Input
                      value={d.name}
                      onChange={(e) => set("name", e.target.value)}
                      placeholder="Alex"
                      autoFocus
                    />
                  </Field>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Age" error={errors.age}>
                      <NumberInput value={d.age} onChange={(v) => set("age", v)} min={14} max={100} suffix="yrs" />
                    </Field>

                    <Field label="Height" error={errors.heightCm}>
                      {imperial ? (
                        <div className="flex gap-2">
                          <NumberInput
                            value={cmToFtIn(d.heightCm).ft}
                            onChange={(v) => set("heightCm", inToCm(v * 12 + cmToFtIn(d.heightCm).inches))}
                            min={3}
                            max={7}
                            suffix="ft"
                          />
                          <NumberInput
                            value={cmToFtIn(d.heightCm).inches}
                            onChange={(v) => set("heightCm", inToCm(cmToFtIn(d.heightCm).ft * 12 + v))}
                            min={0}
                            max={11}
                            suffix="in"
                          />
                        </div>
                      ) : (
                        <NumberInput
                          value={Math.round(d.heightCm)}
                          onChange={(v) => set("heightCm", v)}
                          min={120}
                          max={230}
                          suffix="cm"
                        />
                      )}
                    </Field>
                  </div>

                  <Field label="Gender" hint="Used only in the calorie equation, which differs by sex.">
                    <OptionCards<Gender>
                      value={d.gender}
                      onChange={(v) => set("gender", v)}
                      columns={3}
                      options={[
                        { value: "male", label: "Male" },
                        { value: "female", label: "Female" },
                        { value: "other", label: "Prefer not to say" },
                      ]}
                    />
                  </Field>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Current weight" error={errors.weightKg}>
                      <NumberInput
                        value={imperial ? Math.round(kgToLb(d.weightKg) * 10) / 10 : d.weightKg}
                        onChange={(v) => {
                          const kg = imperial ? lbToKg(v) : v;
                          set("weightKg", Math.round(kg * 10) / 10);
                          if (!touchedTarget) set("targetWeightKg", Math.round(kg * 10) / 10);
                        }}
                        step={imperial ? 1 : 0.5}
                        min={imperial ? 66 : 30}
                        max={imperial ? 660 : 300}
                        suffix={imperial ? "lb" : "kg"}
                      />
                    </Field>

                    <Field label="Target weight" hint="Not sure yet? Leave it the same as your current weight.">
                      <NumberInput
                        value={
                          imperial ? Math.round(kgToLb(d.targetWeightKg) * 10) / 10 : d.targetWeightKg
                        }
                        onChange={(v) => {
                          setTouchedTarget(true);
                          set("targetWeightKg", Math.round((imperial ? lbToKg(v) : v) * 10) / 10);
                        }}
                        step={imperial ? 1 : 0.5}
                        min={imperial ? 66 : 30}
                        max={imperial ? 660 : 300}
                        suffix={imperial ? "lb" : "kg"}
                      />
                    </Field>
                  </div>
                </div>
              </Panel>

              <Callout tone="info" icon="lock">
                Everything you enter stays in this browser. Nothing is uploaded, and there is no account to
                create.
              </Callout>
            </>
          )}

          {/* --------------------------------------------- 2. Goal */}
          {step === 1 && (
            <>
              <Panel>
                <Field label="What is your main goal?">
                  <OptionCards<GoalKey>
                    value={d.primaryGoal}
                    onChange={(v) => {
                      set("primaryGoal", v);
                      if (d.secondaryGoal === v) set("secondaryGoal", null);
                    }}
                    options={(Object.keys(GOAL_LABEL) as GoalKey[]).map((k) => ({
                      value: k,
                      label: GOAL_LABEL[k],
                      description: GOAL_BLURB[k],
                      icon: GOAL_ICONS[k],
                    }))}
                  />
                </Field>
              </Panel>

              <Panel>
                <Field
                  label="A secondary goal? (optional)"
                  hint="We weight the plan toward your main goal, but this nudges exercise selection."
                >
                  <div className="flex flex-wrap gap-2">
                    {(Object.keys(GOAL_LABEL) as GoalKey[])
                      .filter((k) => k !== d.primaryGoal)
                      .map((k) => (
                        <Chip
                          key={k}
                          active={d.secondaryGoal === k}
                          onClick={() => set("secondaryGoal", d.secondaryGoal === k ? null : k)}
                        >
                          {GOAL_LABEL[k]}
                        </Chip>
                      ))}
                  </div>
                </Field>
              </Panel>

              <Panel>
                <Field
                  label="Any muscle groups you want to prioritise? (optional)"
                  hint="We add a little extra volume to these where the split allows."
                >
                  <div className="flex flex-wrap gap-2">
                    {(["chest", "back", "shoulders", "biceps", "triceps", "quads", "glutes", "abs"] as Muscle[]).map(
                      (m) => (
                        <Chip
                          key={m}
                          active={d.focusMuscles.includes(m)}
                          onClick={() => set("focusMuscles", toggle(d.focusMuscles, m))}
                        >
                          {MUSCLE_LABEL[m]}
                        </Chip>
                      ),
                    )}
                  </div>
                </Field>
              </Panel>
            </>
          )}

          {/* --------------------------------------- 3. Experience */}
          {step === 2 && (
            <>
              <Panel>
                <Field label="How would you describe your training experience?">
                  <OptionCards<Experience>
                    value={d.experience}
                    onChange={(v) => set("experience", v)}
                    columns={1}
                    options={[
                      {
                        value: "beginner",
                        label: "Beginner",
                        description: "New to training, or returning after a long break. Under a year of consistent lifting.",
                        icon: "sparkle",
                      },
                      {
                        value: "intermediate",
                        label: "Intermediate",
                        description: "One to three years of consistent training. Comfortable with the main lifts.",
                        icon: "dumbbell",
                      },
                      {
                        value: "advanced",
                        label: "Advanced",
                        description: "Three or more years training seriously. Progress now comes slowly.",
                        icon: "trophy",
                      },
                    ]}
                  />
                </Field>
              </Panel>

              <Panel>
                <Field
                  label="How long have you been training?"
                  hint="Roughly is fine — it helps us set realistic starting weights."
                >
                  <NumberInput
                    value={d.trainingMonths}
                    onChange={(v) => set("trainingMonths", v)}
                    min={0}
                    max={480}
                    step={1}
                    suffix="months"
                  />
                </Field>
                {d.trainingMonths >= 12 && (
                  <p className="mt-2 text-xs text-muted">
                    That is about {Math.floor(d.trainingMonths / 12)} year
                    {Math.floor(d.trainingMonths / 12) === 1 ? "" : "s"}.
                  </p>
                )}
              </Panel>

              {d.experience === "beginner" && d.trainingMonths > 24 && (
                <Callout tone="info">
                  You selected beginner but over two years of training. If you are comfortable with barbell
                  movements, intermediate will give you a better-suited plan.
                </Callout>
              )}
            </>
          )}

          {/* ----------------------------------------- 4. Training */}
          {step === 3 && (
            <>
              <Panel>
                <Field label="How many days per week can you train?">
                  <NumberInput
                    value={d.daysPerWeek}
                    onChange={(v) => set("daysPerWeek", Math.max(1, Math.min(6, v)))}
                    min={1}
                    max={6}
                    suffix="days"
                  />
                  <p className="mt-2 text-xs text-muted">
                    {d.daysPerWeek <= 2
                      ? "We will build full-body sessions so every muscle still gets trained twice."
                      : d.daysPerWeek === 3
                        ? "Enough for a full push, pull and legs rotation."
                        : d.daysPerWeek <= 4
                          ? "The sweet spot for most people — every muscle trained twice a week."
                          : "A high frequency. We keep the volume per session moderate so it stays sustainable."}
                  </p>
                </Field>
              </Panel>

              <Panel>
                <Field label="How long can each workout be?">
                  <OptionCards<string>
                    value={String(d.sessionMinutes)}
                    onChange={(v) => set("sessionMinutes", parseInt(v, 10))}
                    columns={3}
                    options={[
                      { value: "30", label: "30 min", description: "Compound lifts only" },
                      { value: "45", label: "45 min", description: "Focused sessions" },
                      { value: "60", label: "60 min", description: "Standard" },
                      { value: "75", label: "75 min", description: "Room for accessories" },
                      { value: "90", label: "90 min", description: "Full volume" },
                    ]}
                  />
                </Field>
              </Panel>

              <Panel>
                <Field label="Where do you train?">
                  <OptionCards<TrainingLocation>
                    value={d.location}
                    onChange={(v) => {
                      set("location", v);
                      if (v === "home" && d.equipment.includes("full_gym")) set("equipment", ["bodyweight"]);
                      if (v === "gym" && !d.equipment.includes("full_gym")) set("equipment", ["full_gym"]);
                    }}
                    columns={3}
                    options={[
                      { value: "gym", label: "Gym", icon: "dumbbell" },
                      { value: "home", label: "Home", icon: "home" },
                      { value: "both", label: "Both", icon: "swap" },
                    ]}
                  />
                </Field>
              </Panel>

              <Panel>
                <Field
                  label="Which days suit you best?"
                  hint="Pick your preferred days and we will space the sessions out sensibly."
                  error={errors.preferredDays}
                >
                  <div className="grid grid-cols-7 gap-1.5">
                    {DOW_SHORT.map((label, dow) => {
                      const active = d.preferredDays.includes(dow);
                      return (
                        <button
                          key={dow}
                          type="button"
                          onClick={() => set("preferredDays", toggle(d.preferredDays, dow))}
                          className={cn(
                            "rounded-xl border py-3 text-xs font-semibold transition-all",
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
                  <p className="mt-2 text-xs text-faint">
                    {d.preferredDays.length} selected · {d.daysPerWeek} needed
                  </p>
                </Field>
              </Panel>
            </>
          )}

          {/* ---------------------------------------- 5. Equipment */}
          {step === 4 && (
            <>
              <Panel>
                <Field label="What do you have access to?" error={errors.equipment}>
                  <OptionCards<EquipmentKey>
                    multi
                    values={d.equipment}
                    onChange={(v) => {
                      // "Full gym" and "bodyweight only" are both exclusive answers.
                      if (v === "full_gym") return set("equipment", d.equipment.includes("full_gym") ? [] : ["full_gym"]);
                      if (v === "bodyweight")
                        return set("equipment", d.equipment.includes("bodyweight") ? [] : ["bodyweight"]);
                      const without = d.equipment.filter((e) => e !== "full_gym" && e !== "bodyweight");
                      set("equipment", toggle(without, v));
                    }}
                    options={[
                      { value: "full_gym", label: "Full gym", description: "Everything available", icon: "dumbbell" },
                      { value: "dumbbells", label: "Dumbbells", icon: "dumbbell" },
                      { value: "barbell", label: "Barbell + plates", icon: "dumbbell" },
                      { value: "machines", label: "Machines", icon: "settings" },
                      { value: "cables", label: "Cable station", icon: "swap" },
                      { value: "bands", label: "Resistance bands", icon: "zap" },
                      { value: "pullup_bar", label: "Pull-up bar", icon: "up" },
                      { value: "kettlebell", label: "Kettlebell", icon: "dumbbell" },
                      { value: "bench", label: "Bench", icon: "bed" },
                      { value: "bodyweight", label: "Bodyweight only", description: "No equipment at all", icon: "user" },
                    ]}
                  />
                </Field>
              </Panel>

              <Panel>
                <Field label="What kind of training do you enjoy?" hint="This nudges exercise selection.">
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        ["strength", "Heavy strength"],
                        ["hypertrophy", "Muscle building"],
                        ["cardio", "Cardio"],
                        ["hiit", "HIIT"],
                        ["mobility", "Mobility"],
                      ] as [WorkoutType, string][]
                    ).map(([k, label]) => (
                      <Chip
                        key={k}
                        active={d.workoutTypes.includes(k)}
                        onClick={() => set("workoutTypes", toggle(d.workoutTypes, k))}
                      >
                        {label}
                      </Chip>
                    ))}
                  </div>
                </Field>
              </Panel>

              {d.equipment.includes("bodyweight") && (
                <Callout tone="info">
                  Bodyweight training works well — we will build around push-ups, squats, lunges and core work,
                  and progress you by adding reps and harder variations rather than weight.
                </Callout>
              )}
            </>
          )}

          {/* ---------------------------------------- 6. Lifestyle */}
          {step === 5 && (
            <>
              <Panel>
                <Field label="How active are you outside the gym?">
                  <OptionCards<ActivityLevel>
                    value={d.activityLevel}
                    onChange={(v) => set("activityLevel", v)}
                    columns={1}
                    options={(Object.keys(ACTIVITY_LABEL) as ActivityLevel[]).map((k) => ({
                      value: k,
                      label: ACTIVITY_LABEL[k].split(" — ")[0],
                      description: ACTIVITY_LABEL[k].split(" — ")[1],
                    }))}
                  />
                </Field>
              </Panel>

              <Panel>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Average daily steps" hint="A rough estimate is fine.">
                    <NumberInput
                      value={d.dailySteps}
                      onChange={(v) => set("dailySteps", v)}
                      step={500}
                      min={0}
                      max={40000}
                      suffix="steps"
                    />
                  </Field>
                  <Field label="Average sleep" hint="The single biggest driver of your recovery score.">
                    <NumberInput
                      value={d.sleepHours}
                      onChange={(v) => set("sleepHours", v)}
                      step={0.5}
                      min={3}
                      max={12}
                      suffix="hrs"
                    />
                  </Field>
                </div>

                {d.sleepHours < 6.5 && (
                  <div className="mt-4">
                    <Callout tone="warn">
                      Under about 7 hours, strength gains and appetite control both suffer measurably. We will
                      factor this into your recovery readings.
                    </Callout>
                  </div>
                )}
              </Panel>

              <Panel>
                <Field
                  label="Anything else about your schedule? (optional)"
                  hint="Shift work, a long commute, kids — anything that shapes when you can train."
                >
                  <TextArea
                    value={d.notes}
                    onChange={(e) => set("notes", e.target.value)}
                    placeholder="I train after work, usually around 6pm. Weekends are easier."
                  />
                </Field>
              </Panel>
            </>
          )}

          {/* ---------------------------------------- 7. Nutrition */}
          {step === 6 && (
            <>
              <Panel>
                <Field label="Do you follow a particular diet?">
                  <OptionCards<DietKey>
                    value={d.diet}
                    onChange={(v) => set("diet", v)}
                    columns={2}
                    options={(Object.keys(DIET_LABEL) as DietKey[]).map((k) => ({
                      value: k,
                      label: DIET_LABEL[k],
                    }))}
                  />
                </Field>
              </Panel>

              <Panel>
                <div className="space-y-4">
                  <Field
                    label="Any allergies?"
                    hint="Comma separated. We will filter these out of every meal recommendation."
                  >
                    <Input
                      value={d.allergies}
                      onChange={(e) => set("allergies", e.target.value)}
                      placeholder="peanuts, shellfish"
                    />
                  </Field>

                  <Field label="Foods you would rather avoid?" hint="Comma separated.">
                    <Input
                      value={d.avoidFoods}
                      onChange={(e) => set("avoidFoods", e.target.value)}
                      placeholder="mushrooms, olives"
                    />
                  </Field>

                  <Field label="How many meals do you usually eat per day?">
                    <NumberInput
                      value={d.mealsPerDay}
                      onChange={(v) => set("mealsPerDay", v)}
                      min={1}
                      max={8}
                      suffix="meals"
                    />
                  </Field>
                </div>
              </Panel>

              <Callout tone="info" icon="info">
                Everything on the next screen is an estimate produced by standard equations — useful as a
                starting point, not a medical assessment. Adjust based on what actually happens over two to
                three weeks.
              </Callout>
            </>
          )}
          </div>
        </div>
      </main>

      {/* Footer nav */}
      <footer className="sticky bottom-0 border-t border-line bg-bg/90 px-4 py-3.5 backdrop-blur-xl sm:px-6">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
          <Button variant="ghost" icon="left" onClick={back}>
            {step === 0 ? "Home" : "Back"}
          </Button>
          <Button
            variant="primary"
            size="lg"
            onClick={next}
            // Enabled but marked invalid: pressing it shakes the form and
            // surfaces what is missing, rather than doing nothing at all.
            aria-disabled={blocking}
            className={cn(blocking && "opacity-60")}
            iconRight={step === STEP_TITLES.length - 1 ? "sparkle" : "right"}
          >
            {step === STEP_TITLES.length - 1 ? "Build my plan" : "Continue"}
          </Button>
        </div>
      </footer>
    </div>
  );
}
