package app.goodlife.emerson;

import android.app.Notification;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Watches notifications for payments (only when the person turns it on in Android settings).
 * Only notifications with a euro amount and a payment word are kept, on this phone, until the
 * app reads them; everything else is ignored and never stored.
 */
public class BankNotificationService extends NotificationListenerService {
    static final String PREFS = "goodlife_bank";
    private static final Pattern MONEY = Pattern.compile("(€\\s?\\d|\\d[\\d.,]*\\s?(€|eur\\b))", Pattern.CASE_INSENSITIVE);
    private static final Pattern WORDS = Pattern.compile("compra|pagamento|pagou|pago|paguei|debitad|debito|levantamento|transa|enviou|enviaste|recebeu|recebeste|recebid|transfer|paid|payment|spent|purchase|received|sent", Pattern.CASE_INSENSITIVE);

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        try {
            if (sbn == null || getPackageName().equals(sbn.getPackageName())) return;
            Bundle x = sbn.getNotification().extras;
            if (x == null) return;
            CharSequence t = x.getCharSequence(Notification.EXTRA_TITLE);
            CharSequence b = x.getCharSequence(Notification.EXTRA_BIG_TEXT);
            if (b == null) b = x.getCharSequence(Notification.EXTRA_TEXT);
            String title = t == null ? "" : t.toString();
            String text = b == null ? "" : b.toString();
            String all = title + " " + text;
            if (!MONEY.matcher(all).find() || !WORDS.matcher(all).find()) return;
            SharedPreferences p = getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            JSONArray list = new JSONArray(p.getString("pending", "[]"));
            JSONObject o = new JSONObject();
            o.put("pkg", sbn.getPackageName());
            o.put("title", title);
            o.put("text", text.length() > 300 ? text.substring(0, 300) : text);
            o.put("time", sbn.getPostTime());
            list.put(o);
            while (list.length() > 50) list.remove(0);
            p.edit().putString("pending", list.toString()).apply();
        } catch (Exception ignored) { }
    }
}
