import { useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useToast } from "../ui/Toast.jsx";
import { Bar, Card, DeleteButton, Empty, Field, NumInput, PageHead } from "../ui/kit.jsx";
import { Ico } from "../ui/icons.jsx";
import { dueContacts, energyBySleep, habitLogId, habitOn, habitRate, habitStreak, nextBirthday, projectHoursWeek, upcomingBirthdays } from "../lib/life.js";
import { WEEKDAYS_SHORT, parseDay, todayKey } from "../lib/dates.js";
import { num1, toNum } from "../lib/format.js";

const TABS = [["habitos", "Hábitos"], ["pessoas", "Pessoas"], ["projetos", "Projetos"], ["diario", "Diário"]];
const fmt = day => parseDay(day).toLocaleDateString("pt-PT", { day: "numeric", month: "short" });

/* ---------- habits ---------- */
export function useHabitToggle() {
  const d = useData();
  return async (h, day = todayKey()) => {
    const id = habitLogId(day, h.id);
    if (d.habitLogs.some(l => l.id === id)) await d.remove("habitLogs/" + id);
    else await d.save("habitLogs/" + id, { date: day, habitId: h.id });
  };
}

function Habits() {
  const d = useData();
  const toast = useToast();
  const toggle = useHabitToggle();
  const tk = todayKey();
  const [name, setName] = useState("");
  const [days, setDays] = useState([]);
  const flip = i => setDays(s => (s.includes(i) ? s.filter(x => x !== i) : [...s, i]));
  return (
    <>
      <Card title="Hábitos">
        {!d.habits.length && <Empty>Os teus hábitos, para além do treino e do sono: ler, esticar, meditar, sem ecrãs à noite. Aparecem no Hoje para riscar.</Empty>}
        <ul className="hb-list">
          {d.habits.map(h => {
            const on = habitOn(h, tk), done = d.habitLogs.some(l => l.id === habitLogId(tk, h.id));
            return (
              <li key={h.id}>
                <button type="button" className={"hb-tick" + (done ? " on" : "")} aria-pressed={done} disabled={!on} onClick={() => toggle(h)} aria-label={(done ? "Desmarcar " : "Marcar ") + h.name}><Ico name="check" size={18} /></button>
                <span className="main"><b>{h.name}</b><span className="muted small">{habitStreak(h, d.habitLogs, tk)} seguidos, {Math.round(habitRate(h, d.habitLogs, tk) * 100)}% nas últimas 4 semanas{h.days && h.days.length ? ", " + h.days.slice().sort().map(i => WEEKDAYS_SHORT[i]).join(" ") : ""}</span></span>
                <DeleteButton label={"Apagar " + h.name} onConfirm={() => d.remove("habits/" + h.id)} />
              </li>
            );
          })}
        </ul>
      </Card>
      <Card title="Novo hábito">
        <form className="f" onSubmit={async e => { e.preventDefault(); if (!name.trim()) return; await d.add("habits", { name: name.trim(), days }); setName(""); setDays([]); toast("Hábito criado.") }}>
          <Field label="Nome" wide><input type="text" maxLength={50} value={name} onChange={e => setName(e.target.value)} placeholder="ex.: Ler 20 minutos" /></Field>
          <div className="wd" role="group" aria-label="Dias (nenhum = todos)">{[1, 2, 3, 4, 5, 6, 0].map(i => <button key={i} type="button" aria-pressed={days.includes(i)} onClick={() => flip(i)}>{WEEKDAYS_SHORT[i]}</button>)}</div>
          <p className="muted small" style={{ margin: 0 }}>Sem dias marcados, conta todos os dias.</p>
          <div><button className="btn primary" type="submit">Criar</button></div>
        </form>
      </Card>
    </>
  );
}

