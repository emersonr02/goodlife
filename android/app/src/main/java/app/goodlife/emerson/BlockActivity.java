package app.goodlife.emerson;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.json.JSONObject;

/**
 * Shown when the guard takes the person out of an app: which app, why, how much of it today,
 * the day and week in numbers, and when it opens again.
 */
public class BlockActivity extends Activity {
    private static final int PLUM = Color.parseColor("#2A1238");
    private static final int PLUM_2 = Color.parseColor("#3B1D4D");
    private static final int CREAM = Color.parseColor("#FFF1E8");
    private static final int MUTED = Color.parseColor("#C9B3D6");
    private static final int SUN = Color.parseColor("#FFC53D");
    private static final int CORAL = Color.parseColor("#FF7A59");

    private String reason, pkg;
    private int limit;
    private LinearLayout stats;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().setStatusBarColor(PLUM);
        getWindow().setNavigationBarColor(PLUM);
        reason = str(getIntent().getStringExtra("reason"));
        pkg = str(getIntent().getStringExtra("package"));
        limit = getIntent().getIntExtra("limit", -1);
        JSONObject rules = GuardRules.rules(this);
        String section = reason.startsWith("section:") ? reason.substring(8) : null;

        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        int pad = dp(28);
        box.setPadding(pad, dp(48), pad, pad);

        box.addView(text(title(section), 15, SUN, true));
        String name = section != null ? GuardService.sectionName(section) : "strict".equals(reason) ? "Configurações" : label(pkg);
        TextView appName = text(name, 30, CREAM, true);
        appName.setPadding(0, dp(6), 0, dp(24));
        box.addView(appName);

        // the main number: time in this app (or section) today
        long usedMin = section != null ? GuardRules.sectionMs(this, section) / 60000 : "strict".equals(reason) ? -1 : GuardRules.todayMinutes(this, pkg);
        if (usedMin >= 0) {
            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setGravity(Gravity.BOTTOM);
            row.addView(text(hm(usedMin), 44, CREAM, true));
            if (limit > 0) {
                TextView of = text("  de " + hm(limit), 18, MUTED, false);
                of.setPadding(0, 0, 0, dp(8));
                row.addView(of);
            }
            box.addView(row);
            box.addView(text(section != null ? "nesta seção hoje" : "neste app hoje", 14, MUTED, false));
            if (limit > 0) box.addView(bar(Math.min(1f, usedMin / (float) limit)));
        }

        TextView frees = text(frees(section, rules), 16, CREAM, false);
        frees.setPadding(0, dp(20), 0, dp(8));
        frees.setLineSpacing(0, 1.2f);
        box.addView(frees);

        stats = new LinearLayout(this);
        stats.setOrientation(LinearLayout.VERTICAL);
        stats.setPadding(dp(18), dp(14), dp(18), dp(14));
        GradientDrawable sbg = new GradientDrawable();
        sbg.setColor(PLUM_2);
        sbg.setCornerRadius(dp(18));
        stats.setBackground(sbg);
        stats.addView(text("Carregando o uso do dia…", 14, MUTED, false));
        LinearLayout.LayoutParams sp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        sp.topMargin = dp(16);
        sp.bottomMargin = dp(28);
        box.addView(stats, sp);

