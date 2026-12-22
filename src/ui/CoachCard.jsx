// The Nutri (in Comida) and the Personal (in Treino): weekly and monthly reviews written by the AI
// from the numbers the app sums up. They run by themselves (Monday / day 1) or when asked, and the
// earlier ones stay in a history.
import { useEffect, useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { Card } from "./kit.jsx";
import { aiErrorText } from "../data/ai.js";
import { COACH_EVENT, loadCoach, markCoachSeen, rangeOf, runCoach } from "../lib/coachRun.js";
import { fmtShort } from "../lib/dates.js";

const ROLES = {
  nutri: { title: "Nutri", tone: "food", hash: "nutricao", empty: "Análise da alimentação: kcal contra a meta, proteína, regularidade e peso. Só dias completos entram." },
  personal: { title: "Personal", tone: "train", hash: "saude", empty: "Análise do treino: frequência, cargas, volume, passos e sono." }
};

/** Keys ("nutri-week") of the reviews not opened since they were written. */
export const unseen = data => Object.keys(ROLES).flatMap(role => ["week", "month"].map(p => role + "-" + p))
  .filter(k => data[k] && !(data.seen && data.seen[k] && data.seen[k] >= data[k].at));

function Review({ r }) {
  const list = (t, items) => (items && items.length ? <><p className="food-sec">{t}</p><ul className="coach-list">{items.map((x, i) => <li key={i}>{x}</li>)}</ul></> : null);
  return <>
    <p className="coach-head">{r.headline}</p>
    {list("Foi bem", r.good)}
    {list("Atenção", r.watch)}
    {list(r.period === "month" ? "Para o próximo mês" : "Para a próxima semana", r.next)}
  </>;
}

export function CoachCard({ role }) {
  const d = useData();
  const [data, setData] = useState(null);
  const [period, setPeriod] = useState("week");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const R = ROLES[role];
  const key = role + "-" + period;
  useEffect(() => {
    let on = true;
    // opening the card counts as reading what is new (written only when there is something new)
    const read = () => loadCoach(d).then(x => {
      if (!on) return;
      setData(x);
      const fresh = unseen(x).filter(k => k.startsWith(role + "-"));
      if (fresh.length) markCoachSeen(d, fresh).catch(() => {});
    });
    read();
    window.addEventListener(COACH_EVENT, read);
    return () => { on = false; window.removeEventListener(COACH_EVENT, read) };
  }, [role]);
  const last = data && data[key];
  const range = rangeOf(period);
  const stale = !last || last.to !== range.to;
  const older = ((data && data.history && data.history[role]) || []).filter(x => x !== last && !(last && x.at === last.at));
  async function run() {
    setBusy(true); setErr("");
    try { await runCoach(d, role, period); setData(await loadCoach(d)) } catch (e) { setErr(aiErrorText(e)) }
    setBusy(false);
  }
  return (
    <Card title={R.title} aside={last ? fmtShort(last.from) + " a " + fmtShort(last.to) : null}>
      <div className={"coach " + R.tone}>
        <div className="chipset small" role="tablist" aria-label="Período">
          {[["week", "Semana"], ["month", "Mês"]].map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={period === k} aria-pressed={period === k} onClick={() => setPeriod(k)}>{l}</button>)}
        </div>
        {!last && !busy && <p className="muted small" style={{ margin: 0 }}>{R.empty}</p>}
        {last && <Review r={last} />}
        {err && <p className="muted small" role="status" style={{ margin: 0 }}>{err}</p>}
        <div><button type="button" className={"btn small " + (stale ? R.tone : "")} disabled={busy} onClick={run}>{busy ? "Analisando…" : stale ? (period === "month" ? "Analisar mês" : "Analisar semana") : "Analisar de novo"}</button></div>
        {older.length > 0 && (
          <details className="coach-old">
            <summary>Análises anteriores ({older.length})</summary>
            {older.map(r => <div key={r.at} className="coach-old-item"><p className="muted small" style={{ margin: 0 }}>{r.period === "month" ? "Mês" : "Semana"} de {fmtShort(r.from)} a {fmtShort(r.to)}</p><Review r={r} /></div>)}
          </details>
        )}
      </div>
    </Card>
  );
}

/** On Hoje: a short line for each new review not opened yet. */
export function CoachNotice() {
  const d = useData();
  const [data, setData] = useState(null);
  useEffect(() => {
    const read = () => loadCoach(d).then(setData);
    read();
    window.addEventListener(COACH_EVENT, read);
    return () => window.removeEventListener(COACH_EVENT, read);
  }, [d.loaded]);
  if (!data) return null;
  const fresh = unseen(data).map(k => [...k.split("-"), data[k]]);
  if (!fresh.length) return null;
  return (
    <div className="coach-notice">
      {fresh.map(([role, p, r]) => (
        <a key={role + p} href={"#" + ROLES[role].hash} className={"coach-note " + ROLES[role].tone} onClick={() => { markCoachSeen(d, role + "-" + p).catch(() => {}) }}>
          <b>{ROLES[role].title}{p === "month" ? ", mês" : ""}</b><span>{r.headline}</span>
        </a>
      ))}
    </div>
  );
}
