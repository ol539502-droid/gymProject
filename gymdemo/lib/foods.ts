import type { DietKey, Food, GoalKey, MealRecipe, MealSlot, Profile } from "./types";

/**
 * Nutrition reference data.
 *
 * Macros are per the stated serving and rounded — they are good enough for
 * tracking trends, which is what matters, and are not presented as lab values.
 */

const ALL: DietKey[] = [
  "no_preference",
  "vegetarian",
  "vegan",
  "pescatarian",
  "halal",
  "kosher",
  "low_carb",
  "mediterranean",
];
const OMNI: DietKey[] = ["no_preference", "halal", "kosher", "mediterranean"];
const VEG: DietKey[] = ["no_preference", "vegetarian", "vegan", "pescatarian", "halal", "kosher", "mediterranean"];
const FISH: DietKey[] = ["no_preference", "pescatarian", "halal", "kosher", "mediterranean"];

export const FOODS: Food[] = [
  // Protein
  { id: "chicken-breast", name: "Chicken breast", serving: "150 g cooked", kcal: 248, protein: 46, carbs: 0, fat: 5, tags: ["protein", "lean"], diets: OMNI },
  { id: "chicken-thigh", name: "Chicken thigh", serving: "150 g cooked", kcal: 314, protein: 39, carbs: 0, fat: 17, tags: ["protein"], diets: OMNI },
  { id: "lean-beef", name: "Lean beef mince (5%)", serving: "150 g cooked", kcal: 264, protein: 39, carbs: 0, fat: 11, tags: ["protein", "iron"], diets: OMNI },
  { id: "salmon", name: "Salmon fillet", serving: "150 g", kcal: 312, protein: 34, carbs: 0, fat: 19, tags: ["protein", "omega-3"], diets: FISH },
  { id: "white-fish", name: "Cod or white fish", serving: "150 g", kcal: 158, protein: 34, carbs: 0, fat: 2, tags: ["protein", "lean"], diets: FISH },
  { id: "tuna", name: "Tinned tuna in water", serving: "1 tin (110 g)", kcal: 116, protein: 26, carbs: 0, fat: 1, tags: ["protein", "quick"], diets: FISH },
  { id: "eggs", name: "Eggs", serving: "2 large", kcal: 148, protein: 13, carbs: 1, fat: 10, tags: ["protein", "breakfast"], diets: VEG.filter((d) => d !== "vegan") },
  { id: "egg-whites", name: "Egg whites", serving: "200 g", kcal: 104, protein: 22, carbs: 2, fat: 0, tags: ["protein", "lean"], diets: VEG.filter((d) => d !== "vegan") },
  { id: "greek-yogurt", name: "Greek yogurt (0%)", serving: "170 g pot", kcal: 100, protein: 17, carbs: 6, fat: 0, tags: ["protein", "snack"], diets: VEG.filter((d) => d !== "vegan") },
  { id: "cottage-cheese", name: "Cottage cheese", serving: "150 g", kcal: 147, protein: 20, carbs: 5, fat: 5, tags: ["protein", "snack"], diets: VEG.filter((d) => d !== "vegan") },
  { id: "whey", name: "Whey protein shake", serving: "1 scoop (30 g)", kcal: 120, protein: 24, carbs: 3, fat: 1, tags: ["protein", "post-workout"], diets: VEG.filter((d) => d !== "vegan") },
  { id: "pea-protein", name: "Plant protein shake", serving: "1 scoop (30 g)", kcal: 118, protein: 22, carbs: 4, fat: 2, tags: ["protein", "post-workout", "vegan"], diets: ALL },
  { id: "tofu", name: "Firm tofu", serving: "150 g", kcal: 174, protein: 18, carbs: 4, fat: 10, tags: ["protein", "vegan"], diets: VEG },
  { id: "tempeh", name: "Tempeh", serving: "100 g", kcal: 192, protein: 20, carbs: 8, fat: 11, tags: ["protein", "vegan"], diets: VEG },
  { id: "lentils", name: "Lentils", serving: "200 g cooked", kcal: 232, protein: 18, carbs: 40, fat: 1, tags: ["protein", "fibre", "vegan"], diets: VEG },
  { id: "chickpeas", name: "Chickpeas", serving: "200 g cooked", kcal: 328, protein: 18, carbs: 54, fat: 6, tags: ["protein", "fibre", "vegan"], diets: VEG },
  { id: "black-beans", name: "Black beans", serving: "200 g cooked", kcal: 264, protein: 18, carbs: 48, fat: 1, tags: ["protein", "fibre", "vegan"], diets: VEG },

  // Carbs
  { id: "oats", name: "Rolled oats", serving: "80 g dry", kcal: 303, protein: 11, carbs: 54, fat: 6, tags: ["carbs", "breakfast", "fibre"], diets: ALL },
  { id: "white-rice", name: "White rice", serving: "200 g cooked", kcal: 260, protein: 5, carbs: 57, fat: 1, tags: ["carbs"], diets: ALL },
  { id: "brown-rice", name: "Brown rice", serving: "200 g cooked", kcal: 248, protein: 6, carbs: 51, fat: 2, tags: ["carbs", "fibre"], diets: ALL },
  { id: "potato", name: "Potatoes", serving: "250 g", kcal: 215, protein: 5, carbs: 49, fat: 0, tags: ["carbs"], diets: ALL },
  { id: "sweet-potato", name: "Sweet potato", serving: "250 g", kcal: 215, protein: 4, carbs: 50, fat: 0, tags: ["carbs", "fibre"], diets: ALL },
  { id: "pasta", name: "Pasta", serving: "200 g cooked", kcal: 262, protein: 10, carbs: 52, fat: 2, tags: ["carbs"], diets: ALL },
  { id: "wholemeal-bread", name: "Wholemeal bread", serving: "2 slices", kcal: 176, protein: 8, carbs: 30, fat: 2, tags: ["carbs", "fibre"], diets: ALL },
  { id: "banana", name: "Banana", serving: "1 medium", kcal: 105, protein: 1, carbs: 27, fat: 0, tags: ["carbs", "fruit", "pre-workout"], diets: ALL },
  { id: "apple", name: "Apple", serving: "1 medium", kcal: 95, protein: 0, carbs: 25, fat: 0, tags: ["fruit", "fibre"], diets: ALL },
  { id: "berries", name: "Mixed berries", serving: "150 g", kcal: 72, protein: 1, carbs: 17, fat: 0, tags: ["fruit", "low-cal"], diets: ALL },
  { id: "quinoa", name: "Quinoa", serving: "185 g cooked", kcal: 222, protein: 8, carbs: 39, fat: 4, tags: ["carbs", "protein"], diets: ALL },

  // Fats
  { id: "olive-oil", name: "Olive oil", serving: "1 tbsp", kcal: 119, protein: 0, carbs: 0, fat: 14, tags: ["fat"], diets: ALL },
  { id: "avocado", name: "Avocado", serving: "1/2 medium", kcal: 160, protein: 2, carbs: 9, fat: 15, tags: ["fat", "fibre"], diets: ALL },
  { id: "almonds", name: "Almonds", serving: "30 g", kcal: 174, protein: 6, carbs: 6, fat: 15, tags: ["fat", "snack"], diets: ALL },
  { id: "peanut-butter", name: "Peanut butter", serving: "2 tbsp", kcal: 188, protein: 8, carbs: 6, fat: 16, tags: ["fat", "snack"], diets: ALL },
  { id: "cheese", name: "Cheddar cheese", serving: "30 g", kcal: 120, protein: 7, carbs: 0, fat: 10, tags: ["fat"], diets: VEG.filter((d) => d !== "vegan") },

  // Vegetables
  { id: "broccoli", name: "Broccoli", serving: "150 g", kcal: 51, protein: 4, carbs: 10, fat: 1, tags: ["veg", "fibre"], diets: ALL },
  { id: "spinach", name: "Spinach", serving: "100 g", kcal: 23, protein: 3, carbs: 4, fat: 0, tags: ["veg", "iron"], diets: ALL },
  { id: "mixed-veg", name: "Mixed vegetables", serving: "200 g", kcal: 90, protein: 4, carbs: 17, fat: 1, tags: ["veg", "fibre"], diets: ALL },
  { id: "salad", name: "Green salad", serving: "1 large bowl", kcal: 45, protein: 2, carbs: 8, fat: 0, tags: ["veg", "low-cal"], diets: ALL },
  { id: "asparagus", name: "Asparagus", serving: "150 g", kcal: 30, protein: 3, carbs: 6, fat: 0, tags: ["veg"], diets: ALL },

  // Other
  { id: "milk", name: "Semi-skimmed milk", serving: "250 ml", kcal: 125, protein: 9, carbs: 12, fat: 4, tags: ["protein"], diets: VEG.filter((d) => d !== "vegan") },
  { id: "oat-milk", name: "Oat milk", serving: "250 ml", kcal: 120, protein: 3, carbs: 16, fat: 5, tags: ["vegan"], diets: ALL },
  { id: "dark-chocolate", name: "Dark chocolate (85%)", serving: "20 g", kcal: 120, protein: 2, carbs: 6, fat: 10, tags: ["snack", "treat"], diets: ALL },
  { id: "rice-cakes", name: "Rice cakes", serving: "3 cakes", kcal: 105, protein: 2, carbs: 22, fat: 1, tags: ["carbs", "snack"], diets: ALL },
  { id: "honey", name: "Honey", serving: "1 tbsp", kcal: 64, protein: 0, carbs: 17, fat: 0, tags: ["carbs"], diets: ALL },
];

