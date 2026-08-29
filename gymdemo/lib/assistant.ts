import { EXERCISES, MUSCLE_LABEL, findAlternatives, getExercise } from "./exercises";
import { GOAL_LABEL, goalCalories, goalTimeline, macroTargets, suggestedFrequency, waterTargetMl } from "./calc";
import { recoveryStatus } from "./adaptive";
import { recommendedMeals } from "./foods";
import {
  currentStreak,
  fromISO,
  nutritionTotals,
  strengthSeries,
  todayISO,
  trackedLifts,
  trainingTotals,
} from "./stats";
import type { AppState, Muscle } from "./types";

/**
 * The in-app fitness assistant.
 *
 * This is a deterministic intent engine, not a language model — it recognises
 * what the user is asking and answers using their own profile, plan, and
 * logged history. That is a deliberate choice: every answer is traceable to
 * real data in the app, and it works with no network and no API key.
 *
 * Safety rule: anything mentioning pain, injury, illness, pregnancy or
 * medication short-circuits to a referral before any other intent runs.
 */

export interface AssistantReply {
  text: string;
  /** Which intent produced this. "fallback" means nothing matched. */
  intent?: string;
  suggestions?: string[];
  action?: { label: string; href?: string };
}

interface Ctx {
  input: string;
  state: AppState;
  now: Date;
  muscle: Muscle | null;
  exerciseId: string | null;
  minutes: number | null;
}

const ALIASES: Record<string, string> = {
  squat: "back-squat",
  squats: "back-squat",
  "back squat": "back-squat",
  bench: "bench-press",
  "bench press": "bench-press",
  deadlift: "deadlift",
  deadlifts: "deadlift",
  "pull up": "pull-up",
  "pull ups": "pull-up",
  pullup: "pull-up",
  pullups: "pull-up",
  "chin up": "chin-up",
  ohp: "overhead-press",
  "overhead press": "overhead-press",
  "shoulder press": "db-shoulder-press",
  "lat pulldown": "lat-pulldown",
  pulldown: "lat-pulldown",
  row: "barbell-row",
  rows: "barbell-row",
  curl: "barbell-curl",
  curls: "barbell-curl",
  "leg press": "leg-press",
  lunge: "walking-lunge",
  lunges: "walking-lunge",
  rdl: "romanian-deadlift",
  "hip thrust": "hip-thrust",
  plank: "plank",
  planks: "plank",
};

const MUSCLE_WORDS: Record<string, Muscle> = {
  chest: "chest",
  pecs: "chest",
  back: "back",
  lats: "lats",
  shoulder: "shoulders",
  shoulders: "shoulders",
  delts: "shoulders",
  bicep: "biceps",
  biceps: "biceps",
  arms: "biceps",
  tricep: "triceps",
  triceps: "triceps",
  leg: "quads",
  legs: "quads",
  quad: "quads",
  quads: "quads",
  hamstring: "hamstrings",
  hamstrings: "hamstrings",
  glute: "glutes",
  glutes: "glutes",
  butt: "glutes",
  abs: "abs",
  core: "abs",
  stomach: "abs",
  calf: "calves",
  calves: "calves",
  traps: "traps",
  cardio: "cardio",
};

function detectExercise(input: string): string | null {
  for (const [alias, id] of Object.entries(ALIASES)) {
    if (input.includes(alias)) return id;
  }
  for (const ex of EXERCISES) {
    if (input.includes(ex.name.toLowerCase())) return ex.id;
  }
  return null;
}

function detectMuscle(input: string): Muscle | null {
  // Longest match first so "hamstrings" is not swallowed by a shorter word.
  const words = Object.keys(MUSCLE_WORDS).sort((a, b) => b.length - a.length);
  for (const w of words) {
    if (new RegExp(`\\b${w}\\b`).test(input)) return MUSCLE_WORDS[w];
  }
  return null;
}

function detectMinutes(input: string): number | null {
  const m = input.match(/(\d{1,3})\s*(?:min|mins|minutes|minute)\b/);
  if (m) return parseInt(m[1], 10);
  const h = input.match(/(?:half an hour)/);
  if (h) return 30;
  return null;
}

function todayPlanDay(state: AppState, now: Date) {
  return state.plan?.days.find((d) => d.dow === now.getDay()) ?? null;
}

