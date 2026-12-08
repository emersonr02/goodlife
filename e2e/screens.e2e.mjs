// Every screen, in light and dark, on a phone and on a desktop: it renders and nothing is
// logged as an error. Behaviour only: other work restyles these screens, so no markup checks.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startApp, openApp, takeErrors } from "./harness.mjs";
import { fullSeed } from "./fixtures.mjs";

const SCREENS = ["hoje", "financas", "nutricao", "saude", "tarefas", "semana", "metas", "rotina", "consistencia", "ano", "biblioteca", "ajustes", "mais"];
const OVERLAYS = ["configurar", "treinar"];

let app;
before(async () => { app = await startApp("screens") });
after(async () => { await app?.close() });

async function tour(t, { dark, width, height }) {
  const page = await openApp(app, { seed: fullSeed(), dark, width, height });
  const main = page.getByRole("main");
  await page.getByRole("heading", { name: "16 novembro" }).waitFor();
  const problems = [];
  for (const id of SCREENS) {
    await page.evaluate(h => { location.hash = h }, id);
    await page.waitForFunction(h => location.hash === "#" + h, id);
    await main.getByRole("heading", { level: 1 }).first().waitFor();
    await page.waitForTimeout(250);
    const text = (await main.innerText()).trim();
    if (!text || /A carregar os teus dados/.test(text)) problems.push(id + ": empty screen");
    for (const e of takeErrors(page)) problems.push(id + ": " + e);
    if (!dark && (await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1))) problems.push(id + ": scrolls sideways");
  }
  for (const id of OVERLAYS) {
    await page.evaluate(h => { location.hash = h }, id);
    await page.getByRole("dialog").first().waitFor();
    await page.waitForTimeout(250);
    for (const e of takeErrors(page)) problems.push(id + ": " + e);
    await page.evaluate(() => { location.hash = "hoje" });
    await page.getByRole("heading", { name: "16 novembro" }).waitFor();
  }
  assert.deepEqual(page.blocked, [], "no request leaves the device in test mode");
  await page.context().close();
  assert.deepEqual(problems, []);
}

test("every screen renders without errors: phone, light", t => tour(t, { dark: false, width: 390, height: 844 }));
test("every screen renders without errors: phone, dark", t => tour(t, { dark: true, width: 390, height: 844 }));
test("every screen renders without errors: desktop, light", t => tour(t, { dark: false, width: 1280, height: 860 }));
test("every screen renders without errors: desktop, dark", t => tour(t, { dark: true, width: 1280, height: 860 }));

test("an empty account: every screen renders after a minimal setup", async () => {
  // Only config/main with the defaults: no records anywhere.
  const page = await openApp(app, { seed: { "config/main": { monthlyIncome: 0, budget: [], gymDays: [1, 3, 5], workoutPlan: [] } } });
  await page.getByRole("heading", { name: "16 novembro" }).waitFor();
  const problems = [];
  for (const id of SCREENS) {
    await page.evaluate(h => { location.hash = h }, id);
    await page.getByRole("main").getByRole("heading", { level: 1 }).first().waitFor();
    await page.waitForTimeout(200);
    for (const e of takeErrors(page)) problems.push(id + ": " + e);
  }
  await page.context().close();
  assert.deepEqual(problems, []);
});
