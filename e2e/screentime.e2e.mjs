// Tempo de tela (with the development stand-in for the phone): the minutes field accepts any
// value typed from scratch, and the lock blocks raising a limit.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startApp, openApp, readDb, waitForDb, takeErrors } from "./harness.mjs";
import { configuredSeed } from "./fixtures.mjs";

let app;
before(async () => { app = await startApp("screentime") });
after(async () => { await app?.close() });

function seed(screen) {
  const s = configuredSeed();
  return { ...s, "config/main": { ...s["config/main"], screen: { labels: { "com.instagram.android": "Instagram" }, ...screen } } };
}

test("a limit can be retyped as 5 and the quick buttons set it", async () => {
  const page = await openApp(app, { seed: seed({ appLimits: { "com.instagram.android": 60 } }), hash: "tela", storage: { "avida-fake-guard": "1" } });
  const field = page.getByRole("spinbutton", { name: "Minutos por dia em Instagram" });
  await field.fill("");
  await field.fill("5");
  await field.blur();
  await waitForDb(page, db => db["config/main"].screen.appLimits["com.instagram.android"] === 5, { what: "the 5 min limit" });
  await page.getByRole("button", { name: "30", exact: true }).first().click();
  await waitForDb(page, db => db["config/main"].screen.appLimits["com.instagram.android"] === 30, { what: "the 30 min limit" });
  assert.deepEqual(takeErrors(page), []);
});

test("an empty field goes back to the saved value", async () => {
  const page = await openApp(app, { seed: seed({ appLimits: { "com.instagram.android": 45 } }), hash: "tela", storage: { "avida-fake-guard": "1" } });
  const field = page.getByRole("spinbutton", { name: "Minutos por dia em Instagram" });
  await field.fill("");
  await field.blur();
  assert.equal(await field.inputValue(), "45");
  const db = await readDb(page);
  assert.equal(db["config/main"].screen.appLimits["com.instagram.android"], 45);
});

test("locked until a time: a limit cannot be raised", async () => {
  const until = new Date("2026-11-16T08:30:00").getTime() + 3 * 3600000;
  const page = await openApp(app, { seed: seed({ appLimits: { "com.instagram.android": 30 }, strict: true, lockUntil: until }), hash: "tela", storage: { "avida-fake-guard": "1" } });
  await page.getByText(/Travada até/).waitFor();
  const field = page.getByRole("spinbutton", { name: "Minutos por dia em Instagram" });
  await field.fill("90");
  await field.blur();
  await page.getByRole("status").filter({ hasText: "Regras travadas até" }).waitFor();
  const db = await readDb(page);
  assert.equal(db["config/main"].screen.appLimits["com.instagram.android"], 30);
});
