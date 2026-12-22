import { APP_VERSION, applyUpdateNow, checkForUpdate, lastUpdateCheck } from "../native/liveUpdate.js";
import { StatusCard } from "../ui/StatusCard.jsx";
import { aiConfigured, aiUsage, pacificDay } from "../data/ai.js";
import { THEMES, getTheme, setTheme } from "../lib/theme.js";
import { getAuth } from "firebase/auth";
import { useEffect, useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useLatestWeight } from "../data/hooks.js";
import { useToast } from "../ui/Toast.jsx";
import { Card, Field, NumInput, PageHead } from "../ui/kit.jsx";
import { WEEKDAYS_SHORT } from "../lib/dates.js";
import { clone, money, num0, round2, toNum } from "../lib/format.js";
import { ACTIVITY, dailyTargets } from "../lib/nutrition.js";
import { downloadJson, exportAll, importAll } from "../lib/backup.js";
import { autoBackup, autoBackupState, backupName } from "../native/autoBackup.js";
import { wipeMoney } from "../lib/wipeMoney.js";
import { markExported } from "../ui/TestModeBar.jsx";
import { MoveTestData } from "./Setup.jsx";
import { NOTIFICATION_KINDS, notificationPrefs } from "../native/notifications.js";
import { isNative } from "../native/bridge.js";
import { BANK_APPS, bankAppOf } from "../lib/bankApps.js";
import { SECTIONS } from "./setup/SetupFlow.jsx";
import { Ico } from "../ui/icons.jsx";
import { bankStatus, openBankSettings, setExtraBankApps, skippedApps } from "../native/bankWatch.js";
import { iucEstimate, iucSchedule } from "../lib/iuc.js";
import { healthSupported, healthPrefs, setHealthPrefs, healthAvailability, askHealthAccess, syncHealth, openHealthSettings, sleepStatusText } from "../native/health.js";

const APK_URL = "https://github.com/emersonr02/goodlife/releases/latest";

function WipeButton({ onConfirm }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 4000); return () => clearTimeout(t) }, [armed]);
  return <button className={"btn" + (armed ? " danger" : "")} onClick={() => (armed ? onConfirm() : setArmed(true))}>{armed ? "Tocar de novo para apagar tudo" : "Apagar os dados de teste"}</button>;
}

function AndroidApp({ account }) {
  const toast = useToast();
  const [pwd, setPwd] = useState("");
  const [busy, setBusy] = useState(false);
  if (!account) return null;
  if (account.testMode) return (
    <Card title="Modo de teste" className="accent-border">
      <p className="muted small" style={{ margin: 0 }}>Os dados estão salvos só neste aparelho, sem conta nem Firebase. Para testar com os seus dados, importe o backup aqui embaixo.</p>
      <div className="inline-form">
        <button className="btn" onClick={account.leave}>Sair do modo de teste</button>
        <WipeButton onConfirm={account.wipe} />
      </div>
    </Card>
  );
  return (
    <Card title="App Android">
      {!isNative() && <p className="muted small" style={{ margin: 0 }}>Baixa a versão mais recente em <a href={APK_URL}>{APK_URL.replace("https://", "")}</a> (com a sessão do GitHub iniciada no celular). Cada nova versão instala-se por cima da anterior.</p>}
      {account.hasPassword
        ? <p className="sumline good" style={{ margin: 0 }}>No app Android entra com <strong>{account.email}</strong> e a senha que definiu. Os dados são os mesmos.</p>
        : (
          <form className="f" onSubmit={async e => {
            e.preventDefault();
            if (pwd.length < 8) return toast("Use pelo menos 8 caracteres.");
            setBusy(true);
            try { await account.linkPassword(pwd); toast("Senha definida. Já pode entrar no app Android."); setPwd("") }
            catch (err) { toast(err && err.code === "auth/requires-recent-login" ? "Por segurança, encerre a sessão, volte a entrar com Google e tente de novo." : err && err.code === "auth/operation-not-allowed" ? "Ative primeiro Email/Password no Firebase (Authentication → Sign-in method)." : "Não foi possível definir a senha.") }
            setBusy(false);
          }}>
            <p className="muted small" style={{ margin: 0 }}>O app Android entra com email e senha. Defina uma senha para <strong>{account.email}</strong>; fica ligada a esta conta e aos mesmos dados.</p>
            <Field label="Nova senha"><input type="password" autoComplete="new-password" minLength={8} value={pwd} onChange={e => setPwd(e.target.value)} /></Field>
            <div><button className="btn primary" type="submit" disabled={busy}>Definir senha</button></div>
          </form>
        )}
    </Card>
  );
}

function Appearance() {
  const [t, setT] = useState(getTheme());
  return (
    <Card title="Aparência">
      <div className="chipset small" role="group" aria-label="Tema">
        {THEMES.map(([k, l]) => <button key={k} type="button" aria-pressed={t === k} onClick={() => { setTheme(k); setT(k) }}>{l}</button>)}
      </div>
    </Card>
  );
}

function Notifications({ c, set }) {
  const prefs = notificationPrefs(c);
  return (
    <Card title="Lembretes" aside={isNative() ? "neste celular" : "só no app Android"}>
      <div className="checklist">
        {NOTIFICATION_KINDS.map(([k, l]) => (
          <label key={k} className="check"><input type="checkbox" checked={!!prefs[k]} onChange={e => set("notifications", { ...prefs, [k]: e.target.checked })} /> {l}</label>
        ))}
      </div>
    </Card>
  );
}

