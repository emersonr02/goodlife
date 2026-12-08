// Cloudflare Worker (free plan): serves GoodLife's calendar feed as an .ics link that Google
// Calendar, Outlook and Apple Calendar can subscribe to.
//   GET /feed/<token>.ics -> the text saved by the app in Firestore calendarFeeds/<token>
// The token is the secret: long, random, and only the owner knows it. Nothing is logged.
const PROJECT = "goodlife-49327"; // Firebase project id

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const m = url.pathname.match(/^\/feed\/([A-Za-z0-9_-]{24,64})\.ics$/);
    if (request.method !== "GET" || !m) return new Response("Not found", { status: 404 });
    const api = "https://firestore.googleapis.com/v1/projects/" + PROJECT + "/databases/(default)/documents/calendarFeeds/" + m[1];
    const r = await fetch(api, { cf: { cacheTtl: 600, cacheEverything: true } });
    if (!r.ok) return new Response("Not found", { status: 404 });
    const doc = await r.json();
    const ics = doc && doc.fields && doc.fields.ics && doc.fields.ics.stringValue;
    if (!ics) return new Response("Not found", { status: 404 });
    return new Response(ics, {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Cache-Control": "public, max-age=900",
        "Content-Disposition": 'inline; filename="goodlife.ics"',
        "X-Robots-Tag": "noindex"
      }
    });
  }
};