/* ---------- people ---------- */
function People() {
  const d = useData();
  const toast = useToast();
  const tk = todayKey();
  const [f, setF] = useState({ name: "", relation: "", birthday: "", everyDays: "", gifts: "" });
  const set = (k, v) => setF(s => ({ ...s, [k]: v }));
  const soon = upcomingBirthdays(d.people, tk, 30);
  const due = dueContacts(d.people, tk);
  const list = d.people.slice().sort((a, b) => a.name.localeCompare(b.name));
  return (
    <>
      {(soon.length > 0 || due.length > 0) && (
        <Card title="Agora">
          <ul className="hb-list">
            {soon.map(p => <li key={"b" + p.id}><span className="dl-ico" aria-hidden="true"><Ico name="cake" size={20} /></span><span className="main"><b>Aniversário de {p.name}</b><span className="muted small">{p.bd.days === 0 ? "hoje" : p.bd.days === 1 ? "amanhã" : "daqui a " + p.bd.days + " dias"}{p.gifts ? ". Ideias: " + p.gifts : ""}</span></span></li>)}
            {due.map(p => <li key={"c" + p.id}><span className="dl-ico" aria-hidden="true"><Ico name="people" size={20} /></span><span className="main"><b>Falar com {p.name}</b><span className="muted small">{p.since === Infinity ? "ainda sem registo" : "há " + p.since + " dias"}</span></span><button type="button" className="btn small" onClick={() => d.patch("people/" + p.id, { lastContact: tk })}>Falei hoje</button></li>)}
          </ul>
        </Card>
      )}
      <Card title="Pessoas">
        {!list.length && <Empty>Família e amigos: aniversários, ideias de presentes e de quanto em quanto tempo queres falar com cada um, sobretudo com quem está longe.</Empty>}
        <ul className="hb-list">
          {list.map(p => {
            const bd = nextBirthday(p.birthday, tk);
            return (
              <li key={p.id}>
                <span className="main"><b>{p.name}</b><span className="muted small">{[p.relation, bd ? "faz anos a " + fmt(bd.day) : "", Number(p.everyDays) ? "falar a cada " + p.everyDays + " dias" : "", p.lastContact ? "última vez a " + fmt(p.lastContact) : "", p.gifts ? "presentes: " + p.gifts : ""].filter(Boolean).join(", ")}</span></span>
                <button type="button" className="btn small ghost" onClick={async () => { await d.patch("people/" + p.id, { lastContact: tk }); toast("Registado.") }}>Falei hoje</button>
                <DeleteButton label={"Apagar " + p.name} onConfirm={() => d.remove("people/" + p.id)} />
              </li>
            );
          })}
        </ul>
      </Card>
      <Card title="Juntar pessoa">
        <form className="f" onSubmit={async e => { e.preventDefault(); if (!f.name.trim()) return; await d.add("people", { name: f.name.trim(), relation: f.relation.trim(), birthday: f.birthday ? f.birthday.slice(5) : "", everyDays: Number(f.everyDays) || 0, gifts: f.gifts.trim(), lastContact: "" }); setF({ name: "", relation: "", birthday: "", everyDays: "", gifts: "" }); toast("Pessoa juntada.") }}>
          <div className="row">
            <Field label="Nome"><input type="text" maxLength={50} value={f.name} onChange={e => set("name", e.target.value)} /></Field>
            <Field label="Quem é"><input type="text" maxLength={40} value={f.relation} onChange={e => set("relation", e.target.value)} placeholder="mãe, amigo…" /></Field>
          </div>
          <div className="row">
            <Field label="Aniversário"><input type="date" value={f.birthday} onChange={e => set("birthday", e.target.value)} /></Field>
            <Field label="Falar a cada (dias)"><NumInput min="0" step="1" value={f.everyDays} onChange={v => set("everyDays", v)} /></Field>
          </div>
          <Field label="Ideias de presentes" wide><input type="text" maxLength={140} value={f.gifts} onChange={e => set("gifts", e.target.value)} /></Field>
          <div><button className="btn primary" type="submit">Juntar</button></div>
        </form>
      </Card>
    </>
  );
}

