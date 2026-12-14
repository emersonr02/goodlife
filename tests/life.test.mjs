import test from "node:test";
import assert from "node:assert/strict";
import { habitStreak, habitRate, nextBirthday, upcomingBirthdays, dueContacts, projectHoursWeek, energyBySleep } from "../src/lib/life.js";

test("habit streak counts planned days only", () => {
  // Mon-Wed-Fri habit; done on Fri 13, Wed 11, Mon 9 Nov 2026; today Mon 16 not yet
  const h = { id: "h", days: [1, 3, 5] };
  const logs = ["2026-11-13", "2026-11-11", "2026-11-09"].map(date => ({ habitId: "h", date }));
  assert.equal(habitStreak(h, logs, "2026-11-16"), 3);
  assert.equal(habitStreak(h, [...logs, { habitId: "h", date: "2026-11-16" }], "2026-11-16"), 4);
  assert.ok(habitRate(h, logs, "2026-11-16", 7) > 0.5);
});

test("birthdays roll over the year and contacts are due by rhythm", () => {
  assert.deepEqual(nextBirthday("01-05", "2026-12-20"), { day: "2027-01-05", days: 16 });
  assert.equal(upcomingBirthdays([{ name: "A", birthday: "11-18" }, { name: "B", birthday: "03-01" }], "2026-11-16", 14).length, 1);
  const due = dueContacts([{ name: "Mãe", everyDays: 7, lastContact: "2026-11-01" }, { name: "X", everyDays: 30, lastContact: "2026-11-10" }], "2026-11-16");
  assert.deepEqual(due.map(p => p.name), ["Mãe"]);
});

test("project hours this week and energy against sleep", () => {
  assert.equal(projectHoursWeek({ log: [{ date: "2026-11-15", hours: 2 }, { date: "2026-11-16", hours: 1 }, { date: "2026-11-17", hours: 1 }] }, "2026-11-17"), 2);
  const sleep = ["01", "02", "03", "04", "05", "06"].map((d, i) => ({ date: "2026-11-" + d, hours: i < 3 ? 8 : 6 }));
  const journal = sleep.map((s, i) => ({ date: s.date, energy: i < 3 ? 4 : 2 }));
  assert.deepEqual(energyBySleep(journal, sleep), { rested: 4, short: 2, n: 6 });
});
