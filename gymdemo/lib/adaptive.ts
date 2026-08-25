import { getExercise } from "./exercises";
import { estimateWorkoutMinutes, roundLoad } from "./calc";
import type {
  AppState,
  PlanDay,
  Profile,
  SessionLog,
  SetFeel,
  WeeklyPlan,
  Workout,
  WorkoutExercise,
} from "./types";

/**
 * Adaptive training.
 *
 * The plan is not static. After every logged session the platform re-reads
 * what actually happened — reps completed and how each set felt — and adjusts
 * the next prescription. Every adjustment carries a human-readable reason,
 * because the UX rule for this product is that advice is always explained.
 */

export interface LoadAdvice {
  /** Multiplier to apply to the current working weight. */
  factor: number;
  direction: "up" | "down" | "hold";
  reason: string;
}

const FEEL_SCORE: Record<SetFeel, number> = { easy: -1, good: 0, hard: 1 };

/** Most recent logged performance of one exercise. */
export function lastPerformance(sessions: SessionLog[], exerciseId: string) {
  const ordered = [...sessions].sort((a, b) => b.endedAt - a.endedAt);
  for (const s of ordered) {
    const found = s.exercises.find((e) => e.exerciseId === exerciseId && !e.skipped && e.sets.length);
    if (found) return { session: s, entry: found };
  }
  return null;
}

/**
 * Progression decision for a single exercise.
 *
 * Beginners progress faster than advanced lifters because they adapt faster —
 * this is the core of linear progression and why novice programmes work.
 */
export function suggestLoadChange(
  sessions: SessionLog[],
  exerciseId: string,
  targetReps: number,
  experience: Profile["experience"],
): LoadAdvice {
  const last = lastPerformance(sessions, exerciseId);
  const name = getExercise(exerciseId)?.name ?? "this exercise";

  if (!last) {
    return {
      factor: 1,
      direction: "hold",
      reason: `First time doing ${name} in this plan — the weight shown is an estimate. Treat set one as a feeler and adjust.`,
    };
  }

  const sets = last.entry.sets;
  const avgFeel = sets.reduce((t, s) => t + FEEL_SCORE[s.feel], 0) / sets.length;
  const hitReps = sets.every((s) => s.reps >= targetReps);
  const missedBadly = sets.some((s) => s.reps < targetReps - 2);

  const step = experience === "beginner" ? 0.05 : experience === "intermediate" ? 0.03 : 0.02;

  if (hitReps && avgFeel <= -0.6) {
    return {
      factor: 1 + step,
      direction: "up",
      reason: `You completed every set of ${name} last time and rated them easy — going up about ${Math.round(step * 100)}%.`,
    };
  }
  if (hitReps && avgFeel <= 0) {
    return {
      factor: 1 + step * 0.6,
      direction: "up",
      reason: `You hit all your reps on ${name} last session, so a small increase is the right next step.`,
    };
  }
  if (missedBadly || avgFeel >= 0.7) {
    return {
      factor: 0.94,
      direction: "down",
      reason: `${name} was a struggle last time. Dropping the weight slightly so you can hit clean reps — that is what actually drives progress.`,
    };
  }
  return {
    factor: 1,
    direction: "hold",
    reason: `Repeating your last weight on ${name} to consolidate before adding load.`,
  };
}

/**
 * Re-price a whole workout against the user's history.
 * Returns a new Workout — never mutates the stored one.
 */
export function applyProgression(
  workout: Workout,
  sessions: SessionLog[],
  profile: Profile,
): { workout: Workout; changes: { uid: string; advice: LoadAdvice }[] } {
  const changes: { uid: string; advice: LoadAdvice }[] = [];

  const exercises: WorkoutExercise[] = workout.exercises.map((we) => {
    const ex = getExercise(we.exerciseId);
    if (!ex?.loaded || we.weightKg == null) return we;

    const advice = suggestLoadChange(sessions, we.exerciseId, we.reps, profile.experience);
    if (advice.direction === "hold" && !lastPerformance(sessions, we.exerciseId)) {
      changes.push({ uid: we.uid, advice });
      return we;
    }

    const last = lastPerformance(sessions, we.exerciseId);
    const base = last?.entry.sets.reduce((m, s) => Math.max(m, s.weightKg ?? 0), 0) || we.weightKg;
    const next = roundLoad(base * advice.factor);
    changes.push({ uid: we.uid, advice });

    return next !== we.weightKg ? { ...we, weightKg: next, note: advice.reason } : { ...we, note: advice.reason };
  });

  return {
    workout: { ...workout, exercises, durationMin: estimateWorkoutMinutes(exercises) },
    changes,
  };
}

/* ------------------------------------------------------------------ */
/* Schedule adaptation                                                 */
/* ------------------------------------------------------------------ */

/**
 * Move a missed session to the next free day rather than deleting it.
 * Pushes the rest of the week along if it has to.
 */
