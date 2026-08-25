"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { sessionsPerWeek, volumePerWeek, weeklySummary } from "@/lib/stats";
import { useStore, useUnits } from "@/components/store";
import { Icon } from "@/components/icons";
import { Button, Chip, EmptyState, Panel, ProgressBar, SectionHead, Stat, WhyNote } from "@/components/ui";
import { BarChart, ChartCard } from "@/components/charts";

export default function WeeklySummaryPage() {
  const router = useRouter();
  const { state } = useStore();
  const units = useUnits();
  const [offset, setOffset] = useState(0);

  const summary = useMemo(
    () => weeklySummary(state, offset, state.settings.weekStartsOn),
    [state, offset],
  );

  const completion = summary.plannedSessions
    ? Math.min(100, (summary.sessions / summary.plannedSessions) * 100)
    : 0;

  return (
    <div className="space-y-5">
      <SectionHead
        eyebrow="Review"
        title="Your Week"
        sub="What happened, what went well, and what to change next week."
      />

      {/* -------------------------------------------------- week nav */}
      <div className="flex items-center justify-between gap-3">
        <Button variant="ghost" size="sm" icon="left" onClick={() => setOffset((o) => o + 1)}>
          Earlier
        </Button>
        <div className="text-center">
          <div className="text-sm font-semibold">
            {offset === 0 ? "This week" : offset === 1 ? "Last week" : `${offset} weeks ago`}
          </div>
          <div className="numeric text-[11px] text-faint">{summary.weekLabel}</div>
        </div>
        <Button variant="ghost" size="sm" iconRight="right" disabled={offset === 0} onClick={() => setOffset((o) => Math.max(0, o - 1))}>
          Later
        </Button>
      </div>

      {summary.sessions === 0 && offset === 0 ? (
        <EmptyState
          icon="calendar"
          title="Nothing logged this week yet"
          body="Complete a session and your summary starts building here."
          action={
            <Button variant="primary" size="sm" onClick={() => router.push("/plan")}>
              View this week&apos;s plan
            </Button>
          }
        />
      ) : (
        <>
          {/* ----------------------------------------------- headline */}
          <Panel className="relative overflow-hidden" padded={false}>
            <div
              className="pointer-events-none absolute inset-0"
              style={{ background: "radial-gradient(45rem 16rem at 0% 0%, var(--primary-soft), transparent 62%)" }}
            />
            <div className="relative p-5 sm:p-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <div className="eyebrow mb-1">Sessions completed</div>
                  <div className="numeric flex items-baseline gap-2">
                    <span className="display text-5xl text-primary">{summary.sessions}</span>
                    {summary.plannedSessions > 0 && (
                      <span className="text-lg text-faint">of {summary.plannedSessions} planned</span>
                    )}
                  </div>
                </div>
                {summary.plannedSessions > 0 && (
                  <Chip tone={completion >= 100 ? "success" : completion >= 60 ? "primary" : "warn"}>
                    {Math.round(completion)}% of plan
                  </Chip>
                )}
              </div>

              {summary.plannedSessions > 0 && <ProgressBar value={completion} size="lg" className="mt-4" />}
            </div>
          </Panel>

          <div className="stagger grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat
              label="Training time"
              value={`${Math.floor(summary.minutes / 60)}h ${summary.minutes % 60}m`}
              icon="clock"
            />
            <Stat
              label="Volume lifted"
              value={summary.volumeKg.toLocaleString()}
              unit="kg"
              icon="chart"
              delta={
                summary.volumeDeltaPct !== null
                  ? {
                      value: `${summary.volumeDeltaPct > 0 ? "+" : ""}${summary.volumeDeltaPct}% vs last week`,
                      direction: summary.volumeDeltaPct > 0 ? "up" : summary.volumeDeltaPct < 0 ? "down" : "flat",
                    }
                  : undefined
              }
            />
            <Stat label="Active days" value={`${summary.activeDays}/7`} icon="calendar" />
            <Stat
              label="Weight change"
              value={
                summary.weightDeltaKg !== null
                  ? `${summary.weightDeltaKg > 0 ? "+" : ""}${units.toDisplayWeight(summary.weightDeltaKg).toFixed(1)}`
                  : "—"
              }
              unit={summary.weightDeltaKg !== null ? units.weightUnit : "no data"}
              icon="scale"
              delta={
                summary.weightDeltaKg !== null
                  ? {
                      value: "over the week",
                      direction:
                        summary.weightDeltaKg > 0.05 ? "up" : summary.weightDeltaKg < -0.05 ? "down" : "flat",
                    }
                  : undefined
              }
            />
          </div>

          {/* ------------------------------------------------ records */}
          {summary.prs.length > 0 && (
            <Panel className="border-primary/30">
              <div className="flex items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-dim text-primary-ink">
                  <Icon name="trophy" size={19} />
                </span>
                <div className="min-w-0">
                  <h3 className="display text-lg">
                    {summary.prs.length} personal record{summary.prs.length === 1 ? "" : "s"} this week
                  </h3>
                  <p className="mt-1 text-sm text-muted">{summary.prs.join(", ")}</p>
                </div>
              </div>
            </Panel>
          )}

          {/* ---------------------------------------- wins / improve */}
          <div className="grid gap-3 lg:grid-cols-2">
            <Panel>
              <div className="eyebrow mb-3 text-success">What went well</div>
              <ul className="space-y-2.5">
                {summary.wins.map((w, i) => (
                  <li key={i} className="flex gap-2.5 text-sm leading-relaxed text-muted">
                    <span className="mt-0.5 shrink-0 text-success">
                      <Icon name="check" size={14} />
                    </span>
                    {w}
                  </li>
                ))}
              </ul>
            </Panel>

            <Panel>
              <div className="eyebrow mb-3 text-warn">What you can improve</div>
              <ul className="space-y-2.5">
                {summary.improvements.map((w, i) => (
                  <li key={i} className="flex gap-2.5 text-sm leading-relaxed text-muted">
                    <span className="mt-0.5 shrink-0 text-warn">
                      <Icon name="alert" size={14} />
                    </span>
                    {w}
                  </li>
                ))}
              </ul>
            </Panel>
          </div>

          {/* --------------------------------------------- next week */}
          <Panel className="border-line-strong">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 shrink-0 text-primary">
                <Icon name="sparkle" size={18} />
              </span>
              <div className="min-w-0">
                <h3 className="display text-lg">Next week&apos;s recommendation</h3>
                <p className="mt-1.5 leading-relaxed text-muted">{summary.nextWeek}</p>
                <Button variant="outline" size="sm" className="mt-3" iconRight="right" onClick={() => router.push("/plan")}>
                  Open weekly plan
                </Button>
              </div>
            </div>
          </Panel>

          {/* ----------------------------------------------- context */}
          <div className="grid gap-3 lg:grid-cols-2">
            <ChartCard
              title="Sessions per week"
              sub="The last 8 weeks, against your planned frequency"
              table={{
                columns: ["Week of", "Sessions"],
                rows: sessionsPerWeek(state.sessions, 8, state.settings.weekStartsOn).map((p) => [p.label, p.value]),
              }}
            >
              <BarChart
                points={sessionsPerWeek(state.sessions, 8, state.settings.weekStartsOn)}
                target={summary.plannedSessions || undefined}
              />
            </ChartCard>

            <ChartCard
              title="Volume per week"
              sub="Total kilograms moved"
              table={{
                columns: ["Week of", "Volume (kg)"],
                rows: volumePerWeek(state.sessions, 8, state.settings.weekStartsOn).map((p) => [p.label, p.value]),
              }}
            >
              <BarChart points={volumePerWeek(state.sessions, 8, state.settings.weekStartsOn)} unit=" kg" />
            </ChartCard>
          </div>

          <WhyNote>
            Consistency matters more than any single session. Four planned and four completed beats six planned
            and three completed, every time.
          </WhyNote>
        </>
      )}
    </div>
  );
}
