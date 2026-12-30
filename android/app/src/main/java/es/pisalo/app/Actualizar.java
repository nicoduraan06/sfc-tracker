package es.pisalo.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

import androidx.core.content.FileProvider;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Descarga la versión nueva y abre la ventana de Android "¿Quieres actualizar esta
 * aplicación?". Si se cierra a medias, se queda aquí con un botón para seguir. Android
 * solo deja actualizar con un archivo que lleve la misma firma que la app instalada.
 */
public class Actualizar extends Activity {
    private TextView texto;
    private ProgressBar barra;
    private Button boton;

    private boolean permisoPedido;
    private boolean descargando;
    private boolean descargada;
    private boolean ventanaAbierta;
    private boolean visible;

    @Override
    protected void onCreate(Bundle estado) {
        super.onCreate(estado);
        // Al dar el permiso, Android puede cerrar la app y volver a abrirla aquí
        permisoPedido = estado != null && estado.getBoolean("permisoPedido");

        int margen = Math.round(32 * getResources().getDisplayMetrics().density);
        texto = new TextView(this);
        texto.setTextColor(0xFFFFFFFF);
        texto.setTextSize(17);
        texto.setGravity(Gravity.CENTER);
        barra = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        barra.setPadding(0, margen / 2, 0, margen / 2);
        boton = new Button(this);
        boton.setAllCaps(false);
        boton.setTextColor(0xFFFFFFFF);
        boton.setBackgroundTintList(ColorStateList.valueOf(getColor(R.color.icono)));
        boton.setOnClickListener(v -> seguir());

        LinearLayout caja = new LinearLayout(this);
        caja.setOrientation(LinearLayout.VERTICAL);
        caja.setGravity(Gravity.BOTTOM);
        caja.setPadding(margen, margen, margen, margen * 4);
        for (View v : new View[]{texto, barra, boton}) {
            caja.addView(v, LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        }
        setContentView(caja);
    }

    @Override
    protected void onSaveInstanceState(Bundle estado) {
        super.onSaveInstanceState(estado);
        estado.putBoolean("permisoPedido", permisoPedido);
    }

    @Override
    protected void onResume() {
        super.onResume();
        visible = true;
        if (ventanaAbierta) {
            parar("La actualización no ha terminado.", "Actualizar");
        } else if (permisoPedido && !tienePermiso()) {
            parar("Falta el permiso para instalar. Actívalo y vuelve atrás.", "Dar permiso");
        } else {
            seguir();
        }
    }

    @Override
    protected void onPause() {
        visible = false;
        super.onPause();
    }

    private void seguir() {
        if (descargando) return;
        if (!tienePermiso()) {
            try {
                permisoPedido = true;
                startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName())));
                return;
            } catch (ActivityNotFoundException e) {
                // Móvil sin esa pantalla: lo pedirá la propia ventana de instalar
            }
        }
        if (descargada) abrirVentana();
        else descargar();
    }

    private boolean tienePermiso() {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.O || getPackageManager().canRequestPackageInstalls();
    }

    private File archivo() {
        return new File(getCacheDir(), "version/PISALO.apk");
    }

    private void descargar() {
        descargando = true;
        texto.setText("Descargando la versión nueva…");
        barra.setProgress(0);
        barra.setVisibility(View.VISIBLE);
        boton.setVisibility(View.GONE);
        new Thread(() -> {
            boolean bien;
            try {
                bajar();
                bien = true;
            } catch (IOException e) {
                bien = false;
            }
            boolean resultado = bien;
            runOnUiThread(() -> {
                descargando = false;
                descargada = resultado;
                if (!resultado) parar("No se ha podido descargar. Mira la conexión y prueba otra vez.", "Reintentar");
                else if (visible) abrirVentana(); // si no, al volver
            });
        }).start();
    }

    private void bajar() throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(getString(R.string.descarga)).openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(15000);
        c.setUseCaches(false);
        try {
            if (c.getResponseCode() != 200) throw new IOException("HTTP " + c.getResponseCode());
            int total = c.getContentLength();
            File destino = archivo();
            destino.getParentFile().mkdirs();
            int bajado = 0;
            try (InputStream de = c.getInputStream(); OutputStream a = new FileOutputStream(destino)) {
                byte[] trozo = new byte[64 * 1024];
                for (int n; (n = de.read(trozo)) != -1; ) {
                    a.write(trozo, 0, n);
                    bajado += n;
                    if (total > 0) barra.setProgress((int) (100L * bajado / total));
                }
            }
            if (total > 0 && bajado != total) throw new IOException("descarga a medias");
        } finally {
            c.disconnect();
        }
    }

    private void abrirVentana() {
        ventanaAbierta = true;
        Uri uri = FileProvider.getUriForFile(this, "es.pisalo.app.archivos", archivo());
        startActivity(new Intent(Intent.ACTION_VIEW)
                .setDataAndType(uri, "application/vnd.android.package-archive")
                // Aparte: si no, se cierra con la app al actualizarla y no sale el botón "Abrir"
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK));
    }

    private void parar(String mensaje, String accion) {
        texto.setText(mensaje);
        barra.setVisibility(View.GONE);
        boton.setText(accion);
        boton.setVisibility(View.VISIBLE);
    }
}
