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
 * Only notifications from bank and wallet apps (BANK_PREFIXES, plus packages accepted in Ajustes)
 * are read at all; of those, only the ones with a euro amount and a payment word are kept, on this
 * phone, until the app reads them. From any other app with something like a payment, only the
 * package name is noted (never the text), so Ajustes can offer to accept a bank missing here.
 * The list matches src/lib/bankApps.js.
 */
public class BankNotificationService extends NotificationListenerService {
    static final String PREFS = "goodlife_bank";
    private static final Pattern MONEY = Pattern.compile("(€\\s?\\d|\\d[\\d.,]*\\s?(€|eur\\b))", Pattern.CASE_INSENSITIVE);
    private static final Pattern WORDS = Pattern.compile("compra|pagamento|pagou|pago|paguei|debitad|debito|levantamento|transa|enviou|enviaste|recebeu|recebeste|recebid|transfer|paid|payment|spent|purchase|received|sent", Pattern.CASE_INSENSITIVE);

    static final String[] BANK_PREFIXES = {
        "com.revolut.", "pt.sibs.", "pt.cgd.", "wit.android.bcpBankingApp", "pt.millenniumbcp.", "pt.bcp.",
        "pt.santandertotta.", "pt.santander.", "pt.bancobpi.", "pt.bpi.", "pt.novobanco.", "pt.activobank.", "com.activobank.",
        "pt.moey.", "pt.creditoagricola.", "pt.montepio.", "com.google.android.apps.walletnfcrel", "com.paypal.",
        "de.number26.", "com.transferwise."
    };

    static boolean isBank(String pkg, SharedPreferences p) {
        String low = pkg.toLowerCase();
        for (String x : BANK_PREFIXES) if (low.startsWith(x.toLowerCase())) return true;
        try {
            JSONArray extra = new JSONArray(p.getString("extra", "[]"));
            for (int i = 0; i < extra.length(); i++) if (low.equals(extra.getString(i).toLowerCase())) return true;
        } catch (Exception ignored) { }
        return false;
    }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        try {
            if (sbn == null || getPackageName().equals(sbn.getPackageName())) return;
            SharedPreferences p = getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            boolean bank = isBank(sbn.getPackageName(), p);
            Bundle x = sbn.getNotification().extras;
            if (x == null) return;
            CharSequence t = x.getCharSequence(Notification.EXTRA_TITLE);
            CharSequence b = x.getCharSequence(Notification.EXTRA_BIG_TEXT);
            if (b == null) b = x.getCharSequence(Notification.EXTRA_TEXT);
            String title = t == null ? "" : t.toString();
            String text = b == null ? "" : b.toString();
            String all = title + " " + text;
            if (!MONEY.matcher(all).find() || !WORDS.matcher(all).find()) return;
            if (!bank) {
                // only the package name, so a missing bank can be accepted in Ajustes
                JSONArray sk = new JSONArray(p.getString("skipped", "[]"));
                String pkg = sbn.getPackageName();
                boolean seen = false;
                for (int i = 0; i < sk.length(); i++) if (pkg.equals(sk.getString(i))) seen = true;
                if (!seen) { sk.put(pkg); while (sk.length() > 20) sk.remove(0); p.edit().putString("skipped", sk.toString()).apply(); }
                return;
            }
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
