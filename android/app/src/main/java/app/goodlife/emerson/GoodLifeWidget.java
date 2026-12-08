package app.goodlife.emerson;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.widget.RemoteViews;

/** Home-screen widget: what can be spent today, the next thing on the plan, and "+ Gasto". */
public class GoodLifeWidget extends AppWidgetProvider {
    static final String PREFS = "goodlife_widget";

    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        for (int id : ids) draw(ctx, mgr, id);
    }

    static PendingIntent open(Context ctx, String path, int code) {
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse("goodlife://" + path), ctx, MainActivity.class);
        i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(ctx, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void draw(Context ctx, AppWidgetManager mgr, int id) {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_goodlife);
        v.setTextViewText(R.id.w_title, p.getString("title", "Podes gastar hoje"));
        v.setTextViewText(R.id.w_value, p.getString("value", "Abre a GoodLife"));
        v.setTextViewText(R.id.w_sub, p.getString("sub", ""));
        v.setTextViewText(R.id.w_next, p.getString("next", ""));
        v.setOnClickPendingIntent(R.id.w_root, open(ctx, "hoje", 1));
        v.setOnClickPendingIntent(R.id.w_add, open(ctx, "gasto", 2));
        mgr.updateAppWidget(id, v);
    }
}
