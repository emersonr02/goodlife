// The nutri (in Comida) and the personal (in Treino): a weekly review written by the AI from the
// week's numbers, made when asked. The last one of each is kept in config/coach.
import { useEffect, useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { Card } from "./kit.jsx";
import { aiCoach, aiErrorText } from "../data/ai.js";
import { coachContext, weekRange } from "../lib/coachWeek.js";
import { fmtShort } from "../lib/dates.js";

const ROLES = { nutri: { title: "Nutri", tone: "food", empty: "Análise da alimentação da última semana: kcal, proteína, regularidade e peso." }, personal: { title: "Personal", tone: "train", empty: "Análise do treino da última semana: frequência, cargas, passos e sono." } };

export function CoachCard({ role }) {
  const d = useData();
  const [last, setLast] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const R = ROLES[role];
  useEffect(() => { d.db.doc("config/coach").get().then(s => setLast((s.data() || {})[role] || null)).catch(() => {}) }, [role]);
  const week = weekRange();
  const stale = !last || last.to !== week.to;
  async function run() {
    setBusy(true); setErr("");
    try {
      const res = await aiCoach(role, coachContext(d, role));
      const entry = { ...res, from: week.from, to: week.to, at: new Date().toISOString() };
      const cur = (await d.db.doc("config/coach").get()).data() || {};
      await d.db.doc("config/coach").set({ ...cur, [role]: entry });
      setLast(entry);
    } catch (e) { setErr(aiErrorText(e)) }
    setBusy(false);
  }
  const list = (t, items) => items && items.length ? <><p className="food-sec">{t}</p><ul className="coach-list">{items.map((x, i) => <li key={i}>{x}</li>)}</ul></> : null;
  return (
    <Card title={R.title} aside={last ? fmtShort(last.from) + " a " + fmtShort(last.to) : null}>
      <div className={"coach " + R.tone}>
        {!last && !busy && <p className="muted small" style={{ margin: 0 }}>{R.empty}</p>}
        {last && <>
          <p className="coach-head">{last.headline}</p>
          {list("Foi bem", last.good)}
          {list("Atenção", last.watch)}
          {list("Para a próxima semana", last.next)}
        </>}
        {err && <p className="muted small" role="status" style={{ margin: 0 }}>{err}</p>}
        <div><button type="button" className={"btn small " + (stale ? R.tone : "")} disabled={busy} onClick={run}>{busy ? "Analisando…" : stale ? "Analisar semana" : "Analisar de novo"}</button></div>
      </div>
    </Card>
  );
}
