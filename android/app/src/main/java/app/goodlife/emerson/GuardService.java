package app.goodlife.emerson;

import android.accessibilityservice.AccessibilityService;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.accessibility.AccessibilityWindowInfo;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Watches which app (and which part of it) is on screen and enforces the rules from GuardRules:
 * daily limits per app, limits on Reels and Shorts, focus mode (only the allowed apps) and, in
 * strict mode, keeps the person out of the settings pages that would switch the guard off.
 */
public class GuardService extends AccessibilityService {
    /** Sections inside apps, found by the ids of their views. They can change with app updates. */
    static final String[][] SECTIONS = {
        { "ig_reels", "com.instagram.android", "clips_viewer_view_pager", "clips_video_container", "clips_viewer_container", "clips_tab_viewer" },
        { "yt_shorts", "com.google.android.youtube", "reel_recycler", "reel_watch_player", "reel_player_page_container", "shorts_container" },
        { "fb_reels", "com.facebook.katana", "reels_viewer", "fb_shorts_viewer_root" }
    };

    private final Handler handler = new Handler(Looper.getMainLooper());
    private String current = "";
    private String sectionKey = null;
    private long sectionSince = 0;
    private long lastContentCheck = 0;
    private final Set<String> neverBlock = new HashSet<>();
    private final Set<String> overlays = new HashSet<>();

