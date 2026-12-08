// Payments seen in bank notifications, waiting on this phone for a yes or no on Hoje.
import { registerPlugin } from "@capacitor/core";
import { useEffect, useState } from "react";
import { isNative } from "./bridge.js";
import { parseBankNotification, freshProposals } from "../lib/bankNotif.js";

const Bank = registerPlugin("GoodLifeBank");
const KEY = "goodlife-detected";
const read = () => { try { return { items: [], seen: [], ...JSON.parse(localStorage.getItem(KEY) || "{}") } } catch (_) { return { items: [], seen: [] } } };
const write = s => { try { localStorage.setItem(KEY, JSON.stringify({ items: s.items.slice(-30), seen: s.seen.slice(-300) })) } catch (_) { /* ignore */ } window.dispatchEvent(new Event(KEY)) };

export async function bankStatus() {
  if (!isNative()) return { supported: false, enabled: false };
  try { const r = await Bank.status(); return { supported: true, enabled: !!r.enabled } } catch (_) { return { supported: false, enabled: false } }
}
export async function openBankSettings() { try { await Bank.openSettings() } catch (_) { /* not available */ } }

/** Collects what the listener kept since last time. */
export async function collectPayments(tx) {
  if (!isNative()) return;
  try {
    const r = await Bank.take();
    const raw = (r && r.items) || [];
    if (!raw.length) return;
    const s = read();
    const fresh = freshProposals(raw.map(parseBankNotification), tx, [...s.seen, ...s.items.map(i => i.id)]);
    write({ items: [...s.items, ...fresh], seen: [...s.seen, ...fresh.map(f => f.id)] });
  } catch (_) { /* listener off */ }
}

/** Removes a proposal once saved or ignored. */
export function settleDetected(id) { const s = read(); write({ ...s, items: s.items.filter(i => i.id !== id) }) }

export function useDetected() {
  const [items, setItems] = useState(() => read().items);
  useEffect(() => {
    const on = () => setItems(read().items);
    window.addEventListener(KEY, on);
    return () => window.removeEventListener(KEY, on);
  }, []);
  return items;
}
