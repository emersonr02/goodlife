import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { COLLECTION_KEYS, COLLECTIONS } from "../src/data/collections.js";
import { BANK_APPS, bankAppOf } from "../src/lib/bankApps.js";

test("every collection the app listens to is in the backup", async () => {
  const src = readFileSync(new URL("../src/data/DataContext.jsx", import.meta.url), "utf8");
  const listened = [...src.matchAll(/col\("(\w+)", db\.collection\("(\w+)"\)/g)].map(m => [m[1], m[2]]);
  assert.ok(listened.length >= 30);
  for (const [key, name] of listened) assert.ok(COLLECTION_KEYS.some(([k, c]) => k === key && c === name), key + " -> " + name + " missing from collections.js");
  const { COLLECTIONS: inBackup } = await import("../src/lib/backup.js");
  for (const c of COLLECTIONS) assert.ok(inBackup.includes(c));
});

test("a backup file is checked before restoring", async () => {
  const { checkBackup } = await import("../src/lib/backup.js");
  assert.throws(() => checkBackup({ docs: {} }), /invalid/);
  assert.throws(() => checkBackup({ app: "goodlife", version: 9, docs: {} }), /invalid/);
  assert.ok(checkBackup({ app: "goodlife", version: 2, docs: { "weights/a": { kg: 80 } } }));
});

test("restoring writes in batches when the database can", async () => {
  const { importDocs } = await import("../src/lib/backup.js");
  const calls = [];
  const db = { setMany: async e => { calls.push(e.length); return e.length } };
  assert.equal(await importDocs(db, { "a/1": {}, "a/2": {}, "bad": {} }), 2);
  assert.deepEqual(calls, [2]);
});

test("only the newest 8 automatic backups are kept", async () => {
  const { oldBackups } = await import("../src/native/autoBackup.js");
  const names = Array.from({ length: 10 }, (_, i) => "avida-backup-2026-12-" + String(i + 1).padStart(2, "0") + ".json").concat(["other.txt"]);
  assert.deepEqual(oldBackups(names), ["avida-backup-2026-12-02.json", "avida-backup-2026-12-01.json"]);
});

test("payments only from bank and wallet apps", async () => {
  const { parseBankNotification } = await import("../src/lib/bankNotif.js");
  const t = new Date(2026, 11, 21, 12).getTime();
  assert.equal(parseBankNotification({ pkg: "com.whatsapp", title: "João", text: "paguei 20€ do jantar", time: t }), null);
  assert.equal(parseBankNotification({ pkg: "com.wiseapps.notes", title: "Nota", text: "Paid €8.75 at Lidl", time: t }), null);
  assert.equal(parseBankNotification({ pkg: "com.google.android.apps.walletpay.x", title: "x", text: "Paid €8.75 at Lidl", time: t }), null);
  assert.equal(parseBankNotification({ pkg: "com.revolut.revolut", title: "Lidl", text: "Paid €8.75 at Lidl", time: t }).app, "Revolut");
  assert.equal(parseBankNotification({ pkg: "pt.meubanco.app", title: "Banco", text: "Compra de 12,00 EUR em CONTINENTE", time: t }, ["pt.meubanco.app"]).amount, 12);
  assert.equal(bankAppOf("com.whatsapp"), null);
});

test("the Android listener has the same bank list", () => {
  const java = readFileSync(new URL("../android/app/src/main/java/app/goodlife/emerson/BankNotificationService.java", import.meta.url), "utf8");
  for (const [, prefixes] of BANK_APPS) for (const p of prefixes) assert.ok(java.includes('"' + p + '"'), p + " missing in Java");
});

test("a LoL match counts on the local day", async () => {
  const { lolDay } = await import("../src/lib/games.js");
  // 23:30 UTC in July is 00:30 of the next day in Lisbon
  if (new Date(Date.UTC(2026, 6, 10, 23, 30)).getTimezoneOffset() === -60) assert.equal(lolDay(Date.UTC(2026, 6, 10, 23, 30)), "2026-07-11");
  assert.equal(lolDay(new Date(2026, 6, 11, 0, 30).getTime()), "2026-07-11");
});
