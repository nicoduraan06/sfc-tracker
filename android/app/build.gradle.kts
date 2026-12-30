import java.util.Properties

plugins {
    id("com.android.application")
}

// Datos del proyecto de Firebase: sin ellos se construye, pero no recibe avisos
if (file("google-services.json").exists()) apply(plugin = "com.google.gms.google-services")

val firma = Properties().apply {
    val f = rootProject.file("firma.properties")
    if (f.exists()) f.inputStream().use { load(it) }
}

android {
    namespace = "es.pisalo.app"
    compileSdk = 37

    defaultConfig {
        applicationId = "es.pisalo.app"
        minSdk = 24
        targetSdk = 37
        versionCode = 3
        versionName = "1.2"
    }

    signingConfigs {
        create("pisalo") {
            storeFile = rootProject.file("firma.p12")
            storePassword = firma.getProperty("clave")
            keyAlias = "pisalo"
            keyPassword = firma.getProperty("clave")
        }
    }

    buildTypes {
        release {
            signingConfig = signingConfigs.getByName("pisalo")
        }
    }
}

// OneSignal publica versiones beta en el mismo sitio que las buenas
configurations.configureEach {
    resolutionStrategy.componentSelection.all {
        if (candidate.group == "com.onesignal" && candidate.version.contains("-")) reject("versión beta")
    }
}

dependencies {
    implementation("com.google.androidbrowserhelper:androidbrowserhelper:2.8.0")
    implementation("com.onesignal:notifications:[5.11.2, 5.99.99]")
}
