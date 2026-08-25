"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { qualifyingAchievements } from "@/lib/achievements";
import { applyProgression, moveSession, reshuffleAfterMiss } from "@/lib/adaptive";
import { respond } from "@/lib/assistant";
import { caloriesBurned } from "@/lib/calc";
import { generatePlan, replaceExercise as replaceInWorkout, shortenWorkout } from "@/lib/planner";
import { detectPRs, recomputeRecords } from "@/lib/records";
import { todayISO } from "@/lib/stats";
import {
  createServerAdapter,
  defaultState,
  localStorageAdapter,
  type PersistenceAdapter,
} from "@/lib/storage";
import { buildDemoState } from "@/lib/seed";
import type {
  AppState,
  ChatMessage,
  FoodEntry,
  MeasurementEntry,
  Profile,
  ProgressPhoto,
  SessionLog,
  Settings,
  UserGoal,
  WeightEntry,
  Workout,
} from "@/lib/types";

/**
 * The single source of truth for the app.
 *
 * State is one plain object persisted through a PersistenceAdapter. Swapping
 * localStorage for an API means passing a different adapter to the provider —
 * nothing below this file knows where the data lives.
 */

export interface Toast {
  id: string;
  title: string;
  body?: string;
  tone: "default" | "success" | "warn";
  /**
   * Flipped on shortly before removal so the toast can play its exit
   * animation instead of disappearing mid-read.
   */
  leaving?: boolean;
}

/** How long a toast stays fully visible, and how long its exit takes. */
const TOAST_VISIBLE_MS = 4600;
const TOAST_EXIT_MS = 220;

interface StoreValue {
  state: AppState;
  hydrated: boolean;

  /* profile + plan */
  createProfile: (p: Profile) => void;
  updateProfile: (patch: Partial<Profile>) => void;
  rebuildPlan: () => void;

  /* workouts */
  getWorkout: (id: string) => Workout | undefined;
  /** Today's session with progression already applied from logged history. */
  progressedWorkout: (id: string) => Workout | undefined;
  saveWorkout: (w: Workout) => void;
  swapExercise: (workoutId: string, uid: string, newExerciseId: string) => void;
  makeExpress: (workoutId: string, minutes: number) => Workout | undefined;
  assignDay: (dow: number, workoutId: string | null, label?: string) => void;
  moveDay: (from: number, to: number) => void;
  skipDay: (dow: number) => void;

  /* logging */
  completeSession: (log: Omit<SessionLog, "prsHit">) => { prs: string[]; unlocked: string[] };
  deleteSession: (id: string) => void;

  /* body */
  logWeight: (entry: WeightEntry) => void;
  removeWeight: (date: string) => void;
  logMeasurement: (entry: MeasurementEntry) => void;
  addPhoto: (photo: ProgressPhoto) => void;
  removePhoto: (id: string) => void;

  /* nutrition */
  addFood: (entry: FoodEntry, date?: string) => void;
  removeFood: (entryId: string, date?: string) => void;
  addWater: (ml: number, date?: string) => void;

  /* goals */
  addGoal: (goal: UserGoal) => void;
  updateGoal: (id: string, patch: Partial<UserGoal>) => void;
  removeGoal: (id: string) => void;

  /* account */
  auth: AuthState;
  signIn: (email: string, password: string) => Promise<string | null>;
  signUp: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;

  /* assistant */
  sendMessage: (text: string) => Promise<void>;
  clearChat: () => void;

  /* misc */
  dismissRec: (id: string) => void;
  updateSettings: (patch: Partial<Settings>) => void;
  markAchievementsSeen: () => void;
  loadDemo: () => void;
  reset: () => void;
  importState: (next: AppState) => void;

  toasts: Toast[];
  notify: (t: Omit<Toast, "id">) => void;
  dismissToast: (id: string) => void;
}

export interface AuthState {
  /** "checking" until the session lookup resolves, so the UI can hold still. */
  status: "checking" | "guest" | "signed-in";
  user: { userId: string; email: string } | null;
  /** False when the server has no DATABASE_URL. The app stays browser-only. */
  accountsEnabled: boolean;
}

const StoreContext = createContext<StoreValue | null>(null);

