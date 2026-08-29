"use client";

import { useMemo } from "react";
import { ACHIEVEMENTS } from "@/lib/achievements";
import { currentStreak, longestStreak, trainingTotals } from "@/lib/stats";
import { useStore } from "@/components/store";
import { Icon } from "@/components/icons";
import { Panel, ProgressBar, SectionHead, Stat, cn } from "@/components/ui";

const TIER_COLOR = {
  bronze: "var(--s4)",
  silver: "var(--s2)",
  gold: "var(--primary)",
} as const;

export default function AchievementsPage() {
  const { state } = useStore();
  const unlocked = useMemo(() => new Map(state.achievements.map((a) => [a.id, a])), [state.achievements]);
  const totals = useMemo(() => trainingTotals(state.sessions), [state.sessions]);

  const pct = Math.round((unlocked.size / ACHIEVEMENTS.length) * 100);

  /** Progress toward each locked achievement, so they are not opaque. */
  const progressFor = (id: string): { current: number; target: number } | null => {
    const streak = Math.max(currentStreak(state.sessions), longestStreak(state.sessions));
    const prCount = Object.keys(state.records).length;
    const loggedDays = Object.values(state.nutrition).filter((d) => d.entries.length > 0).length;

    switch (id) {
      case "first-workout":
        return { current: totals.workouts, target: 1 };
      case "ten-workouts":
        return { current: totals.workouts, target: 10 };
      case "twenty-five-workouts":
        return { current: totals.workouts, target: 25 };
      case "fifty-workouts":
        return { current: totals.workouts, target: 50 };
      case "streak-3":
        return { current: streak, target: 3 };
      case "streak-7":
        return { current: streak, target: 7 };
      case "streak-14":
        return { current: streak, target: 14 };
      case "first-pr":
        return { current: prCount, target: 1 };
      case "five-prs":
        return { current: prCount, target: 5 };
      case "volume-100k":
        return { current: totals.volumeKg, target: 100000 };
      case "nutrition-week":
        return { current: loggedDays, target: 7 };
      case "thirty-day":
        return {
          current: state.sessions.filter((s) => s.endedAt >= Date.now() - 30 * 86400000).length,
          target: 12,
        };
      default:
        return null;
    }
  };

  return (
    <div className="space-y-5">
      <SectionHead
        eyebrow="Milestones"
        title="Achievements"
        sub="Earned by training, not by opening the app."
      />

      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="numeric text-3xl font-bold">
              {unlocked.size}
              <span className="text-lg font-normal text-faint"> / {ACHIEVEMENTS.length}</span>
            </div>
            <p className="mt-1 text-sm text-muted">unlocked</p>
          </div>
          <div className="min-w-[200px] flex-1">
            <ProgressBar value={pct} size="lg" />
            <p className="mt-2 text-right text-xs text-faint">{pct}% complete</p>
          </div>
        </div>
      </Panel>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Workouts" value={totals.workouts} icon="dumbbell" />
        <Stat label="Best streak" value={totals.longest} unit="days" icon="flame" />
        <Stat label="Records set" value={Object.keys(state.records).length} icon="trophy" />
        <Stat label="Volume" value={`${(totals.volumeKg / 1000).toFixed(1)}t`} icon="chart" />
      </div>

      <div className="stagger grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {ACHIEVEMENTS.map((a) => {
          const got = unlocked.get(a.id);
          const progress = got ? null : progressFor(a.id);
          const color = TIER_COLOR[a.tier];

          return (
            <Panel
              key={a.id}
              className={cn("relative overflow-hidden transition-all", !got && "opacity-60")}
              style={got ? { borderColor: `color-mix(in oklab, ${color} 35%, transparent)` } : undefined}
            >
              {got && (
                <div
                  className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full blur-2xl"
                  style={{ background: `color-mix(in oklab, ${color} 22%, transparent)` }}
                />
              )}

              <div className="relative flex items-start gap-3.5">
                <span
                  className="grid h-12 w-12 shrink-0 place-items-center rounded-xl"
                  style={
                    got
                      ? { background: color, color: "var(--primary-ink)" }
                      : { background: "var(--surface-3)", color: "var(--faint)" }
                  }
                >
                  <Icon name={got ? "medal" : "lock"} size={22} />
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold">{a.name}</h3>
                    <span
                      className="rounded-full px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wide"
                      style={{
                        background: `color-mix(in oklab, ${color} 15%, transparent)`,
                        color: got ? color : "var(--faint)",
                      }}
                    >
                      {a.tier}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-muted">{a.description}</p>

                  {got ? (
                    <p className="numeric mt-2 text-[11px] text-faint">
                      Unlocked {new Date(got.unlockedAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
                    </p>
                  ) : progress ? (
                    <div className="mt-2.5">
                      <ProgressBar value={progress.current} max={progress.target} size="sm" />
                      <p className="numeric mt-1 text-[11px] text-faint">
                        {Math.min(progress.current, progress.target).toLocaleString()} /{" "}
                        {progress.target.toLocaleString()}
                      </p>
                    </div>
                  ) : null}
                </div>
              </div>
            </Panel>
          );
        })}
      </div>
    </div>
  );
}
