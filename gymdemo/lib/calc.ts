import type { ActivityLevel, Exercise, GoalKey, PersonalRecord, Profile } from "./types";

/**
 * Fitness estimates.
 *
 * Every number produced here is an *estimate* from population-level formulas,
 * not a measurement and not medical advice. The UI is required to label them
 * as such. The safety rails in `goalCalories` are deliberate and should not be
 * relaxed: they cap the deficit, enforce an absolute calorie floor, and refuse
 * to recommend a rate of loss above ~0.75% of bodyweight per week.
 */

export const ACTIVITY_FACTOR: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

export const ACTIVITY_LABEL: Record<ActivityLevel, string> = {
  sedentary: "Sedentary — desk job, little walking",
  light: "Lightly active — some walking most days",
  moderate: "Moderately active — on your feet often",
  active: "Active — physical job or lots of movement",
  very_active: "Very active — manual work or two-a-days",
};

export const GOAL_LABEL: Record<GoalKey, string> = {
  lose_weight: "Lose weight",
  build_muscle: "Build muscle",
  gain_weight: "Gain weight",
  get_stronger: "Get stronger",
  endurance: "Improve endurance",
  general_fitness: "Improve overall fitness",
  maintain: "Maintain current weight",
};

export const GOAL_BLURB: Record<GoalKey, string> = {
  lose_weight: "Moderate calorie deficit, resistance training to hold onto muscle, and steady cardio.",
  build_muscle: "Small calorie surplus, higher protein, and progressive overload in the 6–12 rep range.",
  gain_weight: "Consistent calorie surplus with enough training volume that the weight is useful.",
  get_stronger: "Heavier loads, lower reps, longer rest, and a focus on the main compound lifts.",
  endurance: "More cardio volume, shorter rest periods, and higher-rep resistance work.",
  general_fitness: "A balanced mix of strength, cardio, and mobility without extreme demands.",
  maintain: "Calories at maintenance with enough training to keep your current strength and shape.",
};

/* ------------------------------------------------------------------ */
/* Units                                                               */
/* ------------------------------------------------------------------ */

export const kgToLb = (kg: number) => kg * 2.2046226;
export const lbToKg = (lb: number) => lb / 2.2046226;
export const cmToIn = (cm: number) => cm / 2.54;
export const inToCm = (inches: number) => inches * 2.54;

export function cmToFtIn(cm: number): { ft: number; inches: number } {
  const total = cmToIn(cm);
  const ft = Math.floor(total / 12);
  return { ft, inches: Math.round(total - ft * 12) };
}

/** Round a working weight to something you can actually load on a bar. */
export function roundLoad(kg: number): number {
  if (kg <= 0) return 0;
  if (kg < 10) return Math.round(kg * 2) / 2;
  if (kg < 40) return Math.round(kg / 1.25) * 1.25;
  return Math.round(kg / 2.5) * 2.5;
}

/* ------------------------------------------------------------------ */
/* Body composition estimates                                          */
/* ------------------------------------------------------------------ */

export function bmi(weightKg: number, heightCm: number): number {
  const m = heightCm / 100;
  if (m <= 0) return 0;
  return weightKg / (m * m);
}

export interface BmiBand {
  label: string;
  tone: "info" | "success" | "warn" | "danger";
}

export function bmiBand(value: number): BmiBand {
  if (value < 18.5) return { label: "Underweight", tone: "warn" };
  if (value < 25) return { label: "Healthy range", tone: "success" };
  if (value < 30) return { label: "Overweight", tone: "warn" };
  return { label: "Obese range", tone: "danger" };
}

/** Weight range corresponding to a BMI of 18.5–24.9 at this height. */
export function healthyWeightRange(heightCm: number): { min: number; max: number } {
  const m = heightCm / 100;
  return { min: 18.5 * m * m, max: 24.9 * m * m };
}

