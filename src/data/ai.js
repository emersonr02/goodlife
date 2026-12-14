// The Gemini assistant, through the app's own bridge (worker/ai.js). The bridge holds the key;
// the app only sends the signed-in user's Firebase ID token. Set VITE_AI_URL at build time.
import { getAuth } from "firebase/auth";

const BASE = (import.meta.env.VITE_AI_URL || "").replace(/\/$/, "");
export const aiConfigured = () => !!BASE;

export class AiError extends Error {
  constructor(code) { super(code); this.code = code }
}

export const aiErrorText = e => ({
  "not-configured": "A IA ainda não está ligada. Vê o guia em Ajustes.",
  "no-account": "A IA só funciona com conta, não no modo de teste.",
  auth: "A sessão expirou. Sai e entra de novo.",
  "not-allowed": "Esta conta não está autorizada na ponte da IA.",
  quota: "Os créditos ou o limite do mês acabaram.",
  offline: "Sem ligação. Tenta daqui a pouco.",
  image: "Essa imagem é grande demais ou de um tipo que não serve."
})[e && e.code] || "A IA não respondeu. Tenta de novo.";

async function call(body) {
  if (!BASE) throw new AiError("not-configured");
  let user = null;
  try { user = getAuth().currentUser } catch (_) { user = null }
  if (!user) throw new AiError("no-account");
  const token = await user.getIdToken();
  let r;
  try {
    r = await fetch(BASE + "/ai", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify(body) });
  } catch (_) { throw new AiError("offline") }
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) throw new AiError(j.error || "gemini");
  return j.result;
}

/** "almocei 2 fatias de pizza e gastei 12 €" -> { food, meal, expenses, sets } */
export const aiParse = (text, categories = []) => call({ kind: "parse", text, categories });

/** A photo of a plate or a receipt -> { kind, food, expenses, store } */
export const aiPhoto = (image, categories = []) => call({ kind: "photo", image, categories });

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
