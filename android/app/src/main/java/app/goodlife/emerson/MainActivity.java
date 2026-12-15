package app.goodlife.emerson;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Lets the web app refresh the home-screen widget after it saves new numbers.
        registerPlugin(WidgetPlugin.class);
        // Payment notifications from bank apps, when the person allows it.
        registerPlugin(BankPlugin.class);
        // Screen time: usage per app, limits, focus mode and the device admin.
        registerPlugin(ScreenGuardPlugin.class);
        setIntent(fromShare(getIntent()));
        super.onCreate(savedInstanceState);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(fromShare(intent));
    }

    /**
     * Text shared from another app ("Partilhar" > GoodLife) is turned into the app link
     * goodlife://palavra?t=..., which the web app already knows how to open.
     */
    private Intent fromShare(Intent in) {
        if (in == null || !Intent.ACTION_SEND.equals(in.getAction())) return in;
        CharSequence text = in.getCharSequenceExtra(Intent.EXTRA_TEXT);
        if (text == null) return in;
        String t = text.toString();
        if (t.length() > 300) t = t.substring(0, 300);
        Intent out = new Intent(Intent.ACTION_VIEW, Uri.parse("goodlife://palavra?t=" + Uri.encode(t)));
        out.setPackage(getPackageName());
        return out;
    }
}
