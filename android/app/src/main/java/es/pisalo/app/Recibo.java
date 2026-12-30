package es.pisalo.app;

import androidx.annotation.Keep;

import com.onesignal.OneSignal;
import com.onesignal.notifications.INotificationReceivedEvent;
import com.onesignal.notifications.INotificationServiceExtension;

import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * Apunta a qué hora llega cada aviso (api/aviso-recibido), igual que hace la web en
 * OneSignalSDKWorker.js. Va aparte para no retrasar el aviso; si falla, se enseña igual.
 */
@Keep
public class Recibo implements INotificationServiceExtension {
    @Override
    public void onNotificationReceived(INotificationReceivedEvent evento) {
        String aviso = evento.getNotification().getNotificationId();
        String web = evento.getContext().getString(R.string.web);
        new Thread(() -> {
            try {
                String movil = OneSignal.getUser().getPushSubscription().getId();
                HttpURLConnection c = (HttpURLConnection) new URL(web + "api/aviso-recibido").openConnection();
                c.setConnectTimeout(10000);
                c.setReadTimeout(10000);
                c.setDoOutput(true);
                c.setRequestProperty("Content-Type", "application/json");
                String datos = "{\"aviso\":\"" + aviso + "\",\"movil\":\"" + movil.substring(movil.length() - 16) + "\"}";
                c.getOutputStream().write(datos.getBytes(StandardCharsets.UTF_8));
                c.getResponseCode();
                c.disconnect();
            } catch (Exception e) {
                // Sin recibo: el aviso se enseña igual
            }
        }).start();
    }
}
