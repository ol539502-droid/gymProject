"use client";

import { useMemo, useRef, useState } from "react";
import { getExercise } from "@/lib/exercises";
import { recordHistory } from "@/lib/records";
import {
  formatDay,
  movingAverage,
  sessionsPerWeek,
  strengthSeries,
  todayISO,
  trackedLifts,
  trainingTotals,
  volumePerWeek,
  weightSeries,
} from "@/lib/stats";
import { useStore, useUnits } from "@/components/store";
import { Icon } from "@/components/icons";
import {
  Button,
  Callout,
  Chip,
  EmptyState,
  Field,
  Input,
  Modal,
  NumberInput,
  Panel,
  ProgressBar,
  SectionHead,
  Stat,
  Tabs,
  TextArea,
  cn,
} from "@/components/ui";
import { ActivityGrid, BarChart, ChartCard, LineChart } from "@/components/charts";
import type { MeasurementKey, ProgressPhoto } from "@/lib/types";

type Tab = "overview" | "weight" | "measurements" | "records" | "photos";

const MEASUREMENTS: { key: MeasurementKey; label: string }[] = [
  { key: "chest", label: "Chest" },
  { key: "waist", label: "Waist" },
  { key: "hips", label: "Hips" },
  { key: "shoulders", label: "Shoulders" },
  { key: "leftArm", label: "Left arm" },
  { key: "rightArm", label: "Right arm" },
  { key: "thigh", label: "Thigh" },
  { key: "calf", label: "Calf" },
  { key: "neck", label: "Neck" },
];

