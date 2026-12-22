// The failures found in the review of 22 December, one test each.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { shiftDay } from "../src/lib/dates.js";
const read = p => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const G = { kind: "gym", label: "Ginásio", start: "18:15", end: "19:15" };
const week = [{ kind: "work", label: "Trabalho", start: "09:00", end: "17:45" }, G];
const routine = { periods: [{ id: "p", blocks: { weekday: week, saturday: [], sunday: [] } }] };
const DAY = "2099-06-10"; // a Wednesday, far ahead so one-day changes are never dropped as old
const at = (h, m = 0) => new Date(2099, 5, 10, h, m);
const cfg = { workoutPlan: [{ name: "Peito", exercises: [{ name: "Supino", sets: 3, reps: "8-10" }] }], gymDays: [1, 2, 3, 4, 5] };
const data = x => ({ config: cfg, routine, tx: [], sleep: [], weights: [], workouts: [], foodLog: [], tasks: [], debts: [], reviews: [], closures: [], steps: [], ...x });

test("the settings listener asks for the server's confirmation, and automatic writes wait for synced", () => {
  assert.match(read("src/data/DataContext.jsx"), /failed\("config"\), \{ metadata: true \}/);
  assert.match(read("src/db.js"), /includeMetadataChanges: metadata/);
  for (const f of ["src/native/health.js", "src/data/calendarSources.js", "src/lib/coachRun.js"]) assert.match(read(f), /!d\.synced/, f);
});

test("the bridge explains every routine action and has the version the app expects", async () => {
  const w = read("worker/ai.js");
  const prompt = w.slice(w.indexOf("function prompt("), w.indexOf('if (body.kind === "photo")'));
  for (const a of ["move_gym", "skip_gym", "move_work", "gym_days", "after_work", "before_work", "semana que vem"]) assert.ok(prompt.includes(a), a);
  const { BRIDGE_VERSION } = await import("../src/data/ai.js");
  assert.equal(w.match(/const VERSION = "([^"]+)"/)[1], BRIDGE_VERSION);
});

test("weekly reviews are due once a week, and not without data", async () => {
  const { dueReviews, rangeOf } = await import("../src/lib/coachRun.js");
  const d = data({ foodLog: [{ date: "2026-12-16" }], workouts: [{ date: "2026-12-15" }] });
  const names = l => l.map(x => x.join("-"));
  assert.deepEqual(names(dueReviews(d, {}, "2026-12-21")), ["nutri-week", "personal-week"]);
  const done = { "nutri-week": { to: rangeOf("week", "2026-12-21").to }, "personal-week": { to: rangeOf("week", "2026-12-21").to } };
  for (const day of ["2026-12-21", "2026-12-22", "2026-12-27"]) assert.deepEqual(dueReviews(d, done, day), []);
  assert.deepEqual(dueReviews(data({}), {}, "2026-12-21"), []);
});

test("coach: two changes at once are both kept; a failed read writes nothing", async () => {
  const { markCoachSeen } = await import("../src/lib/coachRun.js");
  let store = { "nutri-week": { at: "a" }, history: { nutri: [1, 2] } }, fail = false;
  const slow = x => new Promise(r => setTimeout(() => r(x), 5));
  const d = { db: { doc: () => ({ get: async () => { await slow(); if (fail) throw new Error("offline"); const c = structuredClone(store); return { data: () => c } }, set: async v => { await slow(); store = v } }) } };
  await Promise.all([markCoachSeen(d, "nutri-week"), markCoachSeen(d, ["nutri-month"])]);
  assert.deepEqual(Object.keys(store.seen).sort(), ["nutri-month", "nutri-week"]);
  fail = true;
  const before = structuredClone(store);
  await assert.rejects(markCoachSeen(d, "personal-week"));
  assert.deepEqual(store, before);
  fail = false;
  await markCoachSeen(d, "personal-week");
  assert.deepEqual(store.history, { nutri: [1, 2] });
});

