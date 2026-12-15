import { EditSheet } from "../ui/RecordEditor.jsx";
import { useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useToast } from "../ui/Toast.jsx";
import { Bar, Card, DeleteBlock, DeleteButton, Empty, Field, NumInput, PageHead, Sheet } from "../ui/kit.jsx";
import { Ico } from "../ui/icons.jsx";
import { energyBySleep, habitLogId, habitOn, habitRate, habitStreak, nextBirthday, projectHoursWeek, upcomingBirthdays } from "../lib/life.js";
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
  const [edit, setEdit] = useState(null);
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
                <button type="button" className="main linkrow" onClick={() => setEdit(h)}><b>{h.name}</b><span className="muted small">{habitStreak(h, d.habitLogs, tk)} seguidos, {Math.round(habitRate(h, d.habitLogs, tk) * 100)}% nas últimas 4 semanas{h.days && h.days.length ? ", " + h.days.slice().sort().map(i => WEEKDAYS_SHORT[i]).join(" ") : ""}</span></button>
                <span className="edit-chev"><Ico name="next" size={18} /></span>
              </li>
            );
          })}
        </ul>
      </Card>
      <EditSheet item={edit} title="Editar hábito" onClose={() => setEdit(null)} path={h => "habits/" + h.id} deleteText="Apagar hábito" fields={[
        { k: "name", label: "Nome", required: true },
        { k: "days", label: "Dias", type: "days", hint: "Sem dias marcados, conta todos os dias." }
      ]} />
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
const GIFT_STATUS = [["idea", "Ideia"], ["bought", "Comprado"], ["given", "Dado"]];
/** Gifts were a line of text before; now a list. */
export const giftsOf = p => (Array.isArray(p.gifts) ? p.gifts : p.gifts ? [{ id: "g0", name: String(p.gifts), status: "idea", occasion: "" }] : []);
const ageOn = (birthday, day) => /^\d{4}-/.test(birthday || "") ? Number(day.slice(0, 4)) - Number(birthday.slice(0, 4)) : null;

function PersonSheet({ person, onDone }) {
  const d = useData();
  const toast = useToast();
  const [f, setF] = useState(() => ({ name: "", relation: "", birthday: "", notes: "", ...(person || {}), gifts: person ? giftsOf(person) : [] }));
  const [g, setG] = useState({ name: "", occasion: "" });
  const set = (k, v) => setF(s => ({ ...s, [k]: v }));
  const setGift = (id, k, v) => setF(s => ({ ...s, gifts: s.gifts.map(x => (x.id === id ? { ...x, [k]: v } : x)) }));
  const addGift = () => { if (!g.name.trim()) return; setF(s => ({ ...s, gifts: [...s.gifts, { id: Date.now().toString(36), name: g.name.trim(), occasion: g.occasion.trim(), status: "idea" }] })); setG({ name: "", occasion: "" }) };
  async function save() {
    if (!f.name.trim()) return toast("Escreve o nome.");
    const { id, bd, since, everyDays, lastContact, ...rest } = f;
    const doc = { ...rest, name: f.name.trim(), relation: (f.relation || "").trim(), notes: (f.notes || "").trim() };
    if (person && person.id) await d.save("people/" + person.id, doc);
    else await d.add("people", doc);
    toast("Guardado.");
    onDone();
  }
  return (
    <div className="sheet-body">
      <div className="row">
        <Field label="Nome"><input type="text" maxLength={50} value={f.name} onChange={e => set("name", e.target.value)} /></Field>
        <Field label="Quem é"><input type="text" maxLength={40} value={f.relation} onChange={e => set("relation", e.target.value)} placeholder="mãe, amigo, colega…" /></Field>
      </div>
      <Field label="Data de nascimento" hint="Se não souberes o ano, põe um qualquer: só o dia e o mês contam para o aniversário."><input type="date" value={/^\d{4}-/.test(f.birthday || "") ? f.birthday : f.birthday ? "2000-" + f.birthday : ""} onChange={e => set("birthday", e.target.value)} /></Field>
      <Field label="Sobre a pessoa" wide><textarea rows={4} maxLength={2000} value={f.notes} onChange={e => set("notes", e.target.value)} placeholder="Do que gosta, o que está a viver, coisas a lembrar…" /></Field>
      <p className="food-sec">Presentes</p>
      {f.gifts.length > 0 && (
        <ul className="hb-list">
          {f.gifts.map(x => (
            <li key={x.id} className="gift-row">
              <span className="main"><input type="text" className="input" maxLength={80} value={x.name} onChange={e => setGift(x.id, "name", e.target.value)} aria-label="Presente" /><input type="text" className="input small" maxLength={40} value={x.occasion || ""} onChange={e => setGift(x.id, "occasion", e.target.value)} placeholder="Ocasião (Natal 2026, anos…)" aria-label="Ocasião" /></span>
              <select value={x.status || "idea"} onChange={e => setGift(x.id, "status", e.target.value)} aria-label="Estado">{GIFT_STATUS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
              <DeleteButton label={"Tirar " + x.name} onConfirm={() => setF(s => ({ ...s, gifts: s.gifts.filter(y => y.id !== x.id) }))} />
            </li>
          ))}
        </ul>
      )}
      <div className="inline-form">
        <input type="text" className="input" maxLength={80} value={g.name} onChange={e => setG(s => ({ ...s, name: e.target.value }))} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addGift() } }} placeholder="Ideia de presente" aria-label="Novo presente" />
        <input type="text" className="input" maxLength={40} value={g.occasion} onChange={e => setG(s => ({ ...s, occasion: e.target.value }))} placeholder="Ocasião" aria-label="Ocasião do novo presente" />
        <button type="button" className="btn small" onClick={addGift}>Juntar</button>
      </div>
      <button type="button" className="btn primary lg block" onClick={save}>Guardar</button>
      {person && person.id && <DeleteBlock text="Apagar pessoa" onConfirm={async () => { await d.remove("people/" + person.id); onDone() }} />}
    </div>
  );
}

