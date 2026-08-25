import { caloriesBurned, goalCalories, macroTargets, roundLoad, waterTargetMl } from "./calc";
import { getExercise } from "./exercises";
import { FOOD_BY_ID } from "./foods";
import { generatePlan } from "./planner";
import { recomputeRecords } from "./records";
import { addDays, startOfWeek, toISO } from "./stats";
import { defaultState } from "./storage";
import type {
  AppState,
  DayNutrition,
  FoodEntry,
  LoggedExercise,
  LoggedSet,
  MeasurementEntry,
  Profile,
  SessionLog,
  SetFeel,
  UserGoal,
  WeightEntry,
} from "./types";

/**
 * Demo data.
 *
 * Ten weeks of plausible training history so the dashboard, charts, records
 * and recommendation engine all have something real to work with. Seeded, so
 * the same demo is reproducible.
 */

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WEEKS = 10;

export function demoProfile(now = new Date()): Profile {
  return {
    name: "Alex Rivera",
    age: 28,
    gender: "male",
    heightCm: 178,
    weightKg: 75,
    targetWeightKg: 82,
    experience: "intermediate",
    trainingMonths: 14,
    primaryGoal: "build_muscle",
    secondaryGoal: "get_stronger",
    daysPerWeek: 4,
    sessionMinutes: 60,
    preferredDays: [1, 2, 4, 5],
    location: "gym",
    equipment: ["full_gym"],
    workoutTypes: ["strength", "hypertrophy"],
    focusMuscles: ["chest", "back", "shoulders"],
    activityLevel: "moderate",
    dailySteps: 8200,
    sleepHours: 7,
    diet: "no_preference",
    avoidFoods: [],
    allergies: [],
    mealsPerDay: 4,
    notes: "Trains after work, usually around 6pm. Desk job during the day.",
    createdAt: addDays(now, -WEEKS * 7).getTime(),
    updatedAt: now.getTime(),
  };
}