/** Last update check and a button to check now (only in the Android app). */
function UpdateLine() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState(lastUpdateCheck());
  const when = last && new Date(last.at).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  async function run() {
    setBusy(true);
    try {
      const v = await checkForUpdate({ loud: true });
      if (v) { toast("Versão " + v + " baixada. Aplicando…"); await applyUpdateNow() } else toast("Esta já é a versão mais recente.");
    } catch (e) { toast(e.message) }
    setLast(lastUpdateCheck()); setBusy(false);
  }
  return (
    <div className="update-line">
      <span className="muted small">{!last ? "Atualização ainda não verificada." : last.state === "error" ? "Última verificação (" + when + "): " + last.error : last.state === "ready" ? "Versão " + last.version + " baixada (" + when + "), entra ao reabrir." : "Atualizada (verificado " + when + ")."}</span>
      <button type="button" className="btn small" disabled={busy} onClick={run}>{busy ? "Procurando…" : "Procurar atualização"}</button>
    </div>
  );
}

/** Clears the money records after a backup file and typing APAGAR. */
function WipeMoney() {
  const d = useData();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [word, setWord] = useState("");
  const [busy, setBusy] = useState("");
  async function run() {
    setBusy("Criando o backup…");
    try {
      const data = await exportAll(d.db);
      await downloadJson(backupName().replace("avida-backup-", "avida-backup-antes-de-apagar-dinheiro-"), data);
      markExported();
    } catch (_) { setBusy(""); toast("Não foi possível criar o backup. Nada foi apagado."); return }
    setBusy("Apagando…");
    try {
      const n = await wipeMoney(d.db, d.config, (k, t) => setBusy("Apagando " + k + " de " + t + "…"));
      toast("Dados de dinheiro apagados (" + n + " registros). O backup foi baixado.");
      setOpen(false); setWord("");
    } catch (_) { toast("A exclusão parou no meio. Tente de novo.") }
    setBusy("");
  }
  return (
    <Card title="Apagar dados de dinheiro">
      <p className="muted small" style={{ margin: 0 }}>Apaga movimentos, dívidas, reservas, metas de dinheiro, outras contas, orçamento, salário e meta de poupança. A lista de desejos fica. Antes, um backup completo é baixado.</p>
      {!open ? <div><button type="button" className="btn" onClick={() => setOpen(true)}>Apagar dados de dinheiro</button></div> : busy ? <p className="muted" role="status">{busy}</p> : (
        <div className="inline-form">
          <label className="fld">Digite APAGAR para confirmar<input type="text" autoCapitalize="characters" value={word} onChange={e => setWord(e.target.value)} /></label>
          <button type="button" className="btn danger" disabled={word.trim().toUpperCase() !== "APAGAR"} onClick={run}>Apagar</button>
          <button type="button" className="btn ghost" onClick={() => { setOpen(false); setWord("") }}>Cancelar</button>
        </div>
      )}
    </Card>
  );
}

/** Redo the questions of one section: review the saved answers or start blank. */
export function GuidedSetup() {
  const [sel, setSel] = useState(null);
  const cur = SECTIONS.find(x => x[0] === sel);
  return (
    <Card title="Refazer com perguntas">
      <p className="muted small" style={{ margin: 0 }}>Responda de novo só a parte que mudou. O app recalcula metas, plano, orçamento ou rotina.</p>
      <div className="more-grid">
        {SECTIONS.map(([id, label, icon]) => <button key={id} type="button" className="more-item" aria-pressed={sel === id} onClick={() => setSel(sel === id ? null : id)}><Ico name={icon} /><span>{label}</span></button>)}
      </div>
      {cur && (
        <div className="redo-pick">
          <a className="btn" href={"#configurar/" + cur[0]}><b>Revisar respostas</b><span>As perguntas vêm com o que já está salvo.</span></a>
          <a className="btn" href={"#configurar/" + cur[0] + ",zero"}><b>Começar do zero</b><span>Perguntas em branco. Só muda o que for salvo no fim.</span></a>
        </div>
      )}
    </Card>
  );
}

/** A long settings section, closed until it is needed. */
function Fold({ title, hint, children }) {
  return (
    <details className="fold">
      <summary><span><b>{title}</b>{hint && <span>{hint}</span>}</span></summary>
      <div className="fold-body">{children}</div>
    </details>
  );
}