/** Downscale before storing — full-resolution photos blow the storage quota. */
function compressImage(file: File, maxSize = 800): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("read failed"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("decode failed"));
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("no canvas context"));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.78));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export default function ProgressPage() {
  const { state, logWeight, removeWeight, logMeasurement, addPhoto, removePhoto, notify } = useStore();
  const units = useUnits();
  const [tab, setTab] = useState<Tab>("overview");

  const profile = state.profile!;
  const totals = useMemo(() => trainingTotals(state.sessions), [state.sessions]);

  /* --------------------------------------------------------- weight */
  const [weightOpen, setWeightOpen] = useState(false);
  const [wDate, setWDate] = useState(todayISO());
  const [wKg, setWKg] = useState(state.weights.at(-1)?.kg ?? profile.weightKg);
  const [wNote, setWNote] = useState("");

  const weights = useMemo(() => weightSeries(state.weights), [state.weights]);
  const smoothed = useMemo(() => movingAverage(weights, 7), [weights]);

  const startWeight = state.weights.length ? [...state.weights].sort((a, b) => a.date.localeCompare(b.date))[0].kg : profile.weightKg;
  const currentWeight = state.weights.length ? [...state.weights].sort((a, b) => a.date.localeCompare(b.date)).at(-1)!.kg : profile.weightKg;
  const change = currentWeight - startWeight;
  const totalNeeded = profile.targetWeightKg - startWeight;
  const goalPct = Math.abs(totalNeeded) < 0.1 ? 100 : Math.max(0, Math.min(100, (change / totalNeeded) * 100));

  /* --------------------------------------------------- measurements */
  const [measureOpen, setMeasureOpen] = useState(false);
  const [mDate, setMDate] = useState(todayISO());
  const [mValues, setMValues] = useState<Partial<Record<MeasurementKey, number>>>({});

  const measurementSeries = useMemo(() => {
    const sorted = [...state.measurements].sort((a, b) => a.date.localeCompare(b.date));
    return MEASUREMENTS.map(({ key, label }) => ({
      key,
      label,
      points: sorted
        .filter((m) => m.values[key] !== undefined)
        .map((m) => ({ label: formatDay(m.date), value: m.values[key]!, key: m.date })),
    })).filter((s) => s.points.length > 0);
  }, [state.measurements]);

  /* ---------------------------------------------------------- lifts */
  const lifts = useMemo(() => trackedLifts(state.sessions), [state.sessions]);
  const [selectedLift, setSelectedLift] = useState<string | null>(null);
  const activeLift = selectedLift ?? lifts[0] ?? null;
  const liftPoints = useMemo(
    () => (activeLift ? strengthSeries(state.sessions, activeLift) : []),
    [activeLift, state.sessions],
  );

  const prs = useMemo(() => recordHistory(state.sessions), [state.sessions]);

  /* --------------------------------------------------------- photos */
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [photosRevealed, setPhotosRevealed] = useState(!state.settings.privatePhotos);
  const [compare, setCompare] = useState<{ before: ProgressPhoto | null; after: ProgressPhoto | null }>({
    before: null,
    after: null,
  });

  const sortedPhotos = useMemo(
    () => [...state.photos].sort((a, b) => a.date.localeCompare(b.date)),
    [state.photos],
  );

  const handlePhoto = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      notify({ title: "That is not an image", tone: "warn" });
      return;
    }
    try {
      const dataUrl = await compressImage(file);
      addPhoto({
        id: `p-${Date.now()}`,
        date: todayISO(),
        dataUrl,
        label: `Progress photo`,
      });
      notify({ title: "Photo added", body: "Stored in this browser only.", tone: "success" });
    } catch {
      notify({ title: "Could not read that image", tone: "warn" });
    }
  };

  /* ---------------------------------------------------- activity map */
  const activityDays = useMemo(() => {
    const map: Record<string, number> = {};
    for (const s of state.sessions) {
      map[s.date] = Math.max(map[s.date] ?? 0, Math.min(1, s.score / 100));
    }
    return map;
  }, [state.sessions]);

  return (
    <div className="space-y-5">
      <SectionHead
        eyebrow="Tracking"
        title="Progress"
        sub="Everything you have logged, and what it adds up to."
      />

      <Tabs<Tab>
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "overview", label: "Overview" },
          { value: "weight", label: "Weight", count: state.weights.length },
          { value: "measurements", label: "Measurements", count: state.measurements.length },
          { value: "records", label: "Records", count: prs.length },
          { value: "photos", label: "Photos", count: state.photos.length },
        ]}
      />

      {/* ==================================================== OVERVIEW */}
      {tab === "overview" && (
        <div className="space-y-5">
          <div className="stagger grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Total workouts" value={totals.workouts} icon="dumbbell" tone="primary" />
            <Stat
              label="Time trained"
              value={`${Math.floor(totals.minutes / 60)}h ${totals.minutes % 60}m`}
              icon="clock"
            />
            <Stat label="Volume lifted" value={`${(totals.volumeKg / 1000).toFixed(1)}t`} icon="chart" />
            <Stat
              label="Current streak"
              value={totals.streak}
              unit={`best ${totals.longest}`}
              icon="flame"
              tone={totals.streak > 0 ? "primary" : "default"}
            />
          </div>

          {state.sessions.length === 0 ? (
            <EmptyState
              icon="dumbbell"
              title="No sessions logged yet"
              body="Complete your first workout and your charts will start filling in here."
            />
          ) : (
            <>
              <Panel>
                <h3 className="mb-1 text-sm font-semibold">Training consistency</h3>
                <p className="mb-4 text-xs text-muted">Every day you trained over the last 12 weeks.</p>
                <ActivityGrid days={activityDays} />
              </Panel>

              <div className="grid gap-3 lg:grid-cols-2">
                <ChartCard
                  title="Workout frequency"
                  sub="Sessions per week, against your plan"
                  table={{
                    columns: ["Week of", "Sessions"],
                    rows: sessionsPerWeek(state.sessions, 8, state.settings.weekStartsOn).map((p) => [p.label, p.value]),
                  }}
                >
                  <BarChart
                    points={sessionsPerWeek(state.sessions, 8, state.settings.weekStartsOn)}
                    target={state.plan?.days.filter((d) => d.workoutId && d.kind !== "recovery").length}
                  />
                </ChartCard>

                <ChartCard
                  title="Weekly training volume"
                  sub="Total kg moved per week — the clearest single measure of workload"
                  table={{
                    columns: ["Week of", "Volume (kg)"],
                    rows: volumePerWeek(state.sessions, 8, state.settings.weekStartsOn).map((p) => [p.label, p.value]),
                  }}
                >
                  <BarChart points={volumePerWeek(state.sessions, 8, state.settings.weekStartsOn)} unit=" kg" />
                </ChartCard>
              </div>

              {lifts.length > 0 && liftPoints.length >= 2 && (
                <ChartCard
                  title="Strength progress"
                  sub="Estimated one-rep max, derived from the best set each session"
                  action={
                    <div className="hide-scrollbar flex max-w-[240px] gap-1 overflow-x-auto sm:max-w-none">
                      {lifts.slice(0, 5).map((id) => (
                        <Chip key={id} active={activeLift === id} onClick={() => setSelectedLift(id)}>
                          {getExercise(id)?.name.replace(/^(Barbell|Dumbbell|Cable) /, "")}
                        </Chip>
                      ))}
                    </div>
                  }
                  table={{
                    columns: ["Date", "Est. 1RM (kg)"],
                    rows: liftPoints.map((p) => [p.label, p.value]),
                  }}
                >
                  <LineChart
                    series={[{ name: getExercise(activeLift!)?.name ?? "Lift", points: liftPoints }]}
                    height={220}
                    unit=" kg"
                    decimals={1}
                  />
                </ChartCard>
              )}
            </>
          )}
        </div>
      )}

      {/* ====================================================== WEIGHT */}
      {tab === "weight" && (
        <div className="space-y-5">
          <div className="stagger grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Starting" value={units.formatWeight(startWeight, 1).split(" ")[0]} unit={units.weightUnit} />
            <Stat
              label="Current"
              value={units.formatWeight(currentWeight, 1).split(" ")[0]}
              unit={units.weightUnit}
              tone="primary"
            />
            <Stat label="Target" value={units.formatWeight(profile.targetWeightKg, 1).split(" ")[0]} unit={units.weightUnit} />
            <Stat
              label="Change"
              value={`${change > 0 ? "+" : ""}${units.toDisplayWeight(change).toFixed(1)}`}
              unit={units.weightUnit}
              delta={{
                value: `${Math.round(goalPct)}% of goal`,
                direction: change > 0.05 ? "up" : change < -0.05 ? "down" : "flat",
              }}
            />
          </div>

          <Panel>
            <div className="mb-2 flex items-baseline justify-between">
              <span className="text-sm font-semibold">Goal progress</span>
              <span className="numeric text-sm text-muted">
                {units.formatWeight(startWeight, 1)} → {units.formatWeight(profile.targetWeightKg, 1)}
              </span>
            </div>
            <ProgressBar value={goalPct} size="lg" />
            <p className="mt-2 text-xs text-muted">
              {goalPct >= 100
                ? "You have reached your target weight. Worth setting a new goal."
                : `${Math.round(goalPct)}% of the way there — ${units.formatWeight(Math.abs(profile.targetWeightKg - currentWeight), 1)} to go.`}
            </p>
          </Panel>

          <div className="flex justify-end">
            <Button variant="primary" icon="plus" onClick={() => setWeightOpen(true)}>
              Log weight
            </Button>
          </div>

          {weights.length >= 2 ? (
            <ChartCard
              title="Weight over time"
              sub="The solid line is your 7-day average — day-to-day changes are mostly water, not fat."
              legend={[
                { label: "Daily entries", color: "var(--s3)" },
                { label: "7-day average", color: "var(--s1)" },
              ]}
              table={{
                columns: ["Date", `Weight (${units.weightUnit})`],
                rows: [...state.weights]
                  .sort((a, b) => b.date.localeCompare(a.date))
                  .map((w) => [w.date, units.toDisplayWeight(w.kg).toFixed(1)]),
              }}
            >
              <LineChart
                series={[
                  { name: "Daily entries", points: weights, color: "var(--s3)" },
                  { name: "7-day average", points: smoothed, color: "var(--s1)" },
                ]}
                height={240}
                unit=" kg"
                decimals={1}
                reference={{ value: profile.targetWeightKg, label: "Target" }}
              />
            </ChartCard>
          ) : (
            <EmptyState
              icon="scale"
              title="Log at least two weigh-ins"
              body="Weight bounces around daily, so the trend only becomes readable once there are a few entries."
              action={
                <Button variant="primary" size="sm" onClick={() => setWeightOpen(true)}>
                  Log weight
                </Button>
              }
            />
          )}

          {state.weights.length > 0 && (
            <Panel padded={false}>
              <div className="border-b border-line px-5 py-3.5">
                <h3 className="text-sm font-semibold">All entries</h3>
              </div>
              <div className="max-h-80 divide-y divide-line overflow-y-auto">
                {[...state.weights]
                  .sort((a, b) => b.date.localeCompare(a.date))
                  .map((w) => (
                    <div key={w.date} className="flex items-center gap-3 px-5 py-3">
                      <span className="numeric w-24 shrink-0 text-xs text-faint">{w.date}</span>
                      <span className="numeric flex-1 text-sm font-semibold">{units.formatWeight(w.kg, 1)}</span>
                      {w.note && <span className="min-w-0 flex-[2] truncate text-xs text-muted">{w.note}</span>}
                      <button
                        onClick={() => removeWeight(w.date)}
                        aria-label="Delete entry"
                        className="shrink-0 text-faint transition-colors hover:text-danger"
                      >
                        <Icon name="trash" size={14} />
                      </button>
                    </div>
                  ))}
              </div>
            </Panel>
          )}
        </div>
      )}

      {/* ================================================ MEASUREMENTS */}
      {tab === "measurements" && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-lg text-sm text-muted">
              Measurements often move when the scale does not — especially early on, when you are gaining muscle
              and losing fat at the same time.
            </p>
            <Button variant="primary" icon="plus" onClick={() => setMeasureOpen(true)}>
              Add measurements
            </Button>
          </div>

          {measurementSeries.length === 0 ? (
            <EmptyState
              icon="ruler"
              title="No measurements yet"
              body="Waist and chest are the two most useful to start with. Measure at the same time of day for consistency."
              action={
                <Button variant="primary" size="sm" onClick={() => setMeasureOpen(true)}>
                  Add measurements
                </Button>
              }
            />
          ) : (
            <>
              <div className="stagger grid grid-cols-2 gap-3 lg:grid-cols-4">
                {measurementSeries.map((s) => {
                  const first = s.points[0].value;
                  const last = s.points.at(-1)!.value;
                  const diff = last - first;
                  return (
                    <Stat
                      key={s.key}
                      label={s.label}
                      value={units.toDisplayLength(last).toFixed(1)}
                      unit={units.lengthUnit}
                      delta={
                        s.points.length > 1
                          ? {
                              value: `${diff > 0 ? "+" : ""}${units.toDisplayLength(diff).toFixed(1)} ${units.lengthUnit}`,
                              direction: diff > 0.1 ? "up" : diff < -0.1 ? "down" : "flat",
                            }
                          : undefined
                      }
                    />
                  );
                })}
              </div>

              {measurementSeries.filter((s) => s.points.length >= 2).length > 0 && (
                <ChartCard
                  title="Measurements over time"
                  sub="All values in centimetres"
                  legend={measurementSeries
                    .filter((s) => s.points.length >= 2)
                    .slice(0, 6)
                    .map((s, i) => ({ label: s.label, color: `var(--s${(i % 6) + 1})` }))}
                  table={{
                    columns: ["Date", ...measurementSeries.map((s) => s.label)],
                    rows: [...state.measurements]
                      .sort((a, b) => b.date.localeCompare(a.date))
                      .map((m) => [m.date, ...measurementSeries.map((s) => m.values[s.key] ?? "—")]),
                  }}
                >
                  <LineChart
                    series={measurementSeries
                      .filter((s) => s.points.length >= 2)
                      .slice(0, 6)
                      .map((s) => ({ name: s.label, points: s.points }))}
                    height={240}
                    unit=" cm"
                    decimals={1}
                    showArea={false}
                  />
                </ChartCard>
              )}
            </>
          )}
        </div>
      )}

      {/* ===================================================== RECORDS */}
      {tab === "records" && (
        <div className="space-y-5">
          {prs.length === 0 ? (
            <EmptyState
              icon="trophy"
              title="No records yet"
              body="Complete a workout with weighted sets and your personal records start tracking automatically."
            />
          ) : (
            <>
              <Callout tone="success" icon="trophy">
                Records use estimated one-rep max, so a heavier set at fewer reps and a lighter set at more reps
                are directly comparable.
              </Callout>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {prs.map((p) => (
                  <Panel key={p.exerciseId}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold leading-snug">{p.name}</h3>
                        <p className="mt-0.5 text-[11px] text-faint">Set {formatDay(p.date)}</p>
                      </div>
                      {p.change !== null && p.change > 0 && (
                        <Chip tone="success">
                          <Icon name="up" size={10} />+{p.change}
                        </Chip>
                      )}
                    </div>

                    <div className="mt-3 flex items-baseline gap-2">
                      <span className="numeric text-3xl font-bold text-primary">{p.current}</span>
                      <span className="text-sm text-faint">{p.loaded ? "kg" : "reps"}</span>
                    </div>

                    <div className="mt-2 flex items-center gap-3 text-xs text-muted">
                      <span>{p.reps} rep set</span>
                      {p.previous !== null && (
                        <span className="numeric text-faint">
                          was {p.previous} {p.loaded ? "kg" : "reps"}
                        </span>
                      )}
                    </div>
                  </Panel>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* ====================================================== PHOTOS */}
      {tab === "photos" && (
        <div className="space-y-5">
          <Callout tone="info" icon="lock" title="These stay on this device">
            Progress photos are stored in your browser only. They are never uploaded anywhere, and clearing your
            browser data removes them permanently.
          </Callout>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-lg text-sm text-muted">
              Same lighting, same time of day, same pose. Photos taken four weeks apart show changes the scale
              misses entirely.
            </p>
            <div className="flex gap-2">
              {state.settings.privatePhotos && sortedPhotos.length > 0 && (
                <Button
                  variant="outline"
                  icon={photosRevealed ? "lock" : "eye"}
                  onClick={() => setPhotosRevealed((v) => !v)}
                >
                  {photosRevealed ? "Hide" : "Reveal"}
                </Button>
              )}
              <Button variant="primary" icon="camera" onClick={() => fileRef.current?.click()}>
                Add photo
              </Button>
            </div>
          </div>

          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              void handlePhoto(e.target.files?.[0]);
              e.target.value = "";
            }}
          />

          {sortedPhotos.length === 0 ? (
            <EmptyState
              icon="camera"
              title="No progress photos yet"
              body="The first one is the useful one — you cannot compare to something you never took."
              action={
                <Button variant="primary" size="sm" onClick={() => fileRef.current?.click()}>
                  Add your first photo
                </Button>
              }
            />
          ) : (
            <>
              {sortedPhotos.length >= 2 && (
                <Panel>
                  <h3 className="mb-4 text-sm font-semibold">Before and current</h3>
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      { label: "Before", photo: compare.before ?? sortedPhotos[0] },
                      { label: "Current", photo: compare.after ?? sortedPhotos.at(-1)! },
                    ].map(({ label, photo }) => (
                      <div key={label}>
                        <div className="eyebrow mb-2">{label}</div>
                        <div className="relative overflow-hidden rounded-xl border border-line bg-surface-2">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={photo.dataUrl}
                            alt={`${label} progress photo from ${photo.date}`}
                            className={cn(
                              "aspect-[3/4] w-full object-cover transition-all",
                              !photosRevealed && "blur-xl",
                            )}
                          />
                        </div>
                        <div className="numeric mt-1.5 text-xs text-faint">{photo.date}</div>
                      </div>
                    ))}
                  </div>
                  {sortedPhotos.length > 2 && (
                    <p className="mt-3 text-xs text-muted">
                      Tap any photo below to set it as the comparison point.
                    </p>
                  )}
                </Panel>
              )}

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {sortedPhotos.map((p) => (
                  <div key={p.id} className="group relative overflow-hidden rounded-xl border border-line">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={p.dataUrl}
                      alt={`Progress photo from ${p.date}`}
                      className={cn("aspect-[3/4] w-full object-cover transition-all", !photosRevealed && "blur-xl")}
                    />
                    <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-1 bg-gradient-to-t from-black/80 to-transparent p-2">
                      <span className="numeric text-[10px] text-white/90">{p.date}</span>
                      <button
                        onClick={() => removePhoto(p.id)}
                        aria-label="Delete photo"
                        className="text-white/60 transition-colors hover:text-danger"
                      >
                        <Icon name="trash" size={13} />
                      </button>
                    </div>
                    <div className="absolute inset-x-0 top-0 flex gap-1 p-2 opacity-0 transition-opacity group-hover:opacity-100">
                      <button
                        onClick={() => setCompare((c) => ({ ...c, before: p }))}
                        className="rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] text-white"
                      >
                        Before
                      </button>
                      <button
                        onClick={() => setCompare((c) => ({ ...c, after: p }))}
                        className="rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] text-white"
                      >
                        Current
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* ------------------------------------------------ weight modal */}
      <Modal
        open={weightOpen}
        onClose={() => setWeightOpen(false)}
        title="Log your weight"
        sub="Most consistent first thing in the morning, before eating."
        footer={
          <Button
            variant="primary"
            className="w-full"
            onClick={() => {
              logWeight({ date: wDate, kg: wKg, note: wNote.trim() || undefined });
              setWNote("");
              setWeightOpen(false);
            }}
          >
            Save entry
          </Button>
        }
      >
        <div className="space-y-4">
          <Field label="Date">
            <Input type="date" value={wDate} max={todayISO()} onChange={(e) => setWDate(e.target.value)} />
          </Field>
          <Field label={`Weight (${units.weightUnit})`}>
            <NumberInput
              value={Math.round(units.toDisplayWeight(wKg) * 10) / 10}
              onChange={(v) => setWKg(units.fromDisplayWeight(v))}
              step={units.imperial ? 0.5 : 0.1}
              min={0}
              suffix={units.weightUnit}
            />
          </Field>
          <Field label="Note (optional)" hint="Useful context — travel, illness, a heavy meal the night before.">
            <TextArea value={wNote} onChange={(e) => setWNote(e.target.value)} placeholder="Felt bloated after a late dinner." />
          </Field>
        </div>
      </Modal>

      {/* ------------------------------------------- measurement modal */}
      <Modal
        open={measureOpen}
        onClose={() => setMeasureOpen(false)}
        title="Add measurements"
        sub="Fill in whichever you track — blank fields are ignored."
        footer={
          <Button
            variant="primary"
            className="w-full"
            disabled={Object.keys(mValues).length === 0}
            onClick={() => {
              logMeasurement({ date: mDate, values: mValues });
              setMValues({});
              setMeasureOpen(false);
            }}
          >
            Save measurements
          </Button>
        }
      >
        <div className="space-y-4">
          <Field label="Date">
            <Input type="date" value={mDate} max={todayISO()} onChange={(e) => setMDate(e.target.value)} />
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            {MEASUREMENTS.map((m) => (
              <Field key={m.key} label={`${m.label} (${units.lengthUnit})`}>
                <Input
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  value={
                    mValues[m.key] !== undefined
                      ? Math.round(units.toDisplayLength(mValues[m.key]!) * 10) / 10
                      : ""
                  }
                  onChange={(e) => {
                    const raw = e.target.value;
                    setMValues((prev) => {
                      const next = { ...prev };
                      if (raw === "") delete next[m.key];
                      else next[m.key] = units.fromDisplayLength(parseFloat(raw));
                      return next;
                    });
                  }}
                  placeholder="—"
                />
              </Field>
            ))}
          </div>
        </div>
      </Modal>
    </div>
  );
}
