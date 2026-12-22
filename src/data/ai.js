// The Gemini assistant, through the app's own bridge (worker/ai.js). The bridge holds the key;
// the app only sends the signed-in user's Firebase ID token. Set VITE_AI_URL at build time.
import { getAuth } from "firebase/auth";

const BASE = ((import.meta.env && import.meta.env.VITE_AI_URL) || "").replace(/\/$/, "");
export const aiConfigured = () => !!BASE;
/** The version of worker/ai.js this app expects (a test keeps the two equal). */
export const BRIDGE_VERSION = "2026-12-22a";
/** The version running on Cloudflare, or null when it does not answer. */
export async function bridgeVersion() {
  if (!BASE) return null;
  try { const r = await fetch(BASE + "/version", { cache: "no-store" }); const j = await r.json(); return (j && j.version) || null } catch (_) { return null }
}

export class AiError extends Error {
  constructor(code, info = {}) { super(code); this.code = code; this.info = info }
}

export const aiErrorText = e => (({
  "not-configured": "A IA ainda não está ligada. Veja o guia em Ajustes.",
  "no-account": "A IA só funciona com conta, não no modo de teste.",
  auth: "A sessão expirou. Saia e entre de novo.",
  "not-allowed": "Esta conta não está autorizada na ponte da IA.",
  quota: "O limite gratuito de hoje acabou em todos os modelos. Volta à meia-noite da Califórnia (8h ou 9h em Portugal).",
  busy: "O Gemini está sobrecarregado agora. Tente de novo em alguns minutos.",
  offline: "Sem conexão. Tente daqui a pouco.",
  image: "Essa imagem é grande demais ou de um tipo que não serve.",
  "no-key": "A ponte não tem a chave: falta o segredo GEMINI_API_KEY na Cloudflare.",
  "bad-key": "A Google recusou a chave: confirme o segredo GEMINI_API_KEY na Cloudflare.",
  "key-denied": "A chave não tem acesso à API do Gemini. Crie de novo no AI Studio.",
  cors: "A ponte recusou este endereço do app.",
  "old-bridge": "A ponte tem uma versão antiga do código. Cole de novo o worker/ai.js na Cloudflare."
})[e && e.code] || "A IA não respondeu. Tente de novo.") + (e && e.info && e.info.detail ? " (" + e.info.detail + ")" : e && e.code === "not-allowed" && e.info && e.info.uid ? " O id que chegou foi " + e.info.uid + "." : "");

// Requests per day, kept on this phone. The free Gemini limits count per day in California time
// (reset at midnight Pacific, 8h or 9h in Portugal), so the days here are counted the same way.
const USAGE_KEY = "avida-ai-usage";
export const pacificDay = (d = new Date()) => d.toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
export function aiUsage() {
  try { return JSON.parse(localStorage.getItem(USAGE_KEY) || "{}") || {} } catch (_) { return {} }
}
function countUsage(kind, ok) {
  try {
    const u = aiUsage(), day = pacificDay();
    const cur = u[day] || { total: 0, failed: 0 };
    cur.total++; if (!ok) cur.failed++;
    cur[kind] = (cur[kind] || 0) + 1;
    u[day] = cur;
    for (const k of Object.keys(u).sort().slice(0, -30)) delete u[k];
    localStorage.setItem(USAGE_KEY, JSON.stringify(u));
  } catch (_) { /* private mode: no counter */ }
}

export async function call(body, path = "/ai") {
  if (!BASE) throw new AiError("not-configured");
  let user = null;
  try { user = getAuth().currentUser } catch (_) { user = null }
  if (!user) throw new AiError("no-account");
  const token = await user.getIdToken();
  let r;
  try {
    r = await fetch(BASE + path, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify(body) });
  } catch (_) { throw new AiError(navigator.onLine === false ? "offline" : "cors") }
  const j = await r.json().catch(() => ({}));
  countUsage(body.kind || path.slice(1), r.ok && j.ok);
  if (!r.ok || !j.ok) throw new AiError(j.error || (r.status === 404 ? "old-bridge" : "gemini"), { detail: j.detail ? "Gemini " + (j.status || "") + ": " + j.detail : r.ok ? "" : "erro " + r.status, uid: j.uid });
  return j.result;
}

/** "almocei 2 fatias de pizza e gastei 12 €" -> { food, meal, expenses, sets } */
export const aiParse = (text, categories = []) => {
  const now = new Date(), p = n => String(n).padStart(2, "0");
  const today = now.getFullYear() + "-" + p(now.getMonth() + 1) + "-" + p(now.getDate());
  const weekday = now.toLocaleDateString("pt-PT", { weekday: "long" });
  return call({ kind: "parse", text, categories, today, weekday });
};

/** A photo of a plate or a receipt -> { kind, food, expenses, store } */
export const aiPhoto = (image, categories = []) => call({ kind: "photo", image, categories });

/** A photo of a nutrition table: values per 100 g. */
export const aiLabel = image => call({ kind: "label", image });

/** A question about the user's own numbers, with a compact summary of them. */
export const aiAsk = (text, context) => call({ kind: "ask", text, context });

/** A picked image file -> { mime, data } in base64, scaled down to at most 1280 px. */
export async function imageForAi(file, max = 1280) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url });
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    const data = c.toDataURL("image/jpeg", 0.82).split(",")[1];
    return { mime: "image/jpeg", data };
  } finally { URL.revokeObjectURL(url) }
}

/** Weekly review by the nutri or the personal: { headline, good[], watch[], next[] }. */
export const aiCoach = (role, context, period = "week") => call({ kind: "coach", role, context, period });