/* ---------- projects ---------- */
function Projects() {
  const d = useData();
  const toast = useToast();
  const tk = todayKey();
  const [f, setF] = useState({ name: "", goal: "", nextStep: "", hoursWeek: "" });
  const set = (k, v) => setF(s => ({ ...s, [k]: v }));
  const order = { active: 0, paused: 1, done: 2 };
  const list = d.projects.slice().sort((a, b) => (order[a.status] ?? 0) - (order[b.status] ?? 0) || a.name.localeCompare(b.name));
  return (
    <>
      {!list.length && <Empty>Projetos paralelos ao trabalho, com o objetivo, o próximo passo e as horas que lhes dás por semana.</Empty>}
      {list.map(p => {
        const h = projectHoursWeek(p, tk), target = Number(p.hoursWeek) || 0;
        return (
          <Card key={p.id} title={p.name} aside={<DeleteButton label={"Apagar " + p.name} onConfirm={() => d.remove("projects/" + p.id)} />} className={p.status === "done" ? "muted-card" : ""}>
            {p.goal && <p className="small" style={{ margin: 0 }}>{p.goal}</p>}
            <Field label="Próximo passo" wide><input type="text" maxLength={140} defaultValue={p.nextStep || ""} onBlur={e => e.target.value !== (p.nextStep || "") && d.patch("projects/" + p.id, { nextStep: e.target.value })} /></Field>
            {target > 0 && <Bar label="Esta semana" right={num1(h) + " de " + target + " h"} value={h} max={target} tone={h >= target ? "good" : "accent"} />}
            <div className="btn-row">
              {[0.5, 1, 2].map(x => <button key={x} type="button" className="btn small" onClick={async () => { await d.patch("projects/" + p.id, { log: [...(p.log || []), { date: tk, hours: x }].slice(-200) }); toast("+" + num1(x) + " h em " + p.name + ".") }}>+{num1(x)} h</button>)}
              <select value={p.status || "active"} onChange={e => d.patch("projects/" + p.id, { status: e.target.value })} aria-label="Estado"><option value="active">Ativo</option><option value="paused">Em pausa</option><option value="done">Acabado</option></select>
            </div>
          </Card>
        );
      })}
      <Card title="Novo projeto">
        <form className="f" onSubmit={async e => { e.preventDefault(); if (!f.name.trim()) return; await d.add("projects", { name: f.name.trim(), goal: f.goal.trim(), nextStep: f.nextStep.trim(), hoursWeek: toNum(f.hoursWeek) || 0, status: "active", log: [] }); setF({ name: "", goal: "", nextStep: "", hoursWeek: "" }); toast("Projeto criado.") }}>
          <div className="row">
            <Field label="Nome"><input type="text" maxLength={60} value={f.name} onChange={e => set("name", e.target.value)} /></Field>
            <Field label="Horas por semana"><NumInput min="0" step="0.5" value={f.hoursWeek} onChange={v => set("hoursWeek", v)} /></Field>
          </div>
          <Field label="Objetivo" wide><input type="text" maxLength={140} value={f.goal} onChange={e => set("goal", e.target.value)} /></Field>
          <Field label="Próximo passo" wide><input type="text" maxLength={140} value={f.nextStep} onChange={e => set("nextStep", e.target.value)} /></Field>
          <div><button className="btn primary" type="submit">Criar</button></div>
        </form>
      </Card>
    </>
  );
}

