"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useDeferredValue, useMemo, useState } from "react";
import {
  EQUIPMENT_LABEL,
  EXERCISES,
  LIBRARY_CATEGORIES,
  MUSCLE_LABEL,
  canPerform,
} from "@/lib/exercises";
import { useStore } from "@/components/store";
import { ExerciseFigure } from "@/components/ExerciseFigure";
import { Icon } from "@/components/icons";
import { Button, Chip, EmptyState, Input, Panel, SectionHead, Toggle, cn } from "@/components/ui";
import type { Difficulty, EquipmentKey, ExerciseType, Muscle } from "@/lib/types";

const TYPES: { value: ExerciseType | "all"; label: string }[] = [
  { value: "all", label: "All" },
  { value: "compound", label: "Compound" },
  { value: "isolation", label: "Isolation" },
  { value: "core", label: "Core" },
  { value: "cardio", label: "Cardio" },
  { value: "mobility", label: "Mobility" },
];

const DIFFICULTIES: { value: Difficulty | "all"; label: string }[] = [
  { value: "all", label: "Any level" },
  { value: "beginner", label: "Beginner" },
  { value: "intermediate", label: "Intermediate" },
  { value: "advanced", label: "Advanced" },
];

function LibraryInner() {
  const searchParams = useSearchParams();
  const { state } = useStore();
  const profile = state.profile;

  const [query, setQuery] = useState("");
  const [muscle, setMuscle] = useState<Muscle | "all">(
    (searchParams.get("muscle") as Muscle) ?? "all",
  );
  const [equipment, setEquipment] = useState<EquipmentKey | "all">("all");
  const [type, setType] = useState<ExerciseType | "all">("all");
  const [difficulty, setDifficulty] = useState<Difficulty | "all">("all");
  const [onlyMine, setOnlyMine] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  const deferredQuery = useDeferredValue(query);

  const results = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    return EXERCISES.filter((ex) => {
      if (q && !`${ex.name} ${ex.primary.join(" ")} ${ex.pattern}`.toLowerCase().includes(q)) return false;
      if (muscle !== "all" && !ex.primary.includes(muscle) && !ex.secondary.includes(muscle)) return false;
      if (equipment !== "all" && !ex.equipment.includes(equipment)) return false;
      if (type !== "all" && ex.type !== type) return false;
      if (difficulty !== "all" && ex.difficulty !== difficulty) return false;
      if (onlyMine && profile && !canPerform(ex, profile.equipment)) return false;
      return true;
    });
  }, [deferredQuery, muscle, equipment, type, difficulty, onlyMine, profile]);

  const activeFilters =
    (muscle !== "all" ? 1 : 0) +
    (equipment !== "all" ? 1 : 0) +
    (type !== "all" ? 1 : 0) +
    (difficulty !== "all" ? 1 : 0) +
    (onlyMine ? 1 : 0);

  const reset = () => {
    setMuscle("all");
    setEquipment("all");
    setType("all");
    setDifficulty("all");
    setOnlyMine(false);
    setQuery("");
  };

  return (
    <div className="space-y-5">
      <SectionHead
        eyebrow="Library"
        title="Exercise Library"
        sub={`${EXERCISES.length} movements with instructions, form cues, common mistakes, and alternatives.`}
      />

      {/* ------------------------------------------------------ search */}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-faint">
            <Icon name="search" size={16} />
          </span>
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search exercises…"
            className="pl-10"
          />
        </div>
        <Button
          variant={showFilters || activeFilters ? "primary" : "outline"}
          icon="filter"
          onClick={() => setShowFilters((v) => !v)}
        >
          {activeFilters ? `Filters · ${activeFilters}` : "Filters"}
        </Button>
      </div>

      {/* ---------------------------------------------------- category */}
      <div className="hide-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        <Chip active={muscle === "all"} onClick={() => setMuscle("all")}>
          All muscles
        </Chip>
        {LIBRARY_CATEGORIES.map((m) => (
          <Chip key={m} active={muscle === m} onClick={() => setMuscle(m)}>
            {MUSCLE_LABEL[m]}
          </Chip>
        ))}
      </div>

      {/* ----------------------------------------------------- filters */}
      {showFilters && (
        <Panel className="animate-fade-up">
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <div className="eyebrow mb-2">Exercise type</div>
              <div className="flex flex-wrap gap-1.5">
                {TYPES.map((t) => (
                  <Chip key={t.value} active={type === t.value} onClick={() => setType(t.value)}>
                    {t.label}
                  </Chip>
                ))}
              </div>
            </div>

            <div>
              <div className="eyebrow mb-2">Difficulty</div>
              <div className="flex flex-wrap gap-1.5">
                {DIFFICULTIES.map((t) => (
                  <Chip key={t.value} active={difficulty === t.value} onClick={() => setDifficulty(t.value)}>
                    {t.label}
                  </Chip>
                ))}
              </div>
            </div>

            <div className="sm:col-span-2">
              <div className="eyebrow mb-2">Equipment</div>
              <div className="flex flex-wrap gap-1.5">
                <Chip active={equipment === "all"} onClick={() => setEquipment("all")}>
                  Any
                </Chip>
                {(Object.keys(EQUIPMENT_LABEL) as EquipmentKey[]).map((e) => (
                  <Chip key={e} active={equipment === e} onClick={() => setEquipment(e)}>
                    {EQUIPMENT_LABEL[e]}
                  </Chip>
                ))}
              </div>
            </div>
          </div>

          {profile && (
            <div className="mt-2 border-t border-line">
              <Toggle
                checked={onlyMine}
                onChange={setOnlyMine}
                label="Only what I can do"
                description="Hides anything needing equipment that is not on your profile."
              />
            </div>
          )}

          {activeFilters > 0 && (
            <Button variant="ghost" size="sm" icon="x" className="mt-1" onClick={reset}>
              Clear all filters
            </Button>
          )}
        </Panel>
      )}

      {/* ----------------------------------------------------- results */}
      <div className="flex items-baseline justify-between">
        <span className="text-sm text-muted">
          {results.length} exercise{results.length === 1 ? "" : "s"}
        </span>
      </div>

      {results.length === 0 ? (
        <EmptyState
          icon="search"
          title="Nothing matches those filters"
          body="Try widening the muscle group or clearing the equipment filter."
          action={
            <Button variant="outline" size="sm" onClick={reset}>
              Clear filters
            </Button>
          }
        />
      ) : (
        <div className="stagger grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {results.map((ex) => {
            const usable = !profile || canPerform(ex, profile.equipment);
            return (
              <Link
                key={ex.id}
                href={`/exercises/${ex.id}`}
                className={cn(
                  "panel panel-hi group lift zoom-host flex flex-col overflow-hidden p-3 hover:border-line-strong",
                  !usable && "opacity-60",
                )}
              >
                <ExerciseFigure exerciseId={ex.id} pattern={ex.pattern} className="h-32" compact animated={false} />

                <div className="flex flex-1 flex-col px-1 pb-1 pt-3">
                  <h3 className="text-sm font-semibold leading-snug">{ex.name}</h3>
                  <p className="mt-1 text-xs text-muted">
                    {ex.primary.map((m) => MUSCLE_LABEL[m]).join(", ")}
                  </p>

                  <div className="mt-2.5 flex flex-wrap gap-1">
                    <Chip tone={ex.type === "compound" ? "primary" : "default"}>{ex.type}</Chip>
                    <Chip
                      tone={
                        ex.difficulty === "beginner"
                          ? "success"
                          : ex.difficulty === "advanced"
                            ? "warn"
                            : "default"
                      }
                    >
                      {ex.difficulty}
                    </Chip>
                  </div>

                  {!usable && (
                    <div className="mt-2 flex items-center gap-1.5 text-[11px] text-faint">
                      <Icon name="lock" size={11} />
                      Needs equipment you do not have
                    </div>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function ExerciseLibraryPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-3">
          <div className="skeleton h-9 w-56" />
          <div className="skeleton h-11 w-full" />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="skeleton h-56" />
            ))}
          </div>
        </div>
      }
    >
      <LibraryInner />
    </Suspense>
  );
}