    @Override
    protected void onServiceConnected() {
        neverBlock.add(getPackageName());
        neverBlock.add("android");
        neverBlock.add("com.android.systemui");
        neverBlock.add("com.android.phone");
        neverBlock.add("com.google.android.dialer");
        neverBlock.add("com.samsung.android.dialer");
        neverBlock.add("com.android.server.telecom");
        neverBlock.add("com.android.emergency");
        // the home screen and the keyboard
        Intent home = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME);
        List<ResolveInfo> homes = getPackageManager().queryIntentActivities(home, PackageManager.MATCH_DEFAULT_ONLY);
        for (ResolveInfo ri : homes) neverBlock.add(ri.activityInfo.packageName);
        String ime = Settings.Secure.getString(getContentResolver(), Settings.Secure.DEFAULT_INPUT_METHOD);
        if (ime != null && ime.contains("/")) { String k = ime.substring(0, ime.indexOf('/')); neverBlock.add(k); overlays.add(k); }
        overlays.add("com.android.systemui");
        handler.post(tick);
    }

    /** Every 5 seconds: count section time and re-check the app really in front. */
    private final Runnable tick = new Runnable() {
        @Override public void run() {
            try { follow(frontPackage(null), true); } catch (Exception ignored) { }
            handler.postDelayed(this, 5000);
        }
    };

    /**
     * The app in front. Events alone are not enough: apps like Instagram change screens without
     * a window event, and the keyboard or the notification shade send events of their own.
     * So ask for the focused application window; the event's package is only the fallback.
     */
    private String frontPackage(String fallback) {
        try {
            List<AccessibilityWindowInfo> ws = getWindows();
            String app = null;
            for (AccessibilityWindowInfo w : ws) {
                if (w.getType() != AccessibilityWindowInfo.TYPE_APPLICATION) continue;
                AccessibilityNodeInfo r = w.getRoot();
                if (r == null || r.getPackageName() == null) continue;
                String p = r.getPackageName().toString();
                if (w.isFocused() || w.isActive()) return p;
                if (app == null) app = p;
            }
            if (app != null) return app;
            AccessibilityNodeInfo root = getRootInActiveWindow();
            if (root != null && root.getPackageName() != null) return root.getPackageName().toString();
        } catch (Exception ignored) { }
        return fallback;
    }

    private void follow(String pkg, boolean full) {
        if (pkg == null || pkg.isEmpty()) return;
        if (!pkg.equals(current)) { closeSection(); current = pkg; full = true; }
        check(pkg, full);
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        if (event == null) return;
        String evPkg = event.getPackageName() == null ? null : event.getPackageName().toString();
        int type = event.getEventType();
        if (type == AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED) {
            long now = System.currentTimeMillis();
            if (now - lastContentCheck < 1200) return;
            lastContentCheck = now;
            follow(frontPackage(null), false);
        } else {
            // window opened or windows changed: the keyboard and the shade do not count as the app
            String fallback = evPkg != null && !overlays.contains(evPkg) ? evPkg : null;
            follow(frontPackage(fallback), true);
        }
    }

    private void check(String pkg, boolean full) {
        if (pkg == null || pkg.isEmpty()) return;
        JSONObject r = GuardRules.rules(this);

        if (GuardRules.strict(r) && guardsItself(pkg)) {
            leave("strict", pkg, -1);
            return;
        }
        if (neverBlock.contains(pkg)) { closeSection(); return; }

        JSONArray allowed = GuardRules.focusAllowed(r);
        if (allowed != null && !GuardRules.contains(allowed, pkg) && !isSettings(pkg)) {
            leave("focus", pkg, -1);
            return;
        }
        if (full) {
            int lim = GuardRules.appLimit(r, pkg);
            if (lim >= 0 && GuardRules.todayMinutes(this, pkg) >= lim) {
                leave("limit", pkg, lim);
                return;
            }
        }
        // sections inside the app
        String found = findSection(pkg);
        long now = System.currentTimeMillis();
        if (found == null) { closeSection(); return; }
        if (!found.equals(sectionKey)) { closeSection(); sectionKey = found; sectionSince = now; }
        else { GuardRules.addSectionMs(this, found, now - sectionSince); sectionSince = now; }
        int slim = GuardRules.sectionLimit(r, found);
        if (slim >= 0 && GuardRules.sectionMs(this, found) >= slim * 60000L) {
            closeSection();
            performGlobalAction(GLOBAL_ACTION_BACK);
            final String key = found;
            handler.postDelayed(() -> {
                if (key.equals(findSection(current))) leave("section:" + key, current, slim);
            }, 900);
        }
    }

    private void closeSection() {
        if (sectionKey != null) GuardRules.addSectionMs(this, sectionKey, System.currentTimeMillis() - sectionSince);
        sectionKey = null;
    }

    private String findSection(String pkg) {
        AccessibilityNodeInfo root = null;
        try {
            for (String[] s : SECTIONS) {
                if (!s[1].equals(pkg)) continue;
                if (root == null) root = getRootInActiveWindow();
                if (root == null) return null;
                for (int i = 2; i < s.length; i++) {
                    List<AccessibilityNodeInfo> n = root.findAccessibilityNodeInfosByViewId(pkg + ":id/" + s[i]);
                    if (n != null && !n.isEmpty()) {
                        for (AccessibilityNodeInfo x : n) if (x.isVisibleToUser()) return s[0];
                    }
                }
            }
        } catch (Exception ignored) { }
        return null;
    }

    static String sectionName(String key) {
        switch (key) {
            case "ig_reels": return "Reels do Instagram";
            case "yt_shorts": return "Shorts do YouTube";
            case "fb_reels": return "Reels do Facebook";
            default: return key;
        }
    }

    private boolean isSettings(String pkg) { return pkg.contains("settings") || pkg.equals("com.android.settings"); }

    /**
     * Settings pages, app info or the uninstall dialog that mention Avida. The installer is only
     * blocked when it is uninstalling: installing an update of Avida must always go through.
     */
    private boolean guardsItself(String pkg) {
        boolean installer = pkg.contains("packageinstaller");
        boolean risky = isSettings(pkg) || installer || pkg.contains("permissioncontroller");
        if (!risky) return false;
        try {
            AccessibilityNodeInfo root = getRootInActiveWindow();
            if (root == null || !has(root, "Avida")) return false;
            return !installer || has(root, "desinstalar") || has(root, "Desinstalar") || has(root, "uninstall") || has(root, "Uninstall");
        } catch (Exception e) { return false; }
    }

    private static boolean has(AccessibilityNodeInfo root, String text) {
        List<AccessibilityNodeInfo> n = root.findAccessibilityNodeInfosByText(text);
        return n != null && !n.isEmpty();
    }

    private long lastLeave = 0;
    private void leave(String reason, String pkg, int limit) {
        long now = System.currentTimeMillis();
        closeSection();
        performGlobalAction(GLOBAL_ACTION_HOME);
        if (now - lastLeave < 1500) return;
        lastLeave = now;
        Intent i = new Intent(this, BlockActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_NO_HISTORY | Intent.FLAG_ACTIVITY_EXCLUDE_FROM_RECENTS);
        i.putExtra("reason", reason);
        i.putExtra("package", pkg);
        i.putExtra("limit", limit);
        try { startActivity(i); } catch (Exception ignored) { }
    }

    @Override public void onInterrupt() { }

    @Override
    public void onDestroy() {
        handler.removeCallbacks(tick);
        closeSection();
        super.onDestroy();
    }
}
