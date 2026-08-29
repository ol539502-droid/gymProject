import { currentStreak, startOfWeek, addDays, fromISO, longestStreak } from "./stats";
import type { Achievement, AppState } from "./types";

export const ACHIEVEMENTS: Achievement[] = [
  { id: "first-workout", name: "First Workout", description: "Completed your first workout.", tier: "bronze" },
  { id: "ten-workouts", name: "10 Workouts", description: "Completed 10 workouts.", tier: "bronze" },
  { id: "twenty-five-workouts", name: "25 Workouts", description: "Completed 25 workouts.", tier: "silver" },
  { id: "fifty-workouts", name: "50 Workouts", description: "Completed 50 workouts.", tier: "gold" },
  { id: "streak-3", name: "3 Day Streak", description: "Trained three days in a row.", tier: "bronze" },
  { id: "streak-7", name: "7 Day Streak", description: "Trained consistently for 7 days.", tier: "silver" },
  { id: "streak-14", name: "14 Day Streak", description: "Two full weeks without missing a day.", tier: "gold" },
  { id: "first-pr", name: "New PR", description: "Set your first personal record.", tier: "bronze" },
  { id: "five-prs", name: "Record Breaker", description: "Set five personal records.", tier: "silver" },
  { id: "perfect-week", name: "Perfect Week", description: "Completed every planned session in a week.", tier: "silver" },
  { id: "thirty-day", name: "30 Day Consistency", description: "Stayed active across a 30 day stretch.", tier: "gold" },
  { id: "volume-100k", name: "100 Tonnes", description: "Lifted 100,000 kg in total.", tier: "gold" },
  { id: "hydrated", name: "Well Hydrated", description: "Hit your water target five days running.", tier: "bronze" },
  { id: "halfway", name: "Halfway There", description: "Reached the midpoint of your weight goal.", tier: "silver" },
  { id: "goal-crushed", name: "Goal Crushed", description: "Completed one of your goals.", tier: "gold" },
  { id: "early-bird", name: "Early Bird", description: "Finished a workout before 7am.", tier: "bronze" },
  { id: "nutrition-week", name: "Tracked a Week", description: "Logged food on seven different days.", tier: "bronze" },
];

export const ACHIEVEMENT_BY_ID: Record<string, Achievement> = Object.fromEntries(
  ACHIEVEMENTS.map((a) => [a.id, a]),
);

/**
 * Which achievements the state now qualifies for.
 * Pure — the caller diffs against what is already unlocked.
 */
export function qualifyingAchievements(state: AppState): string[] {
  const earned: string[] = [];
  const s = state.sessions;

  if (s.length >= 1) earned.push("first-workout");
  if (s.length >= 10) earned.push("ten-workouts");
  if (s.length >= 25) earned.push("twenty-five-workouts");
  if (s.length >= 50) earned.push("fifty-workouts");

  const streak = Math.max(currentStreak(s), longestStreak(s));
  if (streak >= 3) earned.push("streak-3");
  if (streak >= 7) earned.push("streak-7");
  if (streak >= 14) earned.push("streak-14");

  const prCount = Object.keys(state.records).length;
  if (prCount >= 1) earned.push("first-pr");
  if (prCount >= 5) earned.push("five-prs");

  const totalVolume = s.reduce((t, x) => t + x.volumeKg, 0);
  if (totalVolume >= 100000) earned.push("volume-100k");

  if (s.some((x) => new Date(x.endedAt).getHours() < 7)) earned.push("early-bird");

  // Perfect week: every planned session completed in the current or previous week.
  const planned = state.plan?.days.filter((d) => d.workoutId && d.kind !== "recovery").length ?? 0;
  if (planned > 0) {
    for (const offset of [0, 1]) {
      const start = addDays(startOfWeek(new Date(), state.settings.weekStartsOn), -7 * offset);
      const end = addDays(start, 7);
      const done = s.filter((x) => {
        const t = fromISO(x.date).getTime();
        return t >= start.getTime() && t < end.getTime();
      }).length;
      if (done >= planned) {
        earned.push("perfect-week");
        break;
      }
    }
  }

  // 30 day consistency: at least 12 sessions inside the last 30 days.
  const cutoff = Date.now() - 30 * 86400000;
  if (s.filter((x) => x.endedAt >= cutoff).length >= 12) earned.push("thirty-day");

  const loggedDays = Object.values(state.nutrition).filter((d) => d.entries.length > 0).length;
  if (loggedDays >= 7) earned.push("nutrition-week");

  const hydratedDays = Object.entries(state.nutrition)
    .filter(([, d]) => d.waterMl >= 2000)
    .map(([day]) => day)
    .sort();
  let run = 0;
  let best = 0;
  let prev: string | null = null;
  for (const day of hydratedDays) {
    run = prev && Math.round((fromISO(day).getTime() - fromISO(prev).getTime()) / 86400000) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = day;
  }
  if (best >= 5) earned.push("hydrated");

  // Halfway to the weight goal.
  const p = state.profile;
  if (p && state.weights.length) {
    const sorted = [...state.weights].sort((a, b) => a.date.localeCompare(b.date));
    const start = sorted[0].kg;
    const current = sorted[sorted.length - 1].kg;
    const total = p.targetWeightKg - start;
    if (Math.abs(total) > 0.5) {
      const progress = (current - start) / total;
      if (progress >= 0.5) earned.push("halfway");
    }
  }

  if (state.goals.some((g) => g.completedAt)) earned.push("goal-crushed");

  return earned;
}