/* ---------- journal ---------- */
export function JournalLine({ day = todayKey(), compact = false }) {
  const d = useData();
  const toast = useToast();
  const cur = d.journal.find(j => j.date === day);
  const [text, setText] = useState((cur && cur.text) || "");
  const [energy, setEnergy] = useState((cur && cur.energy) || 0);
  async function save(en = energy, tx = text) {
    if (!tx.trim() && !en) return;
    await d.save("journal/" + day, { date: day, text: tx.trim(), energy: en || null });
    toast("Guardado no diário.");
  }
  return (
    <div className={"jr" + (compact ? " compact" : "")}>
      <div className="jr-energy" role="group" aria-label="Energia de 1 a 5">
        <span className="muted small">Energia</span>
        {[1, 2, 3, 4, 5].map(n => <button key={n} type="button" aria-pressed={energy === n} onClick={() => { setEnergy(n); save(n) }}>{n}</button>)}
      </div>
      <form className="inline-form" onSubmit={e => { e.preventDefault(); save() }}>
        <input type="text" className="input" maxLength={280} value={text} onChange={e => setText(e.target.value)} placeholder="Como correu o dia, numa linha" aria-label="Diário" />
        <button className="btn small" type="submit">Guardar</button>
      </form>
    </div>
  );
}

function Journal() {
  const d = useData();
  const list = d.journal.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 60);
  const pat = energyBySleep(d.journal, d.sleep);
  return (
    <>
      <Card title="Hoje"><JournalLine /></Card>
      {pat && <Card title="O que se nota"><p style={{ margin: 0 }}>Depois de dormir 7 horas ou mais, a tua energia anda em <b>{num1(pat.rested)}</b>; com menos, em <b>{num1(pat.short)}</b> (de 1 a 5, em {pat.n} dias).</p></Card>}
      <Card title="Dias anteriores">
        {!list.length ? <Empty>Uma linha por dia e a energia de 1 a 5. Com o tempo, a app mostra como o sono e o treino mexem com ela.</Empty> : (
          <ul className="hb-list">
            {list.map(j => <li key={j.id}><span className="jr-dot" data-e={j.energy || 0}>{j.energy || "–"}</span><span className="main"><b>{fmt(j.date)}</b><span className="small">{j.text}</span></span></li>)}
          </ul>
        )}
      </Card>
    </>
  );
}

export function Life() {
  const [tab, setTab] = useState(() => { try { return localStorage.getItem("goodlife-life-tab") || "habitos" } catch { return "habitos" } });
  const pick = k => { setTab(k); try { localStorage.setItem("goodlife-life-tab", k) } catch {} };
  return (
    <>
      <PageHead title="Vida" />
      <div className="tabs-bar four" role="tablist" aria-label="Vida">
        {TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => pick(k)}>{l}</button>)}
      </div>
      {tab === "habitos" && <Habits />}
      {tab === "pessoas" && <People />}
      {tab === "projetos" && <Projects />}
      {tab === "diario" && <Journal />}
    </>
  );
}

/** On Hoje: today's habits to tick, and birthdays in the next 3 days. */
export function LifeMini() {
  const d = useData();
  const toggle = useHabitToggle();
  const tk = todayKey();
  const hs = d.habits.filter(h => habitOn(h, tk));
  const bds = upcomingBirthdays(d.people, tk, 3);
  if (!hs.length && !bds.length) return null;
  return (
    <section className="card">
      <div className="card-head"><h2>Hábitos de hoje</h2><a className="linklike small" href="#vida">Vida</a></div>
      {hs.length > 0 && <div className="hb-chips">{hs.map(h => { const done = d.habitLogs.some(l => l.id === habitLogId(tk, h.id)); return <button key={h.id} type="button" className={done ? "on" : ""} aria-pressed={done} onClick={() => toggle(h)}>{done && <Ico name="check" size={16} />}{h.name}</button> })}</div>}
      {bds.map(p => <p key={p.id} className="small" style={{ margin: 0 }}><Ico name="cake" size={16} /> Aniversário de <b>{p.name}</b> {p.bd.days === 0 ? "hoje" : p.bd.days === 1 ? "amanhã" : "daqui a " + p.bd.days + " dias"}.</p>)}
    </section>
  );
}
