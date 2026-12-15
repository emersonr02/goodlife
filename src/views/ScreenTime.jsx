import { useCallback, useEffect, useMemo, useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useToast } from "../ui/Toast.jsx";
import { Bar, Card, DeleteButton, Empty, NumInput, PageHead, Sheet } from "../ui/kit.jsx";
import { Ico } from "../ui/icons.jsx";
import {
  SECTIONS, UNLOCK_MINUTES, UNLOCKED_MINUTES, askUnlock, canLoosen, guardAvailable, guardStatus, launcherApps,
  openAccessibilitySettings, openUsageSettings, pushRules, removeAdmin, requestAdmin, sectionMinutes, unlockState, usageDays
} from "../native/screenGuard.js";
import { saveScreenDays } from "../lib/screenSync.js";

const hm = m => (m >= 60 ? Math.floor(m / 60) + " h " + String(Math.round(m % 60)).padStart(2, "0") + " min" : Math.round(m) + " min");
const FOCUS_TIMES = [[30, "30 min"], [60, "1 h"], [120, "2 h"], [240, "4 h"]];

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
        <input className="input" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Procurar app" aria-label="Procurar app" />
        {!apps ? <p className="muted small">A ler as apps…</p> : (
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
        {multiple && <button type="button" className="btn primary lg block" onClick={() => { onPick(sel, apps || []); onClose() }}>Guardar ({sel.length})</button>}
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
  const [, setTick] = useState(0);
  const loose = canLoosen(screen);
  const unlock = unlockState();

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
  const labels = useMemo(() => Object.fromEntries((days || []).flatMap(x => x.apps).map(a => [a.package, a.label]).concat(Object.entries(screen.labels || {}))), [days, screen.labels]);

  if (!guardAvailable()) return (
    <>
      <PageHead title="Tempo de tela" />
      <Empty>O tempo de tela, os limites e o modo foco funcionam na app Android. Abre a Avida no telemóvel.</Empty>
      <ScreenHistory />
    </>
  );

  const today = days && days[0] ? days[0].apps.slice().sort((a, b) => b.minutes - a.minutes) : [];
  const todayTotal = today.reduce((a, x) => a + x.minutes, 0);
  const week = days ? days.map(x => ({ date: x.date, total: x.apps.reduce((a, y) => a + y.minutes, 0) })) : [];
  const weekAvg = week.length ? week.reduce((a, x) => a + x.total, 0) / week.length : 0;
  const focusOn = screen.focusUntil && screen.focusUntil > Date.now();
  const appLimits = Object.entries(screen.appLimits || {});

  return (
    <>
      <PageHead title="Tempo de tela" />
      {st && (!st.usage || !st.accessibility || !st.admin) && (
        <Card title="Ligar">
          <ul className="hb-list">
            <li><span className="main"><b>1. Acesso ao uso</b><span className="muted small">Para contar o tempo em cada app.</span></span>{st.usage ? <Ico name="check" size={20} /> : <button type="button" className="btn small" onClick={openUsageSettings}>Abrir</button>}</li>
            <li><span className="main"><b>2. Acessibilidade</b><span className="muted small">Em Apps instaladas (ou Serviços), "Avida: tempo de tela e bloqueios". É o que bloqueia, também Reels e Shorts.</span></span>{st.accessibility ? <Ico name="check" size={20} /> : <button type="button" className="btn small" onClick={openAccessibilitySettings}>Abrir</button>}</li>
            <li><span className="main"><b>3. Administrador (opcional)</b><span className="muted small">Impede desinstalar a Avida enquanto o bloqueio a sério está ligado.</span></span>{st.admin ? <Ico name="check" size={20} /> : <button type="button" className="btn small" onClick={requestAdmin}>Ativar</button>}</li>
          </ul>
          <button type="button" className="linklike small" onClick={refresh}>Já liguei, verificar</button>
        </Card>
      )}

      {days && (
        <Card title="Hoje" aside={hm(todayTotal)}>
          {today.slice(0, 8).map(a => {
            const lim = (screen.appLimits || {})[a.package];
            return <Bar key={a.package} label={a.label} right={hm(a.minutes) + (lim ? " de " + hm(lim) : "")} value={a.minutes} max={lim || Math.max(60, today[0].minutes)} tone={lim && a.minutes >= lim ? "bad" : "accent"} />;
          })}
          {SECTIONS.filter(([k]) => secs[k] > 0 || (screen.sections || {})[k]).map(([k, l]) => <Bar key={k} label={l} right={hm(secs[k] || 0) + ((screen.sections || {})[k] ? " de " + hm(screen.sections[k]) : "")} value={secs[k] || 0} max={(screen.sections || {})[k] || 60} tone="accent" />)}
          {week.length > 1 && <p className="muted small" style={{ margin: 0 }}>Média dos últimos {week.length} dias: {hm(weekAvg)} por dia.</p>}
        </Card>
      )}

      <Card title="Modo foco" aside={focusOn ? "até às " + new Date(screen.focusUntil).toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" }) : null}>
        <p className="muted small" style={{ margin: 0 }}>Só as apps da lista abrem até o foco acabar. Telefone, a Avida e o ecrã inicial abrem sempre.</p>
        <p className="small" style={{ margin: 0 }}>{(screen.focusApps || []).length ? (screen.focusApps || []).map(p => labels[p] || p).join(", ") : "Nenhuma app na lista ainda."}</p>
        <div className="btn-row">
          <button type="button" className="btn small" disabled={focusOn && !loose} onClick={() => setPick("focus")}>Escolher apps</button>
          {!focusOn && FOCUS_TIMES.map(([m, l]) => <button key={m} type="button" className="btn small primary" onClick={() => save({ focusUntil: Date.now() + m * 60000 }, "Foco ligado por " + l + ".")}>{l}</button>)}
          {focusOn && loose && <button type="button" className="btn small ghost" onClick={() => save({ focusUntil: 0 }, "Foco terminado.")}>Terminar</button>}
        </div>
      </Card>

      <Card title="Limites por dia">
        {!appLimits.length && <p className="muted small" style={{ margin: 0 }}>Ex.: Instagram 60 min. Ao chegar ao limite, a app fecha até amanhã.</p>}
        {appLimits.map(([pkg, min]) => (
          <div key={pkg} className="acc-other">
            <span>{labels[pkg] || pkg}</span>
            <span className="inline-form">
              <NumInput className="grams" min="1" step="5" value={min} onChange={v => {
                const n = Math.max(1, Math.round(Number(v) || 0));
                if (n > min && !loose) return toast("Com o bloqueio a sério ligado, só podes baixar limites. Pede o desbloqueio em baixo.");
                save({ appLimits: { ...screen.appLimits, [pkg]: n } });
              }} aria-label={"Minutos por dia em " + (labels[pkg] || pkg)} /> min
              {loose && <DeleteButton label={"Tirar limite de " + (labels[pkg] || pkg)} onConfirm={() => { const m = { ...screen.appLimits }; delete m[pkg]; save({ appLimits: m }, "Limite tirado.") }} />}
            </span>
          </div>
        ))}
        <div><button type="button" className="btn small" onClick={() => setPick("limit")}>Juntar limite</button></div>
        <p className="food-sec">Dentro das apps</p>
        {SECTIONS.map(([k, l]) => {
          const v = (screen.sections || {})[k];
          return (
            <div key={k} className="acc-other">
              <span>{l}</span>
              <span className="inline-form">
                {v ? <><NumInput className="grams" min="1" step="5" value={v} onChange={x => { const n = Math.max(1, Math.round(Number(x) || 0)); if (n > v && !loose) return toast("Com o bloqueio a sério ligado, só podes baixar limites."); save({ sections: { ...screen.sections, [k]: n } }) }} aria-label={"Minutos por dia em " + l} /> min{loose && <DeleteButton label={"Tirar limite de " + l} onConfirm={() => { const m = { ...screen.sections }; delete m[k]; save({ sections: m }) }} />}</>
                  : <button type="button" className="btn small" onClick={() => save({ sections: { ...(screen.sections || {}), [k]: 30 } }, l + ": 30 min por dia.")}>Limitar</button>}
              </span>
            </div>
          );
        })}
        <p className="muted small" style={{ margin: 0 }}>Ao chegar ao limite, a Avida tira-te dos Reels ou dos Shorts; o resto da app continua a funcionar. Se uma atualização do Instagram ou do YouTube mudar o ecrã, a deteção pode falhar até ser ajustada.</p>
      </Card>

      <Card title="Bloqueio a sério" aside={screen.strict ? "ligado" : "desligado"}>
        <p className="muted small" style={{ margin: 0 }}>Enquanto houver limites ou foco ativos: a Avida não deixa abrir as definições que a desligam nem a desinstalar{st && st.admin ? "" : " (ativa o administrador em Ligar)"}, e para afrouxar qualquer coisa tens de pedir e esperar {UNLOCK_MINUTES} minutos.</p>
        {!screen.strict && <div><button type="button" className="btn primary small" onClick={() => save({ strict: true }, "Bloqueio a sério ligado.")}>Ligar bloqueio a sério</button></div>}
        {screen.strict && (loose ? (
          <>
            <p className="small" style={{ margin: 0 }}>Desbloqueado durante {UNLOCKED_MINUTES} minutos: já podes tirar limites, terminar o foco ou desligar.</p>
            <div className="btn-row">
              <button type="button" className="btn small ghost" onClick={async () => { await save({ strict: false }, "Bloqueio a sério desligado."); }}>Desligar bloqueio a sério</button>
              {st && st.admin && <button type="button" className="btn small ghost" onClick={async () => { await save({ strict: false }); try { await removeAdmin(); toast("Administrador desligado.") } catch (_) { toast("Desliga primeiro o bloqueio a sério.") } refresh() }}>Desligar administrador</button>}
            </div>
          </>
        ) : unlock.waiting ? (
          <p className="small" style={{ margin: 0 }}>Desbloqueio pedido. Faltam <b>{Math.ceil(unlock.left / 60000)} min</b>. Se mudares de ideias, é só não fazer nada.</p>
        ) : (
          <div><button type="button" className="btn small" onClick={() => { askUnlock(); setTick(x => x + 1); toast("Desbloqueio pedido: volta daqui a " + UNLOCK_MINUTES + " minutos.") }}>Pedir para desbloquear ({UNLOCK_MINUTES} min)</button></div>
        ))}
      </Card>

      <ScreenHistory />

      <AppPicker open={pick === "limit"} onClose={() => setPick(null)} title="Limitar que app?" onPick={a => save({ appLimits: { ...(screen.appLimits || {}), [a.package]: 60 }, labels: { ...(screen.labels || {}), [a.package]: a.label } }, a.label + ": 60 min por dia. Ajusta o valor.")} />
      <AppPicker open={pick === "focus"} onClose={() => setPick(null)} multiple selected={screen.focusApps || []} title="Apps permitidas no foco" onPick={(sel, apps) => {
        if (focusOn && !loose && sel.some(p => !(screen.focusApps || []).includes(p))) return toast("Durante o foco com bloqueio a sério só podes tirar apps da lista, não juntar.");
        save({ focusApps: sel, labels: { ...(screen.labels || {}), ...Object.fromEntries(apps.filter(a => sel.includes(a.package)).map(a => [a.package, a.label])) } }, "Lista do foco guardada.");
      }} />
    </>
  );
}

/** The last weeks of screen time saved to the account (also visible on the website). */
function ScreenHistory() {
  const d = useData();
  const list = d.screen.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 14);
  if (!list.length) return null;
  const max = Math.max(...list.map(x => x.minutes), 60);
  return (
    <Card title="Últimos dias">
      {list.map(x => <Bar key={x.id} label={new Date(x.date + "T12:00").toLocaleDateString("pt-PT", { weekday: "short", day: "numeric", month: "short" })} right={hm(x.minutes)} sub={(x.apps || []).slice(0, 3).map(a => a.label).join(", ")} value={x.minutes} max={max} tone="accent" />)}
    </Card>
  );
}
