import type { AppState } from "./types";

/**
 * Persistence.
 *
 * The app talks to a `PersistenceAdapter`, never to localStorage directly.
 * Swapping in a real backend later means writing one more object with the
 * same three methods and passing it to the StoreProvider — no component or
 * domain module needs to change.
 */

export const STATE_VERSION = 1;
const KEY = "pulse.state.v1";

export interface PersistenceAdapter {
  load(): Promise<AppState | null>;
  save(state: AppState): Promise<void>;
  clear(): Promise<void>;
}

export function defaultState(): AppState {
  return {
    version: STATE_VERSION,
    profile: null,
    plan: null,
    workouts: {},
    sessions: [],
    weights: [],
    measurements: [],
    photos: [],
    nutrition: {},
    records: {},
    goals: [],
    achievements: [],
    chat: [],
    settings: {
      units: "metric",
      theme: "dark",
      notifications: {
        workoutReminders: true,
        hydration: true,
        weeklySummary: true,
        milestones: true,
      },
      privatePhotos: true,
      sounds: true,
      weekStartsOn: 1,
      webKnowledge: false,
    },
    dismissedRecs: [],
    skippedDays: [],
  };
}

/**
 * Fill in anything a stored state is missing.
 * Older saves keep working when new fields are added.
 */
export function migrate(raw: unknown): AppState {
  const base = defaultState();
  if (!raw || typeof raw !== "object") return base;
  const s = raw as Partial<AppState>;

  return {
    ...base,
    ...s,
    version: STATE_VERSION,
    settings: {
      ...base.settings,
      ...(s.settings ?? {}),
      notifications: { ...base.settings.notifications, ...(s.settings?.notifications ?? {}) },
    },
    workouts: s.workouts ?? {},
    nutrition: s.nutrition ?? {},
    records: s.records ?? {},
    sessions: s.sessions ?? [],
    weights: s.weights ?? [],
    measurements: s.measurements ?? [],
    photos: s.photos ?? [],
    goals: s.goals ?? [],
    achievements: s.achievements ?? [],
    chat: s.chat ?? [],
    dismissedRecs: s.dismissedRecs ?? [],
    skippedDays: s.skippedDays ?? [],
  };
}

export const localStorageAdapter: PersistenceAdapter = {
  async load() {
    if (typeof window === "undefined") return null;
    try {
      const raw = window.localStorage.getItem(KEY);
      if (!raw) return null;
      return migrate(JSON.parse(raw));
    } catch {
      // Corrupt or unreadable storage should never brick the app.
      return null;
    }
  },

  async save(state) {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(KEY, JSON.stringify(state));
    } catch (err) {
      // Most likely the quota, usually from progress photos.
      console.warn("Could not save state — storage may be full.", err);
    }
  },

  async clear() {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
  },
};

/**
 * The signed-in adapter. Same three methods, so nothing above this file knows
 * whether it is talking to a browser or a database.
 *
 * It keeps a local mirror on every successful load and save. That is not a
 * cache for speed — it is what makes the app usable on a phone with no signal
 * in a gym basement. A failed save leaves the mirror ahead of the server and
 * the next successful save reconciles it.
 */
export function createServerAdapter(): PersistenceAdapter & { revision: number } {
  const MIRROR = `${KEY}.mirror`;

  const adapter = {
    revision: 0,

    async load() {
      try {
        const res = await fetch("/api/state", { credentials: "same-origin" });
        if (!res.ok) throw new Error(String(res.status));

        const data = (await res.json()) as { state: AppState | null; revision: number };
        adapter.revision = data.revision ?? 0;
        if (!data.state) return null;

        const migrated = migrate(data.state);
        try {
          window.localStorage.setItem(MIRROR, JSON.stringify(migrated));
        } catch {
          /* mirror is best-effort */
        }
        return migrated;
      } catch {
        // Offline or the server is down: fall back to the last known state
        // rather than showing an empty account to someone mid-workout.
        try {
          const raw = window.localStorage.getItem(MIRROR);
          return raw ? migrate(JSON.parse(raw)) : null;
        } catch {
          return null;
        }
      }
    },

    async save(state: AppState) {
      try {
        window.localStorage.setItem(MIRROR, JSON.stringify(state));
      } catch {
        /* mirror is best-effort */
      }

      const res = await fetch("/api/state", {
        method: "PUT",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ state, revision: adapter.revision }),
      }).catch(() => null);

      if (!res) return; // offline; the mirror holds it until next time

      if (res.status === 409) {
        // Another device wrote first. Take its revision so the next save
        // lands instead of looping on the same conflict.
        const data = (await res.json().catch(() => null)) as { revision?: number } | null;
        if (typeof data?.revision === "number") adapter.revision = data.revision;
        return;
      }

      if (res.ok) {
        const data = (await res.json().catch(() => null)) as { revision?: number } | null;
        if (typeof data?.revision === "number") adapter.revision = data.revision;
      }
    },

    async clear() {
      try {
        window.localStorage.removeItem(MIRROR);
      } catch {
        /* ignore */
      }
    },
  };

  return adapter;
}

/* ------------------------------------------------------------------ */
/* Import / export — Settings › Data management                        */
/* ------------------------------------------------------------------ */

export function exportState(state: AppState): string {
  return JSON.stringify(state, null, 2);
}

export function parseImported(json: string): AppState | null {
  try {
    return migrate(JSON.parse(json));
  } catch {
    return null;
  }
}

/** Rough byte size of the stored payload, shown in Settings. */
export function stateSizeKb(state: AppState): number {
  try {
    return Math.round((new Blob([JSON.stringify(state)]).size / 1024) * 10) / 10;
  } catch {
    return 0;
  }
}