export const FOOD_BY_ID: Record<string, Food> = Object.fromEntries(FOODS.map((f) => [f.id, f]));

/* ------------------------------------------------------------------ */
/* Meal recipes                                                        */
/* ------------------------------------------------------------------ */

const G_ALL: GoalKey[] = [
  "lose_weight",
  "build_muscle",
  "gain_weight",
  "get_stronger",
  "endurance",
  "general_fitness",
  "maintain",
];
const G_GAIN: GoalKey[] = ["build_muscle", "gain_weight", "get_stronger"];
const G_LOSE: GoalKey[] = ["lose_weight", "maintain", "general_fitness"];

export const RECIPES: MealRecipe[] = [
  {
    id: "protein-oats",
    name: "High-Protein Overnight Oats",
    slot: "breakfast",
    tags: ["high protein", "make ahead", "vegetarian"],
    diets: ["no_preference", "vegetarian", "pescatarian", "halal", "kosher", "mediterranean"],
    goals: G_ALL,
    kcal: 486,
    protein: 38,
    carbs: 62,
    fat: 10,
    prepMin: 5,
    ingredients: ["80 g rolled oats", "1 scoop whey or plant protein", "170 g Greek yogurt", "150 g mixed berries", "200 ml milk of choice"],
    steps: [
      "Stir the oats, protein powder and milk together in a jar until there are no dry pockets.",
      "Fold through the yogurt.",
      "Refrigerate overnight, or at least 4 hours.",
      "Top with berries just before eating.",
    ],
  },
  {
    id: "egg-avocado-toast",
    name: "Eggs and Avocado on Sourdough",
    slot: "breakfast",
    tags: ["quick", "balanced", "vegetarian"],
    diets: ["no_preference", "vegetarian", "pescatarian", "halal", "kosher", "mediterranean"],
    goals: G_ALL,
    kcal: 484,
    protein: 23,
    carbs: 39,
    fat: 26,
    prepMin: 10,
    ingredients: ["3 eggs", "2 slices wholemeal or sourdough bread", "1/2 avocado", "Chilli flakes, salt, pepper", "Squeeze of lemon"],
    steps: [
      "Toast the bread.",
      "Scramble or poach the eggs to your preference.",
      "Mash the avocado with lemon, salt and pepper, and spread on the toast.",
      "Top with the eggs and a pinch of chilli flakes.",
    ],
  },
  {
    id: "tofu-scramble",
    name: "Turmeric Tofu Scramble",
    slot: "breakfast",
    tags: ["vegan", "high protein", "quick"],
    diets: ["no_preference", "vegetarian", "vegan", "mediterranean"],
    goals: G_ALL,
    kcal: 412,
    protein: 28,
    carbs: 34,
    fat: 18,
    prepMin: 12,
    ingredients: ["200 g firm tofu, crumbled", "1 tsp turmeric", "100 g spinach", "2 slices wholemeal bread", "1 tsp olive oil", "Nutritional yeast to finish"],
    steps: [
      "Press the tofu briefly to remove excess water, then crumble it.",
      "Fry in olive oil over medium heat with the turmeric for 5 minutes.",
      "Add the spinach and cook until wilted.",
      "Serve on toast with nutritional yeast.",
    ],
  },
  {
    id: "post-workout-shake",
    name: "Post-Workout Recovery Shake",
    slot: "snack",
    tags: ["post-workout", "fast digesting", "5 minutes"],
    diets: ALL,
    goals: G_ALL,
    kcal: 345,
    protein: 30,
    carbs: 48,
    fat: 4,
    prepMin: 3,
    ingredients: ["1 scoop whey or plant protein", "1 banana", "250 ml milk of choice", "1 tbsp honey", "Handful of ice"],
    steps: [
      "Add everything to a blender.",
      "Blend for 30 seconds until smooth.",
      "Drink within an hour or so of finishing training.",
    ],
  },
  {
    id: "chicken-rice-bowl",
    name: "Chicken and Rice Power Bowl",
    slot: "lunch",
    tags: ["meal prep", "high protein", "balanced"],
    diets: OMNI,
    goals: G_ALL,
    kcal: 618,
    protein: 55,
    carbs: 63,
    fat: 14,
    prepMin: 25,
    ingredients: ["150 g chicken breast", "200 g cooked rice", "150 g broccoli", "1/2 avocado", "1 tbsp soy sauce", "1 tsp sesame oil"],
    steps: [
      "Season and grill or pan-fry the chicken for 6–7 minutes a side until cooked through.",
      "Steam the broccoli for 4 minutes so it keeps some bite.",
      "Build the bowl with rice at the base, then chicken and broccoli.",
      "Top with sliced avocado and a drizzle of soy and sesame oil.",
    ],
  },
  {
    id: "tuna-jacket",
    name: "Tuna Jacket Potato",
    slot: "lunch",
    tags: ["quick", "cheap", "high protein"],
    diets: FISH,
    goals: G_ALL,
    kcal: 452,
    protein: 36,
    carbs: 52,
    fat: 10,
    prepMin: 15,
    ingredients: ["1 large baking potato", "1 tin tuna in water", "2 tbsp Greek yogurt", "Sweetcorn", "Green salad on the side"],
    steps: [
      "Microwave the potato for 8 minutes, then finish in a hot oven for 10 for crisp skin.",
      "Mix the drained tuna with yogurt and sweetcorn.",
      "Split the potato, fill, and serve with salad.",
    ],
  },
  {
    id: "lentil-soup",
    name: "Spiced Lentil and Vegetable Soup",
    slot: "lunch",
    tags: ["vegan", "high fibre", "batch cook"],
    diets: VEG,
    goals: G_LOSE,
    kcal: 388,
    protein: 22,
    carbs: 58,
    fat: 7,
    prepMin: 30,
    ingredients: ["200 g cooked lentils", "200 g mixed vegetables", "1 onion", "2 cloves garlic", "1 tsp cumin", "1 tbsp olive oil", "700 ml stock"],
    steps: [
      "Soften the onion and garlic in the olive oil for 5 minutes.",
      "Add the cumin and cook for 30 seconds until fragrant.",
      "Add the lentils, vegetables and stock, then simmer for 20 minutes.",
      "Blend half the soup for body and leave the rest chunky.",
    ],
  },
  {
    id: "chicken-wrap",
    name: "Grilled Chicken Wrap",
    slot: "lunch",
    tags: ["quick", "portable"],
    diets: OMNI,
    goals: G_ALL,
    kcal: 512,
    protein: 46,
    carbs: 45,
    fat: 16,
    prepMin: 12,
    ingredients: ["150 g chicken breast", "1 large tortilla", "Salad leaves and tomato", "2 tbsp Greek yogurt", "1 tsp paprika"],
    steps: [
      "Season the chicken with paprika and grill until cooked through.",
      "Slice and load into the wrap with salad.",
      "Finish with yogurt as a dressing instead of mayonnaise.",
    ],
  },
  {
    id: "salmon-potatoes",
    name: "Baked Salmon with Potatoes and Asparagus",
    slot: "dinner",
    tags: ["omega-3", "one tray"],
    diets: FISH,
    goals: G_ALL,
    kcal: 632,
    protein: 42,
    carbs: 51,
    fat: 27,
    prepMin: 35,
    ingredients: ["150 g salmon fillet", "250 g baby potatoes", "150 g asparagus", "1 tbsp olive oil", "Lemon, salt, pepper"],
    steps: [
      "Halve the potatoes, toss in half the oil, and roast at 200°C for 20 minutes.",
      "Add the salmon and asparagus to the tray, drizzle with the rest of the oil.",
      "Roast for a further 12–14 minutes until the salmon flakes easily.",
      "Finish with lemon.",
    ],
  },
  {
    id: "beef-stirfry",
    name: "Lean Beef Stir-Fry",
    slot: "dinner",
    tags: ["high protein", "under 20 minutes"],
    diets: OMNI,
    goals: G_GAIN,
    kcal: 596,
    protein: 48,
    carbs: 58,
    fat: 17,
    prepMin: 20,
    ingredients: ["150 g lean beef mince or strips", "200 g cooked rice", "200 g mixed stir-fry vegetables", "1 tbsp soy sauce", "1 tsp sesame oil", "Garlic and ginger"],
    steps: [
      "Get the pan properly hot before the beef goes in — that is what stops it stewing.",
      "Sear the beef for 3 minutes, then remove it from the pan.",
      "Stir-fry the vegetables with garlic and ginger for 4 minutes.",
      "Return the beef, add soy and sesame oil, and serve over rice.",
    ],
  },
  {
    id: "chickpea-curry",
    name: "Chickpea and Spinach Curry",
    slot: "dinner",
    tags: ["vegan", "batch cook", "high fibre"],
    diets: VEG,
    goals: G_ALL,
    kcal: 574,
    protein: 24,
    carbs: 82,
    fat: 17,
    prepMin: 25,
    ingredients: ["200 g cooked chickpeas", "200 g cooked rice", "100 g spinach", "200 ml coconut milk", "2 tbsp curry paste", "1 onion"],
    steps: [
      "Soften the onion, then add the curry paste and cook for a minute.",
      "Add the chickpeas and coconut milk, and simmer for 12 minutes.",
      "Stir the spinach through at the end until just wilted.",
      "Serve over rice.",
    ],
  },
  {
    id: "white-fish-veg",
    name: "White Fish with Roasted Vegetables",
    slot: "dinner",
    tags: ["low calorie", "lean"],
    diets: FISH,
    goals: G_LOSE,
    kcal: 396,
    protein: 40,
    carbs: 33,
    fat: 11,
    prepMin: 30,
    ingredients: ["150 g cod or similar", "300 g mixed vegetables", "1 tbsp olive oil", "Garlic, herbs, lemon"],
    steps: [
      "Roast the vegetables with oil and garlic at 200°C for 20 minutes.",
      "Add the fish and roast for a further 10–12 minutes.",
      "Finish with lemon and fresh herbs.",
    ],
  },
  {
    id: "yogurt-berries",
    name: "Greek Yogurt with Berries and Almonds",
    slot: "snack",
    tags: ["high protein", "no cooking"],
    diets: ["no_preference", "vegetarian", "pescatarian", "halal", "kosher", "mediterranean", "low_carb"],
    goals: G_ALL,
    kcal: 346,
    protein: 24,
    carbs: 29,
    fat: 15,
    prepMin: 2,
    ingredients: ["170 g Greek yogurt", "150 g mixed berries", "30 g almonds", "1 tsp honey"],
    steps: ["Spoon the yogurt into a bowl.", "Top with berries and almonds.", "Drizzle with honey."],
  },
  {
    id: "cottage-rice-cakes",
    name: "Cottage Cheese Rice Cakes",
    slot: "snack",
    tags: ["quick", "high protein", "low fat"],
    diets: ["no_preference", "vegetarian", "pescatarian", "halal", "kosher"],
    goals: G_LOSE,
    kcal: 252,
    protein: 22,
    carbs: 27,
    fat: 6,
    prepMin: 3,
    ingredients: ["150 g cottage cheese", "3 rice cakes", "Cracked pepper", "Sliced tomato or cucumber"],
    steps: ["Spread the cottage cheese over the rice cakes.", "Top with tomato or cucumber and plenty of pepper."],
  },
  {
    id: "peanut-banana-toast",
    name: "Peanut Butter Banana Toast",
    slot: "snack",
    tags: ["pre-workout", "energy"],
    diets: ALL,
    goals: G_GAIN,
    kcal: 469,
    protein: 17,
    carbs: 63,
    fat: 18,
    prepMin: 4,
    ingredients: ["2 slices wholemeal bread", "2 tbsp peanut butter", "1 banana", "Cinnamon"],
    steps: ["Toast the bread.", "Spread with peanut butter and top with sliced banana.", "Dust with cinnamon."],
  },
];

