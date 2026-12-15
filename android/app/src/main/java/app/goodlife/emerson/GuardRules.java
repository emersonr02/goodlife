package app.goodlife.emerson;

import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.SharedPreferences;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * The screen-time rules written by the web app (limits, focus mode, strict mode) and the
 * time counters the guard keeps. Rules JSON:
 * { "appLimits": { "com.instagram.android": 60 }, "sections": { "ig_reels": 30 },
 *   "focus": { "until": 1765000000000, "allowed": ["com.whatsapp"] }, "strict": true,
 *   "lockUntil": 1765000000000 }
 */
final class GuardRules {
    static final String PREFS = "avida_guard";
    private GuardRules() {}

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }

    static JSONObject rules(Context c) {
        try { return new JSONObject(prefs(c).getString("rules", "{}")); } catch (Exception e) { return new JSONObject(); }
    }

    static void setRules(Context c, String json) { prefs(c).edit().putString("rules", json).apply(); }

    static String today() { return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date()); }

    static long startOfDay(long t) {
        Calendar cal = Calendar.getInstance();
        cal.setTimeInMillis(t);
        cal.set(Calendar.HOUR_OF_DAY, 0); cal.set(Calendar.MINUTE, 0); cal.set(Calendar.SECOND, 0); cal.set(Calendar.MILLISECOND, 0);
        return cal.getTimeInMillis();
    }

    /** Minutes allowed per day for an app, or -1 when it has no limit. */
    static int appLimit(JSONObject r, String pkg) {
        JSONObject m = r.optJSONObject("appLimits");
        return m == null || !m.has(pkg) ? -1 : m.optInt(pkg, -1);
    }

    static int sectionLimit(JSONObject r, String key) {
        JSONObject m = r.optJSONObject("sections");
        return m == null || !m.has(key) ? -1 : m.optInt(key, -1);
    }

    /** Focus mode: the apps allowed, or null when focus is off or over. */
    static JSONArray focusAllowed(JSONObject r) {
        JSONObject f = r.optJSONObject("focus");
        if (f == null || f.optLong("until", 0) <= System.currentTimeMillis()) return null;
        JSONArray a = f.optJSONArray("allowed");
        return a == null ? new JSONArray() : a;
    }

    static boolean contains(JSONArray a, String s) {
        for (int i = 0; i < a.length(); i++) if (s.equals(a.optString(i))) return true;
        return false;
    }

    /** Strict mode protects the guard only while it has something to protect. */
    static boolean strict(JSONObject r) {
        if (lockUntil(r) > System.currentTimeMillis()) return true;
        if (!r.optBoolean("strict", false)) return false;
        JSONObject a = r.optJSONObject("appLimits"), s = r.optJSONObject("sections");
        return (a != null && a.length() > 0) || (s != null && s.length() > 0) || focusAllowed(r) != null;
    }

    /** "Locked until" moment of the rules (0 = none). */
    static long lockUntil(JSONObject r) { return r.optLong("lockUntil", 0); }

    static long focusUntil(JSONObject r) {
        JSONObject f = r.optJSONObject("focus");
        return f == null ? 0 : f.optLong("until", 0);
    }

    /* ---------- time spent in a section (Reels, Shorts) today, in milliseconds ---------- */
    static long sectionMs(Context c, String key) { return prefs(c).getLong("sec:" + today() + ":" + key, 0); }
    static void addSectionMs(Context c, String key, long ms) {
        String k = "sec:" + today() + ":" + key;
        SharedPreferences p = prefs(c);
        p.edit().putLong(k, p.getLong(k, 0) + ms).apply();
    }

    /* ---------- foreground time per app from the system's usage events ---------- */
    /** Milliseconds each app was in the foreground between from and to. */
    static Map<String, Long> foreground(Context c, long from, long to) {
        Map<String, Long> total = new HashMap<>();
        UsageStatsManager um = (UsageStatsManager) c.getSystemService(Context.USAGE_STATS_SERVICE);
        if (um == null) return total;
        UsageEvents ev = um.queryEvents(from, to);
        Map<String, Long> open = new HashMap<>();
        UsageEvents.Event e = new UsageEvents.Event();
        while (ev.hasNextEvent()) {
            ev.getNextEvent(e);
            String pkg = e.getPackageName();
            int type = e.getEventType();
            if (type == UsageEvents.Event.ACTIVITY_RESUMED) {
                if (!open.containsKey(pkg)) open.put(pkg, e.getTimeStamp());
            } else if (type == UsageEvents.Event.ACTIVITY_PAUSED || type == UsageEvents.Event.ACTIVITY_STOPPED) {
                Long s = open.remove(pkg);
                if (s != null) total.put(pkg, total.getOrDefault(pkg, 0L) + (e.getTimeStamp() - s));
            } else if (type == UsageEvents.Event.SCREEN_NON_INTERACTIVE) {
                for (Map.Entry<String, Long> o : open.entrySet()) total.put(o.getKey(), total.getOrDefault(o.getKey(), 0L) + (e.getTimeStamp() - o.getValue()));
                open.clear();
            }
        }
        long now = Math.min(to, System.currentTimeMillis());
        for (Map.Entry<String, Long> o : open.entrySet()) total.put(o.getKey(), total.getOrDefault(o.getKey(), 0L) + (now - o.getValue()));
        return total;
    }

    private static long cachedAt = 0;
    private static Map<String, Long> cached = new HashMap<>();
    /** Today's foreground minutes of one app (cached for 20 seconds). */
    static synchronized long todayMinutes(Context c, String pkg) {
        long now = System.currentTimeMillis();
        if (now - cachedAt > 20000 || startOfDay(cachedAt) != startOfDay(now)) {
            cached = foreground(c, startOfDay(now), now);
            cachedAt = now;
        }
        return cached.getOrDefault(pkg, 0L) / 60000;
    }
}
