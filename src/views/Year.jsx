import { useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { Card, PageHead, Tile } from "../ui/kit.jsx";
import { MONTHS, pad } from "../lib/dates.js";
import { money, num0, num1 } from "../lib/format.js";
import { sums } from "../lib/finance.js";
import { totals } from "../lib/nutrition.js";

export function Year() {
  const d = useData();
  const [year, setYear] = useState(new Date().getFullYear());
  const y = String(year);
  const rows = MONTHS.map((name, i) => {
    const m = y + "-" + pad(i + 1);
    const s = sums(d.tx.filter(t => t.month === m));
    const wos = d.workouts.filter(w => w.month === m).length;
    const sl = d.sleep.filter(x => x.month === m);
    const w = d.weights.filter(x => x.date.slice(0, 7) === m).sort((a, b) => b.date.localeCompare(a.date))[0];
    const food = d.foodLog.filter(e => e.date.slice(0, 7) === m);
    const fDays = new Set(food.map(e => e.date)).size;
    const books = d.media.filter(x => x.status === "done" && String(x.finishedAt || "").slice(0, 7) === m).length;
    return { m, name, s, wos, sleep: sl.length ? sl.reduce((a, b) => a + b.hours, 0) / sl.length : null, kg: w ? w.kg : null, kcal: fDays ? totals(food).kcal / fDays : null, books };
  });
  const yt = sums(d.tx.filter(t => t.date.slice(0, 4) === y));
  const wy = d.workouts.filter(w => w.date.slice(0, 4) === y).length;
  const done = d.media.filter(x => x.status === "done" && String(x.finishedAt || "").slice(0, 4) === y).length;
  const has = r => r.s.in || r.s.out || r.wos || r.sleep || r.kg || r.kcal || r.books;
  return (
    <>
      <PageHead title={"Ano " + year}>
        <div className="monthnav"><button className="btn icon" onClick={() => setYear(year - 1)} aria-label="Ano anterior">‹</button><button className="btn icon" onClick={() => setYear(year + 1)} aria-label="Ano seguinte">›</button></div>
      </PageHead>
      <div className="tiles">
        <Tile label="Entradas" tone="good" value={money(yt.in)} />
        <Tile label="Saídas" tone="bad" value={money(yt.out)} />
        <Tile label="Investido / poupado" tone="calm" value={money(yt.invest)} sub={yt.in ? Math.round((yt.invest / yt.in) * 100) + "% do que entrou" : null} />
        <Tile label="Treinos" tone="accent" value={wy} />
        <Tile label="Terminados (livros, jogos…)" tone="warn" value={done} />
      </div>
      <Card title="Mês a mês">
        <div className="gridwrap plain" tabIndex={0} role="region" aria-label="Tabela do ano (desliza para ver tudo)">
          <table className="yt">
            <thead><tr><th>Mês</th><th>Entradas</th><th>Saídas</th><th>Investido</th><th>Sobra</th><th>Treinos</th><th>Sono</th><th>Peso</th><th>kcal/dia</th><th>Terminados</th></tr></thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.m} className={has(r) ? "" : "dim"}>
                  <td>{r.name.slice(0, 3)}</td>
                  <td className="num">{r.s.in ? money(r.s.in) : "–"}</td>
                  <td className="num">{r.s.out ? money(r.s.out) : "–"}</td>
                  <td className="num">{r.s.invest ? money(r.s.invest) : "–"}</td>
                  <td className={"num " + (r.s.in - r.s.out - r.s.invest < 0 ? "bad-text" : "")}>{r.s.in ? money(r.s.in - r.s.out - r.s.invest) : "–"}</td>
                  <td className="num">{r.wos || "–"}</td>
                  <td className="num">{r.sleep ? num1(r.sleep) + " h" : "–"}</td>
                  <td className="num">{r.kg ? num1(r.kg) : "–"}</td>
                  <td className="num">{r.kcal ? num0(r.kcal) : "–"}</td>
                  <td className="num">{r.books || "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
