// Hoje: the action cards. "Paguei" records the payment (linked to its debt), "Hoje não"
// hides a card until tomorrow, and one-tap answers log without opening anything.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startApp, openApp, docs, readDb, waitForDb, takeErrors, TODAY } from "./harness.mjs";
import { configuredSeed } from "./fixtures.mjs";

let app;
before(async () => { app = await startApp("today") });
after(async () => { await app?.close() });

/** An action card by its title: the card holds the title, the answer button and "Hoje não". */
const card = (page, title) => page.locator(".action").filter({ has: page.getByText(title, { exact: true }) });

// Hoje shows three cards and keeps the rest behind "Mais N": these tests look at all of them.
const SHOW_ALL = () => {
  const open = () => { const b = document.querySelector(".more-actions[aria-expanded=false]"); if (b) b.click() };
  const watch = () => { new MutationObserver(open).observe(document.documentElement, { childList: true, subtree: true }); open() };
  if (document.documentElement) watch(); else document.addEventListener("DOMContentLoaded", watch);
};
async function openHoje(app, opts) {
  const page = await openApp(app, opts);
  await page.addInitScript(SHOW_ALL);
  await page.evaluate(SHOW_ALL);
  return page;
}

test("Paguei records the payment with its debt and the card goes away", async () => {
  const page = await openHoje(app, { seed: configuredSeed() });
  await page.getByRole("heading", { name: "Para resolver" }).waitFor();
  const pay = card(page, "Pagar Crédito do sofá");
  await pay.getByText(/55,00\s€, hoje/).waitFor();
  await card(page, "Em atraso: Renda ou prestação da casa").getByText(/era para dia 8/).waitFor();
  await pay.getByRole("button", { name: "Paguei" }).click();
  await page.getByRole("status").filter({ hasText: "Crédito do sofá:" }).waitFor();

  const tx = await waitForDb(page, db => docs(db, "transactions")[0], { what: "the payment" });
  const { id, createdAt, ...rest } = tx;
  assert.deepEqual(rest, { type: "out", date: TODAY, month: TODAY.slice(0, 7), category: "Crédito do sofá", amount: 55, note: "", debtId: "d-sofa" });
  await page.getByText("Pagar Crédito do sofá", { exact: true }).waitFor({ state: "detached" });
  assert.equal(await card(page, "Em atraso: Renda ou prestação da casa").count(), 1, "the other payment is still there");
  // Paid fixed costs do not eat into today's spending money.
  await page.getByRole("img", { name: /^Dinheiro: 0 € \// }).waitFor();
  assert.deepEqual(takeErrors(page), []);
  await page.context().close();
});

test("Hoje não hides a card for the rest of the day, also after a reload", async () => {
  const page = await openHoje(app, { seed: configuredSeed() });
  await page.getByRole("heading", { name: "Para resolver" }).waitFor();
  await card(page, "Pesagem da semana").waitFor();
  await page.getByRole("button", { name: "Hoje não: Pesagem da semana" }).click();
  await page.getByText("Pesagem da semana", { exact: true }).waitFor({ state: "detached" });
  assert.equal(await card(page, "Como dormiu?").count(), 1, "only that card goes");
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("goodlife-dismissed")));
  assert.deepEqual(stored, { day: TODAY, ids: ["weight"] });

  await page.reload();
  await page.getByRole("heading", { name: "Para resolver" }).waitFor();
  await card(page, "Como dormiu?").waitFor();
  assert.equal(await page.getByText("Pesagem da semana", { exact: true }).count(), 0, "still hidden after a reload");
  assert.equal(docs(await readDb(page), "weights").length, 2, "dismissing saves nothing");
  assert.deepEqual(takeErrors(page), []);
  await page.context().close();
});

test("a card dismissed yesterday is back today", async () => {
  const page = await openHoje(app, { seed: configuredSeed(), storage: { "goodlife-dismissed": { day: "2026-11-15", ids: ["weight", "sleep"] } } });
  await card(page, "Pesagem da semana").waitFor();
  await card(page, "Como dormiu?").waitFor();
  assert.deepEqual(takeErrors(page), []);
  await page.context().close();
});

test("the sleep card logs the routine's night in one tap", async () => {
  const page = await openHoje(app, { seed: configuredSeed() });
  const sleep = card(page, "Como dormiu?");
  await sleep.getByText(/Pela rotina seriam 7,5 h/).waitFor();
  await sleep.getByRole("button", { name: "7,5 h" }).click();
  const s = await waitForDb(page, db => db["sleep/" + TODAY], { what: "the night" });
  assert.deepEqual(s, { date: TODAY, month: TODAY.slice(0, 7), hours: 7.5, source: "rotina" });
  await page.getByRole("img", { name: "Sono: 7,5 h" }).waitFor();
  assert.deepEqual(takeErrors(page), []);
  await page.context().close();
});

test("salary card: Recebi records the month's income", async () => {
  const page = await openHoje(app, { seed: configuredSeed(), now: "2026-11-26T08:30:00" });
  const income = card(page, "Já recebeu o salário?");
  await income.getByText(/1800,00\s€|1\s?800,00\s€/).waitFor();
  await income.getByRole("button", { name: "Recebi" }).click();
  const tx = await waitForDb(page, db => docs(db, "transactions").find(t => t.type === "in"), { what: "the salary" });
  assert.equal(tx.amount, 1800);
  assert.equal(tx.date, "2026-11-26");
  assert.equal(tx.category, "Salário");
  await page.getByText("Já recebeu o salário?", { exact: true }).waitFor({ state: "detached" });
  assert.deepEqual(takeErrors(page), []);
  await page.context().close();
});

test("A commitment on top of the gym opens Resolver and moves the gym only today", async () => {
  const seed = { ...configuredSeed(), "events/e-xmas": { sourceId: "goodlife", sourceName: "Avida", sourceKind: "goodlife", title: "Jantar de Natal", start: TODAY + "T17:30", end: TODAY + "T21:00", allDay: false, location: "", busy: true, ext: "" } };
  const page = await openHoje(app, { seed });
  const btn = page.locator(".action").filter({ hasText: "Jantar de Natal" }).getByRole("button", { name: "Resolver" });
  await btn.click();
  const sheet = page.getByRole("dialog", { name: "Resolver o choque" });
  await sheet.waitFor();
  await page.waitForTimeout(800); await page.screenshot({ path: "/tmp/resolver.png" });
  const first = sheet.locator(".slot-chips").first().getByRole("button").first();
  const label = await first.textContent();
  await first.click();
  const routine = await waitForDb(page, db => { const r = db["config/routine"]; return r && r.overrides && r.overrides[TODAY] }, { what: "the gym move" });
  assert.equal(routine.length, 1);
  assert.equal(routine[0].to.start, label.split("–")[0]);
  assert.deepEqual(takeErrors(page), []);
});
