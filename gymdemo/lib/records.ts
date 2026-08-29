import { getExercise } from "./exercises";
import { e1rm } from "./calc";
import type { LoggedSet, PersonalRecord, SessionLog } from "./types";

/**
 * Personal records.
 *
 * For loaded movements the record is the heaviest single set, with estimated
 * 1RM stored alongside so progress is comparable across rep ranges. For
 * bodyweight movements the record is simply the most reps in a set.
 */

function bestSet(sets: LoggedSet[], loaded: boolean): LoggedSet | null {
  const valid = sets.filter((s) => s.reps > 0);
  if (!valid.length) return null;
  if (!loaded) {
    return valid.reduce((best, s) => (s.reps > best.reps ? s : best));
  }
  const withWeight = valid.filter((s) => (s.weightKg ?? 0) > 0);
  if (!withWeight.length) return null;
  return withWeight.reduce((best, s) =>
    e1rm(s.weightKg!, s.reps) > e1rm(best.weightKg!, best.reps) ? s : best,
  );
}

/** Rebuild every record from the full session history. */
export function recomputeRecords(sessions: SessionLog[]): Record<string, PersonalRecord> {
  const out: Record<string, PersonalRecord> = {};

  for (const session of [...sessions].sort((a, b) => a.endedAt - b.endedAt)) {
    for (const entry of session.exercises) {
      if (entry.skipped) continue;
      const ex = getExercise(entry.exerciseId);
      if (!ex) continue;

      const best = bestSet(entry.sets, ex.loaded);
      if (!best) continue;

      const value = ex.loaded ? best.weightKg! : best.reps;
      const est = ex.loaded ? Math.round(e1rm(best.weightKg!, best.reps) * 10) / 10 : null;
      const existing = out[ex.id];

      const better = ex.loaded
        ? est! > (existing?.e1rm ?? 0)
        : value > (existing?.value ?? 0);

      if (!existing || better) {
        out[ex.id] = {
          exerciseId: ex.id,
          value,
          reps: best.reps,
          e1rm: est,
          date: session.date,
        };
      }
    }
  }
  return out;
}

/** Exercise ids in this session that beat the records held before it. */
export function detectPRs(
  session: SessionLog,
  existing: Record<string, PersonalRecord>,
): string[] {
  const hits: string[] = [];

  for (const entry of session.exercises) {
    if (entry.skipped) continue;
    const ex = getExercise(entry.exerciseId);
    if (!ex) continue;
    const best = bestSet(entry.sets, ex.loaded);
    if (!best) continue;

    const prev = existing[ex.id];
    if (ex.loaded) {
      const est = e1rm(best.weightKg!, best.reps);
      // Require a real margin so noise does not manufacture a record.
      if (!prev?.e1rm || est > prev.e1rm + 0.4) hits.push(ex.id);
    } else if (!prev || best.reps > prev.value) {
      hits.push(ex.id);
    }
  }
  return hits;
}

export interface RecordDelta {
  exerciseId: string;
  name: string;
  current: number;
  previous: number | null;
  change: number | null;
  reps: number;
  date: string;
  loaded: boolean;
}

/** Records with their previous value, for the PR table. */
export function recordHistory(sessions: SessionLog[]): RecordDelta[] {
  const timeline = new Map<string, { value: number; reps: number; date: string }[]>();

  for (const session of [...sessions].sort((a, b) => a.endedAt - b.endedAt)) {
    for (const entry of session.exercises) {
      if (entry.skipped) continue;
      const ex = getExercise(entry.exerciseId);
      if (!ex) continue;
      const best = bestSet(entry.sets, ex.loaded);
      if (!best) continue;

      const metric = ex.loaded ? e1rm(best.weightKg!, best.reps) : best.reps;
      const list = timeline.get(ex.id) ?? [];
      const currentBest = list.length ? list[list.length - 1].value : 0;
      if (metric > currentBest) {
        list.push({ value: Math.round(metric * 10) / 10, reps: best.reps, date: session.date });
        timeline.set(ex.id, list);
      }
    }
  }

  return [...timeline.entries()]
    .map(([id, list]) => {
      const ex = getExercise(id)!;
      const last = list[list.length - 1];
      const prev = list.length > 1 ? list[list.length - 2] : null;
      return {
        exerciseId: id,
        name: ex.name,
        current: last.value,
        previous: prev?.value ?? null,
        change: prev ? Math.round((last.value - prev.value) * 10) / 10 : null,
        reps: last.reps,
        date: last.date,
        loaded: ex.loaded,
      };
    })
    .sort((a, b) => (b.change ?? 0) - (a.change ?? 0));
}
