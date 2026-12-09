// Speaking instead of typing in the quick add: the phone's speech recognition in the Android
// app, the browser's where it has one (Chrome). Portuguese from Portugal first.
import { isNative } from "./bridge.js";

const WebSR = typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);

export const voiceSupported = () => isNative() || !!WebSR;

/** Listens once and returns what was said (or "" when nothing was understood). */
export async function listenOnce() {
  if (isNative()) {
    const { SpeechRecognition } = await import("@capacitor-community/speech-recognition");
    const perm = await SpeechRecognition.requestPermissions();
    if (perm && perm.speechRecognition && perm.speechRecognition !== "granted") throw new Error("Sem permissão para o microfone.");
    const r = await SpeechRecognition.start({ language: "pt-PT", maxResults: 1, prompt: "Diz o que queres registar", popup: true, partialResults: false });
    return ((r && r.matches) || [])[0] || "";
  }
  if (!WebSR) throw new Error("Este navegador não reconhece voz.");
  return new Promise((resolve, reject) => {
    const rec = new WebSR();
    rec.lang = "pt-PT"; rec.interimResults = false; rec.maxAlternatives = 1;
    let said = "";
    rec.onresult = e => { said = (e.results[0] && e.results[0][0] && e.results[0][0].transcript) || "" };
    rec.onerror = e => reject(new Error(e.error === "not-allowed" ? "Sem permissão para o microfone." : "Não percebi. Tenta de novo."));
    rec.onend = () => resolve(said);
    rec.start();
  });
}

/** Spoken numbers come as words sometimes ("doze e cinquenta"): turns the common ones into digits. */
const UNITS = { zero: 0, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13, catorze: 14, quatorze: 14, quinze: 15, dezasseis: 16, dezesseis: 16, dezassete: 17, dezessete: 17, dezoito: 18, dezanove: 19, dezenove: 19, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90, cem: 100, cento: 100 };
export function spokenToDigits(text) {
  const strip = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const words = String(text || "").split(/\s+/);
  const out = [];
  for (let i = 0; i < words.length; i++) {
    const w = strip(words[i]);
    if (!(w in UNITS)) { out.push(words[i]); continue }
    // read a run like "vinte e cinco" -> 25
    let n = UNITS[w], j = i;
    while (strip(words[j + 1] || "") === "e" && strip(words[j + 2] || "") in UNITS && UNITS[strip(words[j + 2])] < n) { n += UNITS[strip(words[j + 2])]; j += 2 }
    out.push(String(n));
    i = j;
  }
  // "12 e 50" (euros e cêntimos) -> "12,50"; "12 euros e 50" -> "12,50"
  return out.join(" ").replace(/\b(\d+)\s+(?:euros?\s+)?e\s+(\d{1,2})\b(?!\s*(?:h|horas))/g, (_, a, b) => a + "," + b.padStart(2, "0")).replace(/\b(\d+)\s+euros?\b/g, "$1");
}
