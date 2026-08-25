/**
 * Domain types for the whole platform.
 *
 * Everything here is plain data — serialisable to JSON with no class
 * instances, no Date objects, no functions. That is deliberate: the entire
 * AppState round-trips through `JSON.stringify` today (localStorage) and can
 * be swapped for a real API/database later without touching a single
 * component. Dates are stored as ISO day strings ("2026-08-21") or epoch ms.
 */

export type ISODay = string; // "2026-08-21"

export type Units = "metric" | "imperial";
export type Gender = "male" | "female" | "other";
export type Experience = "beginner" | "intermediate" | "advanced";

export type GoalKey =
  | "lose_weight"
  | "build_muscle"
  | "gain_weight"
  | "get_stronger"
  | "endurance"
  | "general_fitness"
  | "maintain";

export type TrainingLocation = "gym" | "home" | "both";

export type EquipmentKey =
  | "full_gym"
  | "dumbbells"
  | "barbell"
  | "machines"
  | "cables"
  | "bands"
  | "pullup_bar"
  | "kettlebell"
  | "bench"
  | "bodyweight";

export type Muscle =
  | "chest"
  | "back"
  | "lats"
  | "traps"
  | "shoulders"
  | "biceps"
  | "triceps"
  | "forearms"
  | "abs"
  | "obliques"
  | "quads"
  | "hamstrings"
  | "glutes"
  | "calves"
  | "cardio"
  | "full_body";

export type ExerciseType = "compound" | "isolation" | "cardio" | "mobility" | "core";
export type Difficulty = "beginner" | "intermediate" | "advanced";
export type MovementPattern =
  | "horizontal_push"
  | "vertical_push"
  | "horizontal_pull"
  | "vertical_pull"
  | "squat"
  | "hinge"
  | "lunge"
  | "carry"
  | "curl"
  | "extension"
  | "raise"
  | "core"
  | "cardio";

export type ActivityLevel = "sedentary" | "light" | "moderate" | "active" | "very_active";
export type DietKey =
  | "no_preference"
  | "vegetarian"
  | "vegan"
  | "pescatarian"
  | "halal"
  | "kosher"
  | "low_carb"
  | "mediterranean";

export type WorkoutType = "strength" | "hypertrophy" | "cardio" | "hiit" | "mobility";

/* ------------------------------------------------------------------ */
/* Profile                                                             */
/* ------------------------------------------------------------------ */

export interface Profile {
  name: string;
  age: number;
  gender: Gender;
  heightCm: number;
  weightKg: number;
  targetWeightKg: number;

  experience: Experience;
  trainingMonths: number;

  primaryGoal: GoalKey;
  secondaryGoal: GoalKey | null;

  daysPerWeek: number;
  sessionMinutes: number;
  /** 0 = Sunday … 6 = Saturday */
  preferredDays: number[];
  location: TrainingLocation;
  equipment: EquipmentKey[];
  workoutTypes: WorkoutType[];
  focusMuscles: Muscle[];

  activityLevel: ActivityLevel;
  dailySteps: number;
  sleepHours: number;

  diet: DietKey;
  avoidFoods: string[];
  allergies: string[];
  mealsPerDay: number;

  /** Free-text lifestyle note the assistant and recommendation engine can read. */
  notes: string;

  createdAt: number;
  updatedAt: number;
}

/* ------------------------------------------------------------------ */
/* Exercises                                                           */
/* ------------------------------------------------------------------ */

export interface Exercise {
  id: string;
  name: string;
  primary: Muscle[];
  secondary: Muscle[];
  equipment: EquipmentKey[];
  type: ExerciseType;
  pattern: MovementPattern;
  difficulty: Difficulty;
  /** Bodyweight multiplier used to seed a starting working weight. */
  loadFactor: number;
  /** Whether a numeric load applies at all (pull-ups/planks are bodyweight). */
  loaded: boolean;
  unilateral?: boolean;
  instructions: string[];
  formTips: string[];
  mistakes: string[];
  /** MET value, used for the calorie estimate. */
  met: number;
}