/** Mifflin-St Jeor. The most reliable general-population BMR equation. */
export function bmr(p: Pick<Profile, "weightKg" | "heightCm" | "age" | "gender">): number {
  const base = 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age;
  if (p.gender === "male") return base + 5;
  if (p.gender === "female") return base - 161;
  // No sex-neutral published equation exists; midpoint is the honest choice.
  return base - 78;
}

/**
 * Maintenance calories. Uses the activity multiplier, then adds a modest
 * correction for step count above/below what that multiplier already assumes,
 * so someone sedentary at a desk who walks 14k steps is not underestimated.
 */
export function tdee(p: Profile): number {
  const base = bmr(p) * ACTIVITY_FACTOR[p.activityLevel];
  const assumedSteps: Record<ActivityLevel, number> = {
    sedentary: 3000,
    light: 6000,
    moderate: 9000,
    active: 12000,
    very_active: 15000,
  };
  const delta = (p.dailySteps - assumedSteps[p.activityLevel]) * 0.04;
  // Clamp the correction so an implausible step entry cannot distort the target.
  const bounded = Math.max(-250, Math.min(300, delta));
  return base + bounded;
}

export interface CalorieTarget {
  maintenance: number;
  target: number;
  /** Signed daily difference from maintenance. */
  delta: number;
  /** Expected weekly bodyweight change in kg (negative = loss). */
  weeklyChangeKg: number;
  /** True when a safety rail changed the naive number. */
  capped: boolean;
  note: string;
}

/**
 * Calorie target for the selected goal, with safety rails applied.
 *
 * Rails, in order of precedence:
 *   1. Deficit never exceeds 20% of maintenance, and never exceeds 750 kcal/day.
 *   2. Target never falls below an absolute floor (1500 male / 1200 female),
 *      and never falls below BMR (you should not eat under your BMR).
 *   3. Surplus is capped at 400 kcal/day — beyond that the extra is mostly fat.
 */
export function goalCalories(p: Profile): CalorieTarget {
  const maintenance = Math.round(tdee(p));
  const goal = p.primaryGoal;
  let target = maintenance;
  let capped = false;
  let note = "Calories set at your estimated maintenance.";

  if (goal === "lose_weight") {
    const naive = maintenance * 0.8;
    const byCap = maintenance - 750;
    target = Math.max(naive, byCap);
    const floor = Math.max(p.gender === "female" ? 1200 : 1500, Math.round(bmr(p)));
    if (target < floor) {
      target = floor;
      capped = true;
    }
    note = capped
      ? "Held at a safe floor — we will not recommend eating below your estimated BMR."
      : "A moderate deficit of about 20%. Fast enough to see progress, slow enough to keep muscle.";
  } else if (goal === "gain_weight") {
    target = Math.min(maintenance * 1.15, maintenance + 400);
    note = "A controlled surplus. Bigger surpluses mostly add fat, not muscle.";
  } else if (goal === "build_muscle") {
    target = Math.min(maintenance * 1.1, maintenance + 300);
    note = "A small surplus — enough to build, small enough to stay lean.";
  } else if (goal === "get_stronger") {
    target = maintenance + 150;
    note = "Slightly above maintenance to support heavy training and recovery.";
  } else if (goal === "endurance") {
    target = maintenance + 100;
    note = "Around maintenance, with carbohydrate kept high to fuel sessions.";
  }

  target = Math.round(target / 10) * 10;
  const delta = target - maintenance;
  // ~7700 kcal per kg of bodyweight.
  const weeklyChangeKg = (delta * 7) / 7700;
  return { maintenance, target, delta, weeklyChangeKg, capped, note };
}

export interface Macros {
  proteinG: number;
  carbsG: number;
  fatG: number;
  kcal: number;
}

/**
 * Protein 1.6–2.2 g/kg depending on goal, fat at ~25% of calories with a
 * 0.6 g/kg floor for hormone health, carbohydrate takes the remainder.
 */
