// Google Calendar on the website: the person signs in with Google (Firebase Auth) and grants
// read access to calendars; the access token lasts about an hour and is kept for the session.
// The Android app uses the phone's calendar instead (Google blocks sign-in pop-ups there).
import { getAuth, GoogleAuthProvider, reauthenticateWithPopup } from "firebase/auth";
import { shiftDay, todayKey, parseDay } from "../lib/dates.js";
import { fromGoogle } from "../lib/calendarSync.js";

// Only the list of calendars and their events, read-only.
const SCOPES = ["https://www.googleapis.com/auth/calendar.calendarlist.readonly", "https://www.googleapis.com/auth/calendar.events.readonly"];
const KEY = "goodlife-google-token";
const API = "https://www.googleapis.com/calendar/v3/";

export class CalendarError extends Error {
  constructor(code, text) { super(text); this.code = code }
}

/** Is the current account a Google one (the only kind that can grant calendar access here)? */
export function googleAccount() {
  try {
    const u = getAuth().currentUser;
    return !!(u && u.providerData.some(p => p.providerId === "google.com"));
  } catch (_) { return false }
}

function saved() {
  try { const t = JSON.parse(sessionStorage.getItem(KEY) || "null"); return t && Date.now() < t.until ? t.token : null } catch (_) { return null }
}

export async function googleToken(interactive) {
  const t = saved();
  if (t || !interactive) return t;
  const user = getAuth().currentUser;
  if (!googleAccount()) throw new CalendarError("not-google", "Para ligar o Google Calendar, entre na Avida com a conta Google.");
  const provider = new GoogleAuthProvider();
  SCOPES.forEach(x => provider.addScope(x));
  provider.setCustomParameters({ login_hint: user.email || "" });
  const res = await reauthenticateWithPopup(user, provider);
  const cred = GoogleAuthProvider.credentialFromResult(res);
  if (!cred || !cred.accessToken) throw new CalendarError("no-token", "O Google não deu acesso ao calendário.");
  try { sessionStorage.setItem(KEY, JSON.stringify({ token: cred.accessToken, until: Date.now() + 50 * 60000 })) } catch (_) { /* private mode */ }
  return cred.accessToken;
}

async function get(path, token) {
  const r = await fetch(API + path, { headers: { Authorization: "Bearer " + token } });
  if (r.status === 401) { try { sessionStorage.removeItem(KEY) } catch (_) { /* ignore */ } throw new CalendarError("expired", "A conexão ao Google expirou. Toque em Atualizar para voltar a ligar.") }
  if (r.status === 403) {
    const body = await r.json().catch(() => ({}));
    const reason = JSON.stringify(body);
    if (/accessNotConfigured|SERVICE_DISABLED/i.test(reason)) throw new CalendarError("api-off", "A API do Google Calendar ainda não está ativa no projeto Firebase. Veja os passos em Ajustes.");
    throw new CalendarError("denied", "O Google recusou o acesso ao calendário. Volte a ligar e aceite a permissão do calendário.");
  }
  if (!r.ok) throw new CalendarError("http", "O Google Calendar não respondeu (" + r.status + ").");
  return r.json();
}

/** Events of every calendar shown in the person's Google Calendar, a week back to 90 days ahead. */
export async function googleEvents(interactive = true, days = 90) {
  const token = await googleToken(interactive);
  if (!token) throw new CalendarError("expired", "Toque em Atualizar para voltar a ligar o Google.");
  const timeMin = parseDay(shiftDay(todayKey(), -7)).toISOString();
  const timeMax = parseDay(shiftDay(todayKey(), days)).toISOString();
  const list = await get("users/me/calendarList?minAccessRole=reader&maxResults=50", token);
  const cals = (list.items || []).filter(c => c.selected !== false && !c.hidden);
  const out = [];
  for (const c of cals) {
    let page = "";
    for (let i = 0; i < 8; i++) {
      const q = "calendars/" + encodeURIComponent(c.id) + "/events?singleEvents=true&orderBy=startTime&maxResults=250&timeMin=" + encodeURIComponent(timeMin) + "&timeMax=" + encodeURIComponent(timeMax) + (page ? "&pageToken=" + encodeURIComponent(page) : "");
      const r = await get(q, token);
      for (const e of r.items || []) {
        if ((e.attendees || []).some(a => a.self && a.responseStatus === "declined")) continue;
        const x = fromGoogle(e, c.summaryOverride || c.summary || "");
        if (x) out.push({ ...x, id: c.id.slice(0, 20) + "_" + x.id });
      }
      if (!r.nextPageToken) break;
      page = r.nextPageToken;
    }
  }
  return out;
}