/* ------------------------------------------------------------------ */
/* Plan + workouts                                                     */
/* ------------------------------------------------------------------ */

export interface PlannedSet {
  reps: number;
  /** kg, null for bodyweight-only movements. */
  weightKg: number | null;
}

export interface WorkoutExercise {
  /** Stable per-workout id so swaps/reorders do not collide. */
  uid: string;
  exerciseId: string;
  sets: number;
  reps: number;
  /** Recommended working weight in kg, null for unloaded movements. */
  weightKg: number | null;
  restSec: number;
  note?: string;
}

export type SessionKind = "strength" | "cardio" | "recovery" | "rest";

export interface Workout {
  id: string;
  name: string;
  kind: SessionKind;
  /** Muscles this session is built around. */
  focus: Muscle[];
  durationMin: number;
  difficulty: Difficulty;
  exercises: WorkoutExercise[];
  /** Human-readable reason this session exists in the plan. */
  why: string;
}

export interface PlanDay {
  /** 0 = Sunday … 6 = Saturday */
  dow: number;
  workoutId: string | null;
  kind: SessionKind;
  label: string;
}

export interface WeeklyPlan {
  /** e.g. "Push / Pull / Legs" — shown to the user as the split name. */
  splitName: string;
  splitRationale: string;
  days: PlanDay[];
  generatedAt: number;
}

/* ------------------------------------------------------------------ */
/* Logged training                                                     */
/* ------------------------------------------------------------------ */

export type SetFeel = "easy" | "good" | "hard";

export interface LoggedSet {
  reps: number;
  weightKg: number | null;
  feel: SetFeel;
  completedAt: number;
}

export interface LoggedExercise {
  uid: string;
  exerciseId: string;
  sets: LoggedSet[];
  skipped: boolean;
}

export interface SessionLog {
  id: string;
  workoutId: string;
  workoutName: string;
  focus: Muscle[];
  date: ISODay;
  startedAt: number;
  endedAt: number;
  durationSec: number;
  exercises: LoggedExercise[];
  /** Estimated kcal burned. */
  calories: number;
  /** 0–100 completion + effort composite. */
  score: number;
  volumeKg: number;
  prsHit: string[];
}

export interface PersonalRecord {
  exerciseId: string;
  /** Best single-set weight (kg) or best reps for unloaded movements. */
  value: number;
  reps: number;
  /** Estimated 1RM from the record set, kg. Null for unloaded. */
  e1rm: number | null;
  date: ISODay;
}

/* ------------------------------------------------------------------ */
/* Body tracking                                                       */
/* ------------------------------------------------------------------ */

export interface WeightEntry {
  date: ISODay;
  kg: number;
  note?: string;
}

export type MeasurementKey =
  | "waist"
  | "chest"
  | "leftArm"
  | "rightArm"
  | "hips"
  | "thigh"
  | "shoulders"
  | "neck"
  | "calf";

export interface MeasurementEntry {
  date: ISODay;
  values: Partial<Record<MeasurementKey, number>>; // cm
}

export interface ProgressPhoto {
  id: string;
  date: ISODay;
  /** data: URI. Never leaves the browser. */
  dataUrl: string;
  label: string;
}

/* ------------------------------------------------------------------ */
/* Nutrition                                                           */
/* ------------------------------------------------------------------ */

export type MealSlot = "breakfast" | "lunch" | "dinner" | "snack";

export interface Food {
  id: string;
  name: string;
  /** Per serving. */
  serving: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  tags: string[];
  diets: DietKey[];
}

export interface FoodEntry {
  id: string;
  foodId: string;
  /** Snapshot so edits to the food DB never rewrite history. */
  name: string;
  slot: MealSlot;
  servings: number;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  loggedAt: number;
}

export interface DayNutrition {
  entries: FoodEntry[];
  waterMl: number;
}

