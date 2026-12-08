// The calendar link: GoodLife's .ics kept up to date in calendarFeeds/<token> and served by
// the Cloudflare Worker in /worker. Needs a signed-in account (not the local test mode) and
// VITE_FEED_URL at build time.
import { buildICS } from "../lib/ics.js";

const BASE = (import.meta.env.VITE_FEED_URL || "").replace(/\/$/, "");
export const feedConfigured = () => !!BASE;
export const feedUrl = token => (BASE && token ? BASE + "/feed/" + token + ".ics" : "");
/** webcal:// makes phones and Outlook offer "subscribe" instead of downloading once. */
export const webcalUrl = token => feedUrl(token).replace(/^https?:/, "webcal:");

export function newToken() {
  const a = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...a)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

let last = "";
/** Writes the feed when its content changed. Returns true when written or unchanged. */
export async function publishFeed(d) {
  const token = d.config && d.config.feedToken;
  if (!token || !d.db || !d.db.feed) return false;
  const ics = buildICS({ routine: d.routine, config: d.config || {}, tasks: d.tasks, events: d.events }, { stamp: new Date(Date.UTC(2026, 0, 1)) });
  if (ics === last) return true;
  try { await d.db.feed(token).set({ ics, updatedAt: new Date().toISOString() }); last = ics; return true } catch (_) { return false }
}

export async function stopFeed(d) {
  const token = d.config && d.config.feedToken;
  if (token && d.db && d.db.feed) { try { await d.db.feed(token).delete() } catch (_) { /* already gone */ } }
  last = "";
  return d.patch("config/main", { feedToken: "" });
}
