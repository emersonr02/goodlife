// Workout mode: start the day's plan, complete sets with the rest timer, swap an exercise,
// survive a reload in the middle, finish and save. Hoje's training ring closes.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startApp, openApp, docs, waitForDb, takeErrors, dialog, TODAY } from "./harness.mjs";
import { configuredSeed } from "./fixtures.mjs";

let app;
before(async () => { app = await startApp("workout") });
after(async () => { await app?.close() });

const SESSION = "goodlife-session-local";
const pressed = async loc => (await loc.getAttribute("aria-pressed")) === "true";

test("workout mode: start, sets, rest, swap, reload, finish and save", async () => {
  const seed = configuredSeed();
  const plan = seed["config/main"].workoutPlan;
  const page = await openApp(app, { seed });
  await page.getByRole("img", { name: "Treino: Por fazer" }).waitFor();
  await page.getByRole("button", { name: "Começar treino" }).click();

  const wo = page.getByRole("dialog", { name: "Modo treino" });
  await wo.getByRole("heading", { name: plan[0].name }).waitFor();
  for (const e of plan[0].exercises) await wo.getByText(e.name, { exact: true }).waitFor();
  await wo.getByRole("button", { name: "Começar treino" }).click();

  // ---- first exercise ----
  const first = plan[0].exercises[0];
  await wo.getByRole("heading", { name: first.name }).waitFor();
  await wo.getByText("0 de " + plan[0].exercises.reduce((a, e) => a + e.sets, 0) + " séries").waitFor();
  const reps1 = wo.getByRole("textbox", { name: "Repetições da série 1" });
  assert.equal(await reps1.inputValue(), "8", "reps start at the bottom of the range");
  await wo.getByRole("textbox", { name: "Carga da série 1" }).fill("40");
  await wo.getByRole("button", { name: "Marcar série 1" }).click();
  assert.ok(await pressed(wo.getByRole("button", { name: "Desmarcar série 1" })));
  const rest = wo.getByRole("timer");
  await rest.getByText("Descanso").waitFor();
  // the copy to the next sets happens on the next render: give a slow machine a moment
  const load2 = wo.getByRole("textbox", { name: "Carga da série 2" });
  for (let i = 0; i < 20 && (await load2.inputValue()) !== "40"; i++) await page.waitForTimeout(100);
  assert.equal(await load2.inputValue(), "40", "the load is carried to the next sets");
  await rest.getByRole("button", { name: "+30 s" }).click();
  await rest.getByRole("button", { name: "Fechar descanso" }).click();
  assert.equal(await wo.getByRole("timer").count(), 0, "skipping closes the rest timer");
  await wo.getByRole("textbox", { name: "Repetições da série 2" }).fill("10");
  await wo.getByRole("button", { name: "Marcar série 2" }).click();
  await wo.getByText("2 de ").waitFor();

  // ---- swap the exercise: done sets stay, open ones lose the old load ----
  await wo.getByRole("button", { name: "Trocar" }).click();
  const sheet = dialog(page, "Trocar " + first.name);
  const alt = sheet.getByRole("button").filter({ hasNot: page.getByLabel("Fechar") }).nth(1);
  const altName = (await alt.evaluate(b => b.firstChild.textContent)).trim();
  assert.ok(altName && altName !== first.name);
  await alt.click();
  await wo.getByRole("heading", { name: altName }).waitFor();
  await wo.getByText("Trocado: era " + first.name).waitFor();
  assert.ok(await pressed(wo.getByRole("button", { name: "Desmarcar série 1" })));
  assert.ok(await pressed(wo.getByRole("button", { name: "Desmarcar série 2" })));
  const load3 = wo.getByRole("textbox", { name: "Carga da série 3" });
  for (let i = 0; i < 20 && (await load3.inputValue()) !== ""; i++) await page.waitForTimeout(100);
  assert.equal(await load3.inputValue(), "");

  // ---- reload in the middle: the session comes back where it was ----
  const saved = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), SESSION);
  assert.equal(saved.exercises[0].name, altName);
  await page.reload();
  const wo2 = page.getByRole("dialog", { name: "Modo treino" });
  await wo2.getByRole("heading", { name: altName }).waitFor();
  assert.ok(await pressed(wo2.getByRole("button", { name: "Desmarcar série 2" })), "marked sets survive a reload");
  await wo2.getByText("2 de ").waitFor();

  // ---- next exercise, one set, finish early ----
  const second = plan[0].exercises[1];
  await wo2.getByRole("button", { name: "Seguinte: " + second.name }).click();
  await wo2.getByRole("heading", { name: second.name }).waitFor();
  await wo2.getByRole("textbox", { name: "Carga da série 1" }).fill("30");
  await wo2.getByRole("button", { name: "Marcar série 1" }).click();
  await wo2.getByRole("button", { name: "Terminar já" }).click();
  await wo2.getByRole("heading", { name: "Treino feito" }).waitFor();
  await wo2.getByText("Primeira vez:", { exact: false }).waitFor();
  await wo2.getByRole("button", { name: "Guardar treino" }).click();
  await page.getByRole("status").filter({ hasText: "Treino guardado" }).waitFor();

  const w = await waitForDb(page, db => docs(db, "workouts")[0], { what: "the workout" });
  assert.equal(w.date, TODAY);
  assert.equal(w.month, TODAY.slice(0, 7));
  assert.equal(w.planDay, 1);
  assert.equal(w.name, plan[0].name);
  assert.deepEqual(w.exercises.map(e => e.name), [altName, second.name]);
  assert.deepEqual(w.exercises[0].log, [{ kg: 40, reps: 8 }, { kg: 40, reps: 10 }]);
  assert.equal(w.exercises[0].sets, 2);
  assert.equal(w.exercises[0].reps, 8, "the stored reps are the lowest working set");
  assert.deepEqual(w.exercises[1].log, [{ kg: 30, reps: 8 }]);
  assert.equal(w.volume, 40 * 18 + 30 * 8);
  assert.ok(w.durationMin >= 1);
  assert.equal(await page.evaluate(k => localStorage.getItem(k), SESSION), null, "the session is cleared");

  await page.getByRole("img", { name: "Treino: Feito" }).waitFor();
  assert.equal(await page.getByRole("dialog", { name: "Modo treino" }).count(), 0);
  assert.equal(await page.getByRole("button", { name: "Começar treino" }).count(), 0, "no workout card once trained");
  assert.deepEqual(takeErrors(page), []);
  await page.context().close();
});

test("workout mode: a set without reps is refused, minimise keeps the session", async () => {
  const seed = configuredSeed();
  const page = await openApp(app, { seed, hash: "treinar/1" });
  const wo = page.getByRole("dialog", { name: "Modo treino" });
  await wo.getByRole("heading", { name: seed["config/main"].workoutPlan[1].name }).waitFor();
  await wo.getByRole("button", { name: "Começar treino" }).click();
  await wo.getByRole("textbox", { name: "Repetições da série 1" }).fill("");
  await wo.getByRole("button", { name: "Marcar série 1" }).click();
  await page.getByRole("status").filter({ hasText: "Indica as repetições feitas." }).waitFor();
  assert.equal(await wo.getByRole("button", { name: "Desmarcar série 1" }).count(), 0);
  await wo.getByRole("button", { name: "Minimizar treino" }).click();
  await page.getByRole("heading", { name: "16 novembro" }).waitFor();
  await page.getByRole("link", { name: /Treino a decorrer/ }).click();
  await wo.getByRole("textbox", { name: "Repetições da série 1" }).waitFor();
  assert.deepEqual(takeErrors(page), []);
  await page.context().close();
});
