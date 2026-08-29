import { EXERCISES, canPerform, getExercise } from "./exercises";
import { estimateWorkoutMinutes, estimateWorkingWeight, repSchemeFor, suggestedFrequency } from "./calc";
import type {
  Exercise,
  ExerciseType,
  MovementPattern,
  Muscle,
  PersonalRecord,
  PlanDay,
  Profile,
  SessionKind,
  WeeklyPlan,
  Workout,
  WorkoutExercise,
} from "./types";

/**
 * Plan generation.
 *
 * Two stages: pick a split that matches the user's available days and
 * experience, then fill each session's slots with the best available exercise
 * for that user's equipment, focus muscles, and history.
 *
 * Everything is deterministic — seeded from the profile — because these
 * functions run during render on both server and client, and Math.random()
 * would produce a hydration mismatch.
 */

/* ------------------------------------------------------------------ */
/* Deterministic RNG                                                   */
/* ------------------------------------------------------------------ */

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seedFrom(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/* ------------------------------------------------------------------ */
/* Blueprints                                                          */
/* ------------------------------------------------------------------ */

interface Slot {
  muscle: Muscle;
  prefer?: ExerciseType;
  pattern?: MovementPattern;
}

interface SessionBlueprint {
  key: string;
  name: string;
  kind: SessionKind;
  focus: Muscle[];
  why: string;
  slots: Slot[];
}

const B = {
  fullBodyA: {
    key: "fb-a",
    name: "Full Body A",
    kind: "strength",
    focus: ["quads", "chest", "back"],
    why: "Full-body days give every muscle two to three exposures a week, which is the fastest way to progress on a small number of sessions.",
    slots: [
      { muscle: "quads", prefer: "compound", pattern: "squat" },
      { muscle: "chest", prefer: "compound", pattern: "horizontal_push" },
      { muscle: "back", prefer: "compound", pattern: "horizontal_pull" },
      { muscle: "shoulders", prefer: "isolation" },
      { muscle: "hamstrings" },
      { muscle: "abs", prefer: "core" },
    ],
  },
  fullBodyB: {
    key: "fb-b",
    name: "Full Body B",
    kind: "strength",
    focus: ["hamstrings", "shoulders", "lats"],
    why: "The B day mirrors A with the opposite movement patterns, so nothing gets trained twice in the same way.",
    slots: [
      { muscle: "hamstrings", prefer: "compound", pattern: "hinge" },
      { muscle: "shoulders", prefer: "compound", pattern: "vertical_push" },
      { muscle: "lats", prefer: "compound", pattern: "vertical_pull" },
      { muscle: "chest", prefer: "isolation" },
      { muscle: "biceps" },
      { muscle: "abs", prefer: "core" },
    ],
  },
  fullBodyC: {
    key: "fb-c",
    name: "Full Body C",
    kind: "strength",
    focus: ["glutes", "chest", "triceps"],
    why: "A third variation keeps single-leg and unilateral work in the plan, which is where most people are weakest.",
    slots: [
      { muscle: "glutes", pattern: "lunge" },
      { muscle: "chest", prefer: "compound" },
      { muscle: "back", prefer: "compound" },
      { muscle: "triceps" },
      { muscle: "calves" },
      { muscle: "abs", prefer: "core" },
    ],
  },
  push: {
    key: "push",
    name: "Push",
    kind: "strength",
    focus: ["chest", "shoulders", "triceps"],
    why: "Grouping all the pressing muscles means they are trained hard together and then recover together.",
    slots: [
      { muscle: "chest", prefer: "compound", pattern: "horizontal_push" },
      { muscle: "shoulders", prefer: "compound", pattern: "vertical_push" },
      { muscle: "chest", prefer: "compound" },
      { muscle: "shoulders", prefer: "isolation", pattern: "raise" },
      { muscle: "triceps" },
      { muscle: "triceps" },
    ],
  },
  pull: {
    key: "pull",
    name: "Pull",
    kind: "strength",
    focus: ["back", "lats", "biceps"],
    why: "All the pulling muscles in one session, balanced against your push day so the shoulders stay healthy.",
    slots: [
      { muscle: "lats", prefer: "compound", pattern: "vertical_pull" },
      { muscle: "back", prefer: "compound", pattern: "horizontal_pull" },
      { muscle: "back" },
      { muscle: "shoulders", prefer: "isolation", pattern: "raise" },
      { muscle: "biceps" },
      { muscle: "biceps" },
    ],
  },
  legs: {
    key: "legs",
    name: "Legs",
    kind: "strength",
    focus: ["quads", "hamstrings", "glutes"],
    why: "One hard lower-body day per rotation, ordered heaviest first while you are fresh.",
    slots: [
      { muscle: "quads", prefer: "compound", pattern: "squat" },
      { muscle: "hamstrings", prefer: "compound", pattern: "hinge" },
      { muscle: "quads" },
      { muscle: "hamstrings", prefer: "isolation" },
      { muscle: "glutes" },
      { muscle: "calves" },
    ],
  },
  upperA: {
    key: "upper-a",
    name: "Upper Body Strength",
    kind: "strength",
    focus: ["chest", "back", "shoulders"],
    why: "Upper/lower splits hit each muscle twice a week, which the research consistently favours over once.",
    slots: [
      { muscle: "chest", prefer: "compound", pattern: "horizontal_push" },
      { muscle: "lats", prefer: "compound", pattern: "vertical_pull" },
      { muscle: "shoulders", prefer: "compound", pattern: "vertical_push" },
      { muscle: "back", prefer: "compound", pattern: "horizontal_pull" },
      { muscle: "biceps" },
      { muscle: "triceps" },
    ],
  },
  upperB: {
    key: "upper-b",
    name: "Upper Body Volume",
    kind: "strength",
    focus: ["chest", "lats", "shoulders"],
    why: "The second upper day uses different angles and slightly higher reps so you are not repeating the first.",
    slots: [
      { muscle: "chest", prefer: "compound" },
      { muscle: "back", prefer: "compound", pattern: "horizontal_pull" },
      { muscle: "shoulders", prefer: "isolation", pattern: "raise" },
      { muscle: "lats", prefer: "isolation" },
      { muscle: "triceps" },
      { muscle: "biceps" },
    ],
  },
  lowerA: {
    key: "lower-a",
    name: "Lower Body Strength",
    kind: "strength",
    focus: ["quads", "glutes"],
    why: "Squat-pattern led, because that is where the biggest strength returns are.",
    slots: [
      { muscle: "quads", prefer: "compound", pattern: "squat" },
      { muscle: "hamstrings", prefer: "compound", pattern: "hinge" },
      { muscle: "glutes" },
      { muscle: "quads", prefer: "isolation" },
      { muscle: "calves" },
      { muscle: "abs", prefer: "core" },
    ],
  },
  lowerB: {
    key: "lower-b",
    name: "Lower Body Volume",
    kind: "strength",
    focus: ["hamstrings", "glutes"],
    why: "Hinge-led and single-leg focused, balancing the squat emphasis of your first lower day.",
    slots: [
      { muscle: "hamstrings", prefer: "compound", pattern: "hinge" },
      { muscle: "glutes", pattern: "lunge" },
      { muscle: "quads" },
      { muscle: "hamstrings", prefer: "isolation" },
      { muscle: "calves" },
      { muscle: "abs", prefer: "core" },
    ],
  },
  chestTri: {
    key: "chest-tri",
    name: "Chest + Triceps",
    kind: "strength",
    focus: ["chest", "triceps"],
    why: "The triceps already assist every pressing movement, so training them straight after chest is efficient.",
    slots: [
      { muscle: "chest", prefer: "compound", pattern: "horizontal_push" },
      { muscle: "chest", prefer: "compound" },
      { muscle: "chest", prefer: "isolation" },
      { muscle: "triceps" },
      { muscle: "triceps" },
      { muscle: "abs", prefer: "core" },
    ],
  },
  backBi: {
    key: "back-bi",
    name: "Back + Biceps",
    kind: "strength",
    focus: ["back", "lats", "biceps"],
    why: "Same logic as chest and triceps — the biceps work in every row and pulldown, so they finish the session.",
    slots: [
      { muscle: "lats", prefer: "compound", pattern: "vertical_pull" },
      { muscle: "back", prefer: "compound", pattern: "horizontal_pull" },
      { muscle: "back" },
      { muscle: "biceps" },
      { muscle: "biceps" },
      { muscle: "forearms" },
    ],
  },
  shouldersAbs: {
    key: "shoulders-abs",
    name: "Shoulders + Abs",
    kind: "strength",
    focus: ["shoulders", "abs"],
    why: "A dedicated shoulder day lets you train all three delt heads properly instead of only the front.",
    slots: [
      { muscle: "shoulders", prefer: "compound", pattern: "vertical_push" },
      { muscle: "shoulders", prefer: "isolation", pattern: "raise" },
      { muscle: "shoulders", prefer: "isolation" },
      { muscle: "traps" },
      { muscle: "abs", prefer: "core" },
      { muscle: "obliques", prefer: "core" },
    ],
  },
  cardioCore: {
    key: "cardio",
    name: "Cardio + Core",
    kind: "cardio",
    focus: ["cardio", "abs"],
    why: "Conditioning placed away from your heaviest days so it does not eat into lifting recovery.",
    slots: [
      { muscle: "cardio", prefer: "cardio" },
      { muscle: "abs", prefer: "core" },
      { muscle: "obliques", prefer: "core" },
    ],
  },
  recovery: {
    key: "recovery",
    name: "Active Recovery",
    kind: "recovery",
    focus: ["full_body"],
    why: "Light movement between hard sessions helps you feel better for the next one without adding fatigue.",
    slots: [
      { muscle: "back", prefer: "mobility" },
      { muscle: "quads", prefer: "mobility" },
      { muscle: "cardio", prefer: "cardio" },
    ],
  },
} satisfies Record<string, SessionBlueprint>;

type BlueprintKey = keyof typeof B;

interface Split {
  name: string;
  rationale: string;
  sessions: BlueprintKey[];
}

/** Pick a split from available days, experience, and goal. */
export function chooseSplit(p: Profile): Split {
  const { days } = suggestedFrequency(p);
  const goal = p.primaryGoal;
  const wantsCardio =
    goal === "lose_weight" || goal === "endurance" || p.workoutTypes.includes("cardio");

  if (days <= 2) {
    return {
      name: "Full Body ×2",
      rationale:
        "With two sessions a week, full-body days are clearly the best option — every muscle gets trained twice rather than once every ten days.",
      sessions: ["fullBodyA", "fullBodyB"],
    };
  }

  if (days === 3) {
    if (p.experience === "beginner") {
      return {
        name: "Full Body ×3",
        rationale:
          "As a beginner you recover fast and adapt to frequency, so three full-body days will build strength quicker than splitting muscles up.",
        sessions: ["fullBodyA", "fullBodyB", "fullBodyC"],
      };
    }
    return {
      name: "Push / Pull / Legs",
      rationale:
        "Three days is the classic push-pull-legs rotation: each session groups muscles that already work together, so recovery lines up neatly.",
      sessions: ["push", "pull", "legs"],
    };
  }

  if (days === 4) {
    if (goal === "build_muscle" || goal === "gain_weight") {
      return {
        name: "Upper / Lower ×2",
        rationale:
          "Four days lets us train everything twice a week. For muscle growth, training frequency of two per muscle beats one, so upper/lower is the right structure.",
        sessions: ["upperA", "lowerA", "upperB", "lowerB"],
      };
    }
    if (goal === "get_stronger") {
      return {
        name: "Upper / Lower Strength",
        rationale:
          "Strength responds to heavy, frequent practice on the main lifts. Upper/lower gives you two exposures a week to each of them with enough rest between.",
        sessions: ["upperA", "lowerA", "upperB", "lowerB"],
      };
    }
    return {
      name: "Upper / Lower ×2",
      rationale:
        "Four balanced sessions covering every muscle twice a week, with enough rest days in between to recover properly.",
      sessions: ["upperA", "lowerA", "upperB", "lowerB"],
    };
  }

  if (days === 5) {
    return {
      name: "Body Part Split",
      rationale:
        "Five days gives each major muscle group its own session, so you can bring real volume to each one and still recover.",
      sessions: wantsCardio
        ? ["chestTri", "backBi", "legs", "shouldersAbs", "cardioCore"]
        : ["chestTri", "backBi", "legs", "shouldersAbs", "upperB"],
    };
  }

  return {
    name: "Push / Pull / Legs ×2",
    rationale:
      "Six days is a full push-pull-legs rotation run twice. It is a lot of training — the plan keeps volume per session moderate so it stays sustainable.",
    sessions: ["push", "pull", "legs", "push", "pull", "legs"],
  };
}

/* ------------------------------------------------------------------ */
/* Exercise selection                                                  */
/* ------------------------------------------------------------------ */

const DIFFICULTY_RANK: Record<Exercise["difficulty"], number> = {
  beginner: 0,
  intermediate: 1,
  advanced: 2,
};

function scoreCandidate(ex: Exercise, slot: Slot, p: Profile, rand: number): number {
  let score = 0;

  if (ex.primary.includes(slot.muscle)) score += 10;
  else if (ex.secondary.includes(slot.muscle)) score += 4;
  else return -1;

  if (slot.prefer && ex.type === slot.prefer) score += 6;
  if (slot.prefer && ex.type !== slot.prefer) score -= 3;
  if (slot.pattern && ex.pattern === slot.pattern) score += 7;

  // Do not hand an advanced movement to a beginner.
  const gap = DIFFICULTY_RANK[ex.difficulty] - DIFFICULTY_RANK[p.experience];
  if (gap > 0) score -= gap * 7;
  if (gap < 0) score -= 1;

  if (p.focusMuscles.some((m) => ex.primary.includes(m))) score += 3;

  if (p.workoutTypes.includes("strength") && ex.type === "compound") score += 2;
  if (p.workoutTypes.includes("hypertrophy") && ex.type === "isolation") score += 1;
  if (p.workoutTypes.includes("cardio") && ex.type === "cardio") score += 2;

  // Home training: prefer movements that do not assume a rack.
  if (p.location === "home" && ex.equipment.includes("bodyweight")) score += 2;

  // A little jitter so two people with identical answers do not get an
  // identical plan, and so variations rotate between sessions.
  return score + rand * 2.5;
}

function pickForSlot(
  slot: Slot,
  p: Profile,
  used: Set<string>,
  rng: () => number,
): Exercise | null {
  let best: Exercise | null = null;
  let bestScore = -Infinity;

  for (const ex of EXERCISES) {
    if (used.has(ex.id)) continue;
    if (!canPerform(ex, p.equipment)) continue;
    const s = scoreCandidate(ex, slot, p, rng());
    if (s > bestScore) {
      bestScore = s;
      best = ex;
    }
  }
  return bestScore > 0 ? best : null;
}

function buildWorkout(
  bp: SessionBlueprint,
  p: Profile,
  records: Record<string, PersonalRecord>,
  index: number,
): Workout {
  const rng = mulberry32(seedFrom(`${p.createdAt}:${bp.key}:${index}`));
  const used = new Set<string>();
  const exercises: WorkoutExercise[] = [];

  for (const slot of bp.slots) {
    const ex = pickForSlot(slot, p, used, rng);
    if (!ex) continue;
    used.add(ex.id);
    exercises.push(toWorkoutExercise(ex, p, records, exercises.length));
  }

  // Order compounds first — heavy work belongs at the front of a session.
  exercises.sort((a, b) => {
    const ea = getExercise(a.exerciseId);
    const eb = getExercise(b.exerciseId);
    const rank = (t?: ExerciseType) =>
      t === "compound" ? 0 : t === "cardio" ? 3 : t === "core" ? 2 : t === "mobility" ? 4 : 1;
    return rank(ea?.type) - rank(eb?.type);
  });

  const fitted = fitToTime(exercises, p.sessionMinutes);

  return {
    id: `w-${bp.key}-${index}`,
    name: bp.name,
    kind: bp.kind,
    focus: bp.focus,
    difficulty: p.experience,
    durationMin: estimateWorkoutMinutes(fitted),
    exercises: fitted,
    why: bp.why,
  };
}

export function toWorkoutExercise(
  ex: Exercise,
  p: Profile,
  records: Record<string, PersonalRecord>,
  position: number,
): WorkoutExercise {
  const scheme = repSchemeFor(p.primaryGoal, ex.type, p.experience);
  return {
    uid: `${ex.id}-${position}-${Math.round(p.createdAt % 100000)}`,
    exerciseId: ex.id,
    sets: scheme.sets,
    reps: scheme.reps,
    weightKg: estimateWorkingWeight(ex, p, scheme.reps, records),
    restSec: scheme.restSec,
  };
}

/**
 * Trim a session to fit the user's available time.
 *
 * Drops from the back (isolation work is at the back after sorting), never
 * below three exercises, and only then reduces set counts.
 */
export function fitToTime(exercises: WorkoutExercise[], minutes: number): WorkoutExercise[] {
  const list = [...exercises];
  let guard = 0;

  while (estimateWorkoutMinutes(list) > minutes && list.length > 3 && guard++ < 20) {
    list.pop();
  }
  while (estimateWorkoutMinutes(list) > minutes && guard++ < 40) {
    let trimmed = false;
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].sets > 2) {
        list[i] = { ...list[i], sets: list[i].sets - 1 };
        trimmed = true;
        break;
      }
    }
    if (!trimmed) break;
  }
  return list;
}

