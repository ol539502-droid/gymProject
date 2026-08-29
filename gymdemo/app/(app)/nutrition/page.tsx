"use client";

import { useMemo, useState } from "react";
import { waterTargetMl } from "@/lib/calc";
import { DIET_LABEL, SLOT_LABEL, availableFoods, recommendedMeals } from "@/lib/foods";
import { addDays, formatDay, fromISO, nutritionTargets, nutritionTotals, toISO, todayISO } from "@/lib/stats";
import { useStore } from "@/components/store";
import { Icon } from "@/components/icons";
import { AnimatedNumber, SuccessCheck, staggerAt } from "@/components/motion";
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
  Ring,
  SectionHead,
  Tabs,
  WhyNote,
  cn,
} from "@/components/ui";
import type { Food, MealRecipe, MealSlot } from "@/lib/types";

const SLOTS: MealSlot[] = ["breakfast", "lunch", "dinner", "snack"];

export default function NutritionPage() {
  const { state, addFood, removeFood, addWater } = useStore();
  const profile = state.profile!;

  const [tab, setTab] = useState<"today" | "meals">("today");
  const [date, setDate] = useState(todayISO());
  const [addingTo, setAddingTo] = useState<MealSlot | null>(null);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Food | null>(null);
  const [servings, setServings] = useState(1);
  const [recipe, setRecipe] = useState<MealRecipe | null>(null);

  const targets = useMemo(() => nutritionTargets(state), [state]);
  const day = state.nutrition[date];
  const totals = nutritionTotals(day);
  const water = day?.waterMl ?? 0;
  const waterTarget = waterTargetMl(profile);

  const foods = useMemo(() => availableFoods(profile), [profile]);
  const filteredFoods = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return foods;
    return foods.filter((f) => `${f.name} ${f.tags.join(" ")}`.toLowerCase().includes(q));
  }, [foods, query]);

  const meals = useMemo(() => recommendedMeals(profile), [profile]);

  const isToday = date === todayISO();

  if (!targets) return null;

  const remaining = targets.calories.target - totals.kcal;

  return (
    <div className="space-y-5">
      <SectionHead
        eyebrow="Nutrition"
        title="Nutrition"
        sub={`Targets built from your goal of ${profile.primaryGoal.replace(/_/g, " ")}, your body, and your activity.`}
      />

      <Tabs value={tab} onChange={setTab} tabs={[{ value: "today", label: "Daily log" }, { value: "meals", label: "Meal ideas", count: meals.length }]} />

      {/* ====================================================== TODAY */}
      {tab === "today" && (
        <div className="space-y-5">
          {/* Date nav */}
          <div className="flex items-center justify-between gap-3">
            <Button variant="ghost" size="sm" icon="left" onClick={() => setDate(toISO(addDays(fromISO(date), -1)))}>
              Previous
            </Button>
            <div className="text-center">
              <div className="text-sm font-semibold">{isToday ? "Today" : formatDay(date)}</div>
              <div className="numeric text-[11px] text-faint">{date}</div>
            </div>
            <Button
              variant="ghost"
              size="sm"
              iconRight="right"
              disabled={isToday}
              onClick={() => setDate(toISO(addDays(fromISO(date), 1)))}
            >
              Next
            </Button>
          </div>

          {/* Rings */}
          <Panel>
            <div className="grid gap-6 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center">
              <div className="flex justify-center">
                <Ring value={totals.kcal} max={targets.calories.target} size={150} stroke={12}>
                  <div>
                    <div className="numeric text-3xl font-bold">
                      <AnimatedNumber value={totals.kcal} />
                    </div>
                    <div className="text-[10px] text-faint">of {targets.calories.target} kcal</div>
                    <div
                      className={cn(
                        "numeric mt-1 text-[11px] font-semibold",
                        remaining >= 0 ? "text-primary" : "text-warn",
                      )}
                    >
                      {remaining >= 0 ? `${remaining} left` : `${Math.abs(remaining)} over`}
                    </div>
                  </div>
                </Ring>
              </div>

              <div className="space-y-4">
                {[
                  { label: "Protein", v: totals.protein, t: targets.proteinG, tone: "primary" as const },
                  { label: "Carbohydrate", v: totals.carbs, t: targets.carbsG, tone: "info" as const },
                  { label: "Fat", v: totals.fat, t: targets.fatG, tone: "warn" as const },
                ].map((m) => (
                  <div key={m.label}>
                    <div className="mb-1.5 flex items-baseline justify-between">
                      <span className="text-sm text-muted">{m.label}</span>
                      <span className="numeric text-sm">
                        <span className="font-semibold">{m.v}</span>
                        <span className="text-faint"> / {m.t} g</span>
                      </span>
                    </div>
                    <ProgressBar value={m.v} max={m.t} tone={m.tone} />
                  </div>
                ))}

                {totals.protein < targets.proteinG * 0.7 && totals.kcal > 0 && (
                  <WhyNote>
                    You are {targets.proteinG - totals.protein}g short on protein. It is the macro that most
                    directly protects and builds muscle, so it is the one worth hitting first.
                  </WhyNote>
                )}
              </div>
            </div>
          </Panel>

          {/* Water */}
          <Panel>
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-info">
                  <Icon name="droplet" size={17} />
                </span>
                <h3 className="text-sm font-semibold">Hydration</h3>
              </div>
              <span className="numeric text-lg font-bold">
                <AnimatedNumber value={water / 1000} decimals={1} />
                <span className="text-sm font-normal text-faint"> / {(waterTarget / 1000).toFixed(1)} L</span>
              </span>
            </div>

            <ProgressBar value={water} max={waterTarget} size="lg" tone="info" />

            {/* Target reached — a single confirmation, then it just sits there. */}
            {water >= waterTarget && (
              <div
                className="mt-3 flex items-center gap-2 rounded-xl border border-success/30 bg-success/10 px-3.5 py-2.5 text-[13px] font-semibold text-success enter-pop"
                role="status"
              >
                <SuccessCheck size={15} />
                Daily hydration goal complete
              </div>
            )}

            <div className="mt-3 flex flex-wrap gap-2">
              {[250, 500, 750].map((ml) => (
                <Button key={ml} variant="secondary" size="sm" icon="plus" onClick={() => addWater(ml, date)}>
                  {ml} ml
                </Button>
              ))}
              {water > 0 && (
                <Button variant="ghost" size="sm" icon="minus" onClick={() => addWater(-250, date)}>
                  Undo 250 ml
                </Button>
              )}
            </div>

            <p className="mt-3 text-xs text-faint">
              A guide based on {profile.weightKg} kg bodyweight plus a training allowance — thirst and pale
              urine are more reliable than hitting an exact number.
            </p>
          </Panel>

          {/* Meals */}
          <div className="space-y-3">
            {SLOTS.map((slot) => {
              const entries = day?.entries.filter((e) => e.slot === slot) ?? [];
              const slotKcal = entries.reduce((t, e) => t + e.kcal, 0);

              return (
                <Panel key={slot} padded={false}>
                  <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
                    <div className="flex items-baseline gap-2.5">
                      <h3 className="text-sm font-semibold">{SLOT_LABEL[slot]}</h3>
                      {slotKcal > 0 && <span className="numeric text-xs text-faint">{slotKcal} kcal</span>}
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      icon="plus"
                      onClick={() => {
                        setAddingTo(slot);
                        setQuery("");
                        setSelected(null);
                        setServings(1);
                      }}
                    >
                      Add
                    </Button>
                  </div>

                  {entries.length === 0 ? (
                    <p className="px-5 py-5 text-sm text-faint">Nothing logged.</p>
                  ) : (
                    <div className="divide-y divide-line">
                      {entries.map((e) => (
                        <div key={e.id} className="flex items-center gap-3 px-5 py-3">
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm">{e.name}</div>
                            <div className="numeric text-[11px] text-faint">
                              {e.servings}× · {e.protein}p / {e.carbs}c / {e.fat}f
                            </div>
                          </div>
                          <span className="numeric shrink-0 text-sm font-semibold">{e.kcal}</span>
                          <button
                            onClick={() => removeFood(e.id, date)}
                            aria-label="Remove"
                            className="shrink-0 text-faint transition-colors hover:text-danger"
                          >
                            <Icon name="trash" size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </Panel>
              );
            })}
          </div>

          <Callout tone="info" icon="info">
            Calorie and macro targets are estimates from standard equations. Use the scale trend over two to
            three weeks as the real feedback, and adjust from there.
          </Callout>
        </div>
      )}

      {/* ====================================================== MEALS */}
      {tab === "meals" && (
        <div className="space-y-5">
          <WhyNote>
            {profile.diet !== "no_preference" || profile.allergies.length || profile.avoidFoods.length
              ? `Filtered for ${DIET_LABEL[profile.diet].toLowerCase()}${profile.allergies.length ? `, excluding ${profile.allergies.join(", ")}` : ""}${profile.avoidFoods.length ? `, and without ${profile.avoidFoods.join(", ")}` : ""}.`
              : `Chosen to fit your goal of ${profile.primaryGoal.replace(/_/g, " ")} and your ${targets.calories.target} kcal target.`}
          </WhyNote>

          {meals.length === 0 ? (
            <EmptyState
              icon="nutrition"
              title="No meals match your restrictions"
              body="Your diet, allergies and avoided foods rule out every recipe we have. Loosening one of them in your profile will bring options back."
            />
          ) : (
            SLOTS.map((slot) => {
              const list = meals.filter((m) => m.slot === slot);
              if (!list.length) return null;
              return (
                <div key={slot}>
                  <h3 className="display mb-3 text-lg">{SLOT_LABEL[slot]}</h3>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {list.map((m, i) => (
                      <Panel key={m.id} interactive className="flex flex-col enter" style={staggerAt(i)}>
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="text-sm font-semibold leading-snug">{m.name}</h4>
                          <Chip>{m.prepMin} min</Chip>
                        </div>

                        <div className="numeric mt-3 flex items-baseline gap-1">
                          <span className="text-2xl font-bold">{m.kcal}</span>
                          <span className="text-xs text-faint">kcal</span>
                        </div>

                        <div className="numeric mt-1 flex gap-3 text-[11px] text-muted">
                          <span>{m.protein}g protein</span>
                          <span>{m.carbs}g carbs</span>
                          <span>{m.fat}g fat</span>
                        </div>

                        <div className="mt-3 flex flex-wrap gap-1">
                          {m.tags.slice(0, 3).map((t) => (
                            <Chip key={t}>{t}</Chip>
                          ))}
                        </div>

                        <div className="mt-4 flex gap-2">
                          <Button variant="secondary" size="sm" className="flex-1" onClick={() => setRecipe(m)}>
                            Recipe
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="flex-1"
                            onClick={() => {
                              addFood(
                                {
                                  id: `${Date.now()}-${m.id}`,
                                  foodId: m.id,
                                  name: m.name,
                                  slot: m.slot,
                                  servings: 1,
                                  kcal: m.kcal,
                                  protein: m.protein,
                                  carbs: m.carbs,
                                  fat: m.fat,
                                  loggedAt: Date.now(),
                                },
                                date,
                              );
                              setTab("today");
                            }}
                          >
                            Log it
                          </Button>
                        </div>
                      </Panel>
                    ))}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* --------------------------------------------- add food modal */}
      <Modal
        open={addingTo !== null}
        onClose={() => setAddingTo(null)}
        title={addingTo ? `Add to ${SLOT_LABEL[addingTo].toLowerCase()}` : ""}
        sub={selected ? undefined : "Search the food database."}
        footer={
          selected ? (
            <div className="flex gap-2">
              <Button variant="ghost" className="flex-1" onClick={() => setSelected(null)}>
                Back
              </Button>
              <Button
                variant="primary"
                className="flex-1"
                onClick={() => {
                  if (!selected || !addingTo) return;
                  addFood(
                    {
                      id: `${Date.now()}-${selected.id}`,
                      foodId: selected.id,
                      name: selected.name,
                      slot: addingTo,
                      servings,
                      kcal: Math.round(selected.kcal * servings),
                      protein: Math.round(selected.protein * servings),
                      carbs: Math.round(selected.carbs * servings),
                      fat: Math.round(selected.fat * servings),
                      loggedAt: Date.now(),
                    },
                    date,
                  );
                  setAddingTo(null);
                  setSelected(null);
                }}
              >
                Add {Math.round(selected.kcal * servings)} kcal
              </Button>
            </div>
          ) : undefined
        }
      >
        {selected ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-line bg-surface-2 p-4">
              <div className="font-semibold">{selected.name}</div>
              <div className="mt-0.5 text-xs text-muted">Per {selected.serving}</div>
              <div className="numeric mt-3 grid grid-cols-4 gap-2 text-center">
                {[
                  ["kcal", Math.round(selected.kcal * servings)],
                  ["protein", Math.round(selected.protein * servings)],
                  ["carbs", Math.round(selected.carbs * servings)],
                  ["fat", Math.round(selected.fat * servings)],
                ].map(([label, v]) => (
                  <div key={label} className="rounded-lg bg-bg/50 py-2">
                    <div className="text-base font-bold">{v}</div>
                    <div className="text-[10px] text-faint">{label}</div>
                  </div>
                ))}
              </div>
            </div>

            <Field label="Servings">
              <NumberInput value={servings} onChange={setServings} step={0.25} min={0.25} max={10} />
            </Field>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-faint">
                <Icon name="search" size={16} />
              </span>
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search foods…"
                className="pl-10"
                autoFocus
              />
            </div>

            <div className="max-h-80 space-y-1.5 overflow-y-auto">
              {filteredFoods.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted">
                  Nothing matches. The database covers common whole foods rather than branded products.
                </p>
              ) : (
                filteredFoods.map((f) => (
                  <button
                    key={f.id}
                    onClick={() => {
                      setSelected(f);
                      setServings(1);
                    }}
                    className="flex w-full items-center gap-3 rounded-xl border border-line bg-surface-2 p-3 text-left transition-colors hover:border-primary hover:bg-primary-soft"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{f.name}</span>
                      <span className="block text-[11px] text-faint">{f.serving}</span>
                    </span>
                    <span className="numeric shrink-0 text-right">
                      <span className="block text-sm font-semibold">{f.kcal}</span>
                      <span className="block text-[10px] text-faint">{f.protein}g protein</span>
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* ------------------------------------------------ recipe modal */}
      <Modal open={recipe !== null} onClose={() => setRecipe(null)} title={recipe?.name ?? ""} wide>
        {recipe && (
          <div className="space-y-5">
            <div className="numeric grid grid-cols-4 gap-2 text-center">
              {[
                ["kcal", recipe.kcal],
                ["protein", `${recipe.protein}g`],
                ["carbs", `${recipe.carbs}g`],
                ["fat", `${recipe.fat}g`],
              ].map(([label, v]) => (
                <div key={label} className="rounded-xl border border-line bg-surface-2 py-3">
                  <div className="text-lg font-bold">{v}</div>
                  <div className="text-[10px] text-faint">{label}</div>
                </div>
              ))}
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <div className="eyebrow mb-2.5">Ingredients</div>
                <ul className="space-y-1.5">
                  {recipe.ingredients.map((i) => (
                    <li key={i} className="flex gap-2 text-sm text-muted">
                      <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-primary" />
                      {i}
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <div className="eyebrow mb-2.5">Method</div>
                <ol className="space-y-2">
                  {recipe.steps.map((s, i) => (
                    <li key={i} className="flex gap-2.5 text-sm leading-relaxed text-muted">
                      <span className="numeric grid h-5 w-5 shrink-0 place-items-center rounded-md bg-primary-soft text-[11px] font-bold text-primary">
                        {i + 1}
                      </span>
                      {s}
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            <Button
              variant="primary"
              className="w-full"
              onClick={() => {
                addFood(
                  {
                    id: `${Date.now()}-${recipe.id}`,
                    foodId: recipe.id,
                    name: recipe.name,
                    slot: recipe.slot,
                    servings: 1,
                    kcal: recipe.kcal,
                    protein: recipe.protein,
                    carbs: recipe.carbs,
                    fat: recipe.fat,
                    loggedAt: Date.now(),
                  },
                  date,
                );
                setRecipe(null);
                setTab("today");
              }}
            >
              Log this meal
            </Button>
          </div>
        )}
      </Modal>
    </div>
  );
}
