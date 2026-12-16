// The real day: work start from Hoje, the rest of the day following it, editing a routine block
// from the Agenda, and the money wipe in Ajustes.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startApp, openApp, readDb, waitForDb, takeErrors, dialog, TODAY } from "./harness.mjs";
import { configuredSeed } from "./fixtures.mjs";

let app;
before(async () => { app = await startApp("dayflow") });
after(async () => { await app?.close() });

test("Iniciar trabalho saves the real start and moves the work block", async () => {
  const page = await openApp(app, { seed: configuredSeed() });
  await page.getByRole("button", { name: /Iniciar trabalho/ }).click();
  const sheet = dialog(page, "Iniciar trabalho");
  await sheet.getByLabel("Comecei às").fill("09:30");
  await sheet.getByRole("button", { name: "Confirmar" }).click();
  const act = await waitForDb(page, db => db["config/routine"].actuals && db["config/routine"].actuals[TODAY], { what: "the real work start" });
  assert.equal(act.work.start, "09:30");
  await page.getByRole("button", { name: /Iniciar trabalho/ }).waitFor({ state: "detached" });
  assert.deepEqual(takeErrors(page), []);
});

test("a block edited only for today keeps the routine", async () => {
  const page = await openApp(app, { seed: configuredSeed(), hash: "agenda" });
  const db0 = await readDb(page);
  const before = JSON.stringify(db0["config/routine"].periods);
  const gym = page.locator(".tl-row.block").filter({ hasText: /Ginásio/ }).getByRole("button").first();
  await gym.click();
  const sheet = page.getByRole("dialog").last();
  await sheet.getByLabel("Início").fill("06:30");
  await sheet.getByLabel("Fim").fill("07:30");
  await sheet.getByRole("button", { name: "Salvar" }).click();
  const r = await waitForDb(page, db => db["config/routine"].overrides && db["config/routine"].overrides[TODAY] && db["config/routine"], { what: "the one-day move" });
  assert.equal(r.overrides[TODAY][0].to.start, "06:30");
  assert.equal(JSON.stringify(r.periods), before);
});

test("Apagar dados de dinheiro needs APAGAR, clears money and keeps the wishlist", async () => {
  const seed = { ...configuredSeed(), "transactions/t1": { date: TODAY, type: "expense", amount: 12, category: "Lazer" }, "funds/f1": { name: "Férias", target: 500 }, "wishlist/w1": { name: "Kindle", price: 120 } };
  const page = await openApp(app, { seed, hash: "ajustes" });
  await page.getByRole("button", { name: "Apagar dados de dinheiro" }).click();
  const go = page.getByRole("button", { name: "Apagar", exact: true });
  assert.equal(await go.isDisabled(), true);
  await page.getByLabel("Digite APAGAR para confirmar").fill("apagar");
  const download = page.waitForEvent("download");
  await go.click();
  await download;
  const db = await waitForDb(page, x => !x["transactions/t1"] && x, { what: "money cleared" });
  assert.equal(db["funds/f1"], undefined);
  assert.ok(db["wishlist/w1"]);
  assert.equal(db["config/main"].monthlyIncome, 0);
});

test("Refazer com perguntas offers review or blank for a section", async () => {
  const page = await openApp(app, { seed: configuredSeed(), hash: "refazer" });
  await page.getByRole("button", { name: "Dinheiro" }).click();
  await page.getByRole("link", { name: /Começar do zero/ }).click();
  await page.waitForURL(/#configurar\/dinheiro,zero/);
  assert.deepEqual(takeErrors(page), []);
});
