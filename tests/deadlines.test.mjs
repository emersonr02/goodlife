import test from "node:test";
import assert from "node:assert/strict";
import { addMonths, afterDone, daysLeft, deadlineWarnings, dueSoon, statusOf, whenText } from "../src/lib/deadlines.js";

test("status by days left", () => {
  assert.equal(statusOf({ due: "2026-11-10" }, "2026-11-16").level, "late");
  assert.equal(statusOf({ due: "2026-11-26" }, "2026-11-16").level, "soon");
  assert.equal(statusOf({ due: "2026-12-30" }, "2026-11-16").level, "near");
  assert.equal(statusOf({ due: "2027-06-30" }, "2026-11-16").level, "ok");
  assert.equal(daysLeft("2026-11-17", "2026-11-16"), 1);
  assert.equal(whenText(1), "amanhã");
});

test("adding months keeps the end of the month", () => {
  assert.equal(addMonths("2027-01-31", 1), "2027-02-28");
  assert.equal(addMonths("2026-11-16", 12), "2027-11-16");
});

test("done: a repeating deadline moves on, a one-off one is archived", () => {
  assert.deepEqual(afterDone({ due: "2026-12-01", months: 12 }, "2026-11-20"), { due: "2027-12-01", lastDone: "2026-11-20" });
  assert.deepEqual(afterDone({ due: "2026-11-01", months: 12 }, "2026-11-20"), { due: "2027-11-20", lastDone: "2026-11-20" });
  assert.equal(afterDone({ due: "2026-12-01", months: 0 }, "2026-11-20").done, true);
});

test("warnings 60 and 15 days before and on the day, only in the future", () => {
  const w = deadlineWarnings([{ id: "a", title: "Inspeção", due: "2027-01-20" }], "2026-11-16");
  assert.deepEqual(w.map(x => x.key), ["a:60", "a:15", "a:0"]);
  const late = deadlineWarnings([{ id: "b", title: "Seguro", due: "2026-12-01" }], "2026-11-16");
  assert.deepEqual(late.map(x => x.key), ["b:15", "b:0"]);
  assert.equal(dueSoon([{ id: "b", title: "Seguro", due: "2026-12-01" }, { id: "c", title: "X", due: "2027-05-01" }, { id: "d", title: "Y", due: "2026-11-20", done: true }], "2026-11-16").length, 1);
});
