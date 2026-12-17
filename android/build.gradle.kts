buildscript {
    repositories { google(); mavenCentral() }
    // LiteRT-LM e compilat cu Kotlin 2.4: compilatorul Kotlin trebuie să fie cel puțin la fel de nou.
    dependencies { classpath("org.jetbrains.kotlin:kotlin-gradle-plugin:2.4.21") }
}
plugins {
    id("com.android.application") version "9.5.3" apply false
}