/* ------------------------------------------------------------------ */
/* Weekly plan                                                         */
/* ------------------------------------------------------------------ */

export const DOW_LABEL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const DOW_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/**
 * Spread N training days across the week, preferring the user's chosen days
 * and otherwise maximising the gap between sessions.
 */
function assignDays(count: number, preferred: number[]): number[] {
  const chosen = preferred.slice(0, count).sort((a, b) => a - b);
  if (chosen.length === count) return chosen;

  // Fill the rest with the days furthest from anything already chosen.
  const result = [...chosen];
  const all = [1, 2, 3, 4, 5, 6, 0]; // Monday-first default ordering
  while (result.length < count) {
    let bestDay = all.find((d) => !result.includes(d));
    let bestGap = -1;
    for (const d of all) {
      if (result.includes(d)) continue;
      const gap = result.length
        ? Math.min(...result.map((r) => Math.min(Math.abs(r - d), 7 - Math.abs(r - d))))
        : 7;
      if (gap > bestGap) {
        bestGap = gap;
        bestDay = d;
      }
    }
    if (bestDay === undefined) break;
    result.push(bestDay);
  }
  return result.sort((a, b) => a - b);
}

export interface GeneratedPlan {
  plan: WeeklyPlan;
  workouts: Record<string, Workout>;
}