/** Sleep, steps and weight from the watch, through Health Connect (Android app only). */
function Watch() {
  const d = useData();
  const toast = useToast();
  const [p, setP] = useState(healthPrefs);
  const [busy, setBusy] = useState("");
  if (!healthSupported()) return (
    <Card title="Relógio">
      <p className="muted small" style={{ margin: 0 }}>No app Android, a Avida lê do Health Connect o sono, os passos e o peso que o relógio já mede (Zepp, Samsung Health, Google Fit).</p>
    </Card>
  );
  async function connect() {
    setBusy("Ligando…");
    try {
      const av = await healthAvailability();
      if (av !== "Available") { toast(av === "NotInstalled" ? "Instale ou atualize o Health Connect na Play Store e volte a tentar." : "Este celular não suporta o Health Connect."); setBusy(""); return }
      if (!p.on && !(await askHealthAccess())) { toast("Sem permissão. Conceda em Health Connect, Permissões de apps, Avida."); setBusy(""); return }
      setHealthPrefs({ on: true });
      setBusy("Lendo o relógio…");
      const r = await syncHealth(d);
      setP(healthPrefs());
      toast(r.nights + r.steps + r.weights ? sleepStatusText(r.sleep) + " Lido: " + r.nights + " noites, " + r.steps + " dias de passos, " + r.weights + " pesos." : "Ligado, mas o Health Connect ainda não tem dados. Confirme que o app do relógio compartilha com ele.");
    } catch (_) { toast("Não foi possível ler o Health Connect.") }
    setBusy("");
  }
  const ago = p.last ? Math.round((Date.now() - new Date(p.last).getTime()) / 60000) : null;
  return (
    <Card title="Relógio" aside="Health Connect">
      <p className="muted small" style={{ margin: 0 }}>O sono, os passos e o peso que o relógio mede entram sozinhos sempre que abre o app. O que escrever à mão nunca é substituído; o palpite de um toque pela rotina, sim.</p>
      {p.on && p.sleep && <p className="small" style={{ margin: 0 }}>{sleepStatusText(p.sleep)}</p>}
      {p.on && p.sleep && p.sleep.allowed === false && <div><button type="button" className="btn small" onClick={async () => { try { await askHealthAccess(); await syncHealth(d); setP(healthPrefs()) } catch (_) { toast("Não foi possível pedir a permissão.") } }}>Pedir acesso ao sono</button></div>}
      {p.on && <p className="small" style={{ margin: 0 }}>Ligado{ago != null ? ", atualizado " + (ago < 1 ? "agora mesmo" : ago < 60 ? "há " + ago + " min" : "há " + Math.round(ago / 60) + " h") : ""}.</p>}
      <div className="inline-form">
        <button className="btn primary" onClick={connect} disabled={!!busy}>{busy || (p.on ? "Atualizar agora" : "Ligar ao Health Connect")}</button>
        {p.on && <button className="btn ghost" onClick={openHealthSettings}>Permissões</button>}
        {p.on && <button className="btn ghost" onClick={() => { setHealthPrefs({ on: false }); setP(healthPrefs()) }}>Desligar</button>}
      </div>
      <details className="guide">
        <summary>Relógio Amazfit (Zepp)</summary>
        <p>No app Zepp: Perfil, Adicionar contas, Health Connect, e ative Sono, Passos e Peso. Depois toca em Ligar aqui.</p>
      </details>
    </Card>
  );
}

