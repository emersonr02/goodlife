import { useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useMonthTx } from "../data/hooks.js";
import { Bar, Card, MonthNav, PageHead } from "../ui/kit.jsx";
import { WEEKDAYS_SHORT, currentMonthKey, dateOf, daysIn, pad } from "../lib/dates.js";
import { money, num0, num1, pct } from "../lib/format.js";
import { fixedCats } from "../lib/finance.js";
import { dailyTargets, totals } from "../lib/nutrition.js";
import { languagesOf } from "../lib/language.js";

export function Consistency() {
  const d = useData();
  const [month, setMonth] = useState(currentMonthKey());
  const monthTx = useMonthTx(month);
  const n = daysIn(month);
  const now = new Date();
  const curKey = currentMonthKey();
  const tday = now.getDate();
  const lastFull = month === curKey ? tday - 1 : month < curKey ? n : 0;
  const lastAny = month === curKey ? tday : month < curKey ? n : 0;
  const gd = (d.config && d.config.gymDays) || [1, 2, 3, 4, 5];
  const fixed = fixedCats(d.config);
  const gym = {}, sleep = {}, spend = {}, kcal = {};
  d.workouts.forEach(w => { if (w.month === month) { const k = +w.date.slice(8); gym[k] = (gym[k] ? gym[k] + " + " : "") + (w.name || "Treino") } });
  d.sleep.forEach(x => { if (x.month === month) sleep[+x.date.slice(8)] = x.hours });
  monthTx.forEach(t => { if (t.type === "out" && !fixed.has(t.category)) { const k = +t.date.slice(8); spend[k] = (spend[k] || 0) + (Number(t.amount) || 0) } });
  // Languages: minutes per day, all languages together
  const langMin = {};
  (d.langSessions || []).forEach(x => { if (String(x.date).slice(0, 7) === month) { const k = +x.date.slice(8); langMin[k] = (langMin[k] || 0) + (Number(x.minutes) || 0) } });
  const langGoal = languagesOf(d.config).reduce((a, l) => a + (Number(l.minutesPerDay) || 0), 0);
  const hasLang = (d.langSessions || []).length > 0;
  let lDays = 0, lDone = 0;
  for (let day = 1; day <= lastFull; day++) { lDays++; if (langMin[day]) lDone++ }
  d.foodLog.forEach(e => { if (e.date.slice(0, 7) === month) { const k = +e.date.slice(8); kcal[k] = (kcal[k] || 0) + (Number(e.kcal) || 0) } });
  const profile = d.config && d.config.profile;
  const latest = d.weights.slice().sort((a, b) => b.date.localeCompare(a.date))[0];
  const target = profile && latest ? dailyTargets(profile, latest.kg).kcal : null;

  let gDue = 0, gDone = 0, sLog = 0, sGood = 0, nsDays = 0, nsDone = 0, fDays = 0, fGood = 0;
  for (let day = 1; day <= lastAny; day++) {
    const wd = dateOf(month, day).getDay();
    if (gd.includes(wd) && (day <= lastFull || gym[day])) gDue++;
    if (gym[day]) gDone++;
    if (sleep[day] != null) { sLog++; if (sleep[day] >= 7) sGood++ }
    // A day without spending counts only when confirmed (Fechar o dia), not when nothing was logged.
    const key = month + "-" + String(day).padStart(2, "0");
    const noSpend = (d.closures || []).some(c => c.date === key && c.noSpend);
    if (day <= lastFull && (spend[day] || noSpend)) { nsDays++; if (!spend[day]) nsDone++ }
    // On target means close to it: far below is not a good day either.
    if (kcal[day] && day <= lastFull) { fDays++; if (target && kcal[day] <= target * 1.05 && kcal[day] >= target * 0.8) fGood++ }
  }

  return (
    <>
      <PageHead title="Consistência"><MonthNav value={month} onChange={setMonth} /></PageHead>
      <Card title="Resumo do mês" aside="calculado a partir dos seus registros">
        <div className="bars">
          <Bar label="Treinos nos dias de ginásio" right={gDone + "/" + gDue + (gDue ? ", " + pct(gDone, gDue) + "%" : "")} value={gDone} max={gDue} tone={toneOf(gDone, gDue)} />
          <Bar label="Noites com 7 h ou mais" right={sGood + "/" + sLog} value={sGood} max={sLog} tone={toneOf(sGood, sLog)} />
          <Bar label="Dias sem gastos" sub="(fora os fixos)" right={nsDone + "/" + nsDays} value={nsDone} max={nsDays} tone={toneOf(nsDone, nsDays)} />
          {hasLang && <Bar label="Dias com estudo de idiomas" right={lDone + "/" + lDays} value={lDone} max={lDays} tone={toneOf(lDone, lDays)} />}
          {target && <Bar label="Dias dentro da meta de calorias" sub={"(dos " + fDays + " registrados)"} right={fGood + "/" + fDays} value={fGood} max={fDays} tone={toneOf(fGood, fDays)} />}
        </div>
      </Card>
      <p className="muted small mobile-only" style={{ margin: "0 0 6px" }}>Deslize a tabela para o lado para ver todas as colunas.</p>
      <div className="gridwrap" tabIndex={0} role="region" aria-label="Tabela (desliza para ver tudo)">
        <table className="hg">
          <thead><tr><th style={{ textAlign: "left", paddingLeft: 10 }}>Dia</th><th>Treino</th><th>Sono</th><th>Calorias</th><th>Gastos</th>{hasLang && <th>Idiomas</th>}</tr></thead>
          <tbody>
            {Array.from({ length: n }, (_, i) => i + 1).map(day => {
              const dt = dateOf(month, day), wd = dt.getDay();
              const future = day > lastAny, past = day <= lastFull, isToday = month === curKey && day === tday;
              const gymDay = gd.includes(wd);
              const g = gym[day] ? <span className="acell ok" title={gym[day]}>{String(gym[day]).slice(0, 14)}</span>
                : future || !gymDay ? <span className="acell none" /> : <span className={"acell " + (past ? "miss" : "neutral")}>{past ? "–" : "hoje"}</span>;
              const sv = sleep[day];
              const k = kcal[day];
              return (
                <tr key={day} className={(isToday ? "is-today " : "") + (wd === 0 || wd === 6 ? "weekend" : "")}>
                  <td className="d"><span className="num">{pad(day)}</span> {WEEKDAYS_SHORT[wd]}</td>
                  <td>{g}</td>
                  <td>{sv != null ? <span className={"acell " + (sv >= 7 ? "ok" : "low")}>{num1(sv)} h</span> : <span className="acell none" />}</td>
                  <td>{k ? <span className={"acell " + (!target ? "neutral" : k <= target * 1.05 ? "ok" : "low")}>{num0(k)}</span> : <span className="acell none" />}</td>
                  <td>{spend[day] ? <span className="acell neutral">{money(spend[day])}</span> : past ? <span className="acell ok">0 €</span> : <span className="acell none" />}</td>
                  {hasLang && <td>{langMin[day] ? <span className={"acell " + (!langGoal || langMin[day] >= langGoal ? "ok" : "neutral")}>{langMin[day]} min</span> : past ? <span className="acell miss">–</span> : <span className="acell none" />}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="muted small">Nada aqui se marca à mão: tudo vem dos seus registros de treino, sono, alimentação, gastos e idiomas.</p>
    </>
  );
}

const toneOf = (a, b) => { const p = pct(a, b); return !b ? "" : p >= 80 ? "" : p >= 50 ? "warn" : "bad" };
