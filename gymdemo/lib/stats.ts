import { getExercise } from "./exercises";
import { e1rm, goalCalories, macroTargets } from "./calc";
import type { AppState, DayNutrition, ISODay, SessionLog, WeightEntry } from "./types";

/* ------------------------------------------------------------------ */
/* Dates                                                               */
/* ------------------------------------------------------------------ */

/** Local-time ISO day. Never use toISOString() — it shifts across midnight in most timezones. */
export function toISO(d: Date): ISODay {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function fromISO(s: ISODay): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function todayISO(): ISODay {
  return toISO(new Date());
}

export function addDays(d: Date, n: number): Date {
  const copy = new Date(d);
  copy.setDate(copy.getDate() + n);
  return copy;
}

export function daysBetween(a: ISODay, b: ISODay): number {
  return Math.round((fromISO(b).getTime() - fromISO(a).getTime()) / 86400000);
}

export function startOfWeek(d: Date, weekStartsOn: 0 | 1 = 1): Date {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diff = (copy.getDay() - weekStartsOn + 7) % 7;
  copy.setDate(copy.getDate() - diff);
  return copy;
}

export function formatDay(s: ISODay): string {
  return fromISO(s).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function formatDuration(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h) return `${h}h ${m}m`;
  const s = Math.floor(sec % 60);
  return m ? `${m}m ${s}s` : `${s}s`;
}

export function formatClock(sec: number): string {
  const m = Math.floor(Math.max(0, sec) / 60);
  const s = Math.floor(Math.max(0, sec) % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function greeting(d = new Date()): string {
  const h = d.getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

/* ------------------------------------------------------------------ */
/* Training stats                                                      */
/* ------------------------------------------------------------------ */

/**
 * Consecutive-day training streak, counted back from today.
 * Today not yet trained does not break the streak — yesterday does.
 */
export function currentStreak(sessions: SessionLog[], today = new Date()): number {
  if (!sessions.length) return 0;
  const days = new Set(sessions.map((s) => s.date));
  let streak = 0;
  let cursor = new Date(today);

  if (!days.has(toISO(cursor))) cursor = addDays(cursor, -1);
  while (days.has(toISO(cursor))) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export function longestStreak(sessions: SessionLog[]): number {
  const days = [...new Set(sessions.map((s) => s.date))].sort();
  let best = 0;
  let run = 0;
  let prev: ISODay | null = null;
  for (const d of days) {
    run = prev && daysBetween(prev, d) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

export function sessionVolume(s: SessionLog): number {
  return s.exercises.reduce(
    (t, e) => t + e.sets.reduce((st, set) => st + (set.weightKg ?? 0) * set.reps, 0),
    0,
  );
}

export interface TrainingTotals {
  workouts: number;
  minutes: number;
  volumeKg: number;
  sets: number;
  calories: number;
  streak: number;
  longest: number;
}

export function trainingTotals(sessions: SessionLog[]): TrainingTotals {
  return {
    workouts: sessions.length,
    minutes: Math.round(sessions.reduce((t, s) => t + s.durationSec, 0) / 60),
    volumeKg: Math.round(sessions.reduce((t, s) => t + s.volumeKg, 0)),
    sets: sessions.reduce((t, s) => t + s.exercises.reduce((x, e) => x + e.sets.length, 0), 0),
    calories: sessions.reduce((t, s) => t + s.calories, 0),
    streak: currentStreak(sessions),
    longest: longestStreak(sessions),
  };
}

export interface Point {
  label: string;
  value: number;
  /** Raw ISO day, for tooltips and sorting. */
  key: string;
}

/** Sessions per week for the last `weeks` weeks, oldest first. */
export function sessionsPerWeek(sessions: SessionLog[], weeks = 8, weekStartsOn: 0 | 1 = 1): Point[] {
  const out: Point[] = [];
  const thisWeek = startOfWeek(new Date(), weekStartsOn);
  for (let i = weeks - 1; i >= 0; i--) {
    const start = addDays(thisWeek, -7 * i);
    const end = addDays(start, 7);
    const count = sessions.filter((s) => {
      const t = fromISO(s.date).getTime();
      return t >= start.getTime() && t < end.getTime();
    }).length;
    out.push({
      label: start.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
      value: count,
      key: toISO(start),
    });
  }
  return out;
}

/** Total tonnage per week — the cleanest single measure of training volume. */
export function volumePerWeek(sessions: SessionLog[], weeks = 8, weekStartsOn: 0 | 1 = 1): Point[] {
  const thisWeek = startOfWeek(new Date(), weekStartsOn);
  const out: Point[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const start = addDays(thisWeek, -7 * i);
    const end = addDays(start, 7);
    const vol = sessions
      .filter((s) => {
        const t = fromISO(s.date).getTime();
        return t >= start.getTime() && t < end.getTime();
      })
      .reduce((t, s) => t + s.volumeKg, 0);
    out.push({
      label: start.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
      value: Math.round(vol),
      key: toISO(start),
    });
  }
  return out;
}

/** Best estimated 1RM per session for one exercise, oldest first. */
export function strengthSeries(sessions: SessionLog[], exerciseId: string): Point[] {
  return [...sessions]
    .sort((a, b) => a.endedAt - b.endedAt)
    .map((s) => {
      const entry = s.exercises.find((e) => e.exerciseId === exerciseId && !e.skipped);
      if (!entry?.sets.length) return null;
      const best = Math.max(
        ...entry.sets.map((set) => (set.weightKg ? e1rm(set.weightKg, set.reps) : 0)),
      );
      if (!best) return null;
      return { label: formatDay(s.date), value: Math.round(best * 10) / 10, key: s.date };
    })
    .filter((p): p is Point => p !== null);
}

/** Which exercises the user has enough history on to chart. */
export function trackedLifts(sessions: SessionLog[], min = 2): string[] {
  const counts = new Map<string, number>();
  for (const s of sessions) {
    for (const e of s.exercises) {
      if (e.skipped || !e.sets.some((x) => x.weightKg)) continue;
      counts.set(e.exerciseId, (counts.get(e.exerciseId) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .filter(([, c]) => c >= min)
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id);
}

export function weightSeries(weights: WeightEntry[]): Point[] {
  return [...weights]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((w) => ({ label: formatDay(w.date), value: w.kg, key: w.date }));
}

/** Rolling average, used to smooth day-to-day water-weight noise. */
export function movingAverage(points: Point[], window = 7): Point[] {
  return points.map((p, i) => {
    const from = Math.max(0, i - window + 1);
    const slice = points.slice(from, i + 1);
    const avg = slice.reduce((t, x) => t + x.value, 0) / slice.length;
    return { ...p, value: Math.round(avg * 100) / 100 };
  });
}

/* ------------------------------------------------------------------ */
/* Consistency                                                         */
/* ------------------------------------------------------------------ */

export interface Consistency {
  planned: number;
  completed: number;
  pct: number;
  weeks: number;
}

export function consistency(state: AppState, weeks = 4, weekStartsOn: 0 | 1 = 1): Consistency {
  const perWeek = state.plan?.days.filter((d) => d.workoutId).length ?? state.profile?.daysPerWeek ?? 0;
  const start = addDays(startOfWeek(new Date(), weekStartsOn), -7 * (weeks - 1));
  const completed = state.sessions.filter((s) => fromISO(s.date).getTime() >= start.getTime()).length;
  const planned = perWeek * weeks;
  return {
    planned,
    completed,
    pct: planned ? Math.min(100, Math.round((completed / planned) * 100)) : 0,
    weeks,
  };
}

/* ------------------------------------------------------------------ */
/* Nutrition                                                           */
/* ------------------------------------------------------------------ */

export const EMPTY_DAY: DayNutrition = { entries: [], waterMl: 0 };

export interface NutritionTotals {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

export function nutritionTotals(day: DayNutrition | undefined): NutritionTotals {
  const entries = day?.entries ?? [];
  return {
    kcal: Math.round(entries.reduce((t, e) => t + e.kcal, 0)),
    protein: Math.round(entries.reduce((t, e) => t + e.protein, 0)),
    carbs: Math.round(entries.reduce((t, e) => t + e.carbs, 0)),
    fat: Math.round(entries.reduce((t, e) => t + e.fat, 0)),
  };
}

export function nutritionTargets(state: AppState) {
  if (!state.profile) return null;
  const cals = goalCalories(state.profile);
  return { ...macroTargets(state.profile, cals.target), calories: cals };
}

/* ------------------------------------------------------------------ */
/* Weekly summary                                                      */
/* ------------------------------------------------------------------ */

export interface WeeklySummary {
  weekStart: ISODay;
  weekLabel: string;
  sessions: number;
  plannedSessions: number;
  minutes: number;
  volumeKg: number;
  volumeDeltaPct: number | null;
  activeDays: number;
  weightDeltaKg: number | null;
  prs: string[];
  wins: string[];
  improvements: string[];
  nextWeek: string;
}

export function weeklySummary(state: AppState, offsetWeeks = 0, weekStartsOn: 0 | 1 = 1): WeeklySummary {
  const start = addDays(startOfWeek(new Date(), weekStartsOn), -7 * offsetWeeks);
  const end = addDays(start, 7);
  const prevStart = addDays(start, -7);

  const inRange = (s: SessionLog, a: Date, b: Date) => {
    const t = fromISO(s.date).getTime();
    return t >= a.getTime() && t < b.getTime();
  };

  const week = state.sessions.filter((s) => inRange(s, start, end));
  const prev = state.sessions.filter((s) => inRange(s, prevStart, start));

  const volume = week.reduce((t, s) => t + s.volumeKg, 0);
  const prevVolume = prev.reduce((t, s) => t + s.volumeKg, 0);
  const volumeDeltaPct = prevVolume > 0 ? Math.round(((volume - prevVolume) / prevVolume) * 100) : null;

  const activeDays = new Set(week.map((s) => s.date)).size;
  const planned = state.plan?.days.filter((d) => d.workoutId && d.kind !== "recovery").length ?? 0;

  const weightsInWeek = state.weights
    .filter((w) => {
      const t = fromISO(w.date).getTime();
      return t >= start.getTime() && t < end.getTime();
    })
    .sort((a, b) => a.date.localeCompare(b.date));
  const weightDeltaKg =
    weightsInWeek.length >= 2
      ? Math.round((weightsInWeek[weightsInWeek.length - 1].kg - weightsInWeek[0].kg) * 10) / 10
      : null;

  const prs = week.flatMap((s) => s.prsHit);

  const wins: string[] = [];
  const improvements: string[] = [];

  if (week.length >= planned && planned > 0) wins.push(`You completed all ${planned} planned sessions.`);
  else if (week.length > 0) wins.push(`You trained ${week.length} time${week.length === 1 ? "" : "s"}.`);

  if (volumeDeltaPct !== null && volumeDeltaPct > 3)
    wins.push(`Total training volume rose ${volumeDeltaPct}% over the previous week.`);
  if (prs.length) wins.push(`${prs.length} personal record${prs.length === 1 ? "" : "s"} set.`);
  if (activeDays >= 5) wins.push(`${activeDays} active days — excellent consistency.`);

  if (planned > 0 && week.length < planned)
    improvements.push(`${planned - week.length} planned session${planned - week.length === 1 ? "" : "s"} were missed.`);
  if (volumeDeltaPct !== null && volumeDeltaPct < -10)
    improvements.push(`Volume fell ${Math.abs(volumeDeltaPct)}% — worth checking whether that was intentional.`);

  const waterDays = Object.entries(state.nutrition).filter(([d, v]) => {
    const t = fromISO(d).getTime();
    return t >= start.getTime() && t < end.getTime() && v.waterMl > 0;
  }).length;
  if (waterDays < 3 && state.settings.notifications.hydration)
    improvements.push("Hydration was logged on fewer than three days, so we have limited data there.");

  if (!improvements.length) improvements.push("Nothing stands out as a problem — keep doing what you are doing.");
  if (!wins.length) wins.push("No sessions logged this week. The best week to restart is this one.");

  let nextWeek: string;
  if (week.length === 0)
    nextWeek = "Start with a single session. Getting back in beats trying to make up for a missed week.";
  else if (planned > 0 && week.length >= planned)
    nextWeek =
      "Repeat the same schedule and aim to add a small amount of weight or one extra rep on your main lifts.";
  else nextWeek = "Aim to hit every planned session. Consistency is worth more than any individual workout.";

  return {
    weekStart: toISO(start),
    weekLabel: `${start.toLocaleDateString(undefined, { month: "short", day: "numeric" })} – ${addDays(end, -1).toLocaleDateString(undefined, { month: "short", day: "numeric" })}`,
    sessions: week.length,
    plannedSessions: planned,
    minutes: Math.round(week.reduce((t, s) => t + s.durationSec, 0) / 60),
    volumeKg: Math.round(volume),
    volumeDeltaPct,
    activeDays,
    weightDeltaKg,
    prs: [...new Set(prs)].map((id) => getExercise(id)?.name ?? id),
    wins,
    improvements,
    nextWeek,
  };
}
