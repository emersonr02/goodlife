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
        if (ime != null && ime.contains("/")) neverBlock.add(ime.substring(0, ime.indexOf('/')));
        handler.post(tick);
    }

    /** Every 15 seconds: count section time and re-check the app on screen. */
    private final Runnable tick = new Runnable() {
        @Override public void run() {
            try { check(current, true); } catch (Exception ignored) { }
            handler.postDelayed(this, 15000);
        }
    };

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        if (event == null || event.getPackageName() == null) return;
        String pkg = event.getPackageName().toString();
        int type = event.getEventType();
        if (type == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
            if (!pkg.equals(current)) { closeSection(); current = pkg; }
            check(pkg, true);
        } else if (type == AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED && pkg.equals(current)) {
            long now = System.currentTimeMillis();
            if (now - lastContentCheck < 1200) return;
            lastContentCheck = now;
            check(pkg, false);
        }
    }

    private void check(String pkg, boolean full) {
        if (pkg == null || pkg.isEmpty()) return;
        JSONObject r = GuardRules.rules(this);

        if (GuardRules.strict(r) && guardsItself(pkg)) {
            leave("strict", "O bloqueio a sério está ligado. Para o desligar, abre a Avida e espera o tempo de segurança.");
            return;
        }
        if (neverBlock.contains(pkg)) { closeSection(); return; }

        JSONArray allowed = GuardRules.focusAllowed(r);
        if (allowed != null && !GuardRules.contains(allowed, pkg) && !isSettings(pkg)) {
            leave("focus", "Modo foco: esta app não está na lista das permitidas até ao fim do foco.");
            return;
        }
        if (full) {
            int lim = GuardRules.appLimit(r, pkg);
            if (lim >= 0 && GuardRules.todayMinutes(this, pkg) >= lim) {
                leave("limit", "Chegaste ao limite de hoje nesta app (" + lim + " min). Amanhã há mais.");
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
                if (key.equals(findSection(current))) leave("section", sectionName(key) + ": chegaste ao limite de hoje (" + slim + " min). O resto da app continua disponível.");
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

    /** Settings pages, app info or the uninstall dialog that mention Avida. */
    private boolean guardsItself(String pkg) {
        boolean risky = isSettings(pkg) || pkg.contains("packageinstaller") || pkg.contains("permissioncontroller");
        if (!risky) return false;
        try {
            AccessibilityNodeInfo root = getRootInActiveWindow();
            if (root == null) return false;
            List<AccessibilityNodeInfo> n = root.findAccessibilityNodeInfosByText("Avida");
            return n != null && !n.isEmpty();
        } catch (Exception e) { return false; }
    }

    private long lastLeave = 0;
    private void leave(String reason, String message) {
        long now = System.currentTimeMillis();
        closeSection();
        performGlobalAction(GLOBAL_ACTION_HOME);
        if (now - lastLeave < 1500) return;
        lastLeave = now;
        Intent i = new Intent(this, BlockActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_NO_HISTORY | Intent.FLAG_ACTIVITY_EXCLUDE_FROM_RECENTS);
        i.putExtra("reason", reason);
        i.putExtra("message", message);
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