        box.addView(button("Ir para o início", SUN, PLUM, v -> goHome()));
        box.addView(new View(this), new LinearLayout.LayoutParams(1, dp(12)));
        box.addView(button("Abrir a Avida", Color.TRANSPARENT, CREAM, v -> {
            Intent i = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse("goodlife://tela"));
            i.setPackage(getPackageName());
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            startActivity(i);
            finish();
        }));

        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(PLUM);
        scroll.setFillViewport(true);
        scroll.addView(box, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        setContentView(scroll);
        loadStats();
    }

    private String title(String section) {
        if (section != null) return "Limite da seção atingido";
        switch (reason) {
            case "focus": return "Modo foco ativo";
            case "strict": return "Regras travadas";
            default: return "Limite diário atingido";
        }
    }

    /** When it opens again. */
    private String frees(String section, JSONObject rules) {
        SimpleDateFormat hhmm = new SimpleDateFormat("HH:mm", Locale.US);
        switch (reason) {
            case "focus": {
                long until = GuardRules.focusUntil(rules);
                return "Libera às " + hhmm.format(new Date(until)) + ", quando o foco terminar. Só os apps da lista do foco abrem até lá.";
            }
            case "strict": {
                long until = GuardRules.lockUntil(rules);
                return until > System.currentTimeMillis()
                    ? "As configurações que desligam a Avida ficam travadas até " + dayTime(until) + "."
                    : "As configurações que desligam a Avida ficam travadas enquanto houver limites ou foco. Para afrouxar, peça o desbloqueio na Avida.";
            }
            default:
                return section != null ? "Libera amanhã às 00:00. O resto do app continua liberado." : "Libera amanhã às 00:00.";
        }
    }

    private String dayTime(long t) {
        long today = GuardRules.startOfDay(System.currentTimeMillis());
        long day = GuardRules.startOfDay(t);
        String time = new SimpleDateFormat("HH:mm", Locale.US).format(new Date(t));
        if (day == today) return "hoje às " + time;
        if (day == today + 86400000L) return "amanhã às " + time;
        return new SimpleDateFormat("dd/MM", Locale.US).format(new Date(t)) + " às " + time;
    }

    /** Today's total, the 7-day average and the top 3 apps, read off the main thread. */
    private void loadStats() {
        final Handler ui = new Handler(Looper.getMainLooper());
        new Thread(() -> {
            try {
                Set<String> skip = skipped();
                long now = System.currentTimeMillis();
                long today = GuardRules.startOfDay(now);
                Map<String, Long> m = GuardRules.foreground(this, today, now);
                long total = 0;
                List<Map.Entry<String, Long>> top = new ArrayList<>();
                for (Map.Entry<String, Long> e : m.entrySet()) {
                    if (skip.contains(e.getKey()) || e.getValue() < 60000) continue;
                    total += e.getValue();
                    top.add(e);
                }
                top.sort((a, b) -> Long.compare(b.getValue(), a.getValue()));
                long week = 0;
                int days = 0;
                for (int d = 1; d <= 7; d++) {
                    long from = today - d * 86400000L;
                    long sum = 0;
                    for (Map.Entry<String, Long> e : GuardRules.foreground(this, from, from + 86400000L).entrySet()) {
                        if (!skip.contains(e.getKey())) sum += e.getValue();
                    }
                    if (sum > 0) { week += sum; days++; }
                }
                final long totalMin = total / 60000, avgMin = days > 0 ? week / days / 60000 : -1;
                final List<String[]> rows = new ArrayList<>();
                for (int i = 0; i < Math.min(3, top.size()); i++) rows.add(new String[] { label(top.get(i).getKey()), hm(top.get(i).getValue() / 60000) });
                ui.post(() -> showStats(totalMin, avgMin, rows));
            } catch (Exception e) {
                ui.post(() -> { stats.removeAllViews(); stats.addView(text("Sem acesso ao uso dos apps.", 14, MUTED, false)); });
            }
        }).start();
    }

    private void showStats(long totalMin, long avgMin, List<String[]> rows) {
        stats.removeAllViews();
        stats.addView(statRow("Celular hoje", hm(totalMin), CREAM));
        if (avgMin >= 0) {
            long diff = totalMin - avgMin;
            String cmp = Math.abs(diff) < 5 ? "na média" : (diff > 0 ? hm(diff) + " acima" : hm(-diff) + " abaixo");
            stats.addView(statRow("Média por dia (7 dias)", hm(avgMin), CREAM));
            stats.addView(statRow("Hoje em relação à média", cmp, diff > 5 ? CORAL : CREAM));
        }
        if (!rows.isEmpty()) {
            TextView h = text("Mais usados hoje", 13, MUTED, false);
            h.setPadding(0, dp(14), 0, dp(4));
            stats.addView(h);
            for (String[] r : rows) stats.addView(statRow(r[0], r[1], CREAM));
        }
    }

    private LinearLayout statRow(String label, String value, int valueColor) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setPadding(0, dp(6), 0, dp(6));
        TextView l = text(label, 15, MUTED, false);
        row.addView(l, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        row.addView(text(value, 15, valueColor, true));
        return row;
    }

    private View bar(float frac) {
        FrameLayout track = new FrameLayout(this);
        GradientDrawable t = new GradientDrawable();
        t.setColor(PLUM_2);
        t.setCornerRadius(dp(4));
        track.setBackground(t);
        View fill = new View(this);
        GradientDrawable f = new GradientDrawable();
        f.setColor(frac >= 1f ? CORAL : SUN);
        f.setCornerRadius(dp(4));
        fill.setBackground(f);
        track.addView(fill, new FrameLayout.LayoutParams(0, dp(8)));
        track.post(() -> {
            ViewGroup.LayoutParams lp = fill.getLayoutParams();
            lp.width = Math.round(track.getWidth() * frac);
            fill.setLayoutParams(lp);
        });
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(8));
        lp.topMargin = dp(12);
        track.setLayoutParams(lp);
        return track;
    }

    private Set<String> skipped() {
        Set<String> s = new HashSet<>();
        s.add(getPackageName());
        s.add("com.android.systemui");
        Intent home = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME);
        for (ResolveInfo ri : getPackageManager().queryIntentActivities(home, PackageManager.MATCH_DEFAULT_ONLY)) s.add(ri.activityInfo.packageName);
        return s;
    }

    private String label(String p) {
        if (p == null || p.isEmpty()) return "App";
        try {
            PackageManager pm = getPackageManager();
            ApplicationInfo ai = pm.getApplicationInfo(p, 0);
            return pm.getApplicationLabel(ai).toString();
        } catch (Exception e) { return p; }
    }

    static String hm(long min) {
        if (min < 60) return min + " min";
        return (min / 60) + " h " + String.format(Locale.US, "%02d", min % 60);
    }

    private static String str(String s) { return s == null ? "" : s; }

    private TextView text(String s, int sp, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextColor(color);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        return t;
    }

    private Button button(String text, int bg, int fg, View.OnClickListener on) {
        Button b = new Button(this);
        b.setText(text);
        b.setAllCaps(false);
        b.setTextColor(fg);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17);
        GradientDrawable d = new GradientDrawable();
        d.setColor(bg);
        d.setCornerRadius(dp(16));
        if (bg == Color.TRANSPARENT) d.setStroke(dp(2), fg);
        b.setBackground(d);
        b.setOnClickListener(on);
        b.setLayoutParams(new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(56)));
        return b;
    }

    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    private void goHome() {
        Intent home = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME);
        home.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        startActivity(home);
        finish();
    }

    @Override
    public void onBackPressed() { goHome(); }
}
