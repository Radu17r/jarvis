// Aplicație falsă de bancă, doar pentru proba din emulator a listei de blocaj. Nu se instalează pe telefonul adevărat.
plugins { id("com.android.application") }
android {
    namespace = "com.exemplu.mybank"
    compileSdk = 37
    defaultConfig { applicationId = "com.exemplu.mybank"; minSdk = 29; targetSdk = 37; versionCode = 1; versionName = "1" }
}
