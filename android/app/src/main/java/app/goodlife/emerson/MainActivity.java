package app.goodlife.emerson;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Lets the web app refresh the home-screen widget after it saves new numbers.
        registerPlugin(WidgetPlugin.class);
        // Payment notifications from bank apps, when the person allows it.
        registerPlugin(BankPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
