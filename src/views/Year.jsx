import { useMemo, useState } from "react";
import { useYearData } from "../data/useYearData.js";
import { yearRetro } from "../lib/retro.js";
import { goalProgress } from "./Goals.jsx";
import { useData } from "../data/DataContext.jsx";
import { Card, PageHead, Tile } from "../ui/kit.jsx";
import { MONTHS, pad } from "../lib/dates.js";
import { money, num0, num1 } from "../lib/format.js";
import { sums } from "../lib/finance.js";
import { totals } from "../lib/nutrition.js";

const TYPE_WORD = { livro: "livros", jogo: "jogos", filme: "filmes", serie: "séries" };
function delta(now, before, unit = "", better = "up") {
  if (now == null || before == null) return null;
  const diff = Math.round((now - before) * 10) / 10;
  if (!diff) return "igual ao ano anterior";
  const good = better === "up" ? diff > 0 : diff < 0;
  return <span className={good ? "good-text" : "bad-text"}>{(diff > 0 ? "+" : "") + (unit === "€" ? money(diff) : num1(diff).replace(/,0$/, "") + unit)} que no ano anterior</span>;
}

/** The year in review, area by area, compared with the year before where it helps. */
function Retro({ year }) {
  const d = useData();
  const now = useYearData(year), prev = useYearData(year - 1);
  const r = useMemo(() => yearRetro(now, year), [now, year]);
  const p = useMemo(() => yearRetro(prev, year - 1), [prev, year]);
  const goals = d.goals.filter(g => Number(g.year) === year);
  const goalsDone = goals.filter(g => { const x = goalProgress(g, d); return x.value >= x.target }).length;
  if (now.loading) return <Card title={"Retrospectiva de " + year}><p className="muted small" style={{ margin: 0 }}>Lendo os registros de {year}…</p></Card>;
  if (r.empty && !goals.length) return <Card title={"Retrospectiva de " + year}><p className="muted small" style={{ margin: 0 }}>Sem registros em {year}.</p></Card>;
  return (
    <>
      <h2 className="retro-h">Retrospectiva de {year}</h2>
      <div className="grid">
        {r.money && (
          <Card title="Dinheiro">
            <div className="tiles">
              <Tile label="Entrou" value={money(r.money.in)} />
              <Tile label="Saiu" value={money(r.money.out)} />
              <Tile label="Poupado" value={money(r.money.saved)} tone="good" sub={delta(r.money.saved, p.money && p.money.saved, "€")} />
            </div>
            {r.money.top.length > 0 && <p className="small" style={{ margin: 0 }}>Onde foi mais: {r.money.top.map(c => c.cat + " (" + money(c.total) + ")").join(", ")}.{r.money.bestMonth ? " Melhor mês: " + r.money.bestMonth.toLowerCase() + "." : ""}</p>}
          </Card>
        )}
        {r.training && (
          <Card title="Treino">
            <div className="tiles">
              <Tile label="Treinos" value={r.training.count} sub={delta(r.training.count, p.training && p.training.count)} />
              {r.training.minutes > 0 && <Tile label="Horas a treinar" value={num0(r.training.minutes / 60)} />}
            </div>
            {r.training.records.length > 0 && <p className="small" style={{ margin: 0 }}>Máximos do ano: {r.training.records.map(x => x.name + " " + num1(x.kg).replace(/,0$/, "") + " kg").join(", ")}.</p>}
            {r.training.favourite && <p className="muted small" style={{ margin: 0 }}>O treino que mais fez: {r.training.favourite}.</p>}
          </Card>
        )}
        {r.body && (
          <Card title="Corpo">
            <div className="tiles">
              <Tile label="Começou" value={num1(r.body.first) + " kg"} />
              <Tile label="Acabou" value={num1(r.body.last) + " kg"} sub={(r.body.change > 0 ? "+" : "") + num1(r.body.change) + " kg no ano"} />
              <Tile label="Mínimo" value={num1(r.body.min) + " kg"} />
            </div>
          </Card>
        )}
        {r.sleep && (
          <Card title="Sono">
            <div className="tiles">
              <Tile label="Média" value={num1(r.sleep.avg) + " h"} sub={delta(r.sleep.avg, p.sleep && p.sleep.avg, " h")} />
              <Tile label="Noites com 7 h ou mais" value={Math.round((r.sleep.seven / r.sleep.nights) * 100) + "%"} sub={r.sleep.nights + " noites registradas"} />
            </div>
            {r.sleep.bestMonth && <p className="muted small" style={{ margin: 0 }}>Mês em que dormiu melhor: {r.sleep.bestMonth.toLowerCase()}.</p>}
          </Card>
        )}
        {r.food && (
          <Card title="Comida">
            <div className="tiles">
              <Tile label="Dias registrados" value={r.food.days} />
              <Tile label="Média por dia" value={num0(r.food.kcal) + " kcal"} sub={num0(r.food.protein) + " g de proteína"} />
            </div>
          </Card>
        )}
        {(goals.length > 0 || r.deadlines) && (
          <Card title="Metas e prazos">
            {goals.length > 0 && <p style={{ margin: 0 }}><b>{goalsDone} de {goals.length}</b> metas cumpridas.</p>}
            {r.deadlines && <p className="small" style={{ margin: 0 }}>Prazos tratados: {r.deadlines.items.join(", ")}.</p>}
          </Card>
        )}
        {r.habits && (
          <Card title="Hábitos">
            <p style={{ margin: 0 }}><b>{r.habits.ticks}</b> vezes riscados.</p>
            {r.habits.per.length > 0 && <p className="small" style={{ margin: 0 }}>{r.habits.per.slice(0, 5).map(h => h.name + ": " + h.count).join(", ")}.</p>}
          </Card>
        )}
        {r.projects && (
          <Card title="Projetos">
            <p style={{ margin: 0 }}><b>{num1(r.projects.hours).replace(/,0$/, "")} h</b> dadas aos seus projetos.</p>
            <p className="small" style={{ margin: 0 }}>{r.projects.per.map(x => x.name + " " + num1(x.hours).replace(/,0$/, "") + " h" + (x.done ? " (acabado)" : "")).join(", ")}.</p>
          </Card>
        )}
        {r.library && (
          <Card title="Biblioteca">
            <p style={{ margin: 0 }}><b>{r.library.count}</b> terminados: {Object.entries(r.library.items.reduce((a, m) => ({ ...a, [m.type]: (a[m.type] || 0) + 1 }), {})).map(([t, n]) => n + " " + (n === 1 ? t : TYPE_WORD[t] || t)).join(", ")}.</p>
            <p className="small" style={{ margin: 0 }}>{r.library.items.map(m => m.title + (m.rating ? " (" + m.rating + "★)" : "")).join(", ")}.</p>
          </Card>
        )}
        {r.learning && (
          <Card title="Idiomas e estudos">
            {r.learning.langMinutes > 0 && <p style={{ margin: 0 }}><b>{num0(r.learning.langMinutes / 60)} h</b> de idiomas em {r.learning.langDays} dias.</p>}
            {r.learning.delivered > 0 && <p className="small" style={{ margin: 0 }}>{r.learning.delivered} trabalhos e provas feitos{r.learning.grade ? ", média " + num1(r.learning.grade) : ""}.</p>}
          </Card>
        )}
        {r.journal && (
          <Card title="Diário">
            <p style={{ margin: 0 }}><b>{r.journal.days}</b> dias escritos{r.journal.energy ? ", energia média " + num1(r.journal.energy) + " em 5" : ""}.</p>
            {r.journal.best > 0 && <p className="muted small" style={{ margin: 0 }}>{r.journal.best} dias com energia no máximo.</p>}
          </Card>
        )}
        {r.screen && (
          <Card title="Tempo de tela">
            <div className="tiles">
              <Tile label="Média por dia" value={Math.floor(r.screen.avg / 60) + " h " + String(r.screen.avg % 60).padStart(2, "0")} sub={delta(r.screen.avg, p.screen && p.screen.avg, " min", "down")} />
              <Tile label="Dias medidos" value={r.screen.days} />
            </div>
            <p className="small" style={{ margin: 0 }}>Onde foi mais: {r.screen.top.map(a => a.label + " " + Math.round(a.minutes / 60) + " h").join(", ")}.</p>
          </Card>
        )}
        {r.games && (
          <Card title="Jogos">
            <p style={{ margin: 0 }}><b>{Math.round(r.games.minutes / 60)} h</b> a jogar{r.games.lol ? ", " + r.games.lol.matches + " partidas de LoL (" + Math.round((r.games.lol.wins / r.games.lol.matches) * 100) + "% vitórias)" : ""}.</p>
            <p className="small" style={{ margin: 0 }}>{r.games.per.map(g => g.name + " " + Math.round(g.minutes / 60) + " h").join(", ")}.</p>
          </Card>
        )}
        {r.people && (
          <Card title="Pessoas">
            <p className="small" style={{ margin: 0 }}>Presentes dados: {r.people.given.map(g => g.gift + " a " + g.person).join(", ")}.</p>
          </Card>
        )}
      </div>
    </>
  );
}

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
        <Tile label="Entradas" value={money(yt.in)} />
        <Tile label="Saídas" value={money(yt.out)} />
        <Tile label="Investido / poupado" value={money(yt.invest)} sub={yt.in ? Math.round((yt.invest / yt.in) * 100) + "% do que entrou" : null} />
        <Tile label="Treinos" value={wy} />
        <Tile label="Terminados (livros, jogos…)" value={done} />
      </div>
      <Retro year={year} />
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