export function buildDemoState(now = new Date()): AppState {
  const base = defaultState();
  const profile = demoProfile(now);
  const { plan, workouts } = generatePlan(profile);
  const rand = rng(20260821);

  /* ------------------------------------------------------- sessions */
  const sessions: SessionLog[] = [];

  for (let w = WEEKS - 1; w >= 0; w--) {
    const weekStart = startOfWeek(addDays(now, -7 * w), 1);
    // Loads climb roughly 1.5% a week — realistic intermediate progression.
    const progression = 1 + (WEEKS - 1 - w) * 0.015;

    for (const day of plan.days) {
      if (!day.workoutId) continue;
      const workout = workouts[day.workoutId];
      if (!workout || workout.kind === "recovery") continue;

      const offset = (day.dow - 1 + 7) % 7;
      const date = addDays(weekStart, offset);
      if (date.getTime() > now.getTime()) continue;

      // A realistic ~12% miss rate, so consistency stats are not perfect.
      if (rand() < 0.12) continue;

      const startedAt = new Date(date);
      startedAt.setHours(18, rand() < 0.5 ? 5 : 20, 0, 0);

      const exercises: LoggedExercise[] = workout.exercises.map((we) => {
        const sets: LoggedSet[] = [];
        const baseWeight = we.weightKg ? roundLoad(we.weightKg * progression) : null;

        for (let i = 0; i < we.sets; i++) {
          // Reps drift down slightly on later sets, as they do in reality.
          const fade = i >= 2 && rand() < 0.4 ? 1 : 0;
          const reps = Math.max(1, we.reps - fade);

          let feel: SetFeel = "good";
          const r = rand();
          if (i === 0) feel = r < 0.45 ? "easy" : "good";
          else if (i >= we.sets - 1) feel = r < 0.45 ? "hard" : "good";
          else feel = r < 0.2 ? "easy" : r < 0.85 ? "good" : "hard";

          sets.push({
            reps,
            weightKg: baseWeight,
            feel,
            completedAt: startedAt.getTime() + i * 180000,
          });
        }
        return { uid: we.uid, exerciseId: we.exerciseId, sets, skipped: false };
      });

      const volumeKg = exercises.reduce(
        (t, e) => t + e.sets.reduce((st, s) => st + (s.weightKg ?? 0) * s.reps, 0),
        0,
      );
      const durationSec = Math.round((workout.durationMin + (rand() * 10 - 4)) * 60);
      const avgMet =
        workout.exercises.reduce((t, we) => t + (getExercise(we.exerciseId)?.met ?? 5), 0) /
        Math.max(1, workout.exercises.length);

      sessions.push({
        id: `demo-${toISO(date)}-${workout.id}`,
        workoutId: workout.id,
        workoutName: workout.name,
        focus: workout.focus,
        date: toISO(date),
        startedAt: startedAt.getTime(),
        endedAt: startedAt.getTime() + durationSec * 1000,
        durationSec,
        exercises,
        calories: caloriesBurned(avgMet, profile.weightKg, durationSec / 60),
        score: Math.round(78 + rand() * 20),
        volumeKg: Math.round(volumeKg),
        prsHit: [],
      });
    }
  }

  sessions.sort((a, b) => a.endedAt - b.endedAt);

  const records = recomputeRecords(sessions);

  // Backfill which sessions actually set each record, for the weekly summary.
  for (const [exId, pr] of Object.entries(records)) {
    const session = sessions.find((s) => s.date === pr.date && s.exercises.some((e) => e.exerciseId === exId));
    if (session && !session.prsHit.includes(exId)) session.prsHit.push(exId);
  }

  /* -------------------------------------------------------- weights */
  const weights: WeightEntry[] = [];
  const startWeight = 75;
  const endWeight = 78.4; // lean gain over 10 weeks
  for (let d = WEEKS * 7; d >= 0; d -= 3) {
    const date = addDays(now, -d);
    const t = 1 - d / (WEEKS * 7);
    const trend = startWeight + (endWeight - startWeight) * t;
    // Day-to-day water weight noise, which is why the app shows a 7-day average.
    const noise = (rand() - 0.5) * 0.8;
    weights.push({ date: toISO(date), kg: Math.round((trend + noise) * 10) / 10 });
  }

  /* --------------------------------------------------- measurements */
  const measurements: MeasurementEntry[] = [];
  for (let wk = WEEKS; wk >= 0; wk -= 2) {
    const t = 1 - wk / WEEKS;
    measurements.push({
      date: toISO(addDays(now, -wk * 7)),
      values: {
        chest: Math.round((99 + t * 4.5) * 10) / 10,
        waist: Math.round((81 + t * 1.2) * 10) / 10,
        leftArm: Math.round((35.2 + t * 1.8) * 10) / 10,
        rightArm: Math.round((35.5 + t * 1.8) * 10) / 10,
        thigh: Math.round((57 + t * 2.4) * 10) / 10,
        shoulders: Math.round((118 + t * 3) * 10) / 10,
      },
    });
  }

  /* ------------------------------------------------------ nutrition */
  const nutrition: Record<string, DayNutrition> = {};
  const waterTarget = waterTargetMl(profile);

  const dayPlans: [string, string[]][] = [
    ["breakfast", ["oats", "eggs", "banana"]],
    ["lunch", ["chicken-breast", "white-rice", "broccoli"]],
    ["dinner", ["salmon", "potato", "salad"]],
    ["snack", ["greek-yogurt", "almonds"]],
  ];

  for (let d = 13; d >= 0; d--) {
    const date = toISO(addDays(now, -d));
    const entries: FoodEntry[] = [];
    let seq = 0;

    for (const [slot, foodIds] of dayPlans) {
      // The odd skipped meal keeps the logged data from looking synthetic.
      if (rand() < 0.12) continue;
      for (const fid of foodIds) {
        const food = FOOD_BY_ID[fid];
        if (!food) continue;
        const servings = Math.round((0.8 + rand() * 0.5) * 4) / 4;
        entries.push({
          id: `${date}-${seq++}`,
          foodId: food.id,
          name: food.name,
          slot: slot as FoodEntry["slot"],
          servings,
          kcal: Math.round(food.kcal * servings),
          protein: Math.round(food.protein * servings),
          carbs: Math.round(food.carbs * servings),
          fat: Math.round(food.fat * servings),
          loggedAt: addDays(now, -d).getTime(),
        });
      }
    }

    nutrition[date] = {
      entries,
      waterMl: Math.round(((waterTarget * (0.6 + rand() * 0.5)) / 250) * 250),
    };
  }

  // Today is deliberately left partly logged, so the dashboard rings are mid-progress.
  const todayKey = toISO(now);
  if (nutrition[todayKey]) {
    nutrition[todayKey] = {
      entries: nutrition[todayKey].entries.filter((e) => e.slot === "breakfast" || e.slot === "lunch"),
      waterMl: 1500,
    };
  }

  /* ---------------------------------------------------------- goals */
  const benchPr = records["bench-press"]?.e1rm ?? 80;
  const goals: UserGoal[] = [
    {
      id: "goal-weight",
      title: `Reach ${profile.targetWeightKg} kg`,
      metric: "body_weight",
      startValue: startWeight,
      currentValue: weights[weights.length - 1].kg,
      targetValue: profile.targetWeightKg,
      unit: "kg",
      deadline: toISO(addDays(now, 84)),
      createdAt: addDays(now, -WEEKS * 7).getTime(),
      completedAt: null,
      history: weights.slice(-8).map((w) => ({ date: w.date, value: w.kg })),
    },
    {
      id: "goal-bench",
      title: "Bench press 100 kg",
      metric: "lift_1rm",
      exerciseId: "bench-press",
      startValue: Math.round(benchPr * 0.82),
      currentValue: Math.round(benchPr),
      targetValue: 100,
      unit: "kg",
      deadline: toISO(addDays(now, 120)),
      createdAt: addDays(now, -WEEKS * 7).getTime(),
      completedAt: null,
      history: [],
    },
    {
      id: "goal-consistency",
      title: "Train 4 times per week",
      metric: "weekly_sessions",
      startValue: 0,
      currentValue: sessions.filter((s) => s.endedAt >= startOfWeek(now, 1).getTime()).length,
      targetValue: 4,
      unit: "sessions",
      deadline: null,
      createdAt: addDays(now, -WEEKS * 7).getTime(),
      completedAt: null,
      history: [],
    },
  ];

  return {
    ...base,
    profile,
    plan,
    workouts,
    sessions,
    records,
    weights,
    measurements,
    nutrition,
    goals,
    // Achievements are evaluated by the store on load, so the celebration
    // animations do not all fire at once for demo data.
    achievements: [],
    settings: { ...base.settings, units: "metric" },
  };
}

export const DEMO_MACRO_HINT = (now = new Date()) => {
  const p = demoProfile(now);
  const c = goalCalories(p);
  return macroTargets(p, c.target);
};
