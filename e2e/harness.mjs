// End-to-end harness: starts Vite on a free port, opens the app in Chrome (playwright-core,
// no bundled browser) in test mode with a seeded local database, and reads back what was saved.
import { execFileSync } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { chromium } from "playwright-core";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

/** Monday 16 November 2026, 08:30 in Porto: a gym day, morning actions still open. */
export const NOW = "2026-11-16T08:30:00";
export const TODAY = NOW.slice(0, 10);

/** Chrome from CHROME_PATH, or the first one on PATH (GitHub's ubuntu-latest ships google-chrome). */
export function chromePath() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  for (const bin of ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"]) {
    try {
      const p = execFileSync("which", [bin], { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
      if (p && existsSync(p)) return p;
    } catch (_) { /* not this one */ }
  }
  throw new Error("Chrome not found. Install google-chrome or set CHROME_PATH.");
}

async function freePort() {
  const srv = net.createServer();
  await new Promise(resolve => srv.listen(0, "127.0.0.1", resolve));
  const { port } = srv.address();
  await new Promise(resolve => srv.close(resolve));
  return port;
}

/**
 * One Vite dev server and one browser for a test file. Each file gets its own dependency
 * cache so files can run in parallel without fighting over node_modules/.vite.
 */
export async function startApp(name) {
  const port = await freePort();
  const server = await createServer({
    root: ROOT,
    configFile: path.join(ROOT, "vite.config.js"),
    logLevel: "error",
    clearScreen: false,
    cacheDir: path.join(os.tmpdir(), "goodlife-e2e-vite", name),
    server: {
      port, strictPort: true, host: "127.0.0.1", hmr: false, watch: null,
      // node_modules may be a link to another checkout: serve its real place too (fonts).
      fs: { allow: [ROOT, realpathSync(path.join(ROOT, "node_modules"))] }
    }
  });
  await server.listen();
  const url = "http://127.0.0.1:" + port + "/";
  const browser = await chromium.launch({ executablePath: chromePath(), args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const app = {
    url, browser,
    async close() { await browser.close().catch(() => {}); await server.close() }
  };
  // Warm up: the first load waits for Vite to pre-bundle the dependencies.
  const warm = await openApp(app, { seed: {} });
  await warm.getByRole("button", { name: /Começar/ }).waitFor({ timeout: 90000 });
  await warm.context().close();
  return app;
}

/**
 * A fresh browser context in test mode. `seed` is the local database (path -> document),
 * written before the app loads, once: a reload keeps what the app saved since.
 */
export async function openApp(app, { seed = {}, hash = "hoje", dark = false, width = 390, height = 844, now = NOW, storage = {} } = {}) {
  const context = await app.browser.newContext({
    viewport: { width, height }, deviceScaleFactor: 1, colorScheme: dark ? "dark" : "light",
    timezoneId: "Europe/Lisbon", locale: "pt-PT", serviceWorkers: "block"
  });
  context.setDefaultTimeout(10000);
  await context.clock.install({ time: new Date(now) });
  await context.addInitScript(({ seed, storage }) => {
    if (sessionStorage.getItem("e2e-seeded")) return;
    localStorage.setItem("goodlife-mode", "local");
    localStorage.setItem("goodlife-local-db", JSON.stringify(seed));
    for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v));
    sessionStorage.setItem("e2e-seeded", "1");
  }, { seed, storage });
  // Nothing leaves the machine: Open Food Facts answers with an empty list, the rest is refused.
  const blocked = [];
  await context.route(u => !u.href.startsWith(app.url) && !u.href.startsWith("data:"), route => {
    const u = route.request().url();
    if (u.includes("openfoodfacts.org")) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ products: [], status: 0 }) });
    blocked.push(u);
    return route.abort();
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push("pageerror: " + (e.stack || e.message)));
  page.on("console", m => { if (m.type() === "error") errors.push("console.error: " + m.text()) });
  page.errors = errors;
  page.blocked = blocked;
  await page.goto(app.url + "#" + hash);
  return page;
}

/** The local database as the app saved it (writes are debounced by 200 ms). */
export async function readDb(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem("goodlife-local-db") || "{}"));
}

/** Documents of a collection, as [{ id, ...data }]. */
export function docs(db, collection) {
  return Object.entries(db).filter(([k]) => k.startsWith(collection + "/") && k.split("/").length === 2).map(([k, v]) => ({ id: k.split("/")[1], ...v }));
}

/** Polls the saved database until `check(db)` returns something truthy, and returns that. */
export async function waitForDb(page, check, { timeout = 5000, what = "the saved data" } = {}) {
  const end = Date.now() + timeout;
  let last, db;
  while (Date.now() < end) {
    db = await readDb(page);
    try { last = check(db); if (last) return last } catch (_) { /* not there yet */ }
    await new Promise(r => setTimeout(r, 100));
  }
  throw new Error("Timed out waiting for " + what + ". Saved keys: " + Object.keys(db || {}).join(", "));
}

/** Errors seen by the page since the last call (and clears them). */
export function takeErrors(page) {
  return page.errors.splice(0);
}

/** Keeps a test readable: the bottom-sheet or dialog currently open. */
export const dialog = (page, name) => page.getByRole("dialog", name ? { name } : undefined).last();
