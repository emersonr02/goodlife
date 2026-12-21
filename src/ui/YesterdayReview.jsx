// Review of yesterday on Hoje: only what looks missing or wrong, answered in one tap. The answers
// make the day complete (or leave it out of the averages), so the numbers stay trustworthy.
import { useData } from "../data/DataContext.jsx";
import { useToast } from "./Toast.jsx";
import { Card } from "./kit.jsx";
import { foodStatus } from "../lib/dayComplete.js";
import { dailyTargets, mealLabel, totals } from "../lib/nutrition.js";
import { shiftDay, todayKey } from "../lib/dates.js";
import { num0 } from "../lib/format.js";

export function reviewQuestions(d, day) {
  const c = (d.closures || []).find(x => x.date === day) || {};
  if (c.reviewed || c.foodComplete != null) return [];
  const out = [];
  const st = foodStatus(d, day);
  const food = (d.foodLog || []).filter(e => e.date === day);
  if (st.why === "empty") out.push({ id: "empty", text: "Nada de comida registrado ontem.", yes: "Não registrei", yesComplete: false, fix: "Registrar agora" });
  else if (!st.complete && st.missing) out.push({ id: "missing", text: "Ontem não há " + st.missing.map(m => mealLabel(m).toLowerCase()).join(" nem ") + " registrado.", yes: "Não comi", yesComplete: true, fix: "Esqueci, registrar" });
  const profile = d.config && d.config.profile;
  const w = (d.weights || []).slice().sort((a, b) => b.date.localeCompare(a.date))[0];
  const t = profile && w ? dailyTargets(profile, w.kg) : null;
  const kcal = totals(food).kcal;
  if (t && st.complete && kcal > t.kcal * 1.7) out.push({ id: "high", text: "Ontem somou " + num0(kcal) + " kcal, bem acima do seu normal (meta " + num0(t.kcal) + ").", yes: "Está certo", yesComplete: true, fix: "Corrigir" });
  return out;
}

export function YesterdayReview() {
  const d = useData();
  const toast = useToast();
  const day = shiftDay(todayKey(), -1);
  const qs = reviewQuestions(d, day);
  if (!qs.length) return null;
  async function answer(q, complete) {
    const c = (d.closures || []).find(x => x.date === day) || { date: day };
    if (await d.save("closures/" + day, { ...c, reviewed: true, ...(complete != null ? { foodComplete: complete } : {}) }, { quiet: true })) toast(complete === false ? "Ontem fica fora das médias." : "Ontem marcado como completo.");
  }
  return (
    <Card title="Revisão de ontem">
      {qs.map(q => (
        <div key={q.id} className="review-q">
          <p>{q.text}</p>
          <div className="btn-row">
            <button type="button" className="btn small" onClick={() => answer(q, q.yesComplete)}>{q.yes}</button>
            <a className="btn small soft" href={"#nutricao/" + day}>{q.fix}</a>
            {q.id === "missing" && <button type="button" className="linklike small" onClick={() => answer(q, false)}>Deixar fora das médias</button>}
          </div>
        </div>
      ))}
    </Card>
  );
}