/* ------------------------------------------------------------------ */
/* Intents                                                             */
/* ------------------------------------------------------------------ */

interface Intent {
  id: string;
  test: (c: Ctx) => boolean;
  reply: (c: Ctx) => AssistantReply;
}

const has = (c: Ctx, ...words: string[]) => words.some((w) => c.input.includes(w));

/**
 * Words that route straight to a professional referral.
 *
 * Exported because /api/coach re-checks this server-side before any outbound
 * request. The knowledge provider accepts no system prompt and will name a
 * probable injury if asked — so the rule has to be enforced at the network
 * boundary as well as in the UI, not merely trusted to the caller.
 */
export const MEDICAL_WORDS = [
  "injur",
  "injury",
  "hurts",
  "hurting",
  "pain",
  "painful",
  "sharp pain",
  "pregnan",
  "medication",
  "diabet",
  "heart condition",
  "blood pressure",
  "surgery",
  "physio",
  "sick",
  "concussion",
] as const;

export function isMedical(input: string): boolean {
  const s = input.toLowerCase();
  return MEDICAL_WORDS.some((w) => s.includes(w));
}

export const MEDICAL_REFERRAL =
  "That is outside what this app should be advising on, and I do not want to guess with something like that.\n\nIf you are dealing with pain, an injury, pregnancy, a medical condition, or anything you take medication for, please talk to a doctor, physiotherapist, or another qualified professional before changing how you train. They can assess you in person, which I cannot.\n\nIn the meantime: do not train through sharp or worsening pain, and it is always fine to take a rest day.";

