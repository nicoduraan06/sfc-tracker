package es.pisalo.app;

import android.content.Context;

import com.onesignal.OneSignal;

import org.json.JSONObject;

import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Scanner;

/**
 * Entra en OneSignal con la cuenta que tiene la sesión abierta en la web. La app no
 * ve esa sesión: se lo pregunta al servidor (api/vincular-app). Sin conexión, sigue
 * con la última cuenta.
 */
final class Cuenta {
    static void sincronizar(Context contexto, String movil) {
        String web = contexto.getString(R.string.web);
        new Thread(() -> {
            try {
                HttpURLConnection c = (HttpURLConnection) new URL(web + "api/vincular-app").openConnection();
                c.setConnectTimeout(10000);
                c.setReadTimeout(10000);
                c.setRequestProperty("X-Movil", movil);
                if (c.getResponseCode() != 200) return;
                String texto;
                try (Scanner s = new Scanner(c.getInputStream(), "UTF-8").useDelimiter("\\A")) {
                    texto = s.next();
                }
                JSONObject datos = new JSONObject(texto);
                if (!datos.isNull("usuario")) {
                    OneSignal.login(datos.getString("usuario"));
                } else if (!OneSignal.getUser().getExternalId().isEmpty()) {
                    OneSignal.logout();
                }
            } catch (Exception e) {
                // Sin conexión: se intenta otra vez al volver a abrirla
            }
        }).start();
    }
}
