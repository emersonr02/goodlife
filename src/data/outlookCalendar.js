// Outlook / Microsoft 365 calendar on the website, through Microsoft Graph.
// Needs a free app registration (single-page app) whose id goes in VITE_MS_CLIENT_ID at build
// time; the redirect page is public/oauth-ms.html. Sign-in uses a pop-up with PKCE, so there
// is no secret in the app. On the phone, the Outlook app can put its events in the phone's
// calendar instead, which GoodLife already reads.
import { shiftDay, todayKey, parseDay } from "../lib/dates.js";
import { fromGraph } from "../lib/calendarSync.js";
import { CalendarError } from "./googleCalendar.js";

const CLIENT = import.meta.env.VITE_MS_CLIENT_ID || "";
const AUTH = "https://login.microsoftonline.com/common/oauth2/v2.0/";
const SCOPE = "openid offline_access Calendars.Read";
const KEY = "goodlife-ms-token";

export const outlookConfigured = () => !!CLIENT;
const redirectUri = () => location.origin + import.meta.env.BASE_URL + "oauth-ms.html";

const b64url = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const random = n => b64url(crypto.getRandomValues(new Uint8Array(n)));

function readToken() { try { return JSON.parse(localStorage.getItem(KEY) || "null") } catch (_) { return null } }
function keepToken(r) {
  const t = { access: r.access_token, until: Date.now() + (Number(r.expires_in) || 3600) * 1000 - 60000, refresh: r.refresh_token || "" , refreshUntil: Date.now() + 23 * 3600000 };
  try { localStorage.setItem(KEY, JSON.stringify(t)) } catch (_) { /* storage blocked */ }
  return t.access;
}
export function forgetOutlook() { try { localStorage.removeItem(KEY) } catch (_) { /* ignore */ } }

async function tokenCall(body) {
  const r = await fetch(AUTH + "token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: CLIENT, scope: SCOPE, ...body }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new CalendarError("ms-token", "A Microsoft recusou a conexão" + (j.error ? " (" + j.error + ")" : "") + ".");
  return j;
}

/** Opens the Microsoft sign-in pop-up and waits for the redirect page to send the code back. */
function popupCode(challenge, state) {
  const url = AUTH + "authorize?" + new URLSearchParams({
    client_id: CLIENT, response_type: "code", redirect_uri: redirectUri(), response_mode: "query", scope: SCOPE,
    code_challenge: challenge, code_challenge_method: "S256", state, prompt: "select_account"
  });
  const w = window.open(url, "goodlife-ms", "width=480,height=680");
  if (!w) return Promise.reject(new CalendarError("popup", "O navegador bloqueou a janela da Microsoft. Permite pop-ups para este site."));
  return new Promise((resolve, reject) => {
    const done = (fn, v) => { window.removeEventListener("message", on); clearInterval(timer); fn(v) };
    const on = e => {
      if (e.origin !== location.origin || !e.data || e.data.type !== "goodlife-ms") return;
      const q = new URLSearchParams(e.data.search || "");
      if (q.get("state") !== state) return done(reject, new CalendarError("state", "A resposta da Microsoft não corresponde ao pedido."));
      if (q.get("error")) return done(reject, new CalendarError("ms-" + q.get("error"), q.get("error_description") || "A Microsoft não deu acesso."));
      done(resolve, q.get("code"));
    };
    const timer = setInterval(() => { if (w.closed) done(reject, new CalendarError("closed", "A janela da Microsoft foi fechada antes de terminar.")) }, 800);
    window.addEventListener("message", on);
  });
}

export async function outlookToken(interactive) {
  if (!CLIENT) throw new CalendarError("not-configured", "A conexão ao Outlook precisa de ser configurada uma vez (vê Ajustes).");
  const t = readToken();
  if (t && t.access && Date.now() < t.until) return t.access;
  if (t && t.refresh && Date.now() < t.refreshUntil) {
    try { return keepToken(await tokenCall({ grant_type: "refresh_token", refresh_token: t.refresh })) } catch (_) { /* fall through to sign-in */ }
  }
  if (!interactive) return null;
  const verifier = random(48);
  const challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  const code = await popupCode(challenge, random(16));
  return keepToken(await tokenCall({ grant_type: "authorization_code", code, redirect_uri: redirectUri(), code_verifier: verifier }));
}

async function graph(url, token, tz) {
  const r = await fetch(url, { headers: { Authorization: "Bearer " + token, Prefer: 'outlook.timezone="' + tz + '"' } });
  if (r.status === 401) { forgetOutlook(); throw new CalendarError("expired", "A conexão ao Outlook expirou. Toque em Atualizar.") }
  if (!r.ok) throw new CalendarError("http", "O Outlook não respondeu (" + r.status + ").");
  return r.json();
}

/** Events of every Outlook calendar of the account, a week back to 90 days ahead, in local time. */
export async function outlookEvents(interactive = true, days = 90) {
  const token = await outlookToken(interactive);
  if (!token) throw new CalendarError("expired", "Toque em Atualizar para voltar a ligar o Outlook.");
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Lisbon";
  const range = new URLSearchParams({
    startDateTime: parseDay(shiftDay(todayKey(), -7)).toISOString(), endDateTime: parseDay(shiftDay(todayKey(), days)).toISOString(),
    $top: "200", $select: "id,subject,start,end,isAllDay,location,showAs,isCancelled,responseStatus"
  });
  const cals = (await graph("https://graph.microsoft.com/v1.0/me/calendars?$select=id,name&$top=50", token, tz)).value || [];
  const out = [];
  for (const c of cals) {
    let url = "https://graph.microsoft.com/v1.0/me/calendars/" + encodeURIComponent(c.id) + "/calendarView?" + range;
    for (let i = 0; url && i < 10; i++) {
      const j = await graph(url, token, tz);
      for (const e of j.value || []) {
        if (e.responseStatus && e.responseStatus.response === "declined") continue;
        const x = fromGraph(e, c.name || "Outlook");
        if (x) out.push({ ...x, id: c.id.slice(-12) + "_" + x.id.slice(-40) });
      }
      url = j["@odata.nextLink"] || "";
    }
  }
  return out;
}