const INTENTS: Intent[] = [
  /* ------------------------------------------------ safety, always first */
  {
    id: "medical",
    test: (c) => isMedical(c.input),
    reply: () => ({
      text:
        MEDICAL_REFERRAL,
      suggestions: ["What should I train today?", "Show me my recovery status"],
      action: { label: "Open recovery", href: "/recovery" },
    }),
  },

  /* ---------------------------------------------------- train today */
  {
    id: "train-today",
    test: (c) =>
      has(c, "train today", "workout today", "what should i do today", "today's workout", "todays workout") ||
      (has(c, "today") && has(c, "train", "workout", "do")),
    reply: (c) => {
      const day = todayPlanDay(c.state, c.now);
      if (!day) {
        return {
          text: "You do not have a plan yet, so there is nothing scheduled. Build one and I can answer this properly.",
          action: { label: "Build my plan", href: "/onboarding" },
        };
      }
      if (!day.workoutId) {
        const rec = recoveryStatus(c.state, c.now);
        return {
          text: `Today is a rest day in your ${c.state.plan?.splitName} split.\n\nYour recovery reading is ${rec.label.toLowerCase()} at ${rec.score}/100. ${rec.advice}\n\nIf you genuinely want to move, a walk or some light mobility work will not interfere with tomorrow's session.`,
          suggestions: ["Show me my weekly plan", "What should I eat today?"],
          action: { label: "View plan", href: "/plan" },
        };
      }
      const w = c.state.workouts[day.workoutId];
      const lastSame = [...c.state.sessions]
        .sort((a, b) => b.endedAt - a.endedAt)
        .find((s) => s.focus.some((m) => w?.focus.includes(m)));
      const daysAgo = lastSame ? Math.floor((c.now.getTime() - lastSame.endedAt) / 86400000) : null;
      const overlap = lastSame && w ? lastSame.focus.filter((m) => w.focus.includes(m)) : [];
      const overlapNames = overlap.map((m) => MUSCLE_LABEL[m].toLowerCase()).join(" and ");

      const why =
        daysAgo !== null
          ? `You last trained ${overlapNames || "those muscles"} ${daysAgo} day${daysAgo === 1 ? "" : "s"} ago, so they have had time to recover.`
          : `It is what your ${c.state.plan?.splitName} split calls for.`;

      return {
        text: `Today is **${day.label}** — ${w?.exercises.length ?? 0} exercises, about ${w?.durationMin ?? 0} minutes.\n\n${why}\n\nYour first movement is ${getExercise(w?.exercises[0]?.exerciseId ?? "")?.name ?? "a compound lift"}, which is where I would put your best effort.`,
        suggestions: ["I only have 30 minutes today", "Make today's workout easier"],
        action: { label: "Start workout", href: `/workout/${day.workoutId}` },
      };
    },
  },

  /* ------------------------------------------------------- short on time */
  {
    id: "short-time",
    test: (c) =>
      (c.minutes !== null && has(c, "only have", "i have", "got", "just")) ||
      has(c, "short on time", "not much time", "quick workout", "shorter workout"),
    reply: (c) => {
      const mins = c.minutes ?? 30;
      const day = todayPlanDay(c.state, c.now);
      if (!day?.workoutId) {
        return {
          text: `Today is a rest day, so ${mins} minutes is more than enough — a walk or some mobility work is all that is needed.`,
          action: { label: "View plan", href: "/plan" },
        };
      }
      const w = c.state.workouts[day.workoutId];
      const compounds = (w?.exercises ?? [])
        .map((e) => getExercise(e.exerciseId))
        .filter((e) => e?.type === "compound")
        .slice(0, 3)
        .map((e) => e!.name);

      return {
        text: `${mins} minutes is workable. Open today's session and use **Express mode** — it keeps the compound lifts and drops the accessory work.\n\nFor ${day.label} that means ${compounds.join(", ")}. Those movements produce most of the result; curls and lateral raises are the first things worth cutting.\n\nA shortened session you actually do beats a full one you skip.`,
        suggestions: ["What should I train today?", "Make today's workout easier"],
        action: { label: `Open ${day.label}`, href: `/workout/${day.workoutId}` },
      };
    },
  },

  /* ------------------------------------------------------- make it easier */
  {
    id: "easier",
    test: (c) => has(c, "easier", "too hard", "reduce", "lighter", "scale back", "deload"),
    reply: (c) => {
      const day = todayPlanDay(c.state, c.now);
      const rec = recoveryStatus(c.state, c.now);
      return {
        text: `Two ways to take a session down without wasting it:\n\n**1. Drop the weight, keep the reps.** Take about 10% off each working set. You keep the movement practice and the volume, which is most of the benefit.\n\n**2. Drop a set from each exercise.** Faster, and it cuts fatigue more sharply.\n\nYour recovery is currently ${rec.label.toLowerCase()} (${rec.score}/100), so ${rec.score < 50 ? "option 2, or an outright rest day, is the sensible call." : "option 1 will keep you progressing."}\n\nInside a workout you can also hit **Replace** on any individual exercise to swap it for an easier variation.`,
        suggestions: ["Show me my recovery status", "I only have 30 minutes today"],
        action: day?.workoutId ? { label: "Open today's workout", href: `/workout/${day.workoutId}` } : undefined,
      };
    },
  },

  /* ---------------------------------------------------- replace exercise */
  {
    id: "replace",
    test: (c) => has(c, "replace", "swap", "instead of", "alternative", "substitute", "can't do", "cannot do", "hate"),
    reply: (c) => {
      const id = c.exerciseId;
      if (!id) {
        return {
          text: "Tell me which exercise and I will give you alternatives — for example *can you replace squats?*\n\nYou can also hit **Replace** on any exercise inside a workout, and I will show you movements that train the same thing with the equipment you have.",
          suggestions: ["Can you replace squats?", "What exercises target my chest?"],
        };
      }
      const ex = getExercise(id)!;
      const equipment = c.state.profile?.equipment ?? ["bodyweight"];
      const alts = findAlternatives(ex, equipment, 4);
      if (!alts.length) {
        return {
          text: `I could not find a good substitute for ${ex.name} with the equipment on your profile. Adding equipment in Settings would widen the options.`,
          action: { label: "Update equipment", href: "/profile" },
        };
      }
      return {
        text: `Instead of **${ex.name}**, any of these train the same pattern (${ex.pattern.replace(/_/g, " ")}) and the same primary muscles:\n\n${alts.map((a) => `• **${a.name}** — ${a.equipment.filter((e) => e !== "full_gym").join(", ")}`).join("\n")}\n\n${alts[0].name} is the closest match. Open any exercise in the library for full instructions.`,
        suggestions: [`Tell me about ${alts[0].name}`, "What should I train today?"],
        action: { label: "Open exercise library", href: `/exercises?muscle=${ex.primary[0]}` },
      };
    },
  },

  /* --------------------------------------------------- exercises for X */
  {
    id: "exercises-for",
    test: (c) => has(c, "target", "exercises for", "work my", "hit my", "build my", "grow my", "train my"),
    reply: (c) => {
      const m = c.muscle;
      if (!m) {
        return {
          text: "Which muscle group? Chest, back, shoulders, arms, legs, glutes, or abs — I will pull the best options for your equipment.",
          suggestions: ["What exercises target my chest?", "What exercises target my back?"],
        };
      }
      const equipment = c.state.profile?.equipment ?? ["bodyweight"];
      const list = EXERCISES.filter(
        (e) => e.primary.includes(m) && (equipment.includes("full_gym") || e.equipment.some((q) => equipment.includes(q))),
      )
        .sort((a, b) => (a.type === "compound" ? -1 : 1) - (b.type === "compound" ? -1 : 1))
        .slice(0, 5);

      if (!list.length) {
        return {
          text: `Nothing in the library trains ${MUSCLE_LABEL[m].toLowerCase()} with the equipment currently on your profile.`,
          action: { label: "Update equipment", href: "/profile" },
        };
      }

      return {
        text: `Best ${MUSCLE_LABEL[m].toLowerCase()} exercises for your equipment:\n\n${list.map((e) => `• **${e.name}** — ${e.type}, ${e.difficulty}`).join("\n")}\n\nStart with the compound movements. They train more muscle per set and are where your strength actually goes up.`,
        suggestions: [`Tell me about ${list[0].name}`, "What should I train today?"],
        action: { label: `Browse ${MUSCLE_LABEL[m]}`, href: `/exercises?muscle=${m}` },
      };
    },
  },

  /* ------------------------------------------------------- missed workout */
  {
    id: "missed",
    test: (c) => has(c, "missed", "skipped", "didn't train", "did not train", "fell off", "behind"),
    reply: (c) => ({
      text: `Nothing to fix. One missed session has no measurable effect on a month of training — what matters is not missing the next one too.\n\nTwo options:\n\n**Shift it.** Move the missed session to a free day this week. Your plan page lets you drag sessions between days and it will reshuffle the rest.\n\n**Skip it.** Carry on with today's scheduled session as normal. This is usually the better choice if shifting would leave you training four days in a row.\n\nYour current streak is ${currentStreak(c.state.sessions, c.now)} day${currentStreak(c.state.sessions, c.now) === 1 ? "" : "s"} — do not try to make up for lost sessions by doubling up.`,
      suggestions: ["What should I train today?", "How many days should I train?"],
      action: { label: "Reschedule on my plan", href: "/plan" },
    }),
  },

  /* ------------------------------------------------- not losing weight */
  {
    id: "not-losing",
    test: (c) =>
      has(c, "not losing", "stopped losing", "plateau", "stuck", "not working", "no progress", "not gaining", "why am i"),
    reply: (c) => {
      const p = c.state.profile;
      if (!p) return { text: "Build a profile first and I can look at your actual numbers." };

      const cals = goalCalories(p);
      const weights = [...c.state.weights].sort((a, b) => a.date.localeCompare(b.date));
      const recent = weights.filter((w) => fromISO(w.date).getTime() >= c.now.getTime() - 21 * 86400000);
      const totals = trainingTotals(c.state.sessions);

      let trend = "You have not logged enough weigh-ins for me to see a trend yet — two or three a week for a fortnight would tell us a lot.";
      if (recent.length >= 3) {
        const perWeek =
          (recent[recent.length - 1].kg - recent[0].kg) /
          Math.max(1, (fromISO(recent[recent.length - 1].date).getTime() - fromISO(recent[0].date).getTime()) / (7 * 86400000));
        trend = `Over the last three weeks you are averaging **${perWeek >= 0 ? "+" : ""}${perWeek.toFixed(2)} kg per week**.`;
      }

      const loggedDays = Object.values(c.state.nutrition).filter((d) => d.entries.length).length;

      return {
        text: `Let me go through what your data actually shows.\n\n${trend}\n\n**The most likely explanation, in order:**\n\n**1. Calorie intake has drifted.** This is the cause the overwhelming majority of the time. Your target is ${cals.target} kcal against an estimated maintenance of ${cals.maintenance}. You have logged food on ${loggedDays} day${loggedDays === 1 ? "" : "s"} — ${loggedDays < 7 ? "not enough to know whether you are actually hitting it. Log everything for one honest week before changing anything." : "enough to check against. Compare your logged average to your target."}\n\n**2. Water weight is masking fat loss.** Weight can hold flat for two or three weeks and then drop several hundred grams at once. This is normal, not a stall.\n\n**3. Not enough training stimulus.** You have logged ${totals.workouts} session${totals.workouts === 1 ? "" : "s"}${totals.workouts ? ` and ${totals.volumeKg.toLocaleString()} kg of total volume` : ""}.\n\nWhat I would **not** do is cut calories further yet. Get one accurate week of food logging first — you cannot fix a number you have not measured.`,
        suggestions: ["What should I eat today?", "How many calories should I eat?"],
        action: { label: "Log today's food", href: "/nutrition" },
      };
    },
  },

  /* ----------------------------------------------------- post-workout food */
  {
    id: "post-workout",
    test: (c) => has(c, "after my workout", "after training", "post workout", "post-workout", "after i train"),
    reply: (c) => {
      const p = c.state.profile;
      const meals = p ? recommendedMeals(p, "snack").slice(0, 2) : [];
      const targets = c.state.profile ? macroTargets(c.state.profile, goalCalories(c.state.profile).target) : null;

      return {
        text: `Aim for **protein plus carbohydrate** within a couple of hours of finishing. The old "30 minute anabolic window" was overstated — total daily protein matters far more than timing.\n\nA practical target is 30–40g of protein and some carbohydrate to refill glycogen.${targets ? ` Your daily protein target is ${targets.proteinG}g.` : ""}\n\n${meals.length ? `From your meal recommendations:\n\n${meals.map((m) => `• **${m.name}** — ${m.kcal} kcal, ${m.protein}g protein`).join("\n")}` : "Chicken and rice, Greek yogurt with fruit, or a protein shake with a banana all do the job."}`,
        suggestions: ["What should I eat today?", "How much protein do I need?"],
        action: { label: "See meal ideas", href: "/nutrition" },
      };
    },
  },

  /* -------------------------------------------------------------- protein */
  {
    id: "protein",
    test: (c) => has(c, "protein"),
    reply: (c) => {
      const p = c.state.profile;
      if (!p) return { text: "Build a profile and I can give you a number based on your bodyweight and goal." };
      const targets = macroTargets(p, goalCalories(p).target);
      const today = nutritionTotals(c.state.nutrition[todayISO()]);
      return {
        text: `Your target is **${targets.proteinG}g per day**, based on your bodyweight and a goal of ${GOAL_LABEL[p.primaryGoal].toLowerCase()}.\n\nToday you have logged **${today.protein}g** — ${today.protein >= targets.proteinG ? "you are there." : `${targets.proteinG - today.protein}g to go.`}\n\nThe easiest way to hit it is a protein source at every meal rather than trying to catch up at dinner. 150g of chicken is about 46g; a pot of Greek yogurt is 17g; a scoop of protein powder is 24g.`,
        suggestions: ["What should I eat after my workout?", "How many calories should I eat?"],
        action: { label: "Log food", href: "/nutrition" },
      };
    },
  },

  /* ------------------------------------------------------------ calories */
  {
    id: "calories",
    test: (c) => has(c, "calorie", "kcal", "how much should i eat", "what should i eat", "macros", "deficit", "surplus"),
    reply: (c) => {
      const p = c.state.profile;
      if (!p) return { text: "Build a profile and I can calculate this from your height, weight, age and activity." };
      const cals = goalCalories(p);
      const m = macroTargets(p, cals.target);
      const today = nutritionTotals(c.state.nutrition[todayISO()]);
      const timeline = goalTimeline(p);

      return {
        text: `**${cals.target} kcal per day** is your target, against an estimated maintenance of ${cals.maintenance}.\n\n${cals.note}\n\nMacros: **${m.proteinG}g protein · ${m.carbsG}g carbs · ${m.fatG}g fat**.\n\nToday you are at ${today.kcal} kcal (${Math.max(0, cals.target - today.kcal)} remaining).\n\n${timeline.weeks ? `At this rate you would reach ${p.targetWeightKg} kg in roughly **${timeline.weeks} weeks**.` : "That keeps you at your current weight."}\n\nThese are estimates from standard equations, not measurements — adjust based on what the scale actually does over two to three weeks.`,
        suggestions: ["How much protein do I need?", "Why am I not losing weight?"],
        action: { label: "Open nutrition", href: "/nutrition" },
      };
    },
  },

  /* ------------------------------------------------------- how many days */
  {
    id: "frequency",
    test: (c) => has(c, "how many days", "how often", "how many times", "frequency", "days a week", "days per week"),
    reply: (c) => {
      const p = c.state.profile;
      if (!p) return { text: "Build a profile and I will recommend a frequency for your experience and goal." };
      const f = suggestedFrequency(p);
      return {
        text: `For your goal of ${GOAL_LABEL[p.primaryGoal].toLowerCase()} at ${p.experience} level, **${f.days} days a week** is the right number. That is what your ${c.state.plan?.splitName ?? "current"} split is built around.\n\n${f.note || "More days is not automatically better. Three or four hard, consistent sessions beat six that leave you too tired to push."}\n\nThe number that actually matters is how many you complete over a month. Four planned and four done beats six planned and three done.`,
        suggestions: ["Show me my weekly plan", "What should I train today?"],
        action: { label: "View weekly plan", href: "/plan" },
      };
    },
  },

  /* -------------------------------------------------------------- recovery */
  {
    id: "recovery",
    test: (c) => has(c, "recovery", "sore", "tired", "fatigue", "rest day", "should i rest", "exhausted", "doms"),
    reply: (c) => {
      const rec = recoveryStatus(c.state, c.now);
      return {
        text: `Your recovery reading is **${rec.label}** at ${rec.score}/100.\n\n${rec.factors.map((f) => `• ${f.label}: ${f.detail}`).join("\n")}\n\n${rec.advice}\n\nOn soreness specifically: being sore is not a reason to skip a session by itself, and light training often makes it feel better. Sharp or joint pain is a different thing entirely — that is a stop signal.`,
        suggestions: ["What should I train today?", "Make today's workout easier"],
        action: { label: "Open recovery", href: "/recovery" },
      };
    },
  },

  /* ------------------------------------------------------------- progress */
  {
    id: "progress",
    test: (c) => has(c, "progress", "how am i doing", "getting stronger", "improving", "my stats", "pr", "personal record"),
    reply: (c) => {
      const totals = trainingTotals(c.state.sessions);
      if (!totals.workouts) {
        return {
          text: "You have not logged a session yet, so there is nothing to compare against. Complete one workout and I will start tracking your numbers.",
          action: { label: "View plan", href: "/plan" },
        };
      }
      const lifts = trackedLifts(c.state.sessions).slice(0, 3);
      const lines = lifts
        .map((id) => {
          const series = strengthSeries(c.state.sessions, id);
          if (series.length < 2) return null;
          const change = series[series.length - 1].value - series[0].value;
          const pct = Math.round((change / series[0].value) * 100);
          return `• **${getExercise(id)?.name}** — ${change >= 0 ? "+" : ""}${change.toFixed(1)} kg estimated max (${pct >= 0 ? "+" : ""}${pct}%)`;
        })
        .filter(Boolean);

      return {
        text: `**${totals.workouts} workouts · ${Math.round(totals.minutes / 60)}h ${totals.minutes % 60}m trained · ${totals.volumeKg.toLocaleString()} kg lifted**\n\nCurrent streak: ${totals.streak} day${totals.streak === 1 ? "" : "s"} (best: ${totals.longest}).\n\n${lines.length ? `Strength trend:\n\n${lines.join("\n")}` : "Log a few more sessions and I will be able to chart your strength trend."}`,
        suggestions: ["Show me my weekly summary", "What should I train today?"],
        action: { label: "Open progress", href: "/progress" },
      };
    },
  },

  /* ---------------------------------------------------------------- water */
  {
    id: "water",
    test: (c) => has(c, "water", "hydrat", "drink"),
    reply: (c) => {
      const p = c.state.profile;
      const target = p ? waterTargetMl(p) : 2500;
      const drank = c.state.nutrition[todayISO()]?.waterMl ?? 0;
      return {
        text: `Your daily target is about **${(target / 1000).toFixed(1)} L**, based on ${p ? `${p.weightKg} kg bodyweight` : "an average bodyweight"} plus a training allowance.\n\nToday you have logged ${(drank / 1000).toFixed(1)} L.\n\nThis is a rough guide, not a rule. Thirst and pale urine are more reliable than hitting an exact number, and food contributes as well.`,
        suggestions: ["What should I eat today?"],
        action: { label: "Add water", href: "/nutrition" },
      };
    },
  },

  /* ------------------------------------------------------ about exercise */
  {
    id: "about-exercise",
    test: (c) => c.exerciseId !== null,
    reply: (c) => {
      const ex = getExercise(c.exerciseId!)!;
      return {
        text: `**${ex.name}** — ${ex.type}, ${ex.difficulty} level.\n\nTrains: ${ex.primary.map((m) => MUSCLE_LABEL[m]).join(", ")}${ex.secondary.length ? ` (also ${ex.secondary.map((m) => MUSCLE_LABEL[m]).join(", ")})` : ""}.\n\n**How to do it:**\n${ex.instructions.map((s, i) => `${i + 1}. ${s}`).join("\n")}\n\n**Watch out for:** ${ex.mistakes[0]}`,
        suggestions: [`Can you replace ${ex.name}?`, "What should I train today?"],
        action: { label: `Open ${ex.name}`, href: `/exercises/${ex.id}` },
      };
    },
  },

  /* --------------------------------------------------------------- goals */
  {
    id: "goals",
    test: (c) => has(c, "goal", "target weight", "how long", "when will i"),
    reply: (c) => {
      const p = c.state.profile;
      if (!p) return { text: "Build a profile and I can map out a realistic timeline." };
      const t = goalTimeline(p);
      if (!t.weeks) {
        return {
          text: `You are at your target weight of ${p.targetWeightKg} kg, so the job now is maintenance — which mostly means keeping the training consistent.`,
          action: { label: "Set a new goal", href: "/goals" },
        };
      }
      return {
        text: `Going from ${p.weightKg} kg to ${p.targetWeightKg} kg at a safe rate of ${Math.abs(t.ratePerWeekKg).toFixed(2)} kg per week takes roughly **${t.weeks} weeks** — around ${Math.round(t.weeks / 4.3)} months.\n\nThat pace is deliberate. ${t.direction === "lose" ? "Faster than about 0.75% of bodyweight per week and an increasing share of what you lose is muscle rather than fat." : "Gaining faster than this mostly adds fat, which you would then have to lose again."}\n\n${t.caution ?? "It is a realistic target for your height and current weight."}`,
        suggestions: ["How many calories should I eat?", "Show me my progress"],
        action: { label: "Open goals", href: "/goals" },
      };
    },
  },

  /* ---------------------------------------------------------------- plan */
  {
    id: "plan",
    test: (c) => has(c, "plan", "schedule", "split", "this week", "weekly"),
    reply: (c) => {
      const plan = c.state.plan;
      if (!plan) {
        return { text: "You have not built a plan yet.", action: { label: "Build my plan", href: "/onboarding" } };
      }
      const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
      const rows = plan.days.map((d) => `• **${names[d.dow]}** — ${d.label}`).join("\n");
      return {
        text: `You are on a **${plan.splitName}** split.\n\n${rows}\n\n${plan.splitRationale}`,
        suggestions: ["What should I train today?", "How many days should I train?"],
        action: { label: "Open plan", href: "/plan" },
      };
    },
  },
];

/* ------------------------------------------------------------------ */
/* Entry point                                                         */
/* ------------------------------------------------------------------ */

export const STARTER_PROMPTS = [
  "What should I train today?",
  "What should I eat after my workout?",
  "Can you replace squats?",
  "Why am I not losing weight?",
  "I only have 30 minutes today",
  "How many days should I train?",
  "What exercises target my chest?",
  "I missed yesterday's workout",
  "Make today's workout easier",
];

export function respond(raw: string, state: AppState, now = new Date()): AssistantReply {
  const input = raw.toLowerCase().trim();

  const ctx: Ctx = {
    input,
    state,
    now,
    muscle: detectMuscle(input),
    exerciseId: detectExercise(input),
    minutes: detectMinutes(input),
  };

  for (const intent of INTENTS) {
    if (intent.test(ctx)) return { ...intent.reply(ctx), intent: intent.id };
  }

  const name = state.profile?.name?.split(" ")[0];
  return {
    intent: "fallback",
    text: `I did not quite catch that${name ? `, ${name}` : ""}.\n\nI can work with anything about your training, food, recovery, or progress — and I answer using your actual profile and logged history rather than generic advice.\n\nTry one of these:`,
    suggestions: STARTER_PROMPTS.slice(0, 5),
  };
}
