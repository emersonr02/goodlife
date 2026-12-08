import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCommand, labelDay } from "../src/lib/nlp.js";

// Monday 11 January 2027, 10:00
const NOW = new Date(2027, 0, 11, 10, 0);
const p = s => parseCommand(s, NOW);

test("events and tasks with dates and times", () => {
  let r = p("amanhã às 15h dentista");
  assert.deepEqual([r.kind, r.title, r.due, r.time, r.minutes], ["event", "Dentista", "2027-01-12", "15:00", 60]);
  r = p("Ligar ao banco sexta");
  assert.deepEqual([r.kind, r.title, r.due, r.time], ["task", "Ligar ao banco", "2027-01-15", null]);
  r = p("reunião com a Ana na quinta 9h30 durante 45 min");
  assert.deepEqual([r.kind, r.title, r.due, r.time, r.minutes], ["event", "Reunião com a Ana", "2027-01-14", "09:30", 45]);
  r = p("lembra-me de pagar a luz dia 20");
  assert.deepEqual([r.kind, r.title, r.due], ["task", "Pagar a luz", "2027-01-20"]);
  r = p("jantar com a Carla 25 de dezembro às 20:30");
  assert.deepEqual([r.due, r.time, r.title], ["2027-12-25", "20:30", "Jantar com a Carla"]);
  r = p("levar o carro à revisão 3/2");
  assert.deepEqual([r.due, r.title], ["2027-02-03", "Levar o carro à revisão"]);
  r = p("ir ao ginásio às 7 da tarde");
  assert.equal(r.time, "19:00");
  r = p("estudar à noite");
  assert.deepEqual([r.kind, r.time, r.due], ["task", "20:00", "2027-01-11"]);
  r = p("tomar a vitamina todos os dias às 8h");
  assert.deepEqual([r.repeat, r.time], ["daily", "08:00"]);
  r = p("às 9 reunião");
  assert.equal(r.due, "2027-01-12", "a time already past today means tomorrow");
  r = p("comprar prenda daqui a 2 semanas");
  assert.equal(r.due, "2027-01-25");
  r = p("próxima segunda corte de cabelo");
  assert.equal(r.due, "2027-01-18");
  r = p("enviar relatório ao meio-dia");
  assert.equal(r.time, "12:00");
});

test("money, body and food logs", () => {
  let r = p("gastei 12,50 no almoço");
  assert.deepEqual([r.kind, r.amount, r.note], ["expense", 12.5, "almoço"]);
  r = p("café 1,20€");
  assert.deepEqual([r.kind, r.amount, r.note], ["expense", 1.2, "café"]);
  r = p("paguei 45 de gasóleo ontem");
  assert.deepEqual([r.kind, r.amount, r.note, r.date], ["expense", 45, "gasóleo", "2027-01-10"]);
  r = p("recebi 50€ do Rui");
  assert.deepEqual([r.kind, r.amount, r.note], ["income", 50, "Rui"]);
  r = p("pesei 76,2");
  assert.deepEqual([r.kind, r.kg], ["weight", 76.2]);
  r = p("dormi 7h30");
  assert.deepEqual([r.kind, r.hours], ["sleep", 7.5]);
  r = p("dormi 6 horas e meia");
  assert.equal(r.hours, 6.5);
  r = p("bebi 500 ml");
  assert.deepEqual([r.kind, r.ml], ["water", 500]);
  r = p("2 copos de água");
  assert.deepEqual([r.kind, r.ml], ["water", 500]);
  r = p("comi 150 g de frango grelhado");
  assert.deepEqual([r.kind, r.grams, r.query], ["food", 150, "frango grelhado"]);
  r = p("comi 2 ovos");
  assert.deepEqual([r.kind, r.count, r.query], ["food", 2, "ovos"]);
  assert.equal(p(""), null);
});

test("day labels", () => {
  assert.equal(labelDay("2027-01-11", "2027-01-11"), "hoje");
  assert.equal(labelDay("2027-01-12", "2027-01-11"), "amanhã");
  assert.equal(labelDay("2027-01-15", "2027-01-11"), "sexta");
  assert.equal(labelDay("2027-02-03", "2027-01-11"), "3 de fevereiro");
});
