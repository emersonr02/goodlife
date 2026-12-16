import { AskCard } from "./ai.jsx";
import { useState } from "react";
import { Week } from "./Week.jsx";
import { Report } from "./Report.jsx";
import { Consistency } from "./Consistency.jsx";
import { Year } from "./Year.jsx";

// Looking back, in one place: the week, the month (its report and its day-by-day grid) and the year.
export const REVIEW_TABS = [["semana", "Semana", Week], ["relatorio", "Mês", Report], ["consistencia", "Dia a dia", Consistency], ["ano", "Ano", Year]];

export function Review({ initial = "semana" }) {
  const [tab, setTab] = useState(initial);
  const Cur = (REVIEW_TABS.find(t => t[0] === tab) || REVIEW_TABS[0])[2];
  return (
    <>
      <div className="tabs-bar" role="tablist" aria-label="Revisar">
        {REVIEW_TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => { setTab(k); history.replaceState(null, "", "#" + k) }}>{l}</button>)}
      </div>
      <Cur key={tab} />
      <AskCard />
    </>
  );
}