export function reshuffleAfterMiss(plan: WeeklyPlan, missedDow: number): WeeklyPlan {
  const missed = plan.days.find((d) => d.dow === missedDow);
  if (!missed?.workoutId) return plan;

  const order = Array.from({ length: 6 }, (_, i) => (missedDow + i + 1) % 7);
  const target = order.find((dow) => {
    const day = plan.days.find((d) => d.dow === dow);
    return day && !day.workoutId;
  });
  if (target === undefined) return plan;

  const days: PlanDay[] = plan.days.map((d) => {
    if (d.dow === missedDow) return { ...d, workoutId: null, kind: "rest", label: "Rest" };
    if (d.dow === target) return { ...d, workoutId: missed.workoutId, kind: missed.kind, label: missed.label };
    return d;
  });

  return { ...plan, days };
}

/** Move any session to any day, swapping if the destination is occupied. */
export function moveSession(plan: WeeklyPlan, fromDow: number, toDow: number): WeeklyPlan {
  if (fromDow === toDow) return plan;
  const from = plan.days.find((d) => d.dow === fromDow);
  const to = plan.days.find((d) => d.dow === toDow);
  if (!from || !to) return plan;

  const days = plan.days.map((d) => {
    if (d.dow === fromDow) return { ...d, workoutId: to.workoutId, kind: to.kind, label: to.label };
    if (d.dow === toDow) return { ...d, workoutId: from.workoutId, kind: from.kind, label: from.label };
    return d;
  });
  return { ...plan, days };
}

/* ------------------------------------------------------------------ */
/* Recovery                                                            */
/* ------------------------------------------------------------------ */

export interface RecoveryReading {
  score: number; // 0–100
  label: "Low" | "Moderate" | "Good" | "Excellent";
  tone: "danger" | "warn" | "success";
  factors: { label: string; detail: string; delta: number }[];
  advice: string;
}

/**
 * A composite readiness reading from sleep, recent training density, and rest
 * days. Deliberately simple and clearly presented as a guide, not a
 * physiological measurement.
 */
export function recoveryStatus(state: AppState, today = new Date()): RecoveryReading {
  const p = state.profile;
  const factors: RecoveryReading["factors"] = [];
  let score = 70;

  const sleep = p?.sleepHours ?? 7;
  if (sleep >= 8) {
    score += 12;
    factors.push({ label: "Sleep", detail: `${sleep}h per night — comfortably enough`, delta: 12 });
  } else if (sleep >= 7) {
    score += 5;
    factors.push({ label: "Sleep", detail: `${sleep}h per night — adequate`, delta: 5 });
  } else if (sleep >= 6) {
    score -= 8;
    factors.push({ label: "Sleep", detail: `${sleep}h per night — a little short`, delta: -8 });
  } else {
    score -= 20;
    factors.push({ label: "Sleep", detail: `${sleep}h per night — the biggest thing holding you back`, delta: -20 });
  }

  const weekAgo = today.getTime() - 7 * 86400000;
  const recent = state.sessions.filter((s) => s.endedAt >= weekAgo);
  const hard = recent.filter((s) => s.workoutName !== "Active Recovery").length;

  if (hard >= 6) {
    score -= 18;
    factors.push({ label: "Training load", detail: `${hard} sessions in the last 7 days — very high`, delta: -18 });
  } else if (hard >= 5) {
    score -= 8;
    factors.push({ label: "Training load", detail: `${hard} sessions in the last 7 days — high`, delta: -8 });
  } else if (hard >= 2) {
    score += 6;
    factors.push({ label: "Training load", detail: `${hard} sessions in the last 7 days — well balanced`, delta: 6 });
  } else {
    factors.push({ label: "Training load", detail: `${hard} sessions in the last 7 days — light`, delta: 0 });
  }

  const daysSinceLast = state.sessions.length
    ? Math.floor((today.getTime() - Math.max(...state.sessions.map((s) => s.endedAt))) / 86400000)
    : null;

  if (daysSinceLast !== null) {
    if (daysSinceLast === 0) {
      score -= 6;
      factors.push({ label: "Rest", detail: "You trained today", delta: -6 });
    } else if (daysSinceLast >= 2) {
      score += 10;
      factors.push({ label: "Rest", detail: `${daysSinceLast} days since your last session`, delta: 10 });
    } else {
      score += 4;
      factors.push({ label: "Rest", detail: "One full day since your last session", delta: 4 });
    }
  }

  const steps = p?.dailySteps ?? 6000;
  if (steps >= 8000) {
    score += 4;
    factors.push({ label: "Daily movement", detail: `${steps.toLocaleString()} steps supports blood flow and recovery`, delta: 4 });
  }

  score = Math.max(5, Math.min(100, Math.round(score)));

  const label: RecoveryReading["label"] =
    score >= 85 ? "Excellent" : score >= 68 ? "Good" : score >= 45 ? "Moderate" : "Low";
  const tone: RecoveryReading["tone"] = score >= 68 ? "success" : score >= 45 ? "warn" : "danger";

  let advice: string;
  if (score >= 85) advice = "You are well recovered. This is a good day to push a heavy session or attempt a personal record.";
  else if (score >= 68) advice = "You are in good shape to train as planned. Stick to the prescribed weights.";
  else if (score >= 45)
    advice =
      "Recovery is only moderate. Train, but consider staying a rep or two short of failure and keeping the session on the shorter side.";
  else
    advice =
      "Your recovery signals are low. An active recovery day or a full rest day will likely serve you better than a hard session — and sleep is the lever that will move this most.";

  return { score, label, tone, factors, advice };
}
