import { test } from "node:test";
import assert from "node:assert/strict";
import { routineMovePatch } from "../src/lib/routineMoves.js";
import { placeOptions } from "../src/lib/agenda.js";
import { todayKey } from "../src/lib/dates.js";

const T = todayKey();
const gym = { label: "Ginásio", start: "18:00", end: "19:30", kind: "gym" };

test("routineMovePatch moves the block once and keeps the original start", () => {
  const a = routineMovePatch({}, T, gym, { start: "07:30", end: "09:00" });
  assert.deepEqual(a.overrides[T], [{ label: "Ginásio", start: "18:00", to: { start: "07:30", end: "09:00" } }]);
  // second move of the already moved block still points at the planned start
  const b = routineMovePatch({ overrides: a.overrides }, T, { ...gym, start: "07:30", end: "09:00" }, { start: "12:00", end: "13:30" });
  assert.equal(b.overrides[T].length, 1);
  assert.equal(b.overrides[T][0].start, "18:00");
  assert.equal(b.overrides[T][0].to.start, "12:00");
});

test("routineMovePatch skip sets to null and drops old days", () => {
  const p = routineMovePatch({ overrides: { "2000-01-01": [{ label: "x", start: "1", to: null }] } }, T, gym, null);
  assert.equal(p.overrides["2000-01-01"], undefined);
  assert.equal(p.overrides[T][0].to, null);
});

test("placeOptions offers free slots of the same length and never the current one", () => {
  const m = h => { const [a, b] = h.split(":").map(Number); return a * 60 + b };
  const it = (start, end, extra) => ({ start, end, startMin: m(start), endMin: m(end), ...extra });
  const block = it("18:00", "19:30", { kind: "block", label: "Ginásio" });
  const dinner = it("17:30", "21:00", { kind: "event", id: "e1", title: "Jantar" });
  const agenda = { wake: "07:00", bed: "23:00", items: [it("09:00", "17:00", { kind: "block", label: "Trabalho" }), dinner, block] };
  const opts = placeOptions(agenda, block, 90);
  assert.ok(opts.length > 0);
  for (const o of opts) {
    assert.equal(m(o.end) - m(o.start), 90);
    const clashWork = m(o.start) < m("17:00") && m(o.end) > m("09:00");
    const clashDinner = m(o.start) < m("21:00") && m(o.end) > m("17:30");
    assert.ok(!clashWork && !clashDinner, o.start);
  }
  assert.equal(opts[0].start, "07:00");
});
