import java.util.Properties

plugins {
    id("com.android.application")
}

// Semnarea: cheia și parola stau doar pe acest calculator, în android/semnare (vezi semnare/CITESTE.txt).
val semnare = Properties().apply {
    val f = rootProject.file("semnare/semnare.properties")
    if (f.exists()) f.inputStream().use { load(it) }
}

android {
    namespace = "app.jarvis.android"
    compileSdk = 37

    defaultConfig {
        applicationId = "app.jarvis.android"
        minSdk = 29
        targetSdk = 37
        versionCode = 11
        versionName = "1.7.0"
    }

    signingConfigs {
        if (semnare.getProperty("fisier") != null) create("jarvis") {
            storeFile = rootProject.file("semnare/" + semnare.getProperty("fisier"))
            storePassword = semnare.getProperty("parola")
            keyAlias = semnare.getProperty("alias")
            keyPassword = semnare.getProperty("parola")
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.findByName("jarvis")
            // Telefoanele Samsung sunt arm64; fără celelalte arhitecturi APK-ul rămâne mic.
            ndk { abiFilters += "arm64-v8a" }
        }
        debug {
            applicationIdSuffix = ".proba"
            ndk { abiFilters += listOf("arm64-v8a", "x86_64") }
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    buildFeatures { buildConfig = true }
    packaging { resources.excludes += setOf("META-INF/*.kotlin_module", "META-INF/LICENSE*", "META-INF/NOTICE*") }
    testOptions { unitTests.isReturnDefaultValues = true }
    lint { abortOnError = false; checkReleaseBuilds = false }
}

kotlin { jvmToolchain(17) }

dependencies {
    implementation("androidx.core:core-ktx:1.20.0")
    implementation("androidx.webkit:webkit:1.18.0")
    implementation("androidx.work:work-runtime-ktx:2.12.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.11.0")
    implementation("com.google.ai.edge.litertlm:litertlm-android:0.20.1")
    implementation("com.google.android.gms:play-services-code-scanner:16.1.0")

    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20250517")
}
