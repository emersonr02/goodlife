// Last screens of the setup: what will be saved (with the suggested goals) and the confirmation.
import { useMemo, useState } from "react";
import { Ico } from "../../ui/icons.jsx";
import { dailyTargets } from "../../lib/nutrition.js";
import { bedtimeFor } from "../../lib/body.js";
import { SPLITS } from "../../lib/program.js";
import { fmtDate } from "../../lib/dates.js";
import { money, num0 } from "../../lib/format.js";

function Item({ tone, icon, title, children }) {
  return (
    <div className={"sum-item tone-" + tone}>
      <span className="si-ico"><Ico name={icon} size={20} /></span>
      <div><b>{title}</b><span>{children}</span></div>
    </div>
  );
}

export function SummaryStep({ a, ctx, preview, commit, saving, run }) {
  const d = ctx.d;
  const year = preview && preview.goals[0] ? String(preview.goals[0].year) : String(new Date().getFullYear());
  const fresh = useMemo(() => (preview ? preview.goals.filter(g => !d.goals.some(x => x.kind === g.kind && String(x.year) === String(g.year || year))) : []), [preview, d.goals]);
  const [chosen, setChosen] = useState(() => fresh.map(g => g.title));
  if (!preview) return null;
  const c = preview.config;
  const kg = Number(a.body.weightKg) || ((d.weights.slice().sort((x, y) => y.date.localeCompare(x.date))[0]) || {}).kg;
  const t = c.profile && kg ? dailyTargets(c.profile, kg) : null;
  const plan = c.workoutPlan || [];
  const s = preview.budgetSummary;
  const r = preview.routine;
  return (
    <>
      <div className="sum-list">
        {run.some(x => ["tu", "corpo", "comida"].includes(x)) && t && (
          <Item tone="food" icon="food" title={num0(t.kcal) + " kcal e " + t.protein + " g de proteína por dia"}>
            {c.profile.targetKg && c.profile.goal !== "maintain" && c.profile.goal !== "recomp" ? "Rumo aos " + String(c.profile.targetKg).replace(".", ",") + " kg. " : ""}Água: {String((t.waterMl / 1000).toFixed(1)).replace(".", ",")} L por dia.
          </Item>
        )}
        {run.includes("treino") && (
          <Item tone="train" icon="training" title={(c.gymDays || []).length + " treinos por semana"}>
            {a.training.keepCurrent ? "O teu plano de sempre, agora com trocas e treino em casa." : (SPLITS[c.training && c.training.split] || "Plano") + ": " + plan.map(p => p.name.replace(/ \(.*\)/, "")).join(", ") + "."}
          </Item>
        )}
        {run.includes("dinheiro") && s && (
          <Item tone="money" icon="money" title={money(c.savingsTarget) + " para poupar por mês"}>
            {c.budget.length} categorias no orçamento, {money(s.free)} livres antes da poupança{preview.debts.length ? ", " + preview.debts.length + (preview.debts.length === 1 ? " prestação" : " prestações") : ""}. Fundo de emergência: {money(s.emergencyTarget)}.
          </Item>
        )}
        {run.includes("rotina") && r && (
          <Item tone="sleep" icon="routine" title={"Acordar às " + a.routine.wake + ", deitar às " + bedtimeFor(a.routine.wake, Number(a.routine.sleepHours))}>
            {r.periods.length > 1 ? "Uma rotina até " + fmtDate(r.periods[0].validUntil) + " e outra a partir daí." : "A mesma rotina todas as semanas."} Substitui a rotina atual.
          </Item>
        )}
      </div>
      {fresh.length > 0 && (
        <>
          <h2 style={{ fontSize: 19, marginTop: 6 }}>Metas para {year}</h2>
          <div className="sum-list">
            {fresh.map(g => (
              <label key={g.title} className="goal-pick">
                <input type="checkbox" checked={chosen.includes(g.title)} onChange={e => setChosen(s => (e.target.checked ? [...s, g.title] : s.filter(x => x !== g.title)))} />
                <span>{g.title}</span>
              </label>
            ))}
          </div>
        </>
      )}
      <button type="button" className="btn primary lg block" disabled={saving} onClick={() => commit(fresh.filter(g => chosen.includes(g.title)))}>{saving ? "A guardar…" : "Guardar tudo"}</button>
    </>
  );
}

export function DoneStep({ first, onClose, run }) {
  return (
    <div className="done-hero">
      <span className="ok"><Ico name="check" size={44} stroke={2.6} /></span>
      <h1>Tudo pronto</h1>
      <p className="ink2" style={{ maxWidth: "40ch" }}>{first ? "A app já sabe o que comer, treinar, gastar e quando dormir. O Hoje mostra-te o que fazer a cada momento." : run.length === 1 ? "Atualizado. Tudo o que depende disto já foi recalculado." : "Atualizado. As metas, o plano e a rotina já foram recalculados."}</p>
      <button type="button" className="btn primary lg" onClick={onClose}>Ir para o Hoje</button>
    </div>
  );
}
