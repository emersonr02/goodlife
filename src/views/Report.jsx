import { useMemo, useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useToast } from "../ui/Toast.jsx";
import { Bar, Card, Empty, PageHead, Tile } from "../ui/kit.jsx";
import { Ico } from "../ui/icons.jsx";
import { monthlyReport, reportText } from "../lib/report.js";
import { fmtShort, todayKey } from "../lib/dates.js";
import { money, num1 } from "../lib/format.js";
import { saveTextFile } from "../native/files.js";

const delta = (a, b, unit = "", dec = 0) => {
  if (a == null || b == null) return null;
  const d = a - b;
  if (Math.abs(d) < (dec ? 0.05 : 0.5)) return "igual ao mês anterior";
  const v = dec ? num1(Math.abs(d)) : Math.round(Math.abs(d)).toLocaleString("pt-PT");
  return (d > 0 ? "mais " : "menos ") + v + unit + " que antes";
};

export function Report() {
  const d = useData();
  const toast = useToast();
  const tk = todayKey();
  const [back, setBack] = useState(1);
  const r = useMemo(() => monthlyReport(d, tk, back), [d.config, d.tx, d.workouts, d.sleep, d.weights, d.steps, d.foodLog, d.media, d.tasks, d.studyItems, d.langSessions, d.cards, tk, back]);
  const n = r.now, p = r.before;
  const budget = n.budget.filter(b => b.spent > 0).length ? [...n.budget].sort((a, b) => b.spent - a.spent).slice(0, 8) : [];

  async function share() {
    const text = reportText(r);
    try {
      if (navigator.share) { await navigator.share({ title: "Relatório de " + r.name, text }); return }
      await navigator.clipboard.writeText(text); toast("Relatório copiado.");
    } catch { const res = await saveTextFile("goodlife-" + r.cycle.start.slice(0, 7) + ".txt", text); if (res) toast("Relatório salvo.") }
  }

  return (
    <>
      <PageHead title={"Relatório de " + r.name} kicker={fmtShort(r.cycle.start) + " a " + fmtShort(r.cycle.end)}>
        <div className="monthnav">
          <button className="btn icon" onClick={() => setBack(back + 1)} aria-label="Mês anterior"><Ico name="back" /></button>
          <button className="btn icon" disabled={back <= 0} onClick={() => setBack(back - 1)} aria-label="Mês seguinte"><Ico name="next" /></button>
        </div>
      </PageHead>
      {back === 0 && <p className="muted small">Este mês ainda está decorrendo. Os números são até hoje.</p>}

      {r.empty ? <Empty>Sem registros neste período.</Empty> : (
        <>
          <div className="report-notes">
            <Card title="Correu bem" className="report-good">
              {r.highlights.length ? <ul>{r.highlights.map((x, i) => <li key={i}>{x}</li>)}</ul> : <p className="muted small">Nada a destacar ainda.</p>}
            </Card>
            <Card title="Para acompanhar no próximo mês" className="report-watch">
              {r.watch.length ? <ul>{r.watch.map((x, i) => <li key={i}>{x}</li>)}</ul> : <p className="muted small">Nada a corrigir. Bom mês.</p>}
            </Card>
          </div>

          {(n.money.in || n.money.out || n.money.invest) ? <Card title="Dinheiro">
            <div className="tiles">
              <Tile label="Entrou" value={money(n.money.in)} sub={delta(n.money.in, p.money.in, " €")} />
              <Tile label="Saiu" value={money(n.money.out)} sub={delta(n.money.out, p.money.out, " €")} />
              <Tile label="Poupado" value={money(n.money.invest)} sub={n.money.in ? Math.round(n.money.invest / n.money.in * 100) + "% do que entrou" : null} />
              <Tile label="Sobra" value={money(n.money.left)} tone={n.money.left < 0 ? "bad" : "good"} />
            </div>
            {budget.length > 0 && <>
              <h3 className="report-sub">Gastos do dia a dia contra o previsto</h3>
              {budget.map(b => <Bar key={b.cat} label={b.cat} right={money(b.spent) + (b.plan ? " de " + money(b.plan) : "")} value={b.spent} max={b.plan || b.spent} tone={b.plan && b.spent > b.plan ? "bad" : b.plan && b.spent > b.plan * 0.8 ? "warn" : ""} />)}
            </>}
          </Card> : <Card title="Dinheiro"><p className="muted small">Sem movimentos registrados neste período.</p></Card>}

          <Card title="Corpo">
            <div className="tiles">
              <Tile label="Treinos" value={n.workouts} sub={delta(n.workouts, p.workouts)} />
              <Tile label="Sono" value={n.sleep != null ? num1(n.sleep) + " h" : "–"} sub={n.sleepNights ? n.sleepNights + (n.sleepNights === 1 ? " noite registrada" : " noites registradas") : null} />
              <Tile label="Peso" value={n.weightLast != null ? num1(n.weightLast) + " kg" : "–"} sub={n.weightChange != null ? (n.weightChange > 0 ? "+" : "") + num1(n.weightChange) + " kg no mês" : null} />
              {n.steps != null && <Tile label="Passos por dia" value={n.steps.toLocaleString("pt-PT")} sub={delta(n.steps, p.steps)} />}
              {n.kcal != null && <Tile label="Calorias por dia" value={n.kcal.toLocaleString("pt-PT")} sub={n.foodDays + (n.foodDays === 1 ? " dia registrado" : " dias registrados")} />}
            </div>
          </Card>

          {(n.tasksDone || n.finished.length || n.delivered || n.missed || n.langMinutes) ? (
            <Card title="Resto da vida">
              <div className="tiles">
                <Tile label="Tarefas feitas" value={n.tasksDone} sub={delta(n.tasksDone, p.tasksDone)} />
                {(n.delivered || n.missed) ? <Tile label="Estudos" value={n.delivered + " feitas"} sub={n.grade != null ? "média " + num1(n.grade) : n.missed ? n.missed + " em falta" : null} /> : null}
                {n.langMinutes ? <Tile label="Idiomas" value={n.langMinutes >= 60 ? Math.floor(n.langMinutes / 60) + " h " + (n.langMinutes % 60) + " min" : n.langMinutes + " min"} sub={n.newWords ? n.newWords + " palavras novas" : n.langDays + " dias"} /> : null}
                <Tile label="Terminados" value={n.finished.length} sub={n.finished.slice(0, 2).join(", ") || null} />
              </div>
            </Card>
          ) : null}

          <button className="btn" onClick={share}><Ico name="upload" /> Compartilhar resumo</button>
        </>
      )}
    </>
  );
}