export function generatePlan(p: Profile, records: Record<string, PersonalRecord> = {}): GeneratedPlan {
  const split = chooseSplit(p);
  const workouts: Record<string, Workout> = {};

  const built = split.sessions.map((key, i) => {
    const w = buildWorkout(B[key], p, records, i);
    workouts[w.id] = w;
    return w;
  });

  const trainingDays = assignDays(built.length, p.preferredDays);

  // Anyone training four or more days gets one active-recovery day rather than
  // a week of pure rest — matching the recovery guidance in the app.
  const recoveryWorkout =
    built.length >= 4 ? buildWorkout(B.recovery, p, records, 99) : null;
  if (recoveryWorkout) workouts[recoveryWorkout.id] = recoveryWorkout;

  const restDays = [0, 1, 2, 3, 4, 5, 6].filter((d) => !trainingDays.includes(d));
  const recoveryDay = recoveryWorkout && restDays.length ? restDays[Math.floor(restDays.length / 2)] : null;

  const days: PlanDay[] = [0, 1, 2, 3, 4, 5, 6].map((dow) => {
    const idx = trainingDays.indexOf(dow);
    if (idx !== -1) {
      const w = built[idx];
      return { dow, workoutId: w.id, kind: w.kind, label: w.name };
    }
    if (dow === recoveryDay && recoveryWorkout) {
      return { dow, workoutId: recoveryWorkout.id, kind: "recovery", label: "Active Recovery" };
    }
    return { dow, workoutId: null, kind: "rest", label: "Rest" };
  });

  return {
    plan: {
      splitName: split.name,
      splitRationale: split.rationale,
      days,
      generatedAt: Date.now(),
    },
    workouts,
  };
}