export function macroTargets(p: Profile, kcal: number): Macros {
  const perKg =
    p.primaryGoal === "build_muscle" || p.primaryGoal === "get_stronger"
      ? 2.0
      : p.primaryGoal === "lose_weight"
        ? 2.2
        : 1.7;

  // For higher body weights, scale protein toward a healthy reference weight
  // so the target stays realistic rather than absurd.
  const ref = Math.min(p.weightKg, healthyWeightRange(p.heightCm).max * 1.15);
  const proteinG = Math.round(ref * perKg);

  const fatG = Math.round(Math.max((kcal * 0.25) / 9, p.weightKg * 0.6));
  const remaining = kcal - proteinG * 4 - fatG * 9;
  const carbsG = Math.max(50, Math.round(remaining / 4));
  return { proteinG, carbsG, fatG, kcal };
}

/** Baseline hydration estimate: 35 ml/kg plus a training-day allowance. */
export function waterTargetMl(p: Profile): number {
  const base = p.weightKg * 35;
  const training = p.daysPerWeek >= 4 ? 500 : 350;
  return Math.round((base + training) / 50) * 50;
}

/* ------------------------------------------------------------------ */
/* Strength estimates                                                  */
/* ------------------------------------------------------------------ */

/** Epley. Reliable up to about 10 reps; beyond that it drifts high. */
export function e1rm(weightKg: number, reps: number): number {
  if (reps <= 1) return weightKg;
  return weightKg * (1 + reps / 30);
}

/** Weight for a target rep count, derived from an estimated 1RM. */
export function weightForReps(oneRm: number, reps: number): number {
  return oneRm / (1 + reps / 30);
}

const EXPERIENCE_STRENGTH: Record<Profile["experience"], number> = {
  beginner: 0.62,
  intermediate: 1.0,
  advanced: 1.28,
};

/**
 * A plausible starting working weight.
 *
 * Prefers the user's own logged record whenever one exists — the seed factors
 * only matter for exercises they have never performed.
 */
export function estimateWorkingWeight(
  ex: Exercise,
  p: Profile,
  reps: number,
  records: Record<string, PersonalRecord>,
): number | null {
  if (!ex.loaded) return null;

  const pr = records[ex.id];
  if (pr && pr.e1rm) {
    // Train at ~72–80% of estimated max depending on the rep target.
    return roundLoad(weightForReps(pr.e1rm, reps) * 0.92);
  }

  const sexFactor = p.gender === "female" ? 0.66 : p.gender === "other" ? 0.83 : 1;
  const ageFactor = p.age > 45 ? 1 - Math.min(0.18, (p.age - 45) * 0.006) : 1;
  const repFactor = 1 + (10 - reps) * 0.022; // fewer reps → heavier

  const raw =
    p.weightKg * ex.loadFactor * EXPERIENCE_STRENGTH[p.experience] * sexFactor * ageFactor * repFactor;

  // Dumbbell movements are prescribed per hand.
  const value = roundLoad(raw);
  return value > 0 ? value : null;
}

/* ------------------------------------------------------------------ */
/* Session estimates                                                   */
/* ------------------------------------------------------------------ */

/** kcal = MET × 3.5 × kg / 200 × minutes. */
export function caloriesBurned(met: number, weightKg: number, minutes: number): number {
  return Math.round(((met * 3.5 * weightKg) / 200) * minutes);
}

/** Rough wall-clock estimate for a session, including rest between sets. */
export function estimateWorkoutMinutes(
  exercises: { sets: number; reps: number; restSec: number }[],
): number {
  const seconds = exercises.reduce((total, e) => {
    const working = e.sets * (e.reps * 3.5 + 12); // ~3.5s per rep + setup
    const resting = Math.max(0, e.sets - 1) * e.restSec;
    return total + working + resting;
  }, 0);
  // Add a warm-up allowance.
  return Math.round((seconds + 360) / 60);
}

/* ------------------------------------------------------------------ */
/* Goal timeline                                                       */
/* ------------------------------------------------------------------ */

export interface Timeline {
  /** Weeks to reach target weight at the recommended rate. Null if no change needed. */
  weeks: number | null;
  ratePerWeekKg: number;
  direction: "lose" | "gain" | "maintain";
  /** Set when the requested target sits outside a healthy BMI range. */
  caution: string | null;
}

