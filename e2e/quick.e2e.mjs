// Quick logging from the "Registar" button: an expense on the numpad, a food from the local
// catalogue, the weight and the night's sleep.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startApp, openApp, docs, waitForDb, takeErrors, dialog, TODAY } from "./harness.mjs";
import { configuredSeed } from "./fixtures.mjs";

let app;
before(async () => { app = await startApp("quick") });
after(async () => { await app?.close() });

async function openHoje() {
  const page = await openApp(app, { seed: configuredSeed() });
  await page.getByRole("heading", { name: "16 novembro" }).waitFor();
  return page;
}
async function waitValue(input, value) {
  for (let k = 0; k < 50 && (await input.inputValue()) !== value; k++) await new Promise(r => setTimeout(r, 50));
  assert.equal(await input.inputValue(), value);
}
async function register(page, what) {
  await page.getByRole("button", { name: "Registar", exact: true }).click();
  await dialog(page, "Registar").getByRole("button", { name: what, exact: true }).click();
}

test("quick expense: numpad, category chip, saved transaction and the money ring", async () => {
  const page = await openHoje();
  await register(page, "Gasto");
  const sheet = dialog(page, "Novo gasto");
  for (const k of ["1", "2", "Vírgula", "5", "9"]) await sheet.getByRole("button", { name: k, exact: true }).click();
  await sheet.getByRole("button", { name: "Apagar" }).click();
  await sheet.getByText("12,5", { exact: true }).waitFor();
  const cats = sheet.getByRole("group", { name: "Categoria" });
  assert.ok(await cats.getByRole("button").count() >= 5, "the budget categories are offered");
  const fixedChip = cats.getByRole("button", { name: /\(fixo\)$/ }).first();
  assert.ok(await fixedChip.count(), "fixed costs are marked");
  await cats.getByRole("button", { name: "Lazer", exact: true }).click();
  assert.equal(await cats.getByRole("button", { name: "Lazer", exact: true }).getAttribute("aria-pressed"), "true");
  await sheet.getByRole("textbox", { name: "Descrição" }).fill("cinema");
  await sheet.getByRole("button", { name: /^Registar 12,50/ }).click();
  await page.getByRole("status").filter({ hasText: "em Lazer" }).waitFor();
  assert.equal(await page.getByRole("dialog").count(), 0, "the sheet closes");

  const tx = await waitForDb(page, db => docs(db, "transactions").find(t => t.category === "Lazer"), { what: "the expense" });
  assert.equal(tx.type, "out");
  assert.equal(tx.amount, 12.5);
  assert.equal(tx.date, TODAY);
  assert.equal(tx.month, TODAY.slice(0, 7));
  assert.equal(tx.note, "cinema");
  assert.ok(!tx.debtId);
  await page.getByRole("img", { name: /^Dinheiro: 12,50/ }).waitFor();
  assert.deepEqual(takeErrors(page), []);
  await page.context().close();
});

test("quick expense: nothing is saved without an amount", async () => {
  const page = await openHoje();
  await register(page, "Gasto");
  const sheet = dialog(page, "Novo gasto");
  await sheet.getByRole("button", { name: "Registar gasto" }).click();
  await page.getByRole("status").filter({ hasText: "Escreve o valor." }).waitFor();
  await page.waitForTimeout(400);
  assert.equal(docs(await page.evaluate(() => JSON.parse(localStorage.getItem("goodlife-local-db"))), "transactions").length, 0);
  assert.deepEqual(takeErrors(page), []);
  await page.context().close();
});

test("food: search the local catalogue, pick a portion, add it", async () => {
  const page = await openHoje();
  await register(page, "Refeição");
  const sheet = dialog(page, "Adicionar comida");
  assert.equal(await sheet.getByRole("group", { name: "Refeição" }).getByRole("button", { name: "Pequeno-almoço" }).getAttribute("aria-pressed"), "true", "08:30 is breakfast");
  await sheet.getByRole("searchbox", { name: "Procurar alimento" }).fill("frango grelhado");
  await sheet.getByRole("button", { name: /^Peito de frango grelhado/ }).click();
  await sheet.getByRole("heading", { name: "Peito de frango grelhado" }).waitFor();
  await sheet.getByRole("group", { name: "Porções" }).getByRole("button", { name: /^1 peito/ }).click();
  await waitValue(sheet.getByRole("textbox", { name: /Quantidade/ }), "170");
  await sheet.getByRole("group", { name: "Refeição" }).getByRole("button", { name: "Almoço", exact: true }).click();
  await sheet.getByRole("button", { name: "Adicionar", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "Peito de frango grelhado no almoço" }).waitFor();

  const entry = await waitForDb(page, db => docs(db, "foodLog")[0], { what: "the food log entry" });
  assert.equal(entry.date, TODAY);
  assert.equal(entry.meal, "lunch");
  assert.equal(entry.grams, 170);
  assert.equal(entry.kcal, 281);
  assert.equal(entry.protein, 52.7);
  assert.equal(entry.foodId, "npeito-de-frango-grelhado");
  const food = await waitForDb(page, db => db["foods/npeito-de-frango-grelhado"], { what: "the food in the personal library" });
  assert.equal(food.lastGrams, 170);
  assert.equal(food.uses, 1);
  await page.getByRole("img", { name: /^Comida: 281 \// }).waitFor();
  assert.deepEqual(takeErrors(page), []);
  await page.context().close();
});

test("weight and sleep sheets save today's values", async () => {
  const page = await openHoje();
  await register(page, "Peso");
  let sheet = dialog(page, "Peso de hoje");
  const kg = sheet.getByRole("textbox", { name: /Peso/ });
  assert.equal(await kg.inputValue(), "82,1", "starts from the last weigh-in");
  await sheet.getByRole("button", { name: "Menos kg" }).click();
  await waitValue(kg, "82");
  await kg.fill("80,2");
  await kg.blur();
  await sheet.getByRole("button", { name: "Guardar 80,2 kg" }).click();
  const w = await waitForDb(page, db => db["weights/" + TODAY], { what: "the weight" });
  assert.deepEqual(w, { date: TODAY, kg: 80.2 });
  assert.equal(await page.getByRole("button", { name: "Hoje não: Pesagem da semana" }).count(), 0, "the weigh-in card goes away");

  await register(page, "Sono");
  sheet = dialog(page, "Como dormiste?");
  assert.equal(await sheet.getByRole("textbox", { name: /Horas de sono/ }).inputValue(), "7,5", "the routine's night is the first guess");
  await sheet.getByRole("group", { name: "Atalhos" }).getByRole("button", { name: "7 h" }).click();
  await sheet.getByRole("button", { name: "Guardar 7 h" }).click();
  const s = await waitForDb(page, db => db["sleep/" + TODAY], { what: "the night of sleep" });
  assert.deepEqual(s, { date: TODAY, month: TODAY.slice(0, 7), hours: 7 });
  await page.getByRole("img", { name: "Sono: 7 h" }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Hoje não: Como dormiste?" }).count(), 0, "the sleep card goes away");
  assert.deepEqual(takeErrors(page), []);
  await page.context().close();
});
