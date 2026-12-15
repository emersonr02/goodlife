import { useCallback, useEffect, useMemo, useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useToast } from "../ui/Toast.jsx";
import { Bar, Card, DeleteButton, Empty, PageHead, Sheet } from "../ui/kit.jsx";
import { Ico } from "../ui/icons.jsx";
import {
  SECTIONS, UNLOCKED_MINUTES, WAIT_OPTIONS, askUnlock, canLoosen, guardAvailable, guardStatus, launcherApps, lockedUntil,
  openAccessibilitySettings, openUsageSettings, pushRules, removeAdmin, requestAdmin, sectionMinutes, unlockState, usageDays, waitMinutes
} from "../native/screenGuard.js";
import { saveScreenDays } from "../lib/screenSync.js";
import "./screentime.css";

const hm = m => (m >= 60 ? Math.floor(m / 60) + " h " + String(Math.round(m % 60)).padStart(2, "0") : Math.round(m) + " min");
const FOCUS_TIMES = [[30, "30 min"], [60, "1 h"], [120, "2 h"], [240, "4 h"]];
const QUICK_MIN = [5, 15, 30, 60];
const clock = t => new Date(t).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
function whenLabel(t) {
  const d = new Date(t), now = new Date();
  const days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
  const day = days === 0 ? "hoje" : days === 1 ? "amanhã" : d.toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short" });
  return day + " às " + clock(t);
}

/**
 * Minutes per day. The field can be emptied and retyped (5, 15…); the value is saved when
 * leaving the field or with a quick button. Never below 1.
 */
function MinutesField({ value, onSave, label, locked }) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const commit = raw => {
    const n = Math.round(Number(raw));
    if (!raw || !n || n < 1) { setDraft(String(value)); return }
    if (n !== value) onSave(n);
  };
  return (
    <div className="min-field">
      <label className="min-input">
        <input type="number" inputMode="numeric" min="1" value={draft} aria-label={"Minutos por dia em " + label}
          onChange={e => setDraft(e.target.value)} onBlur={e => commit(e.target.value)} onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur() }} />
        <span>min</span>
      </label>
      <div className="min-chips">
        {QUICK_MIN.map(m => <button key={m} type="button" aria-pressed={m === value} disabled={locked && m > value} onClick={() => commit(String(m))}>{m}</button>)}
      </div>
    </div>
  );
}

/** Picks apps from the phone (one or many). */
function AppPicker({ open, onClose, multiple = false, selected = [], onPick, title }) {
  const [apps, setApps] = useState(null);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(selected);
  useEffect(() => { if (open) { setSel(selected); launcherApps().then(setApps).catch(() => setApps([])) } }, [open]);
  const shown = (apps || []).filter(a => !q || a.label.toLowerCase().includes(q.toLowerCase()));
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="sheet-body">
        <input className="input" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar app" aria-label="Buscar app" />
        {!apps ? <p className="muted small">Lendo os apps…</p> : (
          <div className="food-list">
            {shown.map(a => (
              <button key={a.package} type="button" className="food-row" aria-pressed={sel.includes(a.package)} onClick={() => {
                if (!multiple) { onPick(a); onClose(); return }
                setSel(s => (s.includes(a.package) ? s.filter(x => x !== a.package) : [...s, a.package]));
              }}>
                <span className="main">{a.label}</span>
                {multiple && sel.includes(a.package) && <Ico name="check" size={18} />}
              </button>
            ))}
          </div>
        )}
        {multiple && <button type="button" className="btn primary lg block" onClick={() => { onPick(sel, apps || []); onClose() }}>Salvar ({sel.length})</button>}
      </div>
    </Sheet>
  );
}

