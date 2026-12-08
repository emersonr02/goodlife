// Guided setup: the first run from the welcome screen to a configured Hoje, and redoing
// one section over existing data.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startApp, openApp, readDb, docs, waitForDb, takeErrors, TODAY } from "./harness.mjs";
import { configuredSeed, legacyBudgetSeed } from "./fixtures.mjs";

let app;
before(async () => { app = await startApp("setup") });
after(async () => { await app?.close() });

const heading = (page, name) => page.getByRole("heading", { name, exact: true });
async function step(page, title) {
  await heading(page, title).waitFor({ timeout: 5000 });
}
async function cont(page, label = "Continuar") {
  await page.locator(".flow-foot").getByRole("button", { name: label, exact: true }).click();
}

test("first run: welcome, the whole guided setup, summary, saved data and a ready Hoje", async () => {
  const page = await openApp(app, { seed: {} });
  await page.getByRole("button", { name: "Começar, demora 3 minutos" }).click();

  // ---- you ----
  await step(page, "Como te chamas?");
  await page.getByRole("textbox", { name: "Nome" }).fill("Alex Teste");
  await cont(page);
  await step(page, "Homem ou mulher?");
  await cont(page);
  assert.match(await page.getByRole("alert").innerText(), /Escolhe uma opção/, "a step without an answer does not move on");
  await page.getByRole("radio", { name: /Homem/ }).click();
  await cont(page);
  await step(page, "Quando nasceste?");
  await page.getByLabel("Data de nascimento").fill("1994-05-20");
  await page.getByText("Tens 32 anos").waitFor();
  await cont(page);
  await step(page, "Quanto medes?");
  await page.getByRole("textbox", { name: /Altura/ }).fill("178");
  await cont(page);

  // ---- body ----
  await step(page, "Quanto pesas hoje?");
  const weight = page.getByRole("textbox", { name: /Peso/ });
  await weight.fill("82,4");
  await weight.blur();
  await page.getByText(/IMC de/).waitFor();
  await cont(page);
  await step(page, "O que queres para o teu corpo?");
  await page.getByRole("radio", { name: /^Perder gordura/ }).click();
  await cont(page);
  await step(page, "Até que peso queres descer?");
  await page.getByRole("radio", { name: /Normal/ }).click();
  await page.getByText(/chegas aos/).waitFor();
  await cont(page);
  await step(page, "Como é o teu dia a dia, sem contar com o treino?");
  await page.getByRole("radio", { name: /Sentado quase todo o dia/ }).click();
  await cont(page);

  // ---- food ----
  await step(page, "Como gostas de comer?");
  await page.getByRole("radio", { name: /Menos hidratos/ }).click();
  await page.getByRole("button", { name: "4", exact: true }).click();
  await cont(page);
  await step(page, "As tuas metas diárias");
  await page.getByText("Para comer por dia").waitFor();
  await cont(page, "Faz sentido");

  // ---- training ----
  await step(page, "Onde treinas?");
  await page.getByRole("radio", { name: /No ginásio/ }).click();
  await cont(page);
  await step(page, "O que tem o teu ginásio?");
  await cont(page);
  await step(page, "Em que dias treinas?");
  const days = page.getByRole("group", { name: "Dias de treino" });
  for (const d of ["Seg", "Qua", "Sex"]) assert.equal(await days.getByRole("button", { name: d }).getAttribute("aria-pressed"), "true", d + " starts selected");
  await page.getByRole("button", { name: "1 hora" }).click();
  await cont(page);
  await step(page, "Há quanto tempo treinas?");
  await page.getByRole("radio", { name: /Já treino há algum tempo/ }).click();
  await cont(page);
  await step(page, "O teu plano está pronto");
  const swaps = page.getByRole("button", { name: /^Trocar / });
  assert.ok(await swaps.count() >= 9, "three days of exercises, each one with a swap button");
  await cont(page, "Fica este");

  // ---- money ----
  await step(page, "Quanto recebes por mês?");
  await page.getByRole("textbox", { name: /Salário líquido/ }).fill("1800");
  await page.getByRole("group", { name: "Dia do salário" }).getByRole("button", { name: "dia 25" }).click();
  const extra = page.getByRole("group", { name: "Meses com subsídio" });
  await extra.getByRole("button", { name: "jul" }).click();
  await extra.getByRole("button", { name: "dez" }).click();
  await cont(page);

  await step(page, "Para onde vai o teu dinheiro?");
  const card = page.locator(".deck-card");
  const deckNext = () => card.getByRole("button", { name: "Seguinte" }).click();
  await card.getByRole("heading", { name: "Casa" }).waitFor();
  await card.getByRole("textbox", { name: "Renda ou prestação da casa" }).fill("700");
  await card.getByRole("textbox", { name: "Luz" }).fill("45");
  await card.getByRole("textbox", { name: "Água" }).fill("20");
  await deckNext();
  await card.getByRole("heading", { name: "Transporte" }).waitFor();
  await card.getByRole("textbox", { name: "Combustível" }).fill("90");
  await deckNext();
  await card.getByRole("heading", { name: "Alimentação" }).waitFor();
  await card.getByRole("textbox", { name: "Supermercado" }).fill("220");
  await card.getByRole("textbox", { name: "Cafés e lanches" }).fill("25,50");
  await deckNext();
  await card.getByRole("heading", { name: "Saúde" }).waitFor();
  await card.getByRole("textbox", { name: "Ginásio" }).fill("32");
  await deckNext();
  await card.getByRole("heading", { name: "Subscrições" }).waitFor();
  await card.getByRole("button", { name: /Netflix/ }).click();
  assert.equal(await card.getByRole("button", { name: /Netflix/ }).getAttribute("aria-pressed"), "true");
  await deckNext();
  await card.getByRole("heading", { name: "Lazer" }).waitFor();
  await card.getByRole("button", { name: "Não tenho" }).click();
  await card.getByRole("heading", { name: "Pessoal" }).waitFor();
  await card.getByRole("textbox", { name: "Roupa e calçado" }).fill("30");
  await deckNext();
  await card.getByRole("heading", { name: "Dívidas e prestações" }).waitFor();
  await card.getByRole("button", { name: "Adicionar prestação" }).click();
  await card.getByRole("textbox", { name: "Nome" }).fill("Crédito do sofá");
  await card.getByRole("textbox", { name: "Prestação" }).fill("55");
  await card.getByRole("textbox", { name: "Prestações em falta" }).fill("10");
  await card.getByRole("textbox", { name: "Já pagas" }).fill("2");
  await card.getByRole("textbox", { name: "Dia de pagamento" }).fill("10");
  await deckNext();
  await card.getByRole("heading", { name: "Imprevistos" }).waitFor();
  await card.getByRole("textbox", { name: "Imprevistos" }).fill("50");
  await card.getByRole("button", { name: "Ver o resumo" }).click();

  await step(page, "Em que dia pagas cada um?");
  await page.getByRole("textbox", { name: "Dia de pagamento de Renda ou prestação da casa" }).fill("8");
  assert.equal(await page.getByRole("textbox", { name: "Dia de pagamento de Crédito do sofá" }).inputValue(), "10", "the debt keeps the day typed in its card");
  await cont(page);
  await step(page, "O teu mês");
  await page.getByText("Entra por mês").waitFor();
  await cont(page, "Fica assim");

  // ---- routine ----
  await step(page, "A que horas acordas nos dias úteis?");
  await page.getByLabel("Hora de acordar", { exact: true }).fill("07:00");
  await page.getByRole("button", { name: "7,5 h" }).click();
  await page.getByText("deitas-te às").waitFor();
  await cont(page);
  await step(page, "Como é o teu dia de trabalho?");
  await page.getByRole("radio", { name: /Trabalho ou estudo fora/ }).click();
  await cont(page);
  await step(page, "E depois do trabalho?");
  await cont(page);
  await step(page, "Quando treinas?");
  await page.getByRole("radio", { name: /Logo a seguir ao trabalho/ }).click();
  await cont(page);
  await step(page, "Tens um projeto pessoal para o fim de semana?");
  await page.getByRole("textbox", { name: "Projeto pessoal" }).fill("horta");
  await cont(page);
  await step(page, "A tua semana");
  assert.ok(await page.locator(".daystrip").count() > 0, "the preview draws the day");
  await cont(page, "Fica assim");

  // ---- summary ----
  await step(page, "Está tudo certo?");
  await page.getByText(/kcal e \d+ g de proteína por dia/).waitFor();
  await page.getByText("3 treinos por semana").waitFor();
  await page.getByText(/para poupar por mês/).waitFor();
  await page.getByText("Acordar às 07:00, deitar às 23:15").waitFor();
  const goalBoxes = page.getByRole("checkbox");
  assert.ok(await goalBoxes.count() >= 3, "goals for the year are suggested");
  await page.getByRole("button", { name: "Guardar tudo" }).click();
  await page.getByRole("heading", { name: "Tudo pronto" }).waitFor();

  const db = await waitForDb(page, db => db["config/main"] && db["config/routine"] && docs(db, "goals").length >= 3 && db, { what: "config, routine and goals" });
  const cfg = db["config/main"];
  assert.equal(cfg.setupVersion, 2);
  assert.equal(cfg.profile.name, "Alex Teste");
  assert.equal(cfg.profile.sex, "m");
  assert.equal(cfg.profile.birthDate, "1994-05-20");
  assert.equal(cfg.profile.heightCm, 178);
  assert.equal(cfg.profile.goal, "lose");
  assert.equal(cfg.profile.activity, 1.2);
  assert.equal(cfg.profile.dietStyle, "moderate");
  assert.equal(cfg.profile.wakeTime, "07:00");
  assert.ok(cfg.profile.targetKg < 82.4 && cfg.profile.targetKg > 60, "a target below the current weight");
  assert.deepEqual(cfg.gymDays, [1, 3, 5]);
  assert.equal(cfg.workoutPlan.length, 3);
  for (const day of cfg.workoutPlan) assert.ok(day.exercises.length >= 3 && day.exercises.every(e => e.id && e.name && e.sets && e.reps), day.name + " has full exercises");
  assert.equal(cfg.training.minutes, 60);
  assert.equal(cfg.monthlyIncome, 1800);
  assert.equal(cfg.salaryDay, 25);
  assert.deepEqual(cfg.extraIncome.map(e => e.month), [7, 12]);
  const line = cat => cfg.budget.find(b => b.cat === cat);
  assert.deepEqual(line("Renda ou prestação da casa"), { cat: "Renda ou prestação da casa", amount: 700, area: "home", fixed: true, payDay: 8 });
  assert.equal(line("Casa e contas").amount, 65);
  assert.equal(line("Alimentação").amount, 245.5);
  assert.equal(line("Netflix").amount, 12.99);
  assert.equal(line("Crédito do sofá").payDay, 10);
  assert.equal(line("Imprevistos").amount, 50);
  assert.ok(!cfg.budget.some(b => b.area === "leisure"), "an area answered with 'Não tenho' adds no line");
  assert.ok(cfg.savingsTarget > 0);
  const routine = db["config/routine"];
  assert.equal(routine.periods.length, 1);
  const wd = routine.periods[0].blocks.weekday;
  assert.ok(wd.some(b => b.kind === "work" && b.start === "09:00") && wd.some(b => b.kind === "gym"), "work and gym blocks on weekdays");
  assert.ok(routine.periods[0].blocks.saturday.some(b => b.label === "Projeto pessoal (horta)"));
  assert.deepEqual(db["weights/" + TODAY], { date: TODAY, kg: 82.4 });
  const debts = docs(db, "debts");
  assert.equal(debts.length, 1);
  assert.equal(debts[0].name, "Crédito do sofá");
  assert.equal(debts[0].installments, 12);
  assert.equal(debts[0].paidBefore, 2);
  const goals = docs(db, "goals");
  assert.deepEqual(goals.map(g => g.kind).sort(), ["save", "sleep", "weight", "workouts"]);
  assert.ok(goals.every(g => g.year === "2026"));

  // ---- Hoje, configured ----
  await page.getByRole("button", { name: "Ir para o Hoje" }).click();
  await page.getByRole("heading", { name: "16 novembro" }).waitFor();
  await page.getByText("Segunda, Alex Teste").waitFor();
  for (const ring of ["Treino: Por fazer", "Comida", "Dinheiro", "Sono: Por registar"]) {
    assert.equal(await page.getByRole("img", { name: new RegExp("^" + ring) }).count(), 1, "ring " + ring);
  }
  assert.ok(await page.locator(".nowcard .daystrip .ds-blk").count() >= 5, "the day strip has the routine blocks");
  await page.getByText("Agora").waitFor();
  await page.getByRole("heading", { name: "Para fazer" }).waitFor();
  await page.getByRole("button", { name: "Hoje não: Como dormiste?" }).waitFor();
  await page.getByRole("button", { name: "Hoje não: Em atraso: Renda ou prestação da casa" }).waitFor();
  await page.getByRole("button", { name: "Começar treino" }).waitFor();
  assert.equal(await page.getByRole("heading", { name: "Configura a GoodLife à tua medida" }).count(), 0, "no setup invitation after the setup");
  assert.deepEqual(takeErrors(page), []);
  await page.context().close();
});