export function StoreProvider({
  children,
  adapter = localStorageAdapter,
}: {
  children: ReactNode;
  adapter?: PersistenceAdapter;
}) {
  const [state, setState] = useState<AppState>(defaultState);
  const [hydrated, setHydrated] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [auth, setAuth] = useState<AuthState>({
    status: "checking",
    user: null,
    accountsEnabled: false,
  });

  /**
   * Which adapter is live. The `adapter` prop stays the guest default; signing
   * in swaps in a server-backed one. Nothing else in the app changes — the
   * PersistenceAdapter contract is the whole seam.
   */
  const [active, setActive] = useState<PersistenceAdapter>(adapter);

  /* ------------------------------------------------------------ load */
  useEffect(() => {
    let alive = true;

    (async () => {
      // Resolve the session first: it decides where state comes from.
      const res = await fetch("/api/auth", { credentials: "same-origin" }).catch(() => null);
      const info = res?.ok
        ? ((await res.json().catch(() => null)) as {
            accountsEnabled?: boolean;
            user?: { userId: string; email: string } | null;
          } | null)
        : null;
      if (!alive) return;

      const user = info?.user ?? null;
      const chosen = user ? createServerAdapter() : adapter;
      const loaded = await chosen.load();
      if (!alive) return;

      if (loaded) setState(loaded);
      setActive(chosen);
      setAuth({
        status: user ? "signed-in" : "guest",
        user,
        accountsEnabled: Boolean(info?.accountsEnabled),
      });
      setHydrated(true);
    })();

    return () => {
      alive = false;
    };
  }, [adapter]);

  /* ------------------------------------------------------------ save */
  useEffect(() => {
    if (!hydrated) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    // Debounced: rest timers and water taps fire many updates in a row.
    saveTimer.current = setTimeout(() => void active.save(state), 250);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [state, hydrated, active]);

  /* ----------------------------------------------------------- theme */
  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.setAttribute("data-theme", state.settings.theme);
  }, [state.settings.theme]);

  /* ---------------------------------------------------------- toasts */
  const notify = useCallback((t: Omit<Toast, "id">) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { ...t, id }]);

    // Two stages: mark it leaving so the exit animation plays, then remove.
    setTimeout(
      () => setToasts((prev) => prev.map((x) => (x.id === id ? { ...x, leaving: true } : x))),
      TOAST_VISIBLE_MS,
    );
    setTimeout(
      () => setToasts((prev) => prev.filter((x) => x.id !== id)),
      TOAST_VISIBLE_MS + TOAST_EXIT_MS,
    );
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), TOAST_EXIT_MS);
  }, []);

  /* ------------------------------------------------ achievement sweep */
  const evaluateAchievements = useCallback((next: AppState): AppState => {
    const qualifying = qualifyingAchievements(next);
    const owned = new Set(next.achievements.map((a) => a.id));
    const fresh = qualifying.filter((id) => !owned.has(id));
    if (!fresh.length) return next;
    return {
      ...next,
      achievements: [
        ...next.achievements,
        ...fresh.map((id) => ({ id, unlockedAt: Date.now(), seen: false })),
      ],
    };
  }, []);

  /* --------------------------------------------------- profile + plan */
  const createProfile = useCallback((p: Profile) => {
    setState((prev) => {
      const { plan, workouts } = generatePlan(p, prev.records);
      return { ...prev, profile: p, plan, workouts: { ...prev.workouts, ...workouts } };
    });
  }, []);

  const updateProfile = useCallback((patch: Partial<Profile>) => {
    setState((prev) => {
      if (!prev.profile) return prev;
      const profile = { ...prev.profile, ...patch, updatedAt: Date.now() };

      // Anything that changes the shape of training forces a plan rebuild.
      const structural: (keyof Profile)[] = [
        "daysPerWeek",
        "sessionMinutes",
        "equipment",
        "primaryGoal",
        "experience",
        "location",
        "preferredDays",
        "focusMuscles",
        "workoutTypes",
      ];
      const needsRebuild = structural.some(
        (k) => JSON.stringify(patch[k]) !== undefined && JSON.stringify(patch[k]) !== JSON.stringify(prev.profile![k]),
      );

      if (!needsRebuild) return { ...prev, profile };
      const { plan, workouts } = generatePlan(profile, prev.records);
      return { ...prev, profile, plan, workouts: { ...prev.workouts, ...workouts } };
    });
  }, []);

  const rebuildPlan = useCallback(() => {
    setState((prev) => {
      if (!prev.profile) return prev;
      const { plan, workouts } = generatePlan(prev.profile, prev.records);
      return { ...prev, plan, workouts: { ...prev.workouts, ...workouts } };
    });
    notify({ title: "Plan rebuilt", body: "Your schedule and weights were recalculated.", tone: "success" });
  }, [notify]);

  /* -------------------------------------------------------- workouts */
  const getWorkout = useCallback((id: string) => state.workouts[id], [state.workouts]);

  const progressedWorkout = useCallback(
    (id: string) => {
      const w = state.workouts[id];
      if (!w || !state.profile) return w;
      return applyProgression(w, state.sessions, state.profile).workout;
    },
    [state.workouts, state.sessions, state.profile],
  );

  const saveWorkout = useCallback((w: Workout) => {
    setState((prev) => ({ ...prev, workouts: { ...prev.workouts, [w.id]: w } }));
  }, []);

  const swapExercise = useCallback(
    (workoutId: string, uid: string, newExerciseId: string) => {
      setState((prev) => {
        const w = prev.workouts[workoutId];
        if (!w || !prev.profile) return prev;
        const next = replaceInWorkout(w, uid, newExerciseId, prev.profile, prev.records);
        return { ...prev, workouts: { ...prev.workouts, [workoutId]: next } };
      });
      notify({ title: "Exercise replaced", body: "Sets and reps were adjusted for the new movement.", tone: "success" });
    },
    [notify],
  );

  const makeExpress = useCallback(
    (workoutId: string, minutes: number) => {
      const w = state.workouts[workoutId];
      if (!w) return undefined;
      const short = shortenWorkout(w, minutes);
      setState((prev) => ({ ...prev, workouts: { ...prev.workouts, [short.id]: short } }));
      return short;
    },
    [state.workouts],
  );

  const assignDay = useCallback((dow: number, workoutId: string | null, label?: string) => {
    setState((prev) => {
      if (!prev.plan) return prev;
      const days = prev.plan.days.map((d) => {
        if (d.dow !== dow) return d;
        if (!workoutId) return { ...d, workoutId: null, kind: "rest" as const, label: "Rest" };
        const w = prev.workouts[workoutId];
        return { ...d, workoutId, kind: w?.kind ?? "strength", label: label ?? w?.name ?? "Workout" };
      });
      return { ...prev, plan: { ...prev.plan, days } };
    });
  }, []);

  const moveDay = useCallback((from: number, to: number) => {
    setState((prev) => (prev.plan ? { ...prev, plan: moveSession(prev.plan, from, to) } : prev));
  }, []);

  const skipDay = useCallback(
    (dow: number) => {
      setState((prev) => {
        if (!prev.plan) return prev;
        return {
          ...prev,
          plan: reshuffleAfterMiss(prev.plan, dow),
          skippedDays: [...new Set([...prev.skippedDays, todayISO()])],
        };
      });
      notify({ title: "Session moved", body: "We shifted it to the next free day this week.", tone: "success" });
    },
    [notify],
  );

  /* --------------------------------------------------------- sessions */
  const completeSession = useCallback(
    (log: Omit<SessionLog, "prsHit">) => {
      let prs: string[] = [];
      let unlocked: string[] = [];

      setState((prev) => {
        prs = detectPRs({ ...log, prsHit: [] }, prev.records);
        const session: SessionLog = { ...log, prsHit: prs };
        const sessions = [...prev.sessions, session];
        const records = recomputeRecords(sessions);

        // Keep any body-weight goals moving without the user touching them.
        const goals = prev.goals.map((g) => {
          if (g.metric === "lift_1rm" && g.exerciseId && records[g.exerciseId]?.e1rm) {
            const value = Math.round(records[g.exerciseId].e1rm!);
            return value !== g.currentValue
              ? { ...g, currentValue: value, history: [...g.history, { date: log.date, value }] }
              : g;
          }
          return g;
        });

        const withSession = { ...prev, sessions, records, goals };
        const evaluated = evaluateAchievements(withSession);
        unlocked = evaluated.achievements.filter((a) => !a.seen).map((a) => a.id);
        return evaluated;
      });

      return { prs, unlocked };
    },
    [evaluateAchievements],
  );

  const deleteSession = useCallback((id: string) => {
    setState((prev) => {
      const sessions = prev.sessions.filter((s) => s.id !== id);
      return { ...prev, sessions, records: recomputeRecords(sessions) };
    });
  }, []);

  /* ------------------------------------------------------------- body */
  const logWeight = useCallback(
    (entry: WeightEntry) => {
      setState((prev) => {
        const weights = [...prev.weights.filter((w) => w.date !== entry.date), entry].sort((a, b) =>
          a.date.localeCompare(b.date),
        );
        const profile = prev.profile ? { ...prev.profile, weightKg: entry.kg } : prev.profile;
        const goals = prev.goals.map((g) =>
          g.metric === "body_weight"
            ? { ...g, currentValue: entry.kg, history: [...g.history, { date: entry.date, value: entry.kg }] }
            : g,
        );
        return evaluateAchievements({ ...prev, weights, profile, goals });
      });
      notify({ title: "Weight logged", tone: "success" });
    },
    [evaluateAchievements, notify],
  );

  const removeWeight = useCallback((date: string) => {
    setState((prev) => ({ ...prev, weights: prev.weights.filter((w) => w.date !== date) }));
  }, []);

  const logMeasurement = useCallback(
    (entry: MeasurementEntry) => {
      setState((prev) => ({
        ...prev,
        measurements: [...prev.measurements.filter((m) => m.date !== entry.date), entry].sort((a, b) =>
          a.date.localeCompare(b.date),
        ),
      }));
      notify({ title: "Measurements saved", tone: "success" });
    },
    [notify],
  );

  const addPhoto = useCallback((photo: ProgressPhoto) => {
    setState((prev) => ({ ...prev, photos: [...prev.photos, photo] }));
  }, []);

  const removePhoto = useCallback((id: string) => {
    setState((prev) => ({ ...prev, photos: prev.photos.filter((p) => p.id !== id) }));
  }, []);

  /* -------------------------------------------------------- nutrition */
  const addFood = useCallback(
    (entry: FoodEntry, date = todayISO()) => {
      setState((prev) => {
        const day = prev.nutrition[date] ?? { entries: [], waterMl: 0 };
        return evaluateAchievements({
          ...prev,
          nutrition: { ...prev.nutrition, [date]: { ...day, entries: [...day.entries, entry] } },
        });
      });
    },
    [evaluateAchievements],
  );

  const removeFood = useCallback((entryId: string, date = todayISO()) => {
    setState((prev) => {
      const day = prev.nutrition[date];
      if (!day) return prev;
      return {
        ...prev,
        nutrition: { ...prev.nutrition, [date]: { ...day, entries: day.entries.filter((e) => e.id !== entryId) } },
      };
    });
  }, []);

  const addWater = useCallback(
    (ml: number, date = todayISO()) => {
      setState((prev) => {
        const day = prev.nutrition[date] ?? { entries: [], waterMl: 0 };
        return evaluateAchievements({
          ...prev,
          nutrition: { ...prev.nutrition, [date]: { ...day, waterMl: Math.max(0, day.waterMl + ml) } },
        });
      });
    },
    [evaluateAchievements],
  );

  /* ------------------------------------------------------------ goals */
  const addGoal = useCallback(
    (goal: UserGoal) => {
      setState((prev) => ({ ...prev, goals: [...prev.goals, goal] }));
      notify({ title: "Goal created", body: goal.title, tone: "success" });
    },
    [notify],
  );

  const updateGoal = useCallback(
    (id: string, patch: Partial<UserGoal>) => {
      setState((prev) =>
        evaluateAchievements({
          ...prev,
          goals: prev.goals.map((g) => (g.id === id ? { ...g, ...patch } : g)),
        }),
      );
    },
    [evaluateAchievements],
  );

  const removeGoal = useCallback((id: string) => {
    setState((prev) => ({ ...prev, goals: prev.goals.filter((g) => g.id !== id) }));
  }, []);

  /* -------------------------------------------------------- assistant */
  /**
   * The local engine answers first and answers almost everything. Only when it
   * matches no intent at all — and only if the user has switched web knowledge
   * on — does the question go to /api/coach for a cited answer.
   *
   * Written against `state` rather than a ref so the engine always reads fresh
   * data. The context value already changes on every state change, so adding
   * the dependency costs no extra render. Everything after the `await` uses
   * functional updates, because `state` is stale by then.
   */
  const sendMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;

      const at = Date.now();
      const reply = respond(trimmed, state);
      const useWeb = reply.intent === "fallback" && state.settings.webKnowledge;
      const botId = `a-${at + 1}`;

      const userMsg: ChatMessage = { id: `u-${at}`, role: "user", text: trimmed, at };
      const botMsg: ChatMessage = useWeb
        ? { id: botId, role: "assistant", text: "", pending: true, at: at + 1 }
        : {
            id: botId,
            role: "assistant",
            text: reply.text,
            suggestions: reply.suggestions,
            action: reply.action,
            at: at + 1,
          };

      setState((prev) => ({ ...prev, chat: [...prev.chat, userMsg, botMsg] }));
      if (!useWeb) return;

      /** Swap the placeholder for whatever we ended up with. */
      const settle = (patch: Partial<ChatMessage>) =>
        setState((prev) => ({
          ...prev,
          chat: prev.chat.map((m) =>
            m.id === botId ? { ...m, pending: undefined, ...patch } : m,
          ),
        }));

      try {
        const res = await fetch("/api/coach", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question: trimmed }),
        });
        const data = (await res.json()) as {
          text?: string;
          citations?: { source: string; host: string }[];
          refused?: string;
          error?: string;
        };

        if (res.ok && data.text) {
          settle({
            text: data.text,
            citations: data.citations,
            // A refusal is ours, not the web's — don't badge it as sourced.
            sourced: !data.refused,
            suggestions: data.refused ? undefined : reply.suggestions,
          });
        } else if ((res.status === 402 || res.status === 429) && data.error) {
          // Out of quota, or asking too fast. Saying so is more useful than
          // the engine's "I did not quite catch that", which would be a lie
          // about why the answer did not arrive.
          settle({ text: data.error, suggestions: reply.suggestions });
        } else {
          // Any other failure degrades to the engine's own reply, so the user
          // still gets something useful rather than an error bubble.
          settle({ text: reply.text, suggestions: reply.suggestions, action: reply.action });
        }
      } catch {
        settle({ text: reply.text, suggestions: reply.suggestions, action: reply.action });
      }
    },
    [state],
  );

  const clearChat = useCallback(() => setState((prev) => ({ ...prev, chat: [] })), []);

  /* ---------------------------------------------------------- account */

  /**
   * Signing up carries the guest's existing training data into the new
   * account. Signing in does not: on a shared or borrowed browser that would
   * upload someone else's history, so an existing account always wins and a
   * brand-new one starts clean.
   */
  const signUp = useCallback(
    async (email: string, password: string): Promise<string | null> => {
      const res = await fetch("/api/auth", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "signup", email, password, adopt: state }),
      }).catch(() => null);

      if (!res) return "Could not reach the server.";
      const data = (await res.json().catch(() => null)) as
        | { error?: string; user?: { userId: string; email: string } }
        | null;
      if (!res.ok || !data?.user) return data?.error ?? "Could not create that account.";

      // Load through the server adapter so its revision matches the row the
      // adopt just wrote — otherwise the first save conflicts with itself.
      const server = createServerAdapter();
      const loaded = await server.load();
      if (loaded) setState(loaded);
      setActive(server);
      setAuth({ status: "signed-in", user: data.user, accountsEnabled: true });
      return null;
    },
    [state],
  );

  const signIn = useCallback(async (email: string, password: string): Promise<string | null> => {
    const res = await fetch("/api/auth", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "login", email, password }),
    }).catch(() => null);

    if (!res) return "Could not reach the server.";
    const data = (await res.json().catch(() => null)) as
      | { error?: string; user?: { userId: string; email: string } }
      | null;
    if (!res.ok || !data?.user) return data?.error ?? "Could not sign you in.";

    const server = createServerAdapter();
    const loaded = await server.load();
    // A fresh account with nothing stored starts clean rather than adopting
    // whatever guest data happened to be in this browser.
    setState(loaded ?? defaultState());
    setActive(server);
    setAuth({ status: "signed-in", user: data.user, accountsEnabled: true });
    return null;
  }, []);

  const signOut = useCallback(async () => {
    await fetch("/api/auth", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    }).catch(() => null);

    // Back to guest storage, showing whatever was last saved locally.
    const loaded = await localStorageAdapter.load();
    setState(loaded ?? defaultState());
    setActive(localStorageAdapter);
    setAuth((prev) => ({ status: "guest", user: null, accountsEnabled: prev.accountsEnabled }));
  }, []);

  /* ------------------------------------------------------------- misc */
  const dismissRec = useCallback((id: string) => {
    setState((prev) => ({ ...prev, dismissedRecs: [...prev.dismissedRecs, id] }));
  }, []);

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setState((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));
  }, []);

  const markAchievementsSeen = useCallback(() => {
    setState((prev) => ({
      ...prev,
      achievements: prev.achievements.map((a) => (a.seen ? a : { ...a, seen: true })),
    }));
  }, []);

  const loadDemo = useCallback(() => {
    const demo = buildDemoState();
    setState({
      ...demo,
      achievements: qualifyingAchievements(demo).map((id) => ({ id, unlockedAt: Date.now(), seen: true })),
    });
    notify({ title: "Demo data loaded", body: "10 weeks of training history for Alex Rivera.", tone: "success" });
  }, [notify]);

  const reset = useCallback(() => {
    setState(defaultState());
    void adapter.clear();
    notify({ title: "All data cleared", tone: "warn" });
  }, [adapter, notify]);

  const importState = useCallback(
    (next: AppState) => {
      setState(next);
      notify({ title: "Data imported", tone: "success" });
    },
    [notify],
  );

  const value = useMemo<StoreValue>(
    () => ({
      state,
      hydrated,
      createProfile,
      updateProfile,
      rebuildPlan,
      getWorkout,
      progressedWorkout,
      saveWorkout,
      swapExercise,
      makeExpress,
      assignDay,
      moveDay,
      skipDay,
      completeSession,
      deleteSession,
      logWeight,
      removeWeight,
      logMeasurement,
      addPhoto,
      removePhoto,
      addFood,
      removeFood,
      addWater,
      addGoal,
      updateGoal,
      removeGoal,
      sendMessage,
      clearChat,
      auth,
      signIn,
      signUp,
      signOut,
      dismissRec,
      updateSettings,
      markAchievementsSeen,
      loadDemo,
      reset,
      importState,
      toasts,
      notify,
      dismissToast,
    }),
    [
      state,
      hydrated,
      createProfile,
      updateProfile,
      rebuildPlan,
      getWorkout,
      progressedWorkout,
      saveWorkout,
      swapExercise,
      makeExpress,
      assignDay,
      moveDay,
      skipDay,
      completeSession,
      deleteSession,
      logWeight,
      removeWeight,
      logMeasurement,
      addPhoto,
      removePhoto,
      addFood,
      removeFood,
      addWater,
      addGoal,
      updateGoal,
      removeGoal,
      sendMessage,
      clearChat,
      auth,
      signIn,
      signUp,
      signOut,
      dismissRec,
      updateSettings,
      markAchievementsSeen,
      loadDemo,
      reset,
      importState,
      toasts,
      notify,
      dismissToast,
    ],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used inside <StoreProvider>");
  return ctx;
}

/** Convenience for the many components that only need the profile. */
export function useProfile() {
  return useStore().state.profile;
}

/** kg/cm values converted for display according to the unit setting. */
export function useUnits() {
  const { state } = useStore();
  const imperial = state.settings.units === "imperial";
  return useMemo(
    () => ({
      imperial,
      weightUnit: imperial ? "lb" : "kg",
      lengthUnit: imperial ? "in" : "cm",
      toDisplayWeight: (kg: number) => (imperial ? kg * 2.2046226 : kg),
      fromDisplayWeight: (v: number) => (imperial ? v / 2.2046226 : v),
      toDisplayLength: (cm: number) => (imperial ? cm / 2.54 : cm),
      fromDisplayLength: (v: number) => (imperial ? v * 2.54 : v),
      formatWeight: (kg: number, digits = 1) =>
        `${(imperial ? kg * 2.2046226 : kg).toFixed(digits)} ${imperial ? "lb" : "kg"}`,
    }),
    [imperial],
  );
}

export { caloriesBurned };