/* ------------------------------------------------------------------ */
/* Adjustments                                                         */
/* ------------------------------------------------------------------ */

/** A shorter version of a session, keeping the highest-value movements. */
export function shortenWorkout(w: Workout, minutes: number): Workout {
  const ranked = [...w.exercises].sort((a, b) => {
    const ea = getExercise(a.exerciseId);
    const eb = getExercise(b.exerciseId);
    const rank = (t?: ExerciseType) => (t === "compound" ? 0 : t === "core" ? 2 : t === "cardio" ? 3 : 1);
    return rank(ea?.type) - rank(eb?.type);
  });
  const fitted = fitToTime(ranked, minutes);
  return {
    ...w,
    id: `${w.id}-short${minutes}`,
    name: `${w.name} (Express)`,
    exercises: fitted,
    durationMin: estimateWorkoutMinutes(fitted),
    why: `Trimmed to about ${minutes} minutes by keeping the compound lifts, which produce most of the result, and cutting accessory work.`,
  };
}

/** Swap one exercise for another, keeping sets/reps sensible for the new movement. */
export function replaceExercise(
  w: Workout,
  uid: string,
  newExerciseId: string,
  p: Profile,
  records: Record<string, PersonalRecord>,
): Workout {
  const ex = getExercise(newExerciseId);
  if (!ex) return w;
  const exercises = w.exercises.map((we) => {
    if (we.uid !== uid) return we;
    const scheme = repSchemeFor(p.primaryGoal, ex.type, p.experience);
    return {
      uid: we.uid,
      exerciseId: ex.id,
      sets: scheme.sets,
      reps: scheme.reps,
      weightKg: estimateWorkingWeight(ex, p, scheme.reps, records),
      restSec: scheme.restSec,
      note: `Swapped in for ${getExercise(we.exerciseId)?.name ?? "another exercise"}.`,
    } satisfies WorkoutExercise;
  });
  return { ...w, exercises, durationMin: estimateWorkoutMinutes(exercises) };
}

/** Which muscle groups have not been trained in the last `days` days. */
export function undertrainedMuscles(
  recent: { focus: Muscle[]; date: string }[],
  days = 7,
): Muscle[] {
  const cutoff = Date.now() - days * 86400000;
  const trained = new Set<Muscle>();
  for (const s of recent) {
    if (new Date(s.date).getTime() >= cutoff) s.focus.forEach((m) => trained.add(m));
  }
  const majors: Muscle[] = ["chest", "back", "quads", "hamstrings", "shoulders", "glutes"];
  return majors.filter((m) => !trained.has(m));
}
