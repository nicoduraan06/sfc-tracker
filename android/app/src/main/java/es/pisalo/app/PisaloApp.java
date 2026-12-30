package es.pisalo.app;

import android.app.Application;

import com.onesignal.OneSignal;

/** Los avisos los recibe la propia app, sin pasar por Chrome, que los retrasa con el móvil en reposo. */
public class PisaloApp extends Application {
    @Override
    public void onCreate() {
        super.onCreate();
        // El mismo de la web (frontend/src/lib/onesignal.ts); no es secreto
        OneSignal.initWithContext(this, "f09f9903-075f-486d-aac1-773b12f9e475");
    }
}
