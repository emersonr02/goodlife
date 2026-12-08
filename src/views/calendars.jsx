// Connecting calendars: the phone's calendar in the Android app, Google and Outlook on the website.
import { useEffect, useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useToast } from "../ui/Toast.jsx";
import { Ico } from "../ui/icons.jsx";
import { Sheet } from "../ui/kit.jsx";
import { DEVICE, GOOGLE, OUTLOOK, syncDevice, syncGoogle, syncOutlook, syncSource } from "../data/calendarSources.js";
import { deviceCalendarSupported, devicePrefs, setDevicePrefs, askCalendarAccess, deviceCalendars, publishPlan } from "../native/deviceCalendar.js";
import { googleAccount } from "../data/googleCalendar.js";
import { outlookConfigured, forgetOutlook } from "../data/outlookCalendar.js";
import { feedConfigured, feedUrl, webcalUrl, newToken, publishFeed, stopFeed } from "../data/calendarFeed.js";

const when = iso => { if (!iso) return ""; const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000); return m < 1 ? "agora mesmo" : m < 60 ? "há " + m + " min" : "há " + Math.round(m / 60) + " h" };
const result = (name, p) => name + ": " + (p.total === 0 ? "sem eventos nos próximos 3 meses." : p.total + " eventos" + (p.put.length || p.del.length ? ", " + (p.put.length + p.del.length) + " alterações." : ", tudo igual."));

function Row({ icon, name, status, children }) {
  return (
    <div className="cal-row">
      <span className="cal-ico"><Ico name={icon} size={22} /></span>
      <span className="cal-name"><b>{name}</b>{status && <span>{status}</span>}</span>
      <span className="cal-actions">{children}</span>
    </div>
  );
}

function DevicePicker({ open, onClose, onSaved }) {
  const [cals, setCals] = useState(null);
  const [ids, setIds] = useState(() => devicePrefs().ids);
  useEffect(() => { if (open && cals === null) deviceCalendars().then(setCals).catch(() => setCals([])) }, [open]);
  const chosen = id => (ids ? ids.includes(id) : (cals || []).find(c => c.id === id)?.visible);
  const toggle = id => { const base = ids || (cals || []).filter(c => c.visible).map(c => c.id); setIds(base.includes(id) ? base.filter(x => x !== id) : [...base, id]) };
  return (
    <Sheet open={open} onClose={onClose} title="Calendários do telemóvel">
      {cals === null ? <p className="muted">A ler os calendários…</p> : cals.length === 0 ? <p className="muted">Não há calendários neste telemóvel.</p> : (
        <div className="cal-pick">
          {cals.map(c => (
            <label key={c.id} className="cal-opt">
              <input type="checkbox" checked={!!chosen(c.id)} onChange={() => toggle(c.id)} />
              <span className="sw" style={c.color ? { background: c.color } : undefined} aria-hidden="true" />
              <span><b>{c.name}</b>{c.account && c.account !== c.name && <span>{c.account}</span>}</span>
            </label>
          ))}
        </div>
      )}
      <button type="button" className="btn primary lg" style={{ marginTop: 14 }} onClick={() => { setDevicePrefs({ ids }); onSaved() }}>Guardar</button>
    </Sheet>
  );
}

/** A link any calendar app can subscribe to: routine, payments, tasks and commitments. */
function FeedRow() {
  const d = useData();
  const toast = useToast();
  const token = d.config && d.config.feedToken;
  const can = !!(d.db && d.db.feed);
  const status = !can ? "Disponível quando usas a GoodLife com conta (não no modo de teste)" : !feedConfigured() ? "Precisa de uma configuração única (vê o guia em Ajustes)" : token ? "Ativo: o calendário atualiza-o sozinho, de poucas em poucas horas" : "Para o Google Calendar, Outlook ou iPhone verem a GoodLife sempre atualizada";
  async function on() {
    const t = newToken();
    if (!(await d.patch("config/main", { feedToken: t }))) return;
    const ok = await publishFeed({ ...d, config: { ...d.config, feedToken: t } });
    toast(ok ? "Link criado. Copia-o para o teu calendário." : "Não foi possível criar o link. Tenta de novo.");
  }
  async function copy() { try { await navigator.clipboard.writeText(feedUrl(token)); toast("Link copiado.") } catch (_) { toast(feedUrl(token)) } }
  return (
    <div className="cal-row">
      <span className="cal-ico"><Ico name="connect" size={22} /></span>
      <span className="cal-name"><b>Link de subscrição</b><span>{status}</span>{token && feedConfigured() && <span className="feed-url">{feedUrl(token)}</span>}</span>
      <span className="cal-actions">
        {can && feedConfigured() && !token && <button type="button" className="btn small" onClick={on}>Criar link</button>}
        {token && feedConfigured() && <><button type="button" className="btn small" onClick={copy}>Copiar</button><a className="btn ghost small" href={webcalUrl(token)}>Abrir no calendário</a><button type="button" className="btn ghost small" onClick={async () => { if (await stopFeed(d)) toast("Link desligado. Quem o tinha deixa de ver atualizações.") }}>Desligar</button></>}
      </span>
    </div>
  );
}

