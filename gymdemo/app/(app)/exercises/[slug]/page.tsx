"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useMemo } from "react";
import { EQUIPMENT_LABEL, MUSCLE_LABEL, findAlternatives, getExercise } from "@/lib/exercises";
import { estimateWorkingWeight, repSchemeFor } from "@/lib/calc";
import { strengthSeries } from "@/lib/stats";
import { useStore, useUnits } from "@/components/store";
import { ExerciseFigure } from "@/components/ExerciseFigure";
import { Icon } from "@/components/icons";
import { Button, Callout, Chip, EmptyState, Panel, Stat, WhyNote } from "@/components/ui";
import { ChartCard, LineChart } from "@/components/charts";

export default function ExerciseDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const router = useRouter();
  const { state } = useStore();
  const units = useUnits();

  const ex = getExercise(slug);
  const profile = state.profile;

  const scheme = useMemo(
    () => (ex && profile ? repSchemeFor(profile.primaryGoal, ex.type, profile.experience) : null),
    [ex, profile],
  );

  const suggested = useMemo(
    () => (ex && profile && scheme ? estimateWorkingWeight(ex, profile, scheme.reps, state.records) : null),
    [ex, profile, scheme, state.records],
  );

  const history = useMemo(() => (ex ? strengthSeries(state.sessions, ex.id) : []), [ex, state.sessions]);
  const record = ex ? state.records[ex.id] : undefined;
  const alternatives = useMemo(
    () => (ex ? findAlternatives(ex, profile?.equipment ?? ["full_gym"], 6) : []),
    [ex, profile],
  );

  if (!ex) {
    return (
      <EmptyState
        icon="search"
        title="Exercise not found"
        body="It may have been renamed or removed."
        action={
          <Button variant="primary" onClick={() => router.push("/exercises")}>
            Back to library
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-5">
      <button
        onClick={() => router.back()}
        className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-text"
      >
        <Icon name="left" size={15} />
        Back
      </button>

      {/* ------------------------------------------------------ header */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
        <ExerciseFigure exerciseId={ex.id} pattern={ex.pattern} className="h-64 lg:h-full lg:min-h-[280px]" />

        <div>
          <h1 className="display text-3xl sm:text-4xl">{ex.name}</h1>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {ex.primary.map((m) => (
              <Chip key={m} tone="primary">
                {MUSCLE_LABEL[m]}
              </Chip>
            ))}
            {ex.secondary.map((m) => (
              <Chip key={m}>{MUSCLE_LABEL[m]}</Chip>
            ))}
          </div>

          <dl className="mt-5 grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {[
              ["Type", ex.type],
              ["Difficulty", ex.difficulty],
              ["Pattern", ex.pattern.replace(/_/g, " ")],
              [
                "Equipment",
                ex.equipment.filter((e) => e !== "full_gym").map((e) => EQUIPMENT_LABEL[e]).join(", ") || "None",
              ],
            ].map(([k, v]) => (
              <div key={k} className="flex items-baseline justify-between gap-3 border-b border-line pb-2">
                <dt className="text-sm text-muted">{k}</dt>
                <dd className="text-sm font-semibold capitalize">{v}</dd>
              </div>
            ))}
          </dl>

          {scheme && (
            <div className="mt-5">
              <div className="eyebrow mb-2">Recommended for your goal</div>
              <div className="grid grid-cols-3 gap-2">
                <Stat label="Sets × reps" value={`${scheme.sets}×${scheme.reps}`} />
                <Stat
                  label="Weight"
                  value={suggested != null ? units.formatWeight(suggested, 1).split(" ")[0] : "—"}
                  unit={suggested != null ? units.weightUnit : "bodyweight"}
                  tone="primary"
                />
                <Stat label="Rest" value={`${scheme.restSec}`} unit="sec" />
              </div>
              <WhyNote className="mt-2.5">
                {record?.e1rm
                  ? `Based on your logged best of ${record.value} kg × ${record.reps}, which estimates a one-rep max of ${record.e1rm} kg.`
                  : `${scheme.label} scheme for your goal. You have not logged this exercise yet, so the weight is an estimate from your bodyweight and experience — treat set one as a feeler.`}
              </WhyNote>
            </div>
          )}
        </div>
      </div>

      {/* --------------------------------------------------- coaching */}
      <div className="grid gap-3 lg:grid-cols-3">
        <Panel>
          <div className="eyebrow mb-3">How to do it</div>
          <ol className="space-y-2.5">
            {ex.instructions.map((s, i) => (
              <li key={i} className="flex gap-2.5 text-sm leading-relaxed text-muted">
                <span className="numeric grid h-5 w-5 shrink-0 place-items-center rounded-md bg-primary-soft text-[11px] font-bold text-primary">
                  {i + 1}
                </span>
                {s}
              </li>
            ))}
          </ol>
        </Panel>

        <Panel>
          <div className="eyebrow mb-3 text-success">Form tips</div>
          <ul className="space-y-2.5">
            {ex.formTips.map((s, i) => (
              <li key={i} className="flex gap-2.5 text-sm leading-relaxed text-muted">
                <span className="mt-0.5 shrink-0 text-success">
                  <Icon name="check" size={14} />
                </span>
                {s}
              </li>
            ))}
          </ul>
        </Panel>

        <Panel>
          <div className="eyebrow mb-3 text-warn">Common mistakes</div>
          <ul className="space-y-2.5">
            {ex.mistakes.map((s, i) => (
              <li key={i} className="flex gap-2.5 text-sm leading-relaxed text-muted">
                <span className="mt-0.5 shrink-0 text-warn">
                  <Icon name="alert" size={14} />
                </span>
                {s}
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      {/* ---------------------------------------------------- history */}
      {history.length >= 2 ? (
        <ChartCard
          title="Your progress on this lift"
          sub="Estimated one-rep max per session, calculated from your logged sets."
          table={{
            columns: ["Date", "Est. 1RM (kg)"],
            rows: history.map((p) => [p.label, p.value]),
          }}
        >
          <LineChart series={[{ name: "Estimated 1RM", points: history }]} height={200} unit=" kg" decimals={1} />
        </ChartCard>
      ) : record ? (
        <Panel>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="eyebrow mb-1">Your best</div>
              <div className="numeric text-2xl font-bold">
                {record.value} {ex.loaded ? "kg" : "reps"} × {record.reps}
              </div>
              <p className="mt-1 text-xs text-muted">Set on {record.date}</p>
            </div>
            <p className="max-w-xs text-sm text-muted">
              Log this exercise once more and we can start charting your strength trend.
            </p>
          </div>
        </Panel>
      ) : (
        <Panel>
          <p className="text-sm text-muted">
            You have not logged {ex.name} yet. Once you do, your estimated one-rep max is tracked here over
            time.
          </p>
        </Panel>
      )}

      {/* ----------------------------------------------- alternatives */}
      {alternatives.length > 0 && (
        <div>
          <h2 className="display mb-1 text-xl">Alternative exercises</h2>
          <p className="mb-3 text-sm text-muted">
            Same movement pattern and primary muscles — use these if the equipment is busy, or if this movement
            does not suit you.
          </p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {alternatives.map((alt) => (
              <Link
                key={alt.id}
                href={`/exercises/${alt.id}`}
                className="panel panel-hi lift zoom-host flex items-center gap-3 p-3 hover:border-line-strong"
              >
                <ExerciseFigure exerciseId={alt.id} pattern={alt.pattern} className="h-16 w-20 shrink-0" compact animated={false} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{alt.name}</span>
                  <span className="mt-0.5 block truncate text-xs text-muted">
                    {alt.primary.map((m) => MUSCLE_LABEL[m]).join(", ")}
                  </span>
                  <span className="mt-0.5 block text-[11px] text-faint capitalize">
                    {alt.type} · {alt.difficulty}
                  </span>
                </span>
                <Icon name="right" size={15} className="shrink-0 text-faint" />
              </Link>
            ))}
          </div>
        </div>
      )}

      <Callout tone="info" icon="info">
        Instructions here are general guidance, not personal coaching. If a movement causes sharp or joint
        pain, stop and get it looked at by a qualified professional rather than working through it.
      </Callout>
    </div>
  );
}