test("redo one section: Finanças starts pre-filled and keeps the budget names", async () => {
  const seed = legacyBudgetSeed();
  const before = seed["config/main"];
  const page = await openApp(app, { seed, hash: "configurar/dinheiro" });
  await step(page, "Quanto recebes por mês?");
  assert.equal(await page.getByRole("textbox", { name: /Salário líquido/ }).inputValue(), "1650");
  assert.equal(await page.getByRole("group", { name: "Dia do salário" }).getByRole("button", { name: "dia 22" }).getAttribute("aria-pressed"), "true");
  assert.equal(await page.getByRole("group", { name: "Meses com subsídio" }).getByRole("button", { name: "jun" }).getAttribute("aria-pressed"), "true");
  await cont(page);

  await step(page, "Para onde vai o teu dinheiro?");
  const card = page.locator(".deck-card");
  await card.getByRole("heading", { name: "Casa" }).waitFor();
  // The shared home line: the household total, split by two.
  await card.getByText("Dividido por 2 pessoas").waitFor();
  assert.equal(await card.getByRole("textbox", { name: "Casa e contas" }).inputValue(), "800");
  await card.getByRole("button", { name: "Seguinte" }).click();
  await card.getByRole("heading", { name: "Transporte" }).waitFor();
  assert.equal(await card.getByRole("textbox", { name: "Combustível", exact: true }).inputValue(), "120");
  // Walk the remaining cards without touching them.
  for (const area of ["Alimentação", "Saúde", "Subscrições", "Lazer", "Pessoal", "Dívidas e prestações", "Imprevistos"]) {
    await card.getByRole("button", { name: "Seguinte" }).click();
    await card.getByRole("heading", { name: area }).waitFor();
  }
  await card.getByRole("heading", { name: "Imprevistos" }).waitFor();
  await card.getByRole("button", { name: "Ver o resumo" }).click();
  await step(page, "Em que dia pagas cada um?");
  assert.equal(await page.getByRole("textbox", { name: "Dia de pagamento de Seguro do carro" }).inputValue(), "3");
  await cont(page);
  await step(page, "O teu mês");
  assert.equal(await page.getByRole("textbox", { name: /Poupança por mês/ }).inputValue(), "200");
  await cont(page, "Fica assim");
  await step(page, "Está tudo certo?");
  await page.getByRole("button", { name: "Guardar tudo" }).click();
  await page.getByRole("heading", { name: "Tudo pronto" }).waitFor();

  const db = await waitForDb(page, db => db["config/main"].setupAt !== before.setupAt && db, { what: "the new config" });
  const cfg = db["config/main"];
  const names = b => b.map(x => x.cat).sort();
  assert.deepEqual(names(cfg.budget), names(before.budget), "same budget lines, same names");
  for (const old of before.budget) {
    const now = cfg.budget.find(b => b.cat === old.cat);
    assert.equal(now.amount, old.amount, old.cat + " keeps its amount");
    assert.equal(!!now.fixed, !!old.fixed, old.cat + " keeps fixed");
    assert.equal(now.payDay, old.payDay, old.cat + " keeps its pay day");
  }
  assert.equal(cfg.monthlyIncome, 1650);
  assert.equal(cfg.salaryDay, 22);
  assert.equal(cfg.savingsTarget, 200);
  assert.equal(cfg.householdSplit, 2);
  assert.deepEqual(cfg.profile, before.profile, "the profile is untouched");
  assert.deepEqual(cfg.workoutPlan, before.workoutPlan, "the plan is untouched");
  assert.deepEqual(db["config/routine"], seed["config/routine"], "the routine is untouched");
  const debts = docs(db, "debts");
  assert.equal(debts.length, 1, "the existing debt is updated, not duplicated");
  assert.equal(debts[0].id, "d-loan");
  assert.equal(debts[0].installments, 24);
  assert.equal(debts[0].paidBefore, 6);
  await page.getByRole("button", { name: "Ir para o Hoje" }).click();
  await page.getByRole("heading", { name: "16 novembro" }).waitFor();
  assert.deepEqual(takeErrors(page), []);
  await page.context().close();
});

test("a configured account opens on Hoje, not on the welcome screen", async () => {
  const page = await openApp(app, { seed: configuredSeed() });
  await page.getByRole("heading", { name: "16 novembro" }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Começar, demora 3 minutos" }).count(), 0);
  assert.deepEqual(takeErrors(page), []);
  await page.context().close();
});