export function ScreenTime() {
  const d = useData();
  const toast = useToast();
  const screen = (d.config && d.config.screen) || {};
  const [st, setSt] = useState(null);
  const [days, setDays] = useState(null);
  const [secs, setSecs] = useState({});
  const [pick, setPick] = useState(null);
  const [lockSheet, setLockSheet] = useState(false);
  const [, setTick] = useState(0);
  const loose = canLoosen(screen);
  const unlock = unlockState();
  const until = lockedUntil(screen);
  const wait = waitMinutes(screen);

  const refresh = useCallback(async () => {
    const s = await guardStatus();
    setSt(s);
    if (s.usage) {
      try { const ds = await usageDays(7); setDays(ds); saveScreenDays(d, ds) } catch (_) { setDays([]) }
    }
    setSecs(await sectionMinutes());
  }, [d]);
  useEffect(() => { refresh(); const t = setInterval(() => setTick(x => x + 1), 15000); const on = () => document.visibilityState === "visible" && refresh(); document.addEventListener("visibilitychange", on); return () => { clearInterval(t); document.removeEventListener("visibilitychange", on) } }, []);

  async function save(next, msg) {
    const merged = { ...screen, ...next };
    if (await d.patch("config/main", { screen: merged })) { await pushRules(merged); if (msg) toast(msg) }
  }
  const lockedMsg = () => toast(until ? "Regras travadas até " + whenLabel(until) + "." : "Regras travadas. Peça o desbloqueio na seção Trava das regras.");
  const labels = useMemo(() => Object.fromEntries((days || []).flatMap(x => x.apps).map(a => [a.package, a.label]).concat(Object.entries(screen.labels || {}))), [days, screen.labels]);

  if (!guardAvailable()) return (
    <>
      <PageHead title="Tempo de tela" />
      <Empty>Limites, modo foco e contagem do uso funcionam no app Android.</Empty>
      <ScreenHistory />
    </>
  );

  const today = days && days[0] ? days[0].apps.slice().sort((a, b) => b.minutes - a.minutes) : [];
  const todayTotal = today.reduce((a, x) => a + x.minutes, 0);
  const week = days ? days.map(x => ({ date: x.date, total: x.apps.reduce((a, y) => a + y.minutes, 0) })) : [];
  const weekAvg = week.length > 1 ? week.slice(1).reduce((a, x) => a + x.total, 0) / (week.length - 1) : 0;
  const focusOn = screen.focusUntil && screen.focusUntil > Date.now();
  const appLimits = Object.entries(screen.appLimits || {});
  const lockOn = !!screen.strict || !!until;

  const setLimit = (pkg, n) => {
    const old = (screen.appLimits || {})[pkg];
    if (n > old && !loose) return lockedMsg();
    save({ appLimits: { ...screen.appLimits, [pkg]: n } }, (labels[pkg] || pkg) + ": " + hm(n) + " por dia.");
  };
  const setSection = (k, n, l) => {
    const old = (screen.sections || {})[k];
    if (old && n > old && !loose) return lockedMsg();
    save({ sections: { ...(screen.sections || {}), [k]: n } }, l + ": " + hm(n) + " por dia.");
  };

  return (
    <>
      <PageHead title="Tempo de tela" />

      {st && (!st.usage || !st.accessibility) && (
        <Card title="Permissões">
          <ul className="hb-list">
            <li><span className="main"><b>Acesso ao uso</b><span className="muted small">Conta o tempo em cada app.</span></span>{st.usage ? <Ico name="check" size={20} /> : <button type="button" className="btn small" onClick={openUsageSettings}>Abrir</button>}</li>
            <li><span className="main"><b>Acessibilidade</b><span className="muted small">Fecha os apps no limite, no foco e nos Reels/Shorts. Em Apps instalados: "Avida: tempo de tela e bloqueios".</span></span>{st.accessibility ? <Ico name="check" size={20} /> : <button type="button" className="btn small" onClick={openAccessibilitySettings}>Abrir</button>}</li>
          </ul>
          <button type="button" className="linklike small" onClick={refresh}>Verificar de novo</button>
        </Card>
      )}

      {days && (
        <Card title="Hoje" aside={hm(todayTotal)}>
          {weekAvg > 0 && <p className="muted small" style={{ margin: 0 }}>Média dos 6 dias anteriores: {hm(weekAvg)}{todayTotal > weekAvg + 5 ? ", hoje " + hm(todayTotal - weekAvg) + " acima" : ""}.</p>}
          {today.slice(0, 6).map(a => {
            const lim = (screen.appLimits || {})[a.package];
            return <Bar key={a.package} label={a.label} right={hm(a.minutes) + (lim ? " / " + hm(lim) : "")} value={a.minutes} max={lim || Math.max(60, today[0].minutes)} tone={lim && a.minutes >= lim ? "bad" : "accent"} />;
          })}
          {!today.length && <p className="muted small" style={{ margin: 0 }}>Sem uso registrado hoje.</p>}
        </Card>
      )}

      <Card title="Limite diário por app">
        {!appLimits.length && <p className="muted small" style={{ margin: 0 }}>Nenhum limite. Ao atingir o limite, o app fecha até a meia-noite.</p>}
        {appLimits.map(([pkg, min]) => (
          <div key={pkg} className="limit-row">
            <div className="limit-head">
              <b>{labels[pkg] || pkg}</b>
              {loose && <DeleteButton label={"Remover limite de " + (labels[pkg] || pkg)} onConfirm={() => { const m = { ...screen.appLimits }; delete m[pkg]; save({ appLimits: m }, "Limite removido.") }} />}
            </div>
            <MinutesField value={min} label={labels[pkg] || pkg} locked={!loose} onSave={n => setLimit(pkg, n)} />
          </div>
        ))}
        <div><button type="button" className="btn small" onClick={() => setPick("limit")}>Adicionar app</button></div>
      </Card>

      <Card title="Reels e Shorts">
        <p className="muted small" style={{ margin: 0 }}>Limita só essa parte do app. Ao atingir, a Avida sai dos vídeos e o resto do app continua liberado.</p>
        {SECTIONS.map(([k, l]) => {
          const v = (screen.sections || {})[k];
          return (
            <div key={k} className="limit-row">
              <div className="limit-head">
                <b>{l}</b>
                <span className="muted small num">hoje {hm(secs[k] || 0)}</span>
                {v && loose && <DeleteButton label={"Remover limite de " + l} onConfirm={() => { const m = { ...screen.sections }; delete m[k]; save({ sections: m }, "Limite removido.") }} />}
              </div>
              {v ? <MinutesField value={v} label={l} locked={!loose} onSave={n => setSection(k, n, l)} />
                : <div><button type="button" className="btn small" onClick={() => setSection(k, 30, l)}>Limitar</button></div>}
            </div>
          );
        })}
        <p className="muted small" style={{ margin: 0 }}>A detecção depende da tela de cada app e pode falhar depois de uma atualização deles.</p>
      </Card>

      <Card title="Modo foco" aside={focusOn ? "até " + clock(screen.focusUntil) : null}>
        <p className="muted small" style={{ margin: 0 }}>Durante o foco, só abrem os apps da lista. Telefone, Avida e tela inicial abrem sempre.</p>
        <div className="focus-apps">
          {(screen.focusApps || []).length ? (screen.focusApps || []).map(p => <span key={p} className="pill">{labels[p] || p}</span>) : <span className="muted small">Lista vazia: nenhum app abre durante o foco.</span>}
        </div>
        <div className="btn-row">
          <button type="button" className="btn small" onClick={() => setPick("focus")}>Editar lista</button>
          {focusOn && (loose ? <button type="button" className="btn small ghost" onClick={() => save({ focusUntil: 0 }, "Foco encerrado.")}>Encerrar foco</button> : null)}
        </div>
        {!focusOn && (
          <>
            <p className="food-sec">Iniciar por</p>
            <div className="slot-chips">{FOCUS_TIMES.map(([m, l]) => <button key={m} type="button" onClick={() => save({ focusUntil: Date.now() + m * 60000 }, "Foco até " + clock(Date.now() + m * 60000) + ".")}>{l}</button>)}</div>
          </>
        )}
      </Card>

      <Card title="Trava das regras" aside={until ? "até " + whenLabel(until) : screen.strict ? "ligada" : "desligada"}>
        <p className="muted small" style={{ margin: 0 }}>Com a trava ligada, dá para apertar as regras a qualquer momento, mas não afrouxar: aumentar ou remover limites, encerrar o foco ou desligar a trava. As configurações que desligam a Avida também ficam bloqueadas.</p>
        {st && !st.admin && <div className="lock-admin"><span className="muted small">Para impedir também a desinstalação da Avida, ative o administrador do dispositivo.</span><button type="button" className="btn small" onClick={requestAdmin}>Ativar</button></div>}

        {until ? (
          <p className="lock-state">Travada até <b>{whenLabel(until)}</b>. Nada pode ser afrouxado antes disso.</p>
        ) : screen.strict ? (
          loose ? (
            <>
              <p className="lock-state">Desbloqueada por {UNLOCKED_MINUTES} min: dá para afrouxar regras agora.</p>
              <div className="btn-row">
                <button type="button" className="btn small ghost" onClick={() => save({ strict: false }, "Trava desligada.")}>Desligar trava</button>
                {st && st.admin && <button type="button" className="btn small ghost" onClick={async () => { await save({ strict: false }); try { await removeAdmin(); toast("Administrador desativado.") } catch (_) { toast("Desligue a trava primeiro.") } refresh() }}>Desativar administrador</button>}
              </div>
            </>
          ) : unlock.waiting ? (
            <p className="lock-state">Desbloqueio pedido. Libera em <b>{Math.ceil(unlock.left / 60000)} min</b>.</p>
          ) : (
            <>
              <p className="lock-state">Espera para afrouxar: <b>{wait} min</b>.</p>
              <div><button type="button" className="btn small" onClick={() => { askUnlock(wait); setTick(x => x + 1); toast("Desbloqueio pedido. Libera às " + clock(Date.now() + wait * 60000) + ".") }}>Pedir desbloqueio</button></div>
            </>
          )
        ) : null}

        {!lockOn && <div><button type="button" className="btn primary small" onClick={() => setLockSheet("wait")}>Ligar trava</button></div>}
        {lockOn && <button type="button" className="linklike small" onClick={() => setLockSheet("until")}>{until ? "Estender a trava" : "Travar até um horário"}</button>}
      </Card>

      <ScreenHistory />

      <LockSheet open={!!lockSheet} start={lockSheet} onClose={() => setLockSheet(false)} screen={screen} save={save} />
      <AppPicker open={pick === "limit"} onClose={() => setPick(null)} title="Limitar qual app?" onPick={a => save({ appLimits: { ...(screen.appLimits || {}), [a.package]: 60 }, labels: { ...(screen.labels || {}), [a.package]: a.label } }, a.label + ": 1 h por dia.")} />
      <AppPicker open={pick === "focus"} onClose={() => setPick(null)} multiple selected={screen.focusApps || []} title="Apps liberados no foco" onPick={(sel, apps) => {
        if (focusOn && !loose && sel.some(p => !(screen.focusApps || []).includes(p))) return lockedMsg();
        save({ focusApps: sel, labels: { ...(screen.labels || {}), ...Object.fromEntries(apps.filter(a => sel.includes(a.package)).map(a => [a.package, a.label])) } }, "Lista do foco salva.");
      }} />
    </>
  );
}

