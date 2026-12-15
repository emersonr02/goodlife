package app.goodlife.emerson;

import android.app.AppOpsManager;
import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Process;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/** Screen time for the web app: permissions, usage per app, the rules and the device admin. */
@CapacitorPlugin(name = "ScreenGuard")
public class ScreenGuardPlugin extends Plugin {

    private boolean usageAccess() {
        Context c = getContext();
        AppOpsManager ops = (AppOpsManager) c.getSystemService(Context.APP_OPS_SERVICE);
        int mode = android.os.Build.VERSION.SDK_INT >= 29
            ? ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), c.getPackageName())
            : ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), c.getPackageName());
        return mode == AppOpsManager.MODE_ALLOWED;
    }

    private boolean accessibilityOn() {
        Context c = getContext();
        String flat = Settings.Secure.getString(c.getContentResolver(), Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
        ComponentName me = new ComponentName(c, GuardService.class);
        return flat != null && (flat.contains(me.flattenToString()) || flat.contains(me.flattenToShortString()));
    }

    private ComponentName admin() { return new ComponentName(getContext(), GuardAdminReceiver.class); }
    private DevicePolicyManager dpm() { return (DevicePolicyManager) getContext().getSystemService(Context.DEVICE_POLICY_SERVICE); }

    @PluginMethod
    public void status(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("usage", usageAccess());
        ret.put("accessibility", accessibilityOn());
        ret.put("admin", dpm().isAdminActive(admin()));
        call.resolve(ret);
    }

    private void open(Intent i) {
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
    }

    @PluginMethod
    public void openUsageSettings(PluginCall call) {
        try { open(new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS, Uri.parse("package:" + getContext().getPackageName()))); }
        catch (Exception e) { open(new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)); }
        call.resolve();
    }

    @PluginMethod
    public void openAccessibilitySettings(PluginCall call) {
        open(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS));
        call.resolve();
    }

    @PluginMethod
    public void requestAdmin(PluginCall call) {
        Intent i = new Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN);
        i.putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, admin());
        i.putExtra(DevicePolicyManager.EXTRA_ADD_EXPLANATION, "Impede que a Avida seja desinstalada enquanto a trava das regras estiver ligada.");
        open(i);
        call.resolve();
    }

    /** Only when strict mode is off: the web app checks the waiting time first. */
    @PluginMethod
    public void removeAdmin(PluginCall call) {
        if (GuardRules.strict(GuardRules.rules(getContext()))) { call.reject("strict"); return; }
        if (dpm().isAdminActive(admin())) dpm().removeActiveAdmin(admin());
        call.resolve();
    }

    @PluginMethod
    public void setRules(PluginCall call) {
        String json = call.getString("rules", "{}");
        GuardRules.setRules(getContext(), json);
        call.resolve();
    }

    @PluginMethod
    public void getRules(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("rules", GuardRules.prefs(getContext()).getString("rules", "{}"));
        call.resolve(ret);
    }

    /** Minutes spent today in each section (Reels, Shorts). */
    @PluginMethod
    public void sections(PluginCall call) {
        JSObject ret = new JSObject();
        for (String[] s : GuardService.SECTIONS) ret.put(s[0], GuardRules.sectionMs(getContext(), s[0]) / 60000);
        call.resolve(ret);
    }

    /** Usage per day for the last `days` days: [{ date, apps: [{ package, label, minutes }] }]. */
    @PluginMethod
    public void usage(PluginCall call) {
        if (!usageAccess()) { call.reject("no-access"); return; }
        int days = Math.max(1, Math.min(31, call.getInt("days", 7)));
        Context c = getContext();
        PackageManager pm = c.getPackageManager();
        Set<String> skip = launchers();
        skip.add(c.getPackageName());
        skip.add("com.android.systemui");
        SimpleDateFormat fmt = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
        JSArray out = new JSArray();
        long today = GuardRules.startOfDay(System.currentTimeMillis());
        for (int d = 0; d < days; d++) {
            long from = today - d * 86400000L, to = from + 86400000L;
            Map<String, Long> m = GuardRules.foreground(c, from, to);
            JSArray apps = new JSArray();
            for (Map.Entry<String, Long> e : m.entrySet()) {
                long min = e.getValue() / 60000;
                if (min < 1 || skip.contains(e.getKey())) continue;
                JSObject a = new JSObject();
                a.put("package", e.getKey());
                a.put("label", label(pm, e.getKey()));
                a.put("minutes", min);
                apps.put(a);
            }
            JSObject day = new JSObject();
            day.put("date", fmt.format(new Date(from)));
            day.put("apps", apps);
            out.put(day);
        }
        JSObject ret = new JSObject();
        ret.put("days", out);
        call.resolve(ret);
    }

    /** The apps that can be opened from the launcher: [{ package, label }]. */
    @PluginMethod
    public void apps(PluginCall call) {
        PackageManager pm = getContext().getPackageManager();
        Intent main = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        List<ResolveInfo> list = pm.queryIntentActivities(main, 0);
        Set<String> seen = new HashSet<>();
        JSArray out = new JSArray();
        for (ResolveInfo ri : list) {
            String pkg = ri.activityInfo.packageName;
            if (!seen.add(pkg) || pkg.equals(getContext().getPackageName())) continue;
            JSObject a = new JSObject();
            a.put("package", pkg);
            a.put("label", ri.loadLabel(pm).toString());
            out.put(a);
        }
        JSObject ret = new JSObject();
        ret.put("apps", out);
        call.resolve(ret);
    }

    private Set<String> launchers() {
        Set<String> s = new HashSet<>();
        Intent home = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME);
        for (ResolveInfo ri : getContext().getPackageManager().queryIntentActivities(home, PackageManager.MATCH_DEFAULT_ONLY)) s.add(ri.activityInfo.packageName);
        return s;
    }

    private static String label(PackageManager pm, String pkg) {
        try {
            ApplicationInfo ai = pm.getApplicationInfo(pkg, 0);
            return pm.getApplicationLabel(ai).toString();
        } catch (Exception e) { return pkg; }
    }
}