test("a workout taken off or moved: Hoje and the reminder follow", async () => {
  const { todayActions } = await import("../src/lib/today.js");
  const { buildNotifications } = await import("../src/native/notifications.js");
  const { routineMovePatch } = await import("../src/lib/routineMoves.js");
  const { plannedWorkout } = await import("../src/lib/closeDay.js");
  const gymAt = r => buildNotifications(cfg, [], at(6), r).filter(n => n.id === 6000).map(n => n.schedule.at.getHours() + ":" + n.schedule.at.getMinutes());
  const off = { ...routine, ...routineMovePatch(routine, DAY, G, null) };
  const moved = { ...routine, ...routineMovePatch(routine, DAY, G, { start: "07:30", end: "08:30" }) };
  const asks = r => todayActions(data({ routine: r }), at(17)).some(a => a.kind === "workout");
  assert.deepEqual([asks(routine), asks(off), asks(moved)], [true, false, true]);
  assert.deepEqual([gymAt(routine), gymAt(off), gymAt(moved)], [["18:0"], [], ["7:15"]]);
  assert.equal(plannedWorkout(data({ routine: off }), DAY, at(22)), null);
  // the same change twice in one save, one after the other
  const both = { ...off, ...routineMovePatch(off, shiftDay(DAY, 1), G, null) };
  assert.deepEqual(Object.keys(both.overrides), [DAY, shiftDay(DAY, 1)]);
});

test("notification ids are never shared", async () => {
  const { buildNotifications } = await import("../src/native/notifications.js");
  const events = Array.from({ length: 5 }, (_, i) => ({ sourceId: "goodlife", title: "E" + i, start: "2026-12-23T1" + i + ":00" }));
  const deadlines = Array.from({ length: 5 }, (_, i) => ({ id: "d" + i, title: "P" + i, due: "2027-01-0" + (i + 1) }));
  const list = buildNotifications({ ...cfg, notifications: { meals: true }, budget: [{ cat: "Renda", fixed: true, payDay: 31, amount: 1 }, { cat: "Luz", fixed: true, payDay: 5, amount: 1 }] },
    [{ id: "t", title: "T", due: "2026-12-24" }], new Date(2026, 11, 22, 8), routine, events, [], deadlines);
  assert.ok(list.some(n => n.title === "E0") && list.some(n => n.title.startsWith("P0")));
  assert.equal(new Set(list.map(n => n.id)).size, list.length);
});

test("a bill paid early in the same money cycle is not asked again", async () => {
  const { duePayments } = await import("../src/lib/forecast.js");
  const c = { salaryDay: 25, budget: [{ cat: "Renda", amount: 500, fixed: true, payDay: 1 }] };
  const paid = d => [{ type: "out", date: d, month: d.slice(0, 7), category: "Renda", amount: 500 }];
  assert.equal(duePayments(c, paid("2026-12-29"), [], "2027-01-01").length, 0);
  assert.equal(duePayments(c, paid("2026-12-01"), [], "2027-01-01").length, 1);
});

test("a meal answered as not eaten on 3 days is no longer asked", async () => {
  const { foodStatus } = await import("../src/lib/dayComplete.js");
  const days = ["2026-12-15", "2026-12-16", "2026-12-17", "2026-12-20"];
  const foodLog = days.flatMap(date => ["lunch", "dinner"].map(meal => ({ date, meal })));
  const closures = n => days.slice(0, n).map(date => ({ date, reviewed: true, foodComplete: true }));
  assert.deepEqual(foodStatus({ foodLog, closures: closures(2) }, "2026-12-20").missing, ["breakfast"]);
  assert.equal(foodStatus({ foodLog, closures: closures(3) }, "2026-12-20").complete, true);
  // a forgotten dinner is still asked
  assert.deepEqual(foodStatus({ foodLog: foodLog.filter(e => !(e.date === "2026-12-20" && e.meal === "dinner")), closures: closures(3) }, "2026-12-20").missing, ["dinner"]);
});

test("a version that was undone is remembered", async () => {
  const mem = {};
  globalThis.localStorage = { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = v }, removeItem: k => { delete mem[k] } };
  const { noteFailedUpdate } = await import("../src/native/liveUpdate.js");
  mem["avida-update-try"] = "bbb"; noteFailedUpdate("aaa");
  assert.equal(mem["avida-update-bad"], "bbb");
  delete mem["avida-update-bad"]; mem["avida-update-try"] = "ccc"; noteFailedUpdate("ccc");
  assert.equal(mem["avida-update-bad"], undefined);
  delete globalThis.localStorage;
});
