import test from "node:test";
import assert from "node:assert/strict";
import { recipeDose, recipeEntry, recipePer100, itemsFromEntries, freshLeftovers, savedMealItems } from "../src/lib/recipes.js";
import { mealBudget, suggestMeals } from "../src/lib/suggest.js";
import { FOODS } from "../src/catalog/foods.js";

const bolo = { id: "r1", name: "Bolonhesa", servings: 4, cookedGrams: 1200, items: [
  { name: "Carne picada", grams: 500, per100: { kcal: 137, protein: 21, carbs: 0, fat: 5 } },
  { name: "Massa", grams: 400, per100: { kcal: 350, protein: 12, carbs: 70, fat: 1.5 } }
] };

test("a recipe dose divides the pot and weighs by the cooked weight", () => {
  const d = recipeDose(bolo);
  assert.equal(d.kcal, Math.round((685 + 1400) / 4));
  assert.equal(d.grams, 300);
  assert.equal(recipePer100(bolo).kcal, Math.round(2085 / 1200 * 100));
  const e = recipeEntry(bolo, 2);
  assert.equal(e.servings, 2);
  assert.equal(e.recipeId, "r1");
  assert.equal(e.kcal, Math.round(2085 / 2));
});

test("logged entries become ingredients with values per 100 g", () => {
  const items = itemsFromEntries([{ name: "Frango", grams: 150, kcal: 248, protein: 46.5, carbs: 0, fat: 5.4 }]);
  assert.equal(items[0].per100.kcal, 165);
  assert.equal(items[0].per100.protein, 31);
  const back = savedMealItems({ items }, 1);
  assert.equal(back[0].kcal, 248);
});

test("leftovers keep for four days and only while there are doses", () => {
  const l = [{ id: "a", cookedOn: "2026-11-13", servingsLeft: 2 }, { id: "b", cookedOn: "2026-11-12", servingsLeft: 2 }, { id: "c", cookedOn: "2026-11-15", servingsLeft: 0 }];
  assert.deepEqual(freshLeftovers(l, "2026-11-16").map(x => x.id), ["a"]);
});

test("the meal budget splits what is left between this meal and the later ones", () => {
  const b = mealBudget({ kcal: 1000, protein: 80, carbs: 100, fat: 30 }, "lunch");
  assert.equal(b.kcal, Math.round(1000 * 0.35 / 0.77));
  assert.equal(mealBudget({ kcal: 450, protein: 30, carbs: 20, fat: 10 }, "dinner").kcal, 450);
});

test("three different options that close the protein without passing the calories", () => {
  const r = suggestMeals({ remaining: { kcal: 450, protein: 30, carbs: 20, fat: 15 }, meal: "dinner", today: "2026-11-16", foods: FOODS });
  assert.equal(r.options.length, 3);
  assert.equal(new Set(r.options.map(o => o.items[0].foodId)).size, 3);
  for (const o of r.options) {
    assert.ok(o.kcal <= 450 * 1.15, o.text + " " + o.kcal);
    assert.ok(o.protein >= 18, o.text + " " + o.protein);
  }
});

test("leftovers come first in the suggestions", () => {
  const r = suggestMeals({ remaining: { kcal: 600, protein: 40, carbs: 60, fat: 20 }, meal: "dinner", today: "2026-11-16", foods: FOODS,
    leftovers: [{ id: "l", name: "Bolonhesa", cookedOn: "2026-11-15", servingsLeft: 3, dose: { grams: 300, kcal: 520, protein: 35, carbs: 58, fat: 10 } }] });
  assert.equal(r.options[0].kind, "leftover");
  assert.equal(r.options[0].leftoverId, "l");
});

test("nothing is suggested when the day is already closed", () => {
  assert.equal(suggestMeals({ remaining: { kcal: 60, protein: 3, carbs: 2, fat: 1 }, meal: "dinner", today: "2026-11-16", foods: FOODS }).options.length, 0);
});

import { FOODS as PT } from "../src/catalog/foods.js";
import { FOODS_BR } from "../src/catalog/foodsBr.js";
import { searchLocalFoods } from "../src/catalog/foods.js";
import { baseRecipes } from "../src/catalog/recipesBase.js";

test("Brazilian foods are found by their usual names", () => {
  const all = [...PT, ...FOODS_BR];
  assert.ok(FOODS_BR.length > 500);
  assert.ok(FOODS_BR.every(f => f.per100.kcal > 0 || f.per100.protein > 0));
  assert.match(searchLocalFoods("strogonoff", all)[0].name, /Estrogonofe/);
  assert.ok(searchLocalFoods("aipim", all).some(f => /Mandioca/.test(f.name)));
  assert.ok(searchLocalFoods("feijoada", all).length >= 2);
});

test("every ready-made recipe finds all its ingredients", () => {
  const rs = baseRecipes();
  assert.ok(rs.length >= 15);
  for (const r of rs) {
    assert.ok(r.items.every(i => i.per100), r.name);
    assert.ok(recipeDose(r).kcal > 50, r.name);
  }
  assert.ok(searchLocalFoods("pure mandioca", rs).length === 1);
});
