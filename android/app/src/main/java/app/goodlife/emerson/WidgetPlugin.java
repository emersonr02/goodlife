package app.goodlife.emerson;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Receives the widget's texts from the web app and redraws every GoodLife widget. */
@CapacitorPlugin(name = "GoodLifeWidget")
public class WidgetPlugin extends Plugin {
    @PluginMethod
    public void update(PluginCall call) {
        Context ctx = getContext();
        SharedPreferences.Editor ed = ctx.getSharedPreferences(GoodLifeWidget.PREFS, Context.MODE_PRIVATE).edit();
        for (String k : new String[] { "title", "value", "sub", "next" }) {
            String v = call.getString(k);
            if (v != null) ed.putString(k, v);
        }
        ed.apply();
        AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
        int[] ids = mgr.getAppWidgetIds(new ComponentName(ctx, GoodLifeWidget.class));
        for (int id : ids) GoodLifeWidget.draw(ctx, mgr, id);
        JSObject ret = new JSObject();
        ret.put("widgets", ids.length);
        call.resolve(ret);
    }
}
