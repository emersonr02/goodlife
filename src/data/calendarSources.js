// Calendar sources and how each one is brought into the `events` collection.
//  - device: the phone's calendar (Android app), synced on open and every 20 minutes
//  - google: Google Calendar API with the Google account the person signed in with (website)
//  - outlook: Microsoft Graph, when an Azure app id is configured (website)
//  - ics-*: a calendar file imported by hand
import { planSync } from "../lib/calendarSync.js";
import { deviceCalendarSupported, devicePrefs, setDevicePrefs, deviceEvents, publishPlan } from "../native/deviceCalendar.js";
import { googleEvents } from "./googleCalendar.js";
import { outlookEvents } from "./outlookCalendar.js";

export const DEVICE = { id: "device", name: "Telemóvel", kind: "device" };
export const GOOGLE = { id: "google", name: "Google Calendar", kind: "google" };
export const OUTLOOK = { id: "outlook", name: "Outlook", kind: "outlook" };

/** Writes and deletes in groups of 25. Returns true when every write worked. */
export async function applyPlan(d, plan) {
  let ok = true;
  const run = async (list, fn) => { for (let i = 0; i < list.length; i += 25) { const r = await Promise.all(list.slice(i, i + 25).map(fn)); if (r.includes(false)) ok = false } };
  await run(plan.put, ([id, data]) => d.save("events/" + id, data));
  await run(plan.del, id => d.remove("events/" + id));
  return ok;
}

/** Replaces the stored events of `source` with `events`. Returns the plan that was applied. */
export async function syncSource(d, source, events) {
  const plan = planSync(d.events, source, events);
  plan.ok = await applyPlan(d, plan);
  return plan;
}

export async function syncDevice(d) {
  const p = devicePrefs();
  const plan = await syncSource(d, DEVICE, await deviceEvents(p.ids));
  setDevicePrefs({ last: new Date().toISOString() });
  return plan;
}
export const syncGoogle = async (d, interactive = true) => syncSource(d, GOOGLE, await googleEvents(interactive));
export const syncOutlook = async (d, interactive = true) => syncSource(d, OUTLOOK, await outlookEvents(interactive));

let running = false;
/** Called by the shell when the app opens or comes back: refreshes the phone calendar quietly. */
export async function autoSync(d, minMinutes = 20) {
  if (running || !d.loaded || !deviceCalendarSupported()) return;
  const p = devicePrefs();
  if (!p.on || (p.last && Date.now() - new Date(p.last).getTime() < minMinutes * 60000)) return;
  running = true;
  try { await syncDevice(d) } catch (_) { /* permission removed or calendar provider busy: try next time */ }
  if (p.publish) { try { await publishPlan(d) } catch (_) { /* write permission removed */ } }
  running = false;
}
