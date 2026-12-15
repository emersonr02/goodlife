package app.goodlife.emerson;

import android.app.admin.DeviceAdminReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Device administrator with no policies: it only makes Avida impossible to uninstall until the
 * administrator is switched off, which strict mode keeps out of reach while it is on.
 */
public class GuardAdminReceiver extends DeviceAdminReceiver {
    @Override
    public CharSequence onDisableRequested(Context context, Intent intent) {
        return "Ao desligar, a Avida pode ser desinstalada e os bloqueios deixam de estar protegidos.";
    }
}