function People() {
  const d = useData();
  const tk = todayKey();
  const [edit, setEdit] = useState(null);
  const soon = upcomingBirthdays(d.people, tk, 30);
  const list = d.people.slice().sort((a, b) => a.name.localeCompare(b.name));
  return (
    <>
      {soon.length > 0 && (
        <Card title="Aniversários a chegar">
          <ul className="hb-list">
            {soon.map(p => {
              const ideas = giftsOf(p).filter(x => x.status !== "given");
              const age = ageOn(p.birthday, p.bd.day);
              return <li key={"b" + p.id}><span className="dl-ico" aria-hidden="true"><Ico name="cake" size={20} /></span><button type="button" className="main linkrow" onClick={() => setEdit(p)}><b>{p.name}{age ? ", faz " + age : ""}</b><span className="muted small">{p.bd.days === 0 ? "hoje" : p.bd.days === 1 ? "amanhã" : "daqui a " + p.bd.days + " dias"}{ideas.length ? ". Ideias: " + ideas.map(x => x.name).join(", ") : ""}</span></button></li>;
            })}
          </ul>
        </Card>
      )}
      <Card title="Pessoas" aside={<button type="button" className="linklike small" onClick={() => setEdit({})}>Juntar pessoa</button>}>
        {!list.length && <Empty>Família e amigos: aniversários, o que queres lembrar sobre cada um e as ideias de presentes, com o que já deste.</Empty>}
        <ul className="hb-list">
          {list.map(p => {
            const bd = nextBirthday(p.birthday, tk);
            const gifts = giftsOf(p);
            return (
              <li key={p.id}>
                <button type="button" className="main linkrow" onClick={() => setEdit(p)}>
                  <b>{p.name}</b>
                  <span className="muted small">{[p.relation, bd ? "faz anos a " + fmt(bd.day) : "", gifts.length ? gifts.length + (gifts.length === 1 ? " presente" : " presentes") : "", p.notes ? p.notes.slice(0, 60) + (p.notes.length > 60 ? "…" : "") : ""].filter(Boolean).join(", ")}</span>
                </button>
                <span className="edit-chev"><Ico name="next" size={18} /></span>
              </li>
            );
          })}
        </ul>
      </Card>
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit && edit.id ? edit.name : "Nova pessoa"}>
        {edit && <PersonSheet person={edit.id ? edit : null} onDone={() => setEdit(null)} />}
      </Sheet>
    </>
  );
}

/* ---------- projects ---------- */
function Projects() {
  const d = useData();
  const [edit, setEdit] = useState(null);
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
          <Card key={p.id} title={p.name} aside={<button type="button" className="linklike small" onClick={() => setEdit(p)}>Editar</button>} className={p.status === "done" ? "muted-card" : ""}>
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
      <EditSheet item={edit} title="Editar projeto" onClose={() => setEdit(null)} path={p => "projects/" + p.id} deleteText="Apagar projeto" fields={[
        { k: "name", label: "Nome", required: true },
        { k: "goal", label: "Objetivo" },
        { k: "nextStep", label: "Próximo passo" },
        { k: "hoursWeek", label: "Horas por semana", type: "number", step: "0.5" },
        { k: "status", label: "Estado", type: "select", options: [["active", "Ativo"], ["paused", "Em pausa"], ["done", "Acabado"]] }
      ]} />
      {edit && edit.log && edit.log.length > 0 && <Card title={"Horas registadas em " + edit.name}><ul className="hb-list">{edit.log.slice().reverse().slice(0, 30).map((l, i) => { const idx = edit.log.length - 1 - i; return <li key={idx}><span className="main">{fmt(l.date)}: {num1(l.hours)} h</span><DeleteButton label="Tirar estas horas" onConfirm={async () => { const log = edit.log.filter((_, k) => k !== idx); await d.patch("projects/" + edit.id, { log }); setEdit({ ...edit, log }) }} /></li> })}</ul></Card>}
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
  const [edit, setEdit] = useState(null);
  const list = d.journal.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 60);
  const pat = energyBySleep(d.journal, d.sleep);
  return (
    <>
      <Card title="Hoje"><JournalLine /></Card>
      {pat && <Card title="O que se nota"><p style={{ margin: 0 }}>Depois de dormir 7 horas ou mais, a tua energia anda em <b>{num1(pat.rested)}</b>; com menos, em <b>{num1(pat.short)}</b> (de 1 a 5, em {pat.n} dias).</p></Card>}
      <Card title="Dias anteriores">
        {!list.length ? <Empty>Uma linha por dia e a energia de 1 a 5. Com o tempo, a app mostra como o sono e o treino mexem com ela.</Empty> : (
          <ul className="hb-list">
            {list.map(j => <li key={j.id}><span className="jr-dot" data-e={j.energy || 0}>{j.energy || "–"}</span><button type="button" className="main linkrow" onClick={() => setEdit(j)}><b>{fmt(j.date)}</b><span className="small">{j.text}</span></button></li>)}
          </ul>
        )}
      </Card>
      <EditSheet item={edit} title={j => "Diário de " + fmt(j.date)} onClose={() => setEdit(null)} path={j => "journal/" + j.id} deleteText="Apagar este dia" fields={[
        { k: "energy", label: "Energia", type: "select", options: [["", "Sem nota"], [1, "1"], [2, "2"], [3, "3"], [4, "4"], [5, "5"]] },
        { k: "text", label: "Como correu", type: "textarea" }
      ]} transform={p => ({ ...p, energy: Number(p.energy) || null })} />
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