export function CalendarLinks({ onBusy }) {
  const d = useData();
  const toast = useToast();
  const [prefs, setPrefs] = useState(devicePrefs);
  const [picking, setPicking] = useState(false);
  const has = id => d.events.some(e => e.sourceId === id);

  async function run(label, fn) {
    onBusy(label);
    try { await fn() } catch (e) { toast(e && e.message && /[a-zà-ú]/i.test(e.message) && !/^Firebase/.test(e.message) ? e.message : "Não foi possível ligar ao calendário.") }
    onBusy("");
  }

  const device = () => run("A ler o calendário do telemóvel…", async () => {
    if (!prefs.on) {
      if (!(await askCalendarAccess())) { toast("Sem permissão para ler o calendário. Podes dar a permissão nas definições do Android."); return }
      setDevicePrefs({ on: true });
    }
    const p = await syncDevice(d);
    setPrefs(devicePrefs());
    toast(result("Telemóvel", p));
  });
  const deviceOff = () => run("A desligar…", async () => {
    await syncSource(d, DEVICE, []);
    setDevicePrefs({ on: false, last: "" });
    setPrefs(devicePrefs());
    toast("Calendário do telemóvel desligado.");
  });
  const publish = () => run("A pôr o plano no calendário…", async () => {
    const r = await publishPlan(d);
    setDevicePrefs({ publish: true });
    setPrefs(devicePrefs());
    toast((r.calendar.created ? "Criei o calendário GoodLife no telemóvel. " : "") + r.created + " eventos novos, " + r.removed + " removidos.");
  });
  const google = () => run("A ler o Google Calendar…", async () => toast(result("Google", await syncGoogle(d, true))));
  const outlook = () => run("A ler o Outlook…", async () => toast(result("Outlook", await syncOutlook(d, true))));
  const off = (src, extra) => run("A desligar…", async () => { await syncSource(d, src, []); extra && extra(); toast(src.name + " desligado.") });

  const native = deviceCalendarSupported();
  return (
    <div className="cal-links">
      {native && (
        <Row icon="phone" name="Calendário do telemóvel" status={prefs.on ? "Ligado, atualizado " + when(prefs.last) : "Google, Outlook e Samsung, tudo o que já vês no telemóvel"}>
          <button type="button" className="btn small" onClick={device}>{prefs.on ? "Atualizar" : "Ligar"}</button>
          {prefs.on && <button type="button" className="btn ghost small" onClick={() => setPicking(true)}>Escolher</button>}
          {prefs.on && <button type="button" className="btn ghost small" onClick={deviceOff}>Desligar</button>}
        </Row>
      )}
      {!native && (
        <Row icon="google" name="Google Calendar" status={has("google") ? "Ligado. Atualiza quando abrires a agenda no computador." : googleAccount() ? "Lê os calendários da tua conta Google" : "Disponível quando entras com a conta Google"}>
          <button type="button" className="btn small" onClick={google} disabled={!googleAccount()}>{has("google") ? "Atualizar" : "Ligar"}</button>
          {has("google") && <button type="button" className="btn ghost small" onClick={() => off(GOOGLE)}>Desligar</button>}
        </Row>
      )}
      {!native && (
        <Row icon="microsoft" name="Outlook" status={!outlookConfigured() ? "Precisa de uma configuração única (vê o guia em Ajustes)" : has("outlook") ? "Ligado" : "Conta Microsoft pessoal ou do trabalho"}>
          <button type="button" className="btn small" onClick={outlook} disabled={!outlookConfigured()}>{has("outlook") ? "Atualizar" : "Ligar"}</button>
          {has("outlook") && <button type="button" className="btn ghost small" onClick={() => off(OUTLOOK, forgetOutlook)}>Desligar</button>}
        </Row>
      )}
      {native && (
        <Row icon="addEvent" name="Pôr a GoodLife no calendário" status={prefs.publish ? "Treinos, pagamentos e compromissos dos próximos 14 dias, atualizados sozinhos" : "Os treinos e os pagamentos aparecem no teu calendário, num calendário GoodLife"}>
          <button type="button" className="btn small" onClick={publish}>{prefs.publish ? "Atualizar" : "Ativar"}</button>
          {prefs.publish && <button type="button" className="btn ghost small" onClick={() => { setDevicePrefs({ publish: false }); setPrefs(devicePrefs()); toast("Deixa de atualizar. Os eventos já criados ficam no calendário GoodLife.") }}>Parar</button>}
        </Row>
      )}
      <FeedRow />
      {native && <p className="muted small">Para veres o Outlook aqui, na app Outlook ativa Definições, a tua conta, Sincronizar calendários.</p>}
      {native && <DevicePicker key={String(picking)} open={picking} onClose={() => setPicking(false)} onSaved={() => { setPicking(false); device() }} />}
    </div>
  );
}
