// The app with a real account on the Firebase emulators: the client's cache, "synced" and the
// rules, which test mode (its own local database) never touches. Run by the CI with:
//   npx firebase emulators:exec --only auth,firestore --project goodlife-49327 "node --test e2e/firestore/firestore.e2e.mjs"
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { startApp } from "../harness.mjs";
import { configuredSeed } from "../fixtures.mjs";

const PROJECT = "goodlife-49327";
const AUTH = "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/";
const DB = "http://127.0.0.1:8080/v1/projects/" + PROJECT + "/databases/(default)/documents/";
const ADMIN = { "Content-Type": "application/json", Authorization: "Bearer owner" };
const OWNER = readFileSync(new URL("../../firestore.rules", import.meta.url), "utf8").match(/request\.auth\.uid == "(\w+)"/)[1];
const PASSWORD = "only-for-tests";

const value = v => v === null || v === undefined ? { nullValue: null }
  : typeof v === "boolean" ? { booleanValue: v }
  : typeof v === "number" ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v })
  : Array.isArray(v) ? { arrayValue: { values: v.map(value) } }
  : typeof v === "object" ? { mapValue: { fields: fields(v) } } : { stringValue: String(v) };
const fields = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, value(v)]));

async function ok(r) { if (!r.ok) throw new Error(r.status + " " + (await r.text())); return r.json() }
const addUser = (localId, email) => fetch(AUTH + "projects/" + PROJECT + "/accounts", { method: "POST", headers: ADMIN, body: JSON.stringify({ localId, email, password: PASSWORD }) }).then(ok);
const tokenOf = async email => (await ok(await fetch(AUTH + "accounts:signInWithPassword?key=x", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password: PASSWORD, returnSecureToken: true }) }))).idToken;
const readAs = async (email, path) => (await fetch(DB + path, { headers: { Authorization: "Bearer " + (await tokenOf(email)) } })).status;

let app;
before(async () => {
  await addUser(OWNER, "owner@example.test");
  await addUser("someoneelse", "other@example.test");
  for (const [path, data] of Object.entries(configuredSeed())) await ok(await fetch(DB + "users/" + OWNER + "/" + path, { method: "PATCH", headers: ADMIN, body: JSON.stringify({ fields: fields(data) }) }));
  process.env.VITE_EMULATORS = "1";
  app = await startApp("firestore");
});
after(async () => { if (app) await app.close() });

test("synced on the first start and on the next one, with everything already in the cache", async () => {
  const context = await app.browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "Europe/Lisbon", locale: "pt-PT" });
  context.setDefaultTimeout(30000);
  const page = await context.newPage();
  await page.goto(app.url + "#ajustes");
  await page.getByRole("button", { name: "Entrar com email e senha" }).click();
  await page.getByLabel("Email").fill("owner@example.test");
  await page.getByLabel("Senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.getByText("Sincronizados com o servidor").waitFor();
  // Without { metadata: true } on the settings listener this second start stays "from cache",
  // and backup, watch, direct debits and reviews never run.
  for (let i = 0; i < 2; i++) {
    await page.waitForTimeout(1500);
    await page.reload();
    await page.getByText("Sincronizados com o servidor").waitFor();
  }
  await context.close();
});

test("the rules: the owner reads their data, any other account nothing", async () => {
  assert.equal(await readAs("owner@example.test", "users/" + OWNER + "/config/main"), 200);
  assert.equal(await readAs("other@example.test", "users/" + OWNER + "/config/main"), 403);
  assert.equal(await readAs("other@example.test", "users/someoneelse/config/main"), 403);
});