export interface MealRecipe {
  id: string;
  name: string;
  slot: MealSlot;
  tags: string[];
  diets: DietKey[];
  goals: GoalKey[];
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  prepMin: number;
  ingredients: string[];
  steps: string[];
}

/* ------------------------------------------------------------------ */
/* Goals + achievements                                                */
/* ------------------------------------------------------------------ */

export type GoalMetric =
  | "body_weight"
  | "lift_1rm"
  | "reps"
  | "weekly_sessions"
  | "distance_km"
  | "streak_days"
  | "custom";

export interface UserGoal {
  id: string;
  title: string;
  metric: GoalMetric;
  /** For lift/reps goals, which exercise. */
  exerciseId?: string;
  startValue: number;
  currentValue: number;
  targetValue: number;
  unit: string;
  deadline: ISODay | null;
  createdAt: number;
  completedAt: number | null;
  history: { date: ISODay; value: number }[];
}

export interface Achievement {
  id: string;
  name: string;
  description: string;
  tier: "bronze" | "silver" | "gold";
}

export interface UnlockedAchievement {
  id: string;
  unlockedAt: number;
  /** Set while the celebration has not been shown yet. */
  seen: boolean;
}

/* ------------------------------------------------------------------ */
/* Assistant + settings                                                */
/* ------------------------------------------------------------------ */

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  /** Rendered as tappable follow-ups under the bubble. */
  suggestions?: string[];
  /** An action the assistant actually performed on the user's data. */
  action?: { label: string; href?: string };
  /** Awaiting the knowledge fallback. Rendered as a researching state. */
  pending?: boolean;
  /** Set when the answer came from cited web sources rather than the local
   *  engine, so the UI can label it honestly instead of passing it off as
   *  personalised advice. */
  sourced?: boolean;
  citations?: { source: string; host: string }[];
  at: number;
}

export interface Settings {
  units: Units;
  theme: "dark" | "light";
  notifications: {
    workoutReminders: boolean;
    hydration: boolean;
    weeklySummary: boolean;
    milestones: boolean;
  };
  /** Progress photos hidden behind an explicit reveal. */
  privatePhotos: boolean;
  /** Rest-timer chime. Off by default is wrong for a gym app, but it must be
   *  the user's choice — §11 of the animation spec requires sound be opt-in
   *  controllable rather than unconditional. */
  sounds: boolean;
  weekStartsOn: 0 | 1;
  /** Let the coach answer general fitness questions from cited web sources.
   *  Off by default and deliberately so: everything else in this app is
   *  computed on-device, and turning this on is the one thing that sends a
   *  user's typed question to a third party. That is their call to make, not
   *  a default to inherit. */
  webKnowledge: boolean;
}

export interface Recommendation {
  id: string;
  kind: "workout" | "recovery" | "progress" | "nutrition" | "adjustment" | "hydration" | "consistency";
  title: string;
  /** The rule of the platform: never show advice without its reason. */
  why: string;
  tone: "primary" | "info" | "warn" | "success";
  action?: { label: string; href: string };
  /** Higher sorts first. */
  weight: number;
}

/* ------------------------------------------------------------------ */
/* Root state                                                          */
/* ------------------------------------------------------------------ */

export interface AppState {
  version: number;
  profile: Profile | null;
  plan: WeeklyPlan | null;
  workouts: Record<string, Workout>;
  sessions: SessionLog[];
  weights: WeightEntry[];
  measurements: MeasurementEntry[];
  photos: ProgressPhoto[];
  nutrition: Record<ISODay, DayNutrition>;
  records: Record<string, PersonalRecord>;
  goals: UserGoal[];
  achievements: UnlockedAchievement[];
  chat: ChatMessage[];
  settings: Settings;
  dismissedRecs: string[];
  /** Set of ISO days the user explicitly skipped, so the planner can reshuffle. */
  skippedDays: ISODay[];
}
