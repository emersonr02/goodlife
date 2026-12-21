// Values that look like a typo, checked before saving: weight far from the last weigh-in, a food
// entry with huge calories, an expense far above what the category usually costs, or the same
// entry twice within a few minutes. Returns a question to confirm, or null.
import { money, num0, num1 } from "./format.js";

const minutesApart = (a, b) => Math.abs(new Date(a).getTime() - new Date(b).getTime()) / 60000;

export function oddValue(col, data, st, now = new Date()) {
  if (!data) return null;
  if (col === "weights" && data.kg) {
    const prev = (st.weights || []).filter(w => w.date < data.date).sort((a, b) => b.date.localeCompare(a.date))[0];
    if (prev) {
      const days = Math.max(1, (new Date(data.date) - new Date(prev.date)) / 864e5);
      const diff = Math.abs(data.kg - prev.kg);
      if (days <= 14 && diff > 1.5 + days * 0.3) return "Peso " + num1(data.kg) + " kg: " + num1(diff) + " kg diferente da última pesagem (" + num1(prev.kg) + " kg). Salvar mesmo assim?";
    }
    if (data.kg < 30 || data.kg > 250) return "Peso " + num1(data.kg) + " kg parece errado. Salvar mesmo assim?";
  }
  if (col === "foodLog") {
    if (Number(data.kcal) > 1500) return data.name + ": " + num0(data.kcal) + " kcal num só registro. Salvar mesmo assim?";
    if (Number(data.grams) > 1500) return data.name + ": " + num0(data.grams) + " g num só registro. Salvar mesmo assim?";
    const twin = (st.foodLog || []).find(e => e.date === data.date && e.meal === data.meal && e.name === data.name && e.createdAt && minutesApart(e.createdAt, now) < 10);
    if (twin) return data.name + " já foi registrado no mesmo horário há poucos minutos. Registrar de novo?";
  }
  if (col === "transactions" && data.type === "out" && Number(data.amount) > 0) {
    const twin = (st.tx || []).find(t => t.type === "out" && Number(t.amount) === Number(data.amount) && t.category === data.category && t.createdAt && minutesApart(t.createdAt, now) < 10);
    if (twin) return money(data.amount) + " em " + data.category + " já foi registrado há poucos minutos. Registrar de novo?";
    const same = (st.tx || []).filter(t => t.type === "out" && t.category === data.category).map(t => Number(t.amount) || 0).filter(Boolean).sort((a, b) => a - b);
    if (same.length >= 5) {
      const median = same[Math.floor(same.length / 2)];
      if (data.amount > Math.max(100, median * 8)) return money(data.amount) + " em " + data.category + " (o normal é cerca de " + money(median) + "). Salvar mesmo assim?";
    }
  }
  return null;
}

/** A set load far above what you lift in that exercise (3x the best set, or above 1.4x the estimated max). */
export function oddLoad(kg, bestKg, max) {
  const v = Number(kg) || 0;
  if (!v) return null;
  if ((bestKg && v > bestKg * 3) || (max && v > max * 1.4)) return num1(v) + " kg está muito acima do que você costuma levantar neste exercício" + (bestKg ? " (" + num1(bestKg) + " kg)" : "") + ". Está certo?";
  return null;
}
