// Light, dark or the phone's choice. Light by default: the dark theme came on by itself when the
// phone was in dark mode, and the app is designed light.
const KEY = "avida-theme";
export const THEMES = [["light", "Claro"], ["dark", "Escuro"], ["auto", "Igual ao celular"]];
export function getTheme() { try { return localStorage.getItem(KEY) || "light" } catch (_) { return "light" } }
export function applyTheme(t = getTheme()) {
  const root = document.documentElement;
  if (t === "auto") delete root.dataset.theme; else root.dataset.theme = t;
  const dark = t === "dark" || (t === "auto" && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.querySelectorAll('meta[name="theme-color"]').forEach(m => { m.removeAttribute("media"); m.setAttribute("content", dark ? "#1A0B24" : "#FFF1E8") });
}
export function setTheme(t) { try { localStorage.setItem(KEY, t) } catch (_) { /* storage blocked */ } applyTheme(t) }