/** Payments from bank notifications (Android app only, off until allowed in Android settings). */
function BankNotifications() {
  const d = useData();
  const [st, setSt] = useState({ supported: false, enabled: false });
  const extra = (d.config && d.config.bankExtraPkgs) || [];
  const skipped = skippedApps().filter(p => !extra.includes(p) && bankAppOf(p) === null);
  async function setExtra(list) { if (await d.patch("config/main", { bankExtraPkgs: list })) setExtraBankApps(list) }
  useEffect(() => {
    bankStatus().then(setSt);
    const on = () => { if (document.visibilityState === "visible") bankStatus().then(setSt) };
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);
  if (!st.supported) return null;
  return (
    <Card title="Gastos das notificações do banco" aside={st.enabled ? "ligado" : "desligado"}>
      <p className="muted small" style={{ margin: 0 }}>Quando o banco, o MB WAY ou o Revolut avisam de um pagamento, a Avida propõe o gasto no Hoje, já com a categoria. Só ficam salvas neste celular as notificações com um valor em euros, e nada é registrado sem o seu toque.</p>
      <div className="inline-form">
        <button className="btn primary" onClick={openBankSettings}>{st.enabled ? "Gerenciar acesso" : "Dar acesso às notificações"}</button>
      </div>
      {!st.enabled && <p className="muted small" style={{ margin: 0 }}>Na tela que abre, ative a Avida e confirme. Volte aqui depois.</p>}
      <p className="muted small" style={{ margin: 0 }}>Só contam os apps de bancos e carteiras ({BANK_APPS.map(([n]) => n).join(", ")}). Mensagens de outros apps, mesmo com "paguei" e um valor, são ignoradas.</p>
      {skipped.length > 0 && (
        <div className="stack" style={{ gap: 6 }}>
          <p className="small" style={{ margin: 0 }}>Apps fora da lista que mostraram algo parecido com um pagamento. Aceite só o do seu banco:</p>
          {skipped.map(p => <div key={p} className="inline-form"><code className="small">{p}</code><button type="button" className="btn small" onClick={() => setExtra([...extra, p])}>Aceitar</button></div>)}
        </div>
      )}
      {extra.length > 0 && (
        <div className="stack" style={{ gap: 6 }}>
          <p className="small" style={{ margin: 0 }}>Aceitos à mão:</p>
          {extra.map(p => <div key={p} className="inline-form"><code className="small">{p}</code><button type="button" className="btn small ghost" onClick={() => setExtra(extra.filter(x => x !== p))}>Remover</button></div>)}
        </div>
      )}
    </Card>
  );
}

const MONTH_NAMES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
/** The car: data from the registration certificate, the IUC estimate and when it is paid. */
function Car({ c, set }) {
  const car = c.car || {};
  const up = (k, v) => set("car", { ...car, [k]: v });
  const est = car.firstReg ? iucEstimate(car) : null;
  const y = new Date().getFullYear();
  const reg = Number(String(car.firstReg || "").slice(5, 7));
  const when = est && !est.error && est.total > 0 ? [y, y + 1].map(yy => yy + ": " + iucSchedule(est.total, yy, reg).map(p => MONTH_NAMES[p.month - 1] + " (" + money(p.amount) + ")").join(" e ")) : [];
  return (
    <Card title="Carro" aside="IUC estimado">
      <p className="muted small" style={{ margin: 0 }}>Os dados estão no certificado de matrícula (DUA): data da 1.ª matrícula, cilindrada (P.1) e CO2 (V.7).</p>
      <div className="row">
        <Field label="1.ª matrícula"><input type="month" value={car.firstReg || ""} onChange={e => up("firstReg", e.target.value)} /></Field>
        <Field label="Combustível"><select value={car.fuel || "gasolina"} onChange={e => up("fuel", e.target.value)}>
          <option value="gasolina">Gasolina</option><option value="gasoleo">Gasóleo</option><option value="hibrido">Híbrido (gasolina)</option><option value="gpl">GPL</option><option value="eletrico">Elétrico</option>
        </select></Field>
      </div>
      {car.fuel !== "eletrico" && (
        <div className="row">
          <Field label="Cilindrada (cm³)"><NumInput step="1" min="0" value={car.cc} onChange={v => up("cc", v)} /></Field>
          {(car.firstReg || "") >= "2007-07" && <Field label="CO2 (g/km)"><NumInput step="1" min="0" value={car.co2} onChange={v => up("co2", v)} /></Field>}
          {(car.firstReg || "") >= "2007-07" && <Field label="Medição"><select value={car.co2Std || "WLTP"} onChange={e => up("co2Std", e.target.value)}><option value="WLTP">WLTP (desde 2018/2019)</option><option value="NEDC">NEDC (mais antigos)</option></select></Field>}
        </div>
      )}
      {est && est.error && <p className="muted small" style={{ margin: 0 }}>{est.error}</p>}
      {est && !est.error && (
        <div className="iuc">
          <div className="iuc-total"><span>IUC por ano</span><b className="num">{est.exempt ? "Isento" : money(est.total)}</b></div>
          {est.parts.map(p => <div key={p.label} className="iuc-part"><span>{p.label}</span><span className="num">{money(p.amount)}</span></div>)}
          {est.note && <p className="muted small" style={{ margin: 0 }}>{est.note}</p>}
          {when.map(w => <p key={w} className="small" style={{ margin: 0 }}>Pagamento em {w}</p>)}
          <p className="muted small" style={{ margin: 0 }}>Estimativa com as tabelas de 2026 e o novo calendário (Decreto-Lei 161/2026). Entra sozinha nas Contas do mês e na previsão. O valor certo é o da nota de cobrança das Finanças.</p>
        </div>
      )}
    </Card>
  );
}

/** The Gemini assistant: status, the account id the bridge must allow, and the one-time setup. */
const KIND_NAMES = { parse: "frases", photo: "fotos", label: "rótulos", ask: "perguntas", coach: "análises" };
function AiUsageLine() {
  const u = aiUsage();
  const today = u[pacificDay()] || { total: 0 };
  const week = Object.entries(u).filter(([k]) => k > pacificDay(new Date(Date.now() - 7 * 864e5))).reduce((a, [, v]) => a + v.total, 0);
  const parts = Object.keys(KIND_NAMES).filter(k => today[k]).map(k => today[k] + " " + KIND_NAMES[k]);
  return (
    <div className="ai-usage">
      <p style={{ margin: 0 }}><b className="num">{today.total}</b> pedidos à IA hoje{parts.length ? " (" + parts.join(", ") + ")" : ""}{today.failed ? ", " + today.failed + " com erro" : ""}. <span className="muted">{week} nos últimos 7 dias.</span></p>
      <p className="muted small" style={{ margin: 0 }}>Contado neste celular. O dia do Gemini recomeça à meia-noite da Califórnia (8h ou 9h em Portugal). Os limites exatos da sua chave estão em aistudio.google.com, em Usage e Rate limit.</p>
    </div>
  );
}

function AiSetup() {
  const toast = useToast();
  let uid = "";
  try { const u = getAuth().currentUser; uid = u ? u.uid : "" } catch (_) { uid = "" }
  const on = aiConfigured();
  return (
    <Card title="Assistente com Gemini" aside={on ? "ligado" : "por ligar"}>
      <p className="muted small" style={{ margin: 0 }}>Registre por frase ou por foto (prato e recibo) e responda a perguntas sobre os seus números. A IA propõe e você confirma; os cálculos continuam sendo do app. Paga-se com os créditos do Google Cloud que vêm com o Google AI Pro, e a chave fica só na ponte, nunca no app.</p>
      {on && <AiUsageLine />}
      {uid && <div className="inline-form"><span className="muted small">O seu id de conta: <code>{uid}</code></span><button type="button" className="btn small ghost" onClick={async () => { try { await navigator.clipboard.writeText(uid); toast("Id copiado.") } catch (_) { toast("Não deu para copiar.") } }}>Copiar</button></div>}
      <details className="guide">
        <summary>Ligar a IA (configuração única)</summary>
        <ol>
          <li>Com a conta Google da assinatura AI Pro, abra developers.google.com/profile, crie o perfil do Google Developer Program e ative os benefícios do AI Pro.</li>
          <li>Em console.cloud.google.com cria uma conta de faturamento (pede cartão, mas os créditos gastam-se primeiro) e, em Faturamento, Orçamentos e alertas, um orçamento de 10 dólares com aviso a 50% e 90%.</li>
          <li>Em aistudio.google.com reclama os créditos mensais e crie uma chave da API (Get API key) no projeto que tem o faturamento. Não cole em nenhum outro lugar.</li>
          <li>Em dash.cloudflare.com, Workers e Pages, crie um Worker chamado avida-ai e cole o código do arquivo worker/ai.js do repositório. Publique.</li>
          <li>No Worker, em Configurações, Variáveis e segredos, crie o segredo GEMINI_API_KEY com a chave e o segredo ALLOWED_UIDS com o seu id de conta (acima).</li>
          <li>Copie o endereço do Worker e, no GitHub, em Settings, Secrets and variables, Actions, Variables, crie AI_URL com esse endereço. A próxima versão do app já traz a IA.</li>
        </ol>
      </details>
    </Card>
  );
}

function Calendars() {
  return (
    <Card title="Calendários" aside="conexões na Agenda">
      <p className="muted small" style={{ margin: 0 }}>A Agenda junta os seus compromissos à rotina: avisa quando um choca com o treino, encontra espaço para as tarefas e lembre-se 15 minutos antes.</p>
      <div><a className="btn" href="#agenda">Abrir a Agenda</a></div>
      <details className="guide">
        <summary>No celular Android</summary>
        <p>Para a Avida pôr os treinos e os pagamentos no seu Google Calendar (e não só no celular), crie primeiro em calendar.google.com um calendário chamado Avida; depois, na Agenda, toque em Ativar em "Pôr a Avida no calendário". Sem ele, o app cria um calendário só no celular.</p>
        <p>Na Agenda, toque em Ligar no Calendário do celular e aceite a permissão. Entram todos os calendários que já vê no celular: Google, Samsung e Outlook. Para o Outlook aparecer, no app Outlook abre Configurações, toque na sua conta e ative Sincronizar calendários.</p>
      </details>
      <details className="guide">
        <summary>Google Calendar no computador (configuração única)</summary>
        <ol>
          <li>Abra console.cloud.google.com com a mesma conta do Firebase e escolha o projeto da Avida.</li>
          <li>Em APIs e serviços, Biblioteca, procure Google Calendar API e toque em Ativar.</li>
          <li>Em Google Auth Platform, Público-alvo, confirme Externo e Em produção (em teste, o acesso caduca ao fim de 7 dias).</li>
          <li>Em Acesso a dados, adiciona os âmbitos calendar.calendarlist.readonly e calendar.events.readonly. Ignore o pedido de verificação.</li>
          <li>Entre na Avida com a conta Google e, na Agenda, toque em Ligar no Google Calendar. Se aparecer "A Google não validou este app", toque em Avançadas e continua.</li>
        </ol>
      </details>
      <details className="guide">
        <summary>Link de assinatura (configuração única, gratuita)</summary>
        <ol>
          <li>Crie uma conta gratuita em dash.cloudflare.com.</li>
          <li>Em Workers e Pages, crie um Worker chamado goodlife-feed e cole o código do arquivo worker/feed.js do repositório. Publique.</li>
          <li>Copie o endereço do Worker (termina em workers.dev) e, no GitHub, em Settings, Secrets and variables, Actions, Variables, crie FEED_URL com esse endereço.</li>
          <li>Publique as regras novas do Firestore (o envio automático do Firebase faz isso).</li>
          <li>Na Agenda, toque em Criar link e cole no Google Calendar em Outros calendários, A partir de URL.</li>
        </ol>
      </details>
      <details className="guide">
        <summary>Outlook no computador (configuração única)</summary>
        <ol>
          <li>Em entra.microsoft.com (precisa de uma conta Azure gratuita), Registros de aplicações, crie um registro novo: contas pessoais e de organizações.</li>
          <li>Em Autenticação, adiciona a plataforma Aplicação de página única com o endereço do site seguido de oauth-ms.html.</li>
          <li>Em Permissões da API, adiciona Microsoft Graph, Calendars.Read (delegada).</li>
          <li>Copie o ID da aplicação (cliente) e, no GitHub, em Settings, Secrets and variables, Actions, Variables, crie MS_CLIENT_ID com esse valor. O próximo envio do site já traz o Outlook.</li>
        </ol>
        <p>Sem isto, exporte o calendário do Outlook como arquivo .ics e importe na Agenda.</p>
      </details>
    </Card>
  );
}

const DEFICITS = [[0, "Manter o peso"], [250, "Perder devagar (~0,25 kg/semana)"], [500, "Perder (~0,5 kg/semana)"], [750, "Perder depressa (~0,75 kg/semana)"]];
const CARBS = [[0.2, "Baixo em carboidratos (20%)"], [0.3, "Moderado (30%)"], [0.45, "Normal (45%)"]];

function ListField({ label, value, onChange }) {
  const [text, setText] = useState((value || []).join(", "));
  return <Field label={label + " (separados por vírgula)"} wide><input type="text" value={text} onChange={e => { setText(e.target.value); onChange(e.target.value.split(",").map(s => s.trim()).filter(Boolean)) }} /></Field>;
}

function Profile({ c, set }) {
  const p = c.profile || {};
  const setP = (k, v) => set("profile", { ...p, [k]: v });
  const w = useLatestWeight();
  const t = w ? dailyTargets({ ...p, heightCm: toNum(p.heightCm), activity: toNum(p.activity), deficit: toNum(p.deficit ?? 500) }, w.kg) : null;
  return (
    <Card title="Perfil e alimentação" aside="usado para a meta de calorias">
      <div className="row">
        <Field label="Sexo"><select value={p.sex || "m"} onChange={e => setP("sex", e.target.value)}><option value="m">Masculino</option><option value="f">Feminino</option></select></Field>
        <Field label="Data de nascimento"><input type="date" value={p.birthDate || ""} onChange={e => setP("birthDate", e.target.value)} /></Field>
        <Field label="Altura (cm)"><NumInput step="1" min="120" max="230" value={p.heightCm} onChange={v => setP("heightCm", v)} /></Field>
        <Field label="Peso-alvo (kg)"><NumInput step="0.5" min="30" value={p.targetKg ?? p.goalWeight} onChange={v => set("profile", { ...p, targetKg: v, goalWeight: v })} /></Field>
      </div>
      <div className="row">
        <Field label="Atividade no dia a dia (sem o treino)"><select value={p.activity || 1.35} onChange={e => setP("activity", Number(e.target.value))}>{ACTIVITY.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
        <Field label="Objetivo"><select value={p.deficit ?? 500} onChange={e => setP("deficit", Number(e.target.value))}>{(DEFICITS.some(([v]) => v === Number(p.deficit ?? 500)) ? DEFICITS : [...DEFICITS, [Number(p.deficit), (p.deficit < 0 ? "Ganhar peso (" + -p.deficit : "Perder peso (" + p.deficit) + " kcal por dia, da configuração guiada)"]].sort((a, b) => a[0] - b[0])).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
        <Field label="Carboidratos"><select value={p.carbShare ?? 0.3} onChange={e => setP("carbShare", Number(e.target.value))}>{CARBS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
        <Field label="Proteína (g por kg)"><NumInput step="0.1" min="1" max="3" value={p.proteinPerKg ?? 2} onChange={v => setP("proteinPerKg", v)} /></Field>
      </div>
      {t ? <p className="sumline good" style={{ margin: 0 }}>Com {w.kg} kg: metabolismo em repouso {num0(t.bmr)} kcal, gasto sem treino {num0(t.base)} kcal. Meta num dia sem treino: <strong>{num0(t.kcal)} kcal</strong>, proteína {t.protein} g, carboidratos {t.carbs} g, gordura {t.fat} g, água {(t.waterMl / 1000).toFixed(1).replace(".", ",")} L. Nos dias de treino a meta sobe com as calorias do treino.</p>
        : <p className="muted small" style={{ margin: 0 }}>Preencha a data de nascimento e a altura, e registre um peso em Saúde, para ver a sua meta.</p>}
    </Card>
  );
}

function Budget({ c, set }) {
  const sp = toNum(c.householdSplit) || 1;
  const lines = c.budget || [];
  const setLine = (i, patch) => set("budget", lines.map((b, j) => j === i ? { ...b, ...patch } : b));
  const lineAmount = b => b.splitBy ? toNum(b.sharedTotal) / sp : toNum(b.amount);
  const spend = lines.reduce((a, b) => a + lineAmount(b), 0);
  const inc = toNum(c.monthlyIncome), tgt = toNum(c.savingsTarget), rest = inc - spend - tgt;
  return (
    <>
      <Card title="Rendimento e metas">
        <div className="row">
          <Field label="Salário líquido (€)"><NumInput step="0.01" min="0" value={c.monthlyIncome} onChange={v => set("monthlyIncome", v)} /></Field>
          <Field label="Meta mensal de poupança e investimento (€)"><NumInput step="0.01" min="0" value={c.savingsTarget} onChange={v => set("savingsTarget", v)} /></Field>
          <Field label="Pessoas a dividir as despesas da casa"><NumInput step="1" min="1" max="10" value={c.householdSplit} onChange={v => set("householdSplit", v)} /></Field>
          <Field label="Dia do salário"><NumInput step="1" min="1" max="31" value={c.salaryDay} onChange={v => set("salaryDay", v)} /></Field>
          <Field label="O mês das contas começa"><select value={c.cycleStart || "salary"} onChange={e => set("cycleStart", e.target.value)}><option value="salary">No dia do salário</option><option value="month">No dia 1</option></select></Field>
        </div>
        <div className={"sumline " + (rest >= 0 ? "good" : "bad")}>Gastos previstos <strong className="num">{money(spend)}</strong> + meta <strong className="num">{money(tgt)}</strong> = <strong className="num">{money(spend + tgt)}</strong> de {money(inc)}. {rest >= 0 ? "Ficam " + money(rest) + " por atribuir." : "Faltam " + money(-rest) + ": corte numa categoria ou baixe a meta."}</div>
      </Card>
      <Card title="Orçamento" aside="numa despesa compartilhada, escreva o total da casa">
        <div className="ed">
          {lines.map((b, i) => (
            <div className="ed-row" key={i}>
              <label className="wide2">Categoria<input type="text" maxLength={50} value={b.cat} onChange={e => setLine(i, { cat: e.target.value })} /></label>
              {b.splitBy
                ? <><label>Total da casa (€)<input type="number" step="0.01" min="0" value={b.sharedTotal ?? ""} onChange={e => setLine(i, { sharedTotal: e.target.value })} /></label><label>A sua parte<input type="text" disabled value={money(toNum(b.sharedTotal) / sp)} /></label></>
                : <label>Valor por mês (€)<input type="number" step="0.01" min="0" value={b.amount ?? ""} onChange={e => setLine(i, { amount: e.target.value })} /></label>}
              {b.fixed && <label>Dia de pagamento<input type="number" min="1" max="31" value={b.payDay ?? ""} onChange={e => setLine(i, { payDay: e.target.value })} placeholder="—" /></label>}
              <div className="checks">
                <label className="check"><input type="checkbox" checked={!!b.fixed} onChange={e => setLine(i, { fixed: e.target.checked })} /> Gasto fixo</label>
                <label className="check"><input type="checkbox" checked={!!b.splitBy} onChange={e => e.target.checked ? setLine(i, { splitBy: sp, sharedTotal: round2(toNum(b.amount) * sp) }) : setLine(i, { splitBy: undefined, sharedTotal: undefined, amount: round2(toNum(b.sharedTotal) / sp) })} /> Compartilhada ÷{sp}</label>
              </div>
              <div className="end"><button type="button" className="btn icon" onClick={() => set("budget", lines.filter((_, j) => j !== i))}>Remover</button></div>
            </div>
          ))}
          <div><button type="button" className="btn" onClick={() => set("budget", [...lines, { cat: "", amount: 0 }])}>Adicionar categoria</button></div>
          <p className="muted small" style={{ margin: 0 }}>Conta noutra moeda: escreva o valor no nome, como «Terreno (R$ 700)». O valor em euros passa a acompanhar o câmbio do dia, e no dia em que paga fica registrado ao câmbio desse dia.</p>
        </div>
        <ListField label="Tipos de entrada" value={c.incomeCategories} onChange={v => set("incomeCategories", v)} />
        <ListField label="Destinos de investimento" value={c.investAssets} onChange={v => set("investAssets", v)} />
      </Card>
    </>
  );
}

function TrainingPlan({ c, set }) {
  const plan = c.workoutPlan || [];
  const gd = c.gymDays || [1, 2, 3, 4, 5];
  const setDay = (i, patch) => set("workoutPlan", plan.map((d, j) => j === i ? { ...d, ...patch } : d));
  const setEx = (i, k, patch) => setDay(i, { exercises: plan[i].exercises.map((e, j) => j === k ? { ...e, ...patch } : e) });
  return (
    <Card title="Treino" aside="reps aceita intervalos, ex.: 8–10">
      <div><span className="muted small">Dias de ginásio</span>
        <div className="wd">{[1, 2, 3, 4, 5, 6, 0].map(n => <button key={n} type="button" aria-pressed={gd.includes(n)} onClick={() => { const w = gd.includes(n) ? gd.filter(x => x !== n) : [...gd, n]; if (w.length) set("gymDays", w.sort()) }}>{WEEKDAYS_SHORT[n]}</button>)}</div>
      </div>
      <div className="ed">
        {plan.map((d, i) => (
          <div className="ed-row col" key={i}>
            <div className="mrow"><label className="grow">Dia {i + 1}<input type="text" maxLength={40} value={d.name} onChange={e => setDay(i, { name: e.target.value })} /></label><button type="button" className="btn icon" onClick={() => set("workoutPlan", plan.filter((_, j) => j !== i))}>Remover dia</button></div>
            {(d.exercises || []).map((e, k) => (
              <div className="ex-row plan" key={k}>
                <input type="text" maxLength={60} aria-label="Exercício" value={e.name} onChange={ev => setEx(i, k, { name: ev.target.value })} />
                <input type="number" min="1" max="10" aria-label="Séries" value={e.sets} onChange={ev => setEx(i, k, { sets: ev.target.value })} />
                <input type="text" maxLength={14} aria-label="Repetições" value={e.reps} onChange={ev => setEx(i, k, { reps: ev.target.value })} />
                <button type="button" className="del" aria-label="Remover exercício" onClick={() => setDay(i, { exercises: d.exercises.filter((_, j) => j !== k) })}>×</button>
              </div>
            ))}
            <div><button type="button" className="btn" onClick={() => setDay(i, { exercises: [...(d.exercises || []), { name: "", sets: 3, reps: "10–12" }] })}>Adicionar exercício</button></div>
          </div>
        ))}
        <div><button type="button" className="btn" onClick={() => set("workoutPlan", [...plan, { name: "", exercises: [{ name: "", sets: 3, reps: "10–12" }] }])}>Adicionar dia</button></div>
      </div>
    </Card>
  );
}

function clean(c) {
  const sp = Math.max(1, Math.round(toNum(c.householdSplit) || 1));
  const out = { ...c, householdSplit: sp, monthlyIncome: round2(toNum(c.monthlyIncome)), savingsTarget: round2(toNum(c.savingsTarget)) };
  if (c.salaryDay !== undefined && c.salaryDay !== "") out.salaryDay = Math.min(31, Math.max(1, Math.round(toNum(c.salaryDay)) || 1));
  // Lines, plan days and the profile keep every field they had (area, ids, rest times,
  // goal, pace…); only the edited numbers are normalised.
  out.budget = (c.budget || []).filter(b => String(b.cat || "").trim()).map(b => {
    const o = { ...b, cat: String(b.cat).trim() };
    delete o.payDay; delete o.splitBy; delete o.sharedTotal; delete o.fixed;
    if (b.fixed) { o.fixed = true; if (toNum(b.payDay)) o.payDay = Math.min(31, Math.max(1, Math.round(toNum(b.payDay)))) }
    if (b.splitBy) { o.splitBy = sp; o.sharedTotal = round2(toNum(b.sharedTotal)); o.amount = round2(o.sharedTotal / sp) } else o.amount = round2(toNum(b.amount));
    return o;
  });
  out.workoutPlan = (c.workoutPlan || []).filter(d => String(d.name || "").trim()).map(d => ({ ...d, name: String(d.name).trim(), exercises: (d.exercises || []).filter(e => String(e.name || "").trim()).map(e => ({ ...e, name: String(e.name).trim(), sets: Math.max(1, Math.round(toNum(e.sets)) || 3), reps: String(e.reps || "").trim() })) }));
  if (c.profile) {
    const p = c.profile;
    const target = toNum(p.targetKg ?? p.goalWeight) || null;
    out.profile = { ...p, sex: p.sex || "m", birthDate: p.birthDate || "", heightCm: toNum(p.heightCm) || null, targetKg: target, goalWeight: target, activity: toNum(p.activity) || 1.35, deficit: toNum(p.deficit ?? 500), carbShare: toNum(p.carbShare ?? 0.3), proteinPerKg: toNum(p.proteinPerKg) || 2 };
  }
  delete out.habits;
  return out;
}

/** The APK's build number (versionName 1.0.<n>), or "" on the website. */
async function apkBuild() {
  try {
    const { Capacitor } = await import("@capacitor/core");
    if (!Capacitor.isNativePlatform()) return "";
    const info = await (await import("@capacitor/app")).App.getInfo();
    return String(info.version || "").split(".").pop() || info.build || "";
  } catch (_) { return "" }
}

function BackupCard({ busy, setBusy, onSignOut }) {
  const d = useData();
  const toast = useToast();
  const [auto, setAuto] = useState(autoBackupState());
  const native = isNative();
  const when = iso => (iso ? new Date(iso).toLocaleDateString("pt-BR", { day: "numeric", month: "short" }) + " às " + new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "");
  return (
    <Card title="Conta e cópias de segurança">
      <p className="muted small" style={{ margin: 0 }}>Sessão iniciada como <strong>{d.user && (d.user.email || d.user.name)}</strong>.</p>
      {native && (
        <p className="small" style={{ margin: 0 }}>
          {auto.at ? <>Última cópia automática: <b>{when(auto.at)}</b>, {auto.count} registros, {auto.where === "app" ? "dentro do app (sem acesso à pasta Documentos)" : "na pasta Documentos/Avida do celular"}.</> : "Ainda sem cópia automática."}
          {" "}Uma por semana, ficam as últimas 8.{auto.error ? " A última tentativa falhou: " + auto.error : ""}
        </p>
      )}
      {busy ? <p className="muted">{busy}</p> : (
        <>
          <MoveTestData />
          <label className="btn" style={{ cursor: "pointer", alignSelf: "flex-start" }}>Restaurar uma cópia (.json)<input type="file" accept="application/json,.json" style={{ display: "none" }} onChange={async e => {
            const f = e.target.files[0]; if (!f) return;
            e.target.value = "";
            if (!window.confirm("Restaurar esta cópia? Os registros dela substituem os que têm o mesmo id; o que foi criado depois da cópia continua.")) return;
            setBusy("Importando…");
            try { const n = await importAll(d.db, f, (k, t) => setBusy("Importando " + k + " de " + t + "…")); toast(n + " registros restaurados.") }
            catch (err) { toast(err && err.message === "invalid" ? "Esse arquivo não é uma cópia da Avida." : "A restauração parou no meio. Tente de novo: o que já entrou não é duplicado.") }
            setBusy("");
          }} /></label>
          <p className="muted small" style={{ margin: 0 }}>Restaurar junta a cópia com os dados atuais: nada é apagado.</p>
          <div className="inline-form">
            <button className="btn" onClick={async () => { setBusy("Preparando a cópia…"); try { const data = await exportAll(d.db); await downloadJson(backupName(), data); markExported(); toast("Cópia criada (" + Object.keys(data.docs).length + " registros).") } catch (_) { toast("Não foi possível criar a cópia.") } setBusy("") }}>Exportar backup</button>
            {native && <button className="btn ghost" onClick={async () => { setBusy("Salvando em Documentos/Avida…"); const r = await autoBackup(d.db, { force: true }); setAuto(autoBackupState()); setBusy(""); toast(r ? "Cópia salva em " + (r.where === "app" ? "dentro do app" : "Documentos/Avida") + "." : "Não foi possível salvar a cópia.") }}>Salvar cópia agora</button>}
            {onSignOut && <button className="btn" onClick={onSignOut}>Sair da conta</button>}
          </div>
        </>
      )}
    </Card>
  );
}

export function Settings({ onSignOut, account }) {
  const d = useData();
  const toast = useToast();
  const [draft, setDraft] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState("");
  const [apk, setApk] = useState("");
  useEffect(() => { apkBuild().then(setApk) }, []);
  useEffect(() => { if (!dirty && d.config) setDraft(clone(d.config)) }, [d.config, dirty]);
  if (!draft) return <p className="empty">Carregando…</p>;
  const set = (k, v) => { setDraft(s => ({ ...s, [k]: v })); setDirty(true) };

  return (
    <>
      <PageHead title="Ajustes" />
      <p className="muted small" style={{ margin: 0 }}>Versão {APP_VERSION}{apk ? ", APK " + apk : ""}</p>
      {apk && <UpdateLine />}
      <GuidedSetup />
      <p className="muted small settings-note">Para mudanças grandes usa a configuração guiada. Aqui embaixo pode afinar cada valor à mão.</p>
      <Fold title="Perfil e metas" hint="peso, altura, objetivo, calorias"><Profile c={draft} set={set} /></Fold>
      <Fold title="Orçamento" hint={((draft.budget || []).length) + " categorias"}><Budget c={draft} set={set} /></Fold>
      <Fold title="Plano de treino" hint={((draft.workoutPlan || []).length) + " dias"}><TrainingPlan c={draft} set={set} /></Fold>
      <Fold title="Projetos das tarefas" hint={((draft.projects || []).length || "sem") + " projetos"}><Card title="Tarefas"><ListField label="Projetos" value={draft.projects} onChange={v => set("projects", v)} /></Card></Fold>
      <Fold title="Carro e IUC" hint={draft.car && draft.car.firstReg ? "IUC estimado" : "para estimar o IUC e lembrar o pagamento"}><Car c={draft} set={set} /></Fold>
      <StatusCard apk={apk} />
      <Appearance />
      <Watch />
      <BankNotifications />
      <Calendars />
      <AiSetup />
      <Notifications c={draft} set={set} />
      <AndroidApp account={account} />
      <WipeMoney />
      <BackupCard busy={busy} setBusy={setBusy} onSignOut={onSignOut} />
      {dirty && (
        <div className="savebar"><span>Tem alterações por salvar.</span><span className="inline-form">
          <button className="btn" onClick={() => { setDirty(false); setDraft(clone(d.config)) }}>Descartar</button>
          <button className="btn primary" onClick={async () => { const c = clean(draft); if (await d.save("config/main", c)) { setDirty(false); toast("Ajustes salvos.") } }}>Salvar alterações</button>
        </span></div>
      )}
    </>
  );
}