export function goalTimeline(p: Profile): Timeline {
  const diff = p.targetWeightKg - p.weightKg;
  const range = healthyWeightRange(p.heightCm);
  let caution: string | null = null;

  const targetBmi = bmi(p.targetWeightKg, p.heightCm);
  if (targetBmi < 18.5) {
    caution =
      "Your target weight falls below the healthy BMI range for your height. We would strongly suggest talking to a doctor or registered dietitian before pursuing it.";
  } else if (targetBmi > 30) {
    caution =
      "Your target weight sits in a range where working with a healthcare professional would be worthwhile.";
  } else if (p.targetWeightKg < range.min * 1.02) {
    caution = "Your target is near the lower edge of the healthy range for your height.";
  }

  if (Math.abs(diff) < 0.5) {
    return { weeks: null, ratePerWeekKg: 0, direction: "maintain", caution };
  }

  if (diff < 0) {
    // Cap at 0.75% of bodyweight per week.
    const rate = Math.min(0.75, p.weightKg * 0.0075);
    return { weeks: Math.ceil(Math.abs(diff) / rate), ratePerWeekKg: -rate, direction: "lose", caution };
  }

  // Lean gain is much slower than loss; 0.25–0.35% per week is realistic.
  const rate = Math.min(0.35, p.weightKg * 0.0035);
  return { weeks: Math.ceil(diff / rate), ratePerWeekKg: rate, direction: "gain", caution };
}

/* ------------------------------------------------------------------ */
/* Training prescription                                               */
/* ------------------------------------------------------------------ */

export interface RepScheme {
  sets: number;
  reps: number;
  restSec: number;
  label: string;
}

export function repSchemeFor(goal: GoalKey, type: Exercise["type"], exp: Profile["experience"]): RepScheme {
  const beginnerSetCut = exp === "beginner" ? 1 : 0;

  if (type === "cardio") {
    return { sets: 1, reps: goal === "endurance" ? 25 : 15, restSec: 0, label: "Steady effort" };
  }
  if (type === "mobility") {
    return { sets: 2, reps: 8, restSec: 30, label: "Mobility" };
  }
  if (type === "core") {
    return { sets: 3 - beginnerSetCut, reps: 12, restSec: 45, label: "Core" };
  }

  const compound = type === "compound";

  switch (goal) {
    case "get_stronger":
      return compound
        ? { sets: 5 - beginnerSetCut, reps: 5, restSec: 180, label: "Strength" }
        : { sets: 3, reps: 8, restSec: 90, label: "Accessory" };
    case "build_muscle":
    case "gain_weight":
      return compound
        ? { sets: 4 - beginnerSetCut, reps: 8, restSec: 120, label: "Hypertrophy" }
        : { sets: 3, reps: 12, restSec: 60, label: "Hypertrophy" };
    case "endurance":
      return compound
        ? { sets: 3, reps: 15, restSec: 45, label: "Muscular endurance" }
        : { sets: 3, reps: 18, restSec: 40, label: "Muscular endurance" };
    case "lose_weight":
      return compound
        ? { sets: 4 - beginnerSetCut, reps: 10, restSec: 75, label: "Metabolic strength" }
        : { sets: 3, reps: 14, restSec: 45, label: "Metabolic strength" };
    default:
      return compound
        ? { sets: 3, reps: 10, restSec: 90, label: "General" }
        : { sets: 3, reps: 12, restSec: 60, label: "General" };
  }
}

/** Sanity-checked training frequency suggestion. */
export function suggestedFrequency(p: Profile): { days: number; note: string } {
  const asked = p.daysPerWeek;
  if (p.experience === "beginner" && asked > 5) {
    return {
      days: 4,
      note: "You selected more days than a beginner usually recovers from. We built four quality sessions instead — you can add more once these feel routine.",
    };
  }
  if (asked < 2) {
    return {
      days: 2,
      note: "Two sessions a week is about the minimum for measurable progress, so we planned two full-body days.",
    };
  }
  return { days: asked, note: "" };
}
