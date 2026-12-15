// The records of one year for the retrospective. Some collections only keep recent months in
// memory (money: 1 year, sleep and journal: 400 days, food: 120 days); for older periods they
// are read once from the database, for that year only.
import { useEffect, useState } from "react";
import { useData } from "./DataContext.jsx";
import { shiftDay, todayKey } from "../lib/dates.js";

const daysAgoKey = n => shiftDay(todayKey(), -n);

const WINDOWED = [["tx", "transactions", 330], ["sleep", "sleep", 400], ["foodLog", "foodLog", 120], ["langSessions", "langSessions", 400], ["habitLogs", "habitLogs", 400], ["journal", "journal", 400], ["screen", "screen", 400], ["games", "games", 400]];

export function useYearData(year) {
  const d = useData();
  const [extra, setExtra] = useState({});
  const from = year + "-01-01", to = year + "-12-31";
  useEffect(() => {
    let alive = true;
    const need = WINDOWED.filter(([, , days]) => from < daysAgoKey(days));
    if (!need.length || !d.db) { setExtra({}); return }
    Promise.all(need.map(async ([key, col]) => {
      try {
        const snap = await d.db.collection(col).where("date", ">=", from).where("date", "<=", to).get();
        return [key, snap.docs.map(x => ({ id: x.id, ...x.data() }))];
      } catch (_) { return [key, null] }
    })).then(rows => { if (alive) setExtra(Object.fromEntries(rows.filter(([, v]) => v))) });
    return () => { alive = false };
  }, [year, d.db]);
  const pick = key => (extra[key] || d[key] || []);
  return {
    tx: pick("tx"), sleep: pick("sleep"), foodLog: pick("foodLog"), langSessions: pick("langSessions"), habitLogs: pick("habitLogs"), journal: pick("journal"), screen: pick("screen"), games: pick("games"),
    workouts: d.workouts, weights: d.weights, media: d.media, deadlines: d.deadlines, habits: d.habits, projects: d.projects, studyItems: d.studyItems, people: d.people,
    loading: WINDOWED.some(([key, , days]) => from < daysAgoKey(days) && !extra[key])
  };
}
