// What a button on a notification does. Returns the message to show, or null.
import { billsOf, billTx } from "../lib/bills.js";
import { billAtRate } from "../lib/fx.js";
import { parseCommand, describe } from "../lib/nlp.js";
import { completion } from "../lib/tasks.js";
import { todayKey } from "../lib/dates.js";
import { money, num1, round2, toNum } from "../lib/format.js";

export async function handleNotificationAction(d, { actionId, input, extra }) {
  const tk = todayKey();
  if (actionId === "paid") {
    const b = billsOf(d.config, d.tx, d.debts, tk).find(x => x.cat === extra.bill);
    if (!b) return "Não encontrei a conta " + (extra.bill || "") + ".";
    if (b.state === "paid") return b.cat + " já estava paga.";
    const { bill, note } = await billAtRate(b, tk);
    return (await d.add("transactions", billTx(bill, tk, note))) ? b.cat + ": " + money(bill.amount) + " pago." : null;
  }
  if (actionId === "nospend") {
    const cur = (d.closures || []).find(c => c.date === tk) || { date: tk };
    return (await d.save("closures/" + tk, { ...cur, date: tk, noSpend: true, closedAt: cur.closedAt || new Date().toISOString() })) ? "Anotado: hoje sem gastos." : null;
  }
  if (actionId === "spend") {
    const text = String(input || "").trim();
    if (!text) return null;
    const r = describe(parseCommand(/gast|paguei|comprei/i.test(text) ? text : "gastei " + text), d);
    if (!r || r.kind !== "expense" || !(r.amount > 0) || !r.category) { location.hash = "financas"; return "Não percebi \"" + text + "\". Regista em Finanças." }
    const data = { type: "out", date: r.date, month: r.date.slice(0, 7), category: r.category, amount: round2(r.amount), note: r.note || "" };
    const debt = (d.debts || []).find(x => !x.closed && x.category === r.category);
    if (debt) data.debtId = debt.id;
    return (await d.add("transactions", data)) ? money(data.amount) + " em " + r.category + " guardado." : null;
  }
  if (actionId === "weigh") {
    const kg = toNum(input);
    if (!(kg > 25 && kg < 400)) { location.hash = "saude"; return "Peso não percebido. Regista em Saúde." }
    return (await d.save("weights/" + tk, { date: tk, kg: round2(kg) })) ? "Peso guardado: " + num1(kg) + " kg." : null;
  }
  if (actionId === "taskdone") {
    const t = (d.tasks || []).find(x => x.id === extra.task);
    if (!t || t.done) return null;
    return (await d.patch("tasks/" + t.id, completion(t, tk))) ? "Tarefa feita: " + t.title + "." : null;
  }
  if (extra && extra.hash) location.hash = extra.hash;
  return null;
}
