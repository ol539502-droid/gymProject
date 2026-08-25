import { getExercise, MUSCLE_LABEL } from "./exercises";
import { goalTimeline, waterTargetMl } from "./calc";
import { recoveryStatus } from "./adaptive";
import { undertrainedMuscles } from "./planner";
import {
  addDays,
  currentStreak,
  fromISO,
  nutritionTargets,
  nutritionTotals,
  strengthSeries,
  toISO,
  todayISO,
  trackedLifts,
} from "./stats";
import type { AppState, Recommendation } from "./types";

/**
 * The recommendation engine.
 *
 * Every rule here must produce a `why` written in plain language and grounded
 * in something the user actually did. That is the product rule from the spec:
 * never "do this workout" — always "recommended because …".
 */
export function buildRecommendations(state: AppState, now = new Date()): Recommendation[] {
  const recs: Recommendation[] = [];
  const p = state.profile;
  if (!p) return recs;

  const today = todayISO();
  const dow = now.getDay();
  const planDay = state.plan?.days.find((d) => d.dow === dow);
  const trainedToday = state.sessions.some((s) => s.date === today);

  /* ---------------------------------------------------- today's session */
  if (planDay?.workoutId && !trainedToday) {
    const workout = state.workouts[planDay.workoutId];

    // Ground the reason in when those muscles were last trained. Name the
    // muscles that actually overlap, not the whole session focus — otherwise
    // the sentence claims you trained things you did not.
    let why = `${planDay.label} is what your ${state.plan?.splitName} split calls for today.`;
    const lastSame = [...state.sessions]
      .sort((a, b) => b.endedAt - a.endedAt)
      .find((s) => s.focus.some((m) => workout?.focus.includes(m)));

    if (lastSame && workout) {
      const overlap = lastSame.focus.filter((m) => workout.focus.includes(m));
      const overlapNames = overlap.map((m) => MUSCLE_LABEL[m].toLowerCase()).join(" and ");
      const days = Math.floor((now.getTime() - lastSame.endedAt) / 86400000);
      why =
        days >= 2
          ? `You last trained ${overlapNames} ${days} days ago, so those muscles have recovered and are ready to work.`
          : `You trained ${overlapNames} ${days === 0 ? "today" : "yesterday"} — if it still feels sore, move this session back a day.`;
    }

    recs.push({
      id: "today-workout",
      kind: "workout",
      title: `Today: ${planDay.label}`,
      why,
      tone: "primary",
      action: { label: "Start workout", href: `/workout/${planDay.workoutId}` },
      weight: 100,
    });
  }

  /* --------------------------------------------------------- undertrained */
  // Exclude anything today's scheduled session already covers — otherwise the
  // app warns you about a muscle group it is about to train.
  const todaysFocus = planDay?.workoutId ? (state.workouts[planDay.workoutId]?.focus ?? []) : [];
  const missed = undertrainedMuscles(state.sessions.map((s) => ({ focus: s.focus, date: s.date }))).filter(
    (m) => !todaysFocus.includes(m),
  );
  if (missed.length && state.sessions.length >= 2) {
    const names = missed.slice(0, 2).map((m) => MUSCLE_LABEL[m].toLowerCase());
    recs.push({
      id: "undertrained",
      kind: "workout",
      title: `Your ${names.join(" and ")} ${names.length === 1 ? "needs" : "need"} attention`,
      why: `Nothing in the last 7 days has trained ${names.join(" or ")}. Leaving a muscle group untrained for more than a week is where imbalances start.`,
      tone: "warn",
      action: { label: "View weekly plan", href: "/plan" },
      weight: 72,
    });
  }

  /* -------------------------------------------------------------- recovery */
  const recovery = recoveryStatus(state, now);
  const weekSessions = state.sessions.filter((s) => s.endedAt >= now.getTime() - 7 * 86400000);

  if (weekSessions.length >= 4 && recovery.score < 70) {
    recs.push({
      id: "recovery-day",
      kind: "recovery",
      title: "Consider a recovery day tomorrow",
      why: `You have completed ${weekSessions.length} sessions in the last 7 days and your recovery reading is ${recovery.label.toLowerCase()} (${recovery.score}/100). Muscle is built while you recover, not while you train.`,
      tone: "warn",
      action: { label: "Open recovery", href: "/recovery" },
      weight: 84,
    });
  } else if (recovery.score < 45) {
    recs.push({
      id: "recovery-low",
      kind: "recovery",
      title: "Your recovery is running low",
      why: recovery.advice,
      tone: "warn",
      action: { label: "See what is driving it", href: "/recovery" },
      weight: 86,
    });
  }

  if ((p.sleepHours ?? 8) < 6.5) {
    recs.push({
      id: "sleep",
      kind: "recovery",
      title: "Sleep is your limiting factor",
      why: `You reported ${p.sleepHours} hours a night. Below about 7 hours, strength gains and appetite control both suffer measurably — this will hold back everything else you are doing.`,
      tone: "warn",
      weight: 62,
    });
  }

  /* -------------------------------------------------------------- progress */
  for (const liftId of trackedLifts(state.sessions).slice(0, 2)) {
    const series = strengthSeries(state.sessions, liftId);
    if (series.length < 3) continue;
    const first = series[0].value;
    const last = series[series.length - 1].value;
    if (first <= 0) continue;
    const pct = Math.round(((last - first) / first) * 100);
    if (pct >= 5) {
      recs.push({
        id: `progress-${liftId}`,
        kind: "progress",
        title: `Your ${getExercise(liftId)?.name.toLowerCase()} is up ${pct}%`,
        why: `Your estimated one-rep max has gone from ${first.toFixed(1)} kg to ${last.toFixed(1)} kg across ${series.length} logged sessions. That is real, measured progress.`,
        tone: "success",
        action: { label: "See strength charts", href: "/progress" },
        weight: 55,
      });
    } else if (pct <= -5 && series.length >= 4) {
      recs.push({
        id: `regress-${liftId}`,
        kind: "adjustment",
        title: `Your ${getExercise(liftId)?.name.toLowerCase()} has stalled`,
        why: `Estimated max has drifted down ${Math.abs(pct)}% over your last ${series.length} sessions. That usually means recovery, sleep, or calories — not effort.`,
        tone: "warn",
        weight: 66,
      });
    }
  }

  /* ------------------------------------------------------------ adjustment */
  const easyStreak = new Map<string, number>();
  for (const s of [...state.sessions].sort((a, b) => b.endedAt - a.endedAt).slice(0, 3)) {
    for (const e of s.exercises) {
      if (e.skipped || !e.sets.length) continue;
      if (e.sets.every((set) => set.feel === "easy")) {
        easyStreak.set(e.exerciseId, (easyStreak.get(e.exerciseId) ?? 0) + 1);
      }
    }
  }
  const readyToProgress = [...easyStreak.entries()].filter(([, n]) => n >= 3);
  if (readyToProgress.length) {
    const names = readyToProgress.slice(0, 2).map(([id]) => getExercise(id)?.name ?? id);
    recs.push({
      id: "increase-load",
      kind: "adjustment",
      title: "Time to add weight",
      why: `Your last 3 sessions of ${names.join(" and ")} were all completed easily. Your next workout already has the load increased — that is how progressive overload should work.`,
      tone: "success",
      weight: 78,
    });
  }

  /* ------------------------------------------------------------- nutrition */
  const targets = nutritionTargets(state);
  const totals = nutritionTotals(state.nutrition[today]);
  if (targets && totals.kcal > 0) {
    const proteinPct = Math.round((totals.protein / targets.proteinG) * 100);
    if (proteinPct < 70 && now.getHours() >= 15) {
      recs.push({
        id: "protein",
        kind: "nutrition",
        title: `You are ${targets.proteinG - totals.protein}g short on protein`,
        why: `Your ${p.primaryGoal === "lose_weight" ? "fat-loss" : "muscle-building"} target is ${targets.proteinG}g and you have logged ${totals.protein}g today. Protein is the macro that most directly protects and builds muscle.`,
        tone: "warn",
        action: { label: "Log food", href: "/nutrition" },
        weight: 70,
      });
    }
    if (totals.kcal > targets.calories.target * 1.2) {
      recs.push({
        id: "over-calories",
        kind: "nutrition",
        title: "Well above your calorie target today",
        why: `You have logged ${totals.kcal} kcal against a target of ${targets.calories.target}. One day does not undo a week — just get back on target tomorrow rather than trying to compensate.`,
        tone: "info",
        weight: 40,
      });
    }
  }

  /* ------------------------------------------------------------- hydration */
  if (state.settings.notifications.hydration) {
    const water = state.nutrition[today]?.waterMl ?? 0;
    const target = waterTargetMl(p);
    if (now.getHours() >= 14 && water < target * 0.5) {
      recs.push({
        id: "hydration",
        kind: "hydration",
        title: `Hydration is at ${(water / 1000).toFixed(1)}L of ${(target / 1000).toFixed(1)}L`,
        why: `It is past ${now.getHours()}:00 and you are under halfway. Even mild dehydration measurably reduces strength output and makes sessions feel harder than they are.`,
        tone: "info",
        action: { label: "Add water", href: "/nutrition" },
        weight: 48,
      });
    }
  }

  /* ----------------------------------------------------------- consistency */
  const yesterday = toISO(addDays(now, -1));
  const yesterdayPlan = state.plan?.days.find((d) => d.dow === addDays(now, -1).getDay());
  const trainedYesterday = state.sessions.some((s) => s.date === yesterday);
  const streak = currentStreak(state.sessions, now);

  if (yesterdayPlan?.workoutId && !trainedYesterday && !state.skippedDays.includes(yesterday)) {
    recs.push({
      id: "missed-yesterday",
      kind: "consistency",
      title: `You missed ${yesterdayPlan.label} yesterday`,
      why: "One missed session changes nothing over a month — but two in a row is how plans quietly fall apart. We can move it to a free day this week instead of dropping it.",
      tone: "warn",
      action: { label: "Reschedule it", href: "/plan" },
      weight: 82,
    });
  }

  if (streak >= 3 && !trainedToday && planDay?.workoutId) {
    recs.push({
      id: "streak",
      kind: "consistency",
      title: `You have a ${streak}-day streak going`,
      why: `You have trained ${streak} days in a row. Today's session keeps it alive — and consistency is the single strongest predictor of long-term results.`,
      tone: "success",
      weight: 58,
    });
  }

  /* --------------------------------------------------------- weight trend */
  if (state.weights.length >= 3) {
    const sorted = [...state.weights].sort((a, b) => a.date.localeCompare(b.date));
    const recentW = sorted.filter((w) => fromISO(w.date).getTime() >= now.getTime() - 21 * 86400000);
    if (recentW.length >= 3) {
      const first = recentW[0];
      const last = recentW[recentW.length - 1];
      const weeks = Math.max(1, (fromISO(last.date).getTime() - fromISO(first.date).getTime()) / (7 * 86400000));
      const perWeek = (last.kg - first.kg) / weeks;
      const timeline = goalTimeline(p);

      if (timeline.direction === "lose" && perWeek > -0.05) {
        recs.push({
          id: "weight-stall",
          kind: "progress",
          title: "Your weight has not moved in three weeks",
          why: `You are averaging ${perWeek >= 0 ? "+" : ""}${perWeek.toFixed(2)} kg per week against a target of ${timeline.ratePerWeekKg.toFixed(2)} kg. The usual cause is calories creeping up rather than anything to do with training — worth logging food closely for a week.`,
          tone: "info",
          action: { label: "Review nutrition", href: "/nutrition" },
          weight: 68,
        });
      } else if (timeline.direction === "lose" && perWeek < timeline.ratePerWeekKg * 1.6) {
        recs.push({
          id: "weight-fast",
          kind: "progress",
          title: "You are losing weight faster than planned",
          why: `You are averaging ${perWeek.toFixed(2)} kg per week, above the ${Math.abs(timeline.ratePerWeekKg).toFixed(2)} kg we recommend. Faster is not better here — beyond about 0.75% of bodyweight a week, more of the loss comes from muscle.`,
          tone: "warn",
          weight: 76,
        });
      } else if (timeline.direction === "lose" && perWeek < -0.05) {
        recs.push({
          id: "weight-on-track",
          kind: "progress",
          title: "Weight loss is tracking well",
          why: `You are averaging ${perWeek.toFixed(2)} kg per week, right in the range that preserves muscle while losing fat.`,
          tone: "success",
          weight: 50,
        });
      }
    }
  }

  if (state.weights.length && state.weights.every((w) => fromISO(w.date).getTime() < now.getTime() - 10 * 86400000)) {
    recs.push({
      id: "log-weight",
      kind: "progress",
      title: "No weight logged in over a week",
      why: "Weight fluctuates daily, so the trend only becomes readable with regular entries. Once or twice a week is enough.",
      tone: "info",
      action: { label: "Log weight", href: "/progress" },
      weight: 44,
    });
  }

  /* ------------------------------------------------------------- rest day */
  if (planDay && !planDay.workoutId && planDay.kind === "rest" && !trainedToday) {
    recs.push({
      id: "rest-day",
      kind: "recovery",
      title: "Today is a rest day",
      why: "Rest days are part of the plan, not a break from it. Your body adapts to training during recovery — a walk and good sleep will do more for tomorrow's session than extra work today.",
      tone: "info",
      weight: 46,
    });
  }

  return recs
    .filter((r) => !state.dismissedRecs.includes(r.id))
    .sort((a, b) => b.weight - a.weight);
}