/* ------------------------------------------------------------------ */
/* Filtering                                                           */
/* ------------------------------------------------------------------ */

function matchesRestrictions(text: string, p: Pick<Profile, "avoidFoods" | "allergies">): boolean {
  const blocked = [...p.avoidFoods, ...p.allergies]
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (!blocked.length) return true;
  const haystack = text.toLowerCase();
  return !blocked.some((b) => haystack.includes(b));
}

/** Recipes that fit the user's diet, goal, allergies and avoided foods. */
export function recommendedMeals(
  p: Pick<Profile, "diet" | "primaryGoal" | "avoidFoods" | "allergies">,
  slot?: MealSlot,
): MealRecipe[] {
  return RECIPES.filter((r) => {
    if (slot && r.slot !== slot) return false;
    if (p.diet !== "no_preference" && !r.diets.includes(p.diet)) return false;
    if (!r.goals.includes(p.primaryGoal)) return false;
    const text = `${r.name} ${r.ingredients.join(" ")} ${r.tags.join(" ")}`;
    return matchesRestrictions(text, p);
  });
}

/** Foods safe to offer this user in the food log search. */
export function availableFoods(p: Pick<Profile, "diet" | "avoidFoods" | "allergies">): Food[] {
  return FOODS.filter((f) => {
    if (p.diet !== "no_preference" && !f.diets.includes(p.diet)) return false;
    return matchesRestrictions(`${f.name} ${f.tags.join(" ")}`, p);
  });
}

export const SLOT_LABEL: Record<MealSlot, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
  snack: "Snack",
};

export const DIET_LABEL: Record<DietKey, string> = {
  no_preference: "No preference",
  vegetarian: "Vegetarian",
  vegan: "Vegan",
  pescatarian: "Pescatarian",
  halal: "Halal",
  kosher: "Kosher",
  low_carb: "Low carb",
  mediterranean: "Mediterranean",
};
