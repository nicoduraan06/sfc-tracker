package es.pisalo.app;

import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;

import com.google.androidbrowserhelper.trusted.LauncherActivity;
import com.onesignal.Continue;
import com.onesignal.OneSignal;

/**
 * Pide permiso para los avisos y abre la web a pantalla completa. Le pasa qué móvil
 * es (?movil=) para que la web lo vincule con la cuenta que tenga la sesión abierta.
 */
public class MainActivity extends LauncherActivity {
    private static final long ESPERA_MAXIMA_MS = 10000;

    private final Handler reloj = new Handler(Looper.getMainLooper());

    @Override
    protected void onCreate(Bundle estado) {
        super.onCreate(estado);
        if (isFinishing() || isDestroyed()) return;
        // Si ya contestó, no vuelve a preguntar y sigue al momento
        OneSignal.getNotifications().requestPermission(false, Continue.with(r ->
                runOnUiThread(() -> abrir(System.currentTimeMillis() + ESPERA_MAXIMA_MS))));
    }

    @Override
    protected boolean shouldLaunchImmediately() {
        return false;
    }

    /** La primera vez, OneSignal tarda un momento en dar de alta el móvil. */
    private void abrir(long limite) {
        if (isFinishing() || isDestroyed()) return;
        if (movil().isEmpty() && System.currentTimeMillis() < limite) {
            reloj.postDelayed(() -> abrir(limite), 200);
            return;
        }
        launchTwa();
    }

    private static String movil() {
        String id = OneSignal.getUser().getPushSubscription().getId();
        return id == null || id.startsWith("local-") ? "" : id;
    }

    @Override
    protected Uri getLaunchingUrl() {
        Uri url = super.getLaunchingUrl();
        return movil().isEmpty() ? url : url.buildUpon().appendQueryParameter("movil", movil()).build();
    }
}
