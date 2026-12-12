import { useEffect, useMemo, useRef, useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useToast } from "../ui/Toast.jsx";
import { Bar, Card, Chips, DeleteButton, Empty, Field, PageHead, Sheet, Tile } from "../ui/kit.jsx";
import { Ico } from "../ui/icons.jsx";
import { GRADES, KNOWN_LANGUAGES, LEVELS, LEVEL_NAME, SESSION_KINDS, byKind, cardStats, dueCards, fmtMin, fromShared, languagesOf, newCard, ofLang, pace, parseWord, preview, review, streak, voiceFor } from "../lib/language.js";
import { mondayOf, todayKey, fmtShort } from "../lib/dates.js";

const PENDING = "goodlife-shared-word";
const days = n => (n === 1 ? "1 dia" : n < 30 ? n + " dias" : n < 365 ? Math.round(n / 30) + (Math.round(n / 30) === 1 ? " mês" : " meses") : "1 ano");

/** Reads a word aloud with the phone's own voice for that language. */
function say(text, code) {
  try {
    if (!("speechSynthesis" in window) || !text) return false;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = voiceFor(code); u.rate = 0.9;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
    return true;
  } catch { return false }
}
const canSpeak = () => typeof window !== "undefined" && "speechSynthesis" in window;

/* ---------- review: one card at a time, answer reveals the buttons ---------- */
function Review({ lang, cards, onEnd }) {
  const d = useData();
  const tk = todayKey();
  const [queue, setQueue] = useState(() => dueCards(cards, tk).slice(0, 60));
  const [shown, setShown] = useState(false);
  const [done, setDone] = useState(0);
  const [reverse] = useState(() => Math.random() < 0.3); // now and then from the translation
  const started = useRef(Date.now());
  const card = queue[0];

  async function finish(count) {
    const minutes = Math.max(1, Math.round((Date.now() - started.current) / 60000));
    if (count) await d.add("langSessions", { lang: lang.id, date: tk, minutes, kind: "revisao", cards: count, note: "" });
    onEnd(count, minutes);
  }
  async function answer(g) {
    const next = review(card, g, tk);
    const { id, ...data } = next;
    d.patch("cards/" + card.id, data);
    const rest = queue.slice(1);
    setDone(n => n + 1); setShown(false);
    if (g === "again") rest.splice(Math.min(rest.length, 3), 0, { ...next, due: tk }); // see it again in a moment
    if (!rest.length) return finish(done + 1);
    setQueue(rest);
  }
  useEffect(() => {
    const k = e => {
      if (e.target.closest("input,textarea,select")) return;
      if (!shown && (e.key === " " || e.key === "Enter")) { e.preventDefault(); setShown(true) }
      else if (shown && ["1", "2", "3", "4"].includes(e.key)) answer(Object.keys(GRADES)[Number(e.key) - 1]);
    };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  });
  if (!card) return null;
  const pv = preview(card, tk);
  const q = reverse && card.reps > 1 ? card.back : card.front;
  const a = reverse && card.reps > 1 ? card.front : card.back;
  return (
    <div className="lang-review" role="region" aria-label={"Revisão de " + lang.name}>
      <div className="lang-review-top">
        <span className="muted small">{done} feitas, {queue.length} por fazer</span>
        <button className="btn small ghost" onClick={() => finish(done)}>Parar</button>
      </div>
      <div className="lang-card">
        <div className="lang-q">{q}</div>
        {canSpeak() && q === card.front && <button className="btn icon ghost" onClick={() => say(card.front, lang.code)} aria-label="Ouvir"><Ico name="volume" /></button>}
        {shown ? (
          <div className="lang-a">
            <div className="lang-a-main">{a}</div>
            {card.example && <p className="lang-ex">{card.example}</p>}
          </div>
        ) : <button className="btn primary wide" onClick={() => setShown(true)}>Mostrar resposta</button>}
      </div>
      {shown && (
        <div className="lang-grades">
          {Object.entries(GRADES).map(([g, l]) => (
            <button key={g} className={"btn lang-g g-" + g} onClick={() => answer(g)}>
              <span>{l}</span><span className="small">{g === "again" ? "agora" : days(pv[g])}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------- forms ---------- */
function CardForm({ lang, card, start, onDone }) {
  const d = useData();
  const toast = useToast();
  const [f, setF] = useState(() => ({ front: "", back: "", example: "", ...(start || {}), ...(card || {}) }));
  const set = (k, v) => setF(s => ({ ...s, [k]: v }));
  return (
    <form className="f" onSubmit={async e => {
      e.preventDefault();
      if (!f.front.trim() || !f.back.trim()) return toast("Escreve a palavra e a tradução.");
      const dup = !card && ofLang(d.cards, lang.id, d.config).find(c => c.front.toLowerCase() === f.front.trim().toLowerCase());
      if (dup) return toast("Já tens " + dup.front + " (" + dup.back + ").");
      const ok = card
        ? await d.patch("cards/" + card.id, { front: f.front.trim(), back: f.back.trim(), example: f.example.trim() })
        : await d.add("cards", { ...newCard(f, todayKey()), lang: lang.id });
      if (ok) { toast((card ? "Guardado: " : "Nova palavra: ") + f.front.trim() + "."); onDone() }
    }}>
      <Field label={"Em " + lang.name.toLowerCase()}><input type="text" maxLength={80} required autoFocus value={f.front} onChange={e => set("front", e.target.value)} lang={lang.code} placeholder="ex.: to look forward to" /></Field>
      <Field label="Tradução"><input type="text" maxLength={120} required value={f.back} onChange={e => set("back", e.target.value)} placeholder="ex.: estar ansioso por" /></Field>
      <Field label="Frase de exemplo" hint="Opcional, ajuda a lembrar"><textarea rows={2} maxLength={200} value={f.example} onChange={e => set("example", e.target.value)} lang={lang.code} /></Field>
      <button className="btn primary" type="submit">{card ? "Guardar" : "Juntar palavra"}</button>
    </form>
  );
}

function SessionForm({ lang, onDone }) {
  const d = useData();
  const toast = useToast();
  const [f, setF] = useState({ date: todayKey(), minutes: "", kind: "app", note: "" });
  const set = (k, v) => setF(s => ({ ...s, [k]: v }));
  return (
    <form className="f" onSubmit={async e => {
      e.preventDefault();
      const m = Math.round(Number(f.minutes));
      if (!m || m < 1) return toast("Quantos minutos?");
      if (await d.add("langSessions", { lang: lang.id, date: f.date, minutes: m, kind: f.kind, note: f.note.trim() })) { toast(fmtMin(m) + " de " + lang.name.toLowerCase() + " registados."); onDone() }
    }}>
      <Chips label="O que fizeste" value={f.kind} onChange={v => set("kind", v)} options={Object.entries(SESSION_KINDS).filter(([k]) => k !== "revisao")} />
      <div className="row">
        <Field label="Minutos"><input type="number" inputMode="numeric" min="1" max="600" required autoFocus value={f.minutes} onChange={e => set("minutes", e.target.value)} /></Field>
        <Field label="Dia"><input type="date" value={f.date} max={todayKey()} onChange={e => set("date", e.target.value)} /></Field>
      </div>
      <Field label="Nota" hint="Opcional"><input type="text" maxLength={120} value={f.note} onChange={e => set("note", e.target.value)} placeholder="ex.: episódio 3 de uma série, sem legendas" /></Field>
      <button className="btn primary" type="submit">Registar</button>
    </form>
  );
}

function LanguageForm({ lang, onDone }) {
  const d = useData();
  const toast = useToast();
  const all = languagesOf(d.config);
  const isNew = !lang;
  const [f, setF] = useState(() => lang || { id: "", name: "", code: "", level: "A1", goal: "A2", goalDate: "", minutesPerDay: 15 });
  const set = (k, v) => setF(s => ({ ...s, [k]: v }));
  const pick = code => { const k = KNOWN_LANGUAGES.find(l => l[0] === code); setF(s => ({ ...s, code, name: k ? k[1] : s.name })) };
  return (
    <form className="f" onSubmit={async e => {
      e.preventDefault();
      if (!f.name.trim()) return toast("Escolhe a língua.");
      const id = f.id || (f.code || f.name.toLowerCase().normalize("NFD").replace(/[^a-z]/g, "").slice(0, 8)) + (all.some(l => l.id === (f.code || "")) ? "-" + Date.now().toString(36).slice(-3) : "");
      const item = { ...f, id, name: f.name.trim(), minutesPerDay: Number(f.minutesPerDay) || 0 };
      const next = isNew ? [...all, item] : all.map(l => (l.id === lang.id ? item : l));
      if (await d.patch("config/main", { languages: next })) { toast(isNew ? item.name + " juntado." : "Guardado."); onDone(item.id) }
    }}>
      {isNew && (
        <Field label="Língua">
          <select value={f.code} onChange={e => pick(e.target.value)}>
            <option value="">Outra (escreve abaixo)</option>
            {KNOWN_LANGUAGES.filter(l => !all.some(x => x.code === l[0])).map(l => <option key={l[0]} value={l[0]}>{l[1]}</option>)}
          </select>
        </Field>
      )}
      {(!isNew || !f.code) && <Field label="Nome"><input type="text" maxLength={30} value={f.name} onChange={e => set("name", e.target.value)} /></Field>}
      <div className="row">
        <Field label="Nível agora"><select value={f.level} onChange={e => set("level", e.target.value)}>{LEVELS.map(l => <option key={l} value={l}>{l}, {LEVEL_NAME[l]}</option>)}</select></Field>
        <Field label="Meta"><select value={f.goal} onChange={e => set("goal", e.target.value)}>{LEVELS.map(l => <option key={l} value={l}>{l}, {LEVEL_NAME[l]}</option>)}</select></Field>
      </div>
      <div className="row">
        <Field label="Até quando" hint="Opcional"><input type="date" value={f.goalDate} onChange={e => set("goalDate", e.target.value)} /></Field>
        <Field label="Minutos por dia"><input type="number" inputMode="numeric" min="0" max="300" value={f.minutesPerDay} onChange={e => set("minutesPerDay", e.target.value)} /></Field>
      </div>
      <button className="btn primary" type="submit">{isNew ? "Juntar língua" : "Guardar"}</button>
    </form>
  );
}

/* ---------- timer: counts while you study, saves on stop ---------- */
function Timer({ lang }) {
  const d = useData();
  const toast = useToast();
  const key = "goodlife-lang-timer";
  const [t, setT] = useState(() => { try { return JSON.parse(localStorage.getItem(key) || "null") } catch { return null } });
  const [, tick] = useState(0);
  useEffect(() => { if (!t) return; const i = setInterval(() => tick(x => x + 1), 1000); return () => clearInterval(i) }, [t]);
  const run = t && t.lang === lang.id;
  const secs = run ? Math.floor((Date.now() - t.at) / 1000) : 0;
  const start = kind => { const v = { lang: lang.id, at: Date.now(), kind }; try { localStorage.setItem(key, JSON.stringify(v)) } catch {} setT(v) };
  const stop = async () => {
    const minutes = Math.round(secs / 60);
    try { localStorage.removeItem(key) } catch {} setT(null);
    if (minutes < 1) return toast("Menos de um minuto, não registei.");
    if (await d.add("langSessions", { lang: lang.id, date: todayKey(), minutes, kind: t.kind, note: "" })) toast(fmtMin(minutes) + " de " + lang.name.toLowerCase() + " registados.");
  };
  if (t && !run) return <p className="muted small">O cronómetro está a contar noutra língua.</p>;
  return run ? (
    <div className="lang-timer on">
      <span className="lang-clock" aria-live="off">{String(Math.floor(secs / 3600)).padStart(1, "0")}:{String(Math.floor(secs / 60) % 60).padStart(2, "0")}:{String(secs % 60).padStart(2, "0")}</span>
      <span className="muted small">{SESSION_KINDS[t.kind]}</span>
      <button className="btn primary" onClick={stop}>Parar e registar</button>
    </div>
  ) : (
    <div className="lang-timer">
      <span className="muted small">Começar a contar:</span>
      {["aula", "app", "leitura", "escuta", "conversa"].map(k => <button key={k} className="btn small" onClick={() => start(k)}>{SESSION_KINDS[k].split(" ")[0]}</button>)}
    </div>
  );
}

/* ---------- screen ---------- */
export function Languages() {
  const d = useData();
  const toast = useToast();
  const tk = todayKey();
  const all = languagesOf(d.config);
  const [langId, setLangId] = useState(() => { try { return localStorage.getItem("goodlife-lang") || all[0].id } catch { return all[0].id } });
  const lang = all.find(l => l.id === langId) || all[0];
  const choose = id => { setLangId(id); try { localStorage.setItem("goodlife-lang", id) } catch {} };
  const cards = useMemo(() => ofLang(d.cards, lang.id, d.config), [d.cards, lang.id, d.config]);
  const sessions = useMemo(() => ofLang(d.langSessions, lang.id, d.config), [d.langSessions, lang.id, d.config]);
  const st = cardStats(cards, tk);
  const pc = pace(sessions, lang, tk, mondayOf(new Date()));
  const sk = streak(sessions, tk);
  const [reviewing, setReviewing] = useState(false);
  const [sheet, setSheet] = useState(null);
  const [q, setQ] = useState("");
  const [quick, setQuick] = useState("");
  const close = () => setSheet(null);

  // a word shared from another app (Android "Partilhar") or sent by the Registar
  useEffect(() => {
    const take = () => {
      let t = null; try { t = sessionStorage.getItem(PENDING); sessionStorage.removeItem(PENDING) } catch {}
      if (t) setSheet({ type: "card", start: fromShared(t) });
    };
    take(); window.addEventListener("goodlife-shared-word", take);
    return () => window.removeEventListener("goodlife-shared-word", take);
  }, []);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return cards.filter(c => !s || c.front.toLowerCase().includes(s) || c.back.toLowerCase().includes(s))
      .sort((a, b) => String(b.created).localeCompare(String(a.created))).slice(0, s ? 100 : 30);
  }, [cards, q]);
  const kinds = byKind(sessions, tk.slice(0, 7) + "-01", tk);
  const kindMax = kinds.length ? kinds[0][1] : 0;
  const recent = sessions.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);

  if (reviewing) return (
    <>
      <PageHead title={lang.name} kicker="Revisão" />
      <Review lang={lang} cards={cards} onEnd={(n, m) => { setReviewing(false); if (n) toast(n + (n === 1 ? " palavra revista" : " palavras revistas") + " em " + fmtMin(m) + ".") }} />
    </>
  );

  return (
    <>
      <PageHead title="Idiomas" kicker={lang.level + " a caminho de " + lang.goal + (lang.goalDate ? ", até " + fmtShort(lang.goalDate) : "")}>
        <button className="btn" onClick={() => setSheet({ type: "lang" })}><Ico name="plus" /> Língua</button>
      </PageHead>
      {all.length > 1 && <Chips label="Língua" value={lang.id} onChange={choose} options={all.map(l => [l.id, l.name])} />}

      <div className="tiles">
        <Tile label="Para rever" value={st.due} sub={st.due ? "cerca de " + Math.max(1, Math.round(st.due * 8 / 60)) + " min" : st.tomorrow ? st.tomorrow + " amanhã" : "nada hoje"} tone={st.due ? "accent" : ""} />
        <Tile label="Dias seguidos" value={sk.days} sub={sk.today ? "hoje já está" : sk.days ? "estuda hoje para manter" : "começa hoje"} tone={sk.days >= 7 ? "good" : ""} />
        <Tile label="Esta semana" value={fmtMin(pc.week)} sub={pc.goal ? (pc.ahead >= 0 ? "no ritmo, meta " + fmtMin(pc.weekGoal) : "faltam " + fmtMin(-pc.ahead) + " para o ritmo") : null} tone={pc.goal && pc.ahead < 0 ? "warn" : ""} />
        <Tile label="Palavras" value={st.total} sub={st.known ? st.known + " já sabes bem" : st.fresh ? st.fresh + (st.fresh === 1 ? " nova" : " novas") : null} />
      </div>

      <Card title={"Palavras de " + lang.name.toLowerCase()} aside={st.due ? <button className="btn primary" onClick={() => setReviewing(true)}>Rever {st.due}</button> : null}>
        <form className="task-line" onSubmit={async e => {
          e.preventDefault();
          const p = parseWord(quick);
          if (!p) { setSheet({ type: "card", start: { front: quick.trim() } }); setQuick(""); return }
          const dup = cards.find(c => c.front.toLowerCase() === p.front.toLowerCase());
          if (dup) return toast("Já tens " + dup.front + " (" + dup.back + ").");
          if (await d.add("cards", { ...newCard(p, tk), lang: lang.id })) { toast("Nova palavra: " + p.front + "."); setQuick("") }
        }}>
          <input type="text" maxLength={300} value={quick} onChange={e => setQuick(e.target.value)} placeholder="palavra = tradução; frase de exemplo" aria-label={"Nova palavra em " + lang.name.toLowerCase()} lang={lang.code} />
          <button className="btn" type="submit">Juntar</button>
        </form>
        {cards.length > 8 && <input type="search" className="lang-search" value={q} onChange={e => setQ(e.target.value)} placeholder="Procurar" aria-label="Procurar palavra" />}
        {list.length ? (
          <ul className="lang-list">
            {list.map(c => (
              <li key={c.id}>
                <button className="linklike lang-row" onClick={() => setSheet({ type: "card", card: c })} aria-label={"Editar " + c.front}>
                  <span className="lang-front" lang={lang.code}>{c.front}</span>
                  <span className="muted">{c.back}</span>
                </button>
                <span className={"lang-due" + (c.due <= tk ? " is-due" : "")}>{!c.lastReview ? "nova" : c.due <= tk ? "hoje" : "em " + days(Math.round((new Date(c.due + "T12:00") - new Date(tk + "T12:00")) / 864e5))}</span>
              </li>
            ))}
          </ul>
        ) : <Empty>{cards.length ? "Nada encontrado." : "Junta palavras e expressões que encontras. A app diz-te quando rever cada uma: as que sabes voltam cada vez mais tarde, as que falhas voltam amanhã. Também podes escrever \"kitchen = cozinha\" no Registar ou partilhar texto de outra app para o GoodLife."}</Empty>}
      </Card>

      <Card title="Tempo de estudo" aside={<button className="btn small" onClick={() => setSheet({ type: "session" })}><Ico name="plus" /> Registar</button>}>
        <Timer lang={lang} />
        {pc.goal > 0 && <Bar label="Hoje" right={fmtMin(pc.todayMin) + " de " + fmtMin(pc.goal)} value={pc.todayMin} max={pc.goal} tone={pc.todayMin >= pc.goal ? "good" : ""} />}
        {kinds.length > 0 && <>
          <h3 className="report-sub">Este mês</h3>
          {kinds.map(([k, m]) => <Bar key={k} label={SESSION_KINDS[k] || k} right={fmtMin(m)} value={m} max={kindMax} />)}
        </>}
        {recent.length > 0 && (
          <ul className="lang-sessions">
            {recent.map(s => (
              <li key={s.id}>
                <span>{fmtShort(s.date)}</span>
                <span>{SESSION_KINDS[s.kind] || s.kind}{s.cards ? ", " + s.cards + " palavras" : ""}{s.note ? ", " + s.note : ""}</span>
                <span className="num">{fmtMin(Number(s.minutes) || 0)}</span>
                <DeleteButton label={"Apagar sessão de " + fmtShort(s.date)} onConfirm={() => d.remove("langSessions/" + s.id)} />
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="btn-row">
        <button className="btn ghost" onClick={() => setSheet({ type: "lang", value: lang })}><Ico name="edit" /> Nível e meta de {lang.name.toLowerCase()}</button>
      </div>

      <Sheet open={!!sheet} onClose={close} focusFirst title={!sheet ? "" : sheet.type === "lang" ? (sheet.value ? lang.name : "Nova língua") : sheet.type === "session" ? "Tempo de " + lang.name.toLowerCase() : sheet.card ? sheet.card.front : "Nova palavra"}>
        {sheet && sheet.type === "card" && <>
          <CardForm lang={lang} card={sheet.card} start={sheet.start} onDone={close} />
          {sheet.card && <div className="btn-row">
            {canSpeak() && <button className="btn ghost" onClick={() => say(sheet.card.front, lang.code)}><Ico name="volume" /> Ouvir</button>}
            <span className="muted small">{sheet.card.lastReview ? "Última revisão " + fmtShort(sheet.card.lastReview) + ", próxima " + fmtShort(sheet.card.due) : "Ainda não revista"}{sheet.card.lapses ? ", falhaste " + sheet.card.lapses + "×" : ""}</span>
            <DeleteButton label={"Apagar " + sheet.card.front} onConfirm={async () => { await d.remove("cards/" + sheet.card.id); close() }} />
          </div>}
        </>}
        {sheet && sheet.type === "session" && <SessionForm lang={lang} onDone={close} />}
        {sheet && sheet.type === "lang" && <>
          <LanguageForm lang={sheet.value} onDone={id => { close(); if (id) choose(id) }} />
          {sheet.value && all.length > 1 && <div className="btn-row">
            <span className="muted small">Deixar de aprender {lang.name.toLowerCase()} tira-o da lista. As palavras e o tempo ficam guardados.</span>
            <DeleteButton label={"Deixar de aprender " + lang.name} onConfirm={async () => { await d.patch("config/main", { languages: all.filter(l => l.id !== lang.id) }); choose(all.find(l => l.id !== lang.id).id); close() }} />
          </div>}
        </>}
      </Sheet>
    </>
  );
}
