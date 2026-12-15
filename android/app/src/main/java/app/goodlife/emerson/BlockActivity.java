package app.goodlife.emerson;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/** The screen shown when the guard sends the person out of an app. */
public class BlockActivity extends Activity {
    private static final int PLUM = Color.parseColor("#2A1238");
    private static final int CREAM = Color.parseColor("#FFF1E8");
    private static final int SUN = Color.parseColor("#FFC53D");

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().setStatusBarColor(PLUM);
        getWindow().setNavigationBarColor(PLUM);
        String reason = getIntent().getStringExtra("reason");
        String message = getIntent().getStringExtra("message");

        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER_VERTICAL);
        box.setBackgroundColor(PLUM);
        int pad = dp(32);
        box.setPadding(pad, pad, pad, pad);

        TextView title = new TextView(this);
        title.setText("focus".equals(reason) ? "Modo foco" : "strict".equals(reason) ? "Bloqueio a sério" : "Chega por hoje");
        title.setTextColor(SUN);
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 34);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        box.addView(title);

        TextView msg = new TextView(this);
        msg.setText(message == null ? "" : message);
        msg.setTextColor(CREAM);
        msg.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
        msg.setLineSpacing(0, 1.25f);
        msg.setPadding(0, dp(16), 0, dp(32));
        box.addView(msg);

        box.addView(button("Voltar ao início", SUN, PLUM, v -> goHome()));
        View gap = new View(this);
        box.addView(gap, new LinearLayout.LayoutParams(1, dp(12)));
        box.addView(button("Abrir a Avida", Color.TRANSPARENT, CREAM, v -> {
            Intent i = new Intent(this, MainActivity.class);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            startActivity(i);
            finish();
        }));
        setContentView(box);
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