/** Turns the lock on: a wait before loosening, or locked until a time. */
function LockSheet({ open, start, onClose, screen, save }) {
  const until = lockedUntil(screen);
  const [mode, setMode] = useState(until ? "until" : "wait");
  const [wait, setWait] = useState(waitMinutes(screen));
  const pad = n => String(n).padStart(2, "0");
  const local = t => { const d = new Date(t); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + "T" + pad(d.getHours()) + ":" + pad(d.getMinutes()) };
  const [when, setWhen] = useState(local(until || Date.now() + 2 * 3600000));
  useEffect(() => { if (open) { setMode(until || start === "until" ? "until" : "wait"); setWhen(local(until || Date.now() + 2 * 3600000)) } }, [open]);
  const endOfDay = () => { const d = new Date(); d.setHours(23, 59, 0, 0); return d.getTime() };
  const t = new Date(when).getTime();
  const valid = t > Date.now() + 60000 && (!until || t >= until);
  async function confirm() {
    if (mode === "wait") await save({ strict: true, strictWait: wait }, "Trava ligada: espera de " + wait + " min para afrouxar.");
    else { if (!valid) return; await save({ strict: true, lockUntil: t }, "Regras travadas até " + whenLabel(t) + ".") }
    onClose();
  }
  return (
    <Sheet open={open} onClose={onClose} title="Trava das regras">
      <div className="sheet-body">
        <div className="lock-modes" role="radiogroup" aria-label="Tipo de trava">
          {!until && (
            <button type="button" role="radio" aria-checked={mode === "wait"} onClick={() => setMode("wait")}>
              <b>Espera para afrouxar</b>
              <span>Para afrouxar uma regra, peça o desbloqueio e espere. Depois ficam {UNLOCKED_MINUTES} min para mudar.</span>
            </button>
          )}
          <button type="button" role="radio" aria-checked={mode === "until"} onClick={() => setMode("until")}>
            <b>Travar até um horário</b>
            <span>Nenhuma regra pode ser afrouxada antes do horário escolhido, nem com pedido.</span>
          </button>
        </div>
        {mode === "wait" ? (
          <>
            <p className="food-sec">Tempo de espera</p>
            <div className="slot-chips">{WAIT_OPTIONS.map(m => <button key={m} type="button" aria-pressed={wait === m} onClick={() => setWait(m)}>{m} min</button>)}</div>
          </>
        ) : (
          <>
            <p className="food-sec">Travar até</p>
            <div className="slot-chips">
              <button type="button" onClick={() => setWhen(local(Date.now() + 3600000))}>1 h</button>
              <button type="button" onClick={() => setWhen(local(Date.now() + 4 * 3600000))}>4 h</button>
              <button type="button" onClick={() => setWhen(local(endOfDay()))}>Fim do dia</button>
            </div>
            <label className="fld">Data e hora<input type="datetime-local" value={when} onChange={e => setWhen(e.target.value)} /></label>
            {!valid && <p className="muted small" style={{ margin: 0 }}>{until && t < until ? "Só dá para estender: escolha depois de " + whenLabel(until) + "." : "Escolha um horário no futuro."}</p>}
          </>
        )}
        <button type="button" className="btn primary lg block" disabled={mode === "until" && !valid} onClick={confirm}>{mode === "wait" ? (screen.strict ? "Salvar" : "Ligar trava") : until ? "Estender trava" : "Travar"}</button>
      </div>
    </Sheet>
  );
}

/** The last two weeks: total per day; tap a day for the time in each app. */
function ScreenHistory() {
  const d = useData();
  const [openDay, setOpenDay] = useState(null);
  const list = d.screen.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 14);
  if (!list.length) return null;
  const max = Math.max(...list.map(x => x.minutes), 60);
  return (
    <Card title="Últimos 14 dias">
      <ul className="screen-days">
        {list.map(x => {
          const open = openDay === x.id;
          return (
            <li key={x.id}>
              <button type="button" className="screen-day" aria-expanded={open} onClick={() => setOpenDay(open ? null : x.id)}>
                <span className="sd-date">{new Date(x.date + "T12:00").toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "")} {x.date.slice(8)}/{x.date.slice(5, 7)}</span>
                <span className="sd-track"><span style={{ width: Math.round((x.minutes / max) * 100) + "%" }} /></span>
                <span className="sd-total num">{hm(x.minutes)}</span>
              </button>
              {open && (
                <ul className="sd-apps">
                  {(x.apps || []).map(a => <li key={a.package || a.label}><span>{a.label}</span><span className="num">{a.minutes != null ? hm(a.minutes) : ""}</span></li>)}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
