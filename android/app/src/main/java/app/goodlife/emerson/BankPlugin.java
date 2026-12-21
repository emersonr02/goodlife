package app.goodlife.emerson;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;

/** Hands the payment notifications kept by BankNotificationService to the web app. */
@CapacitorPlugin(name = "GoodLifeBank")
public class BankPlugin extends Plugin {
    @PluginMethod
    public void status(PluginCall call) {
        Context ctx = getContext();
        String flat = Settings.Secure.getString(ctx.getContentResolver(), "enabled_notification_listeners");
        ComponentName me = new ComponentName(ctx, BankNotificationService.class);
        JSObject ret = new JSObject();
        ret.put("enabled", flat != null && flat.contains(me.flattenToString()));
        call.resolve(ret);
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }

    /** Packages accepted by hand in Ajustes (a bank missing from the built-in list). */
    @PluginMethod
    public void setExtraPackages(PluginCall call) {
        try {
            JSArray pk = call.getArray("packages", new JSArray());
            getContext().getSharedPreferences(BankNotificationService.PREFS, Context.MODE_PRIVATE).edit().putString("extra", pk.toString()).apply();
            call.resolve();
        } catch (Exception e) {
            call.reject("save failed");
        }
    }

    /** Returns the kept notifications and forgets them. */
    @PluginMethod
    public void take(PluginCall call) {
        try {
            SharedPreferences p = getContext().getSharedPreferences(BankNotificationService.PREFS, Context.MODE_PRIVATE);
            JSONArray list = new JSONArray(p.getString("pending", "[]"));
            JSONArray skipped = new JSONArray(p.getString("skipped", "[]"));
            p.edit().putString("pending", "[]").putString("skipped", "[]").apply();
            JSObject ret = new JSObject();
            ret.put("items", new JSArray(list.toString()));
            ret.put("skipped", new JSArray(skipped.toString()));
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("read failed");
        }
    }
}
