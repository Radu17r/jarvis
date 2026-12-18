package app.jarvis.android.control

import android.Manifest
import android.app.ActivityManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.media.AudioManager
import android.net.Uri
import android.os.BatteryManager
import android.os.Build
import android.os.Environment
import android.os.StatFs
import android.provider.AlarmClock
import android.provider.Settings
import android.telephony.SmsManager
import app.jarvis.android.nucleu.Blocaj
import app.jarvis.android.nucleu.Text
import org.json.JSONArray
import org.json.JSONObject

/** Tot ce se poate face fără să atingem ecranul: aplicații, alarme, setări, lanternă, volum, apel, SMS. */
object Intentii {
    class Aplicatie(val pachet: String, val nume: String)

    fun aplicatii(c: Context): List<Aplicatie> {
        val i = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        return c.packageManager.queryIntentActivities(i, 0)
            .map { Aplicatie(it.activityInfo.packageName, it.loadLabel(c.packageManager).toString()) }
            .distinctBy { it.pachet }.sortedBy { it.nume.lowercase() }
    }

    fun listaAplicatii(c: Context): JSONArray {
        val a = JSONArray()
        // Aplicațiile de bani nu apar deloc în listă: Jarvis nu are ce face cu ele.
        for (x in aplicatii(c)) if (!Blocaj.esteBlocat(x.pachet, x.nume)) a.put(JSONObject().put("nume", x.nume).put("pachet", x.pachet))
        return a
    }

    /** Aplicația cerută pe nume („whatsapp", „camera") sau pe pachet. */
    fun gasesteAplicatia(c: Context, nume: String?, pachet: String?): Aplicatie? {
        val toate = aplicatii(c)
        if (!pachet.isNullOrBlank()) return toate.firstOrNull { it.pachet == pachet }
        val cautat = Text.curat(nume)
        if (cautat.isEmpty()) return null
        return toate.firstOrNull { Text.curat(it.nume) == cautat }
            ?: toate.firstOrNull { Text.curat(it.nume).startsWith(cautat) }
            ?: toate.firstOrNull { Text.curat(it.nume).split(' ').contains(cautat) }
            ?: toate.firstOrNull { Text.curat(it.nume).contains(cautat) }
            ?: toate.firstOrNull { it.pachet.substringAfterLast('.').lowercase() == cautat.replace(" ", "") }
            // Telefonul în engleză (sau modelul care traduce): „ceas” e „Clock”, „setări” e „Settings”.
            ?: SINONIME[cautat]?.let { alt -> toate.firstOrNull { Text.curat(it.nume) == alt } ?: toate.firstOrNull { Text.curat(it.nume).startsWith(alt) } }
    }

    private val SINONIME = mapOf(
        "ceas" to "clock", "ceasul" to "clock", "setari" to "settings", "setarile" to "settings", "mesaje" to "messages", "mesajele" to "messages",
        "telefon" to "phone", "contacte" to "contacts", "contactele" to "contacts", "poze" to "photos", "pozele" to "photos", "fotografii" to "photos",
        "galerie" to "gallery", "galeria" to "gallery", "camera" to "camera", "fisiere" to "files", "fisierele" to "files", "harti" to "maps", "hartile" to "maps",
        "calendar" to "calendar", "calculator" to "calculator", "vreme" to "weather", "vremea" to "weather", "magazin play" to "play store", "muzica" to "music",
        "inregistrator" to "recorder", "reportofon" to "recorder", "note" to "notes", "notite" to "notes",
    )

    /** Pornește o activitate din serviciul de accesibilitate, dacă e pornit: el are voie și când Jarvis nu e în față. */
    fun porneste(c: Context, i: Intent): Boolean {
        val ctx = ServiciuAccesibilitate.instanta ?: c
        return try { ctx.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); true } catch (_: Exception) { false }
    }

    fun deschide(c: Context, a: Aplicatie): Boolean {
        val i = c.packageManager.getLaunchIntentForPackage(a.pachet) ?: return false
        return porneste(c, i)
    }

    fun alarma(c: Context, ora: Int, minut: Int, eticheta: String?): Boolean = porneste(c, Intent(AlarmClock.ACTION_SET_ALARM)
        .putExtra(AlarmClock.EXTRA_HOUR, ora).putExtra(AlarmClock.EXTRA_MINUTES, minut)
        .putExtra(AlarmClock.EXTRA_MESSAGE, eticheta ?: "Jarvis").putExtra(AlarmClock.EXTRA_SKIP_UI, true))

    fun cronometru(c: Context, secunde: Int, eticheta: String?): Boolean = porneste(c, Intent(AlarmClock.ACTION_SET_TIMER)
        .putExtra(AlarmClock.EXTRA_LENGTH, secunde).putExtra(AlarmClock.EXTRA_MESSAGE, eticheta ?: "Jarvis").putExtra(AlarmClock.EXTRA_SKIP_UI, true))

    fun arataAlarme(c: Context): Boolean = porneste(c, Intent(AlarmClock.ACTION_SHOW_ALARMS))

    private val setari = mapOf(
        "setari" to Settings.ACTION_SETTINGS, "wifi" to Settings.ACTION_WIFI_SETTINGS, "bluetooth" to Settings.ACTION_BLUETOOTH_SETTINGS,
        "date" to Settings.ACTION_DATA_ROAMING_SETTINGS, "avion" to Settings.ACTION_AIRPLANE_MODE_SETTINGS,
        "locatie" to Settings.ACTION_LOCATION_SOURCE_SETTINGS, "nfc" to Settings.ACTION_NFC_SETTINGS,
        "hotspot" to Settings.ACTION_WIRELESS_SETTINGS, "ecran" to Settings.ACTION_DISPLAY_SETTINGS, "sunet" to Settings.ACTION_SOUND_SETTINGS,
        "baterie" to Settings.ACTION_BATTERY_SAVER_SETTINGS, "stocare" to Settings.ACTION_INTERNAL_STORAGE_SETTINGS,
        "aplicatii" to Settings.ACTION_APPLICATION_SETTINGS, "notificari-setari" to Settings.ACTION_ALL_APPS_NOTIFICATION_SETTINGS,
        "data" to Settings.ACTION_DATE_SETTINGS, "limba" to Settings.ACTION_LOCALE_SETTINGS, "tastatura" to Settings.ACTION_INPUT_METHOD_SETTINGS,
        // Cele de mai jos cer acordul înainte să fie deschise (vezi Risc.setariSecuritate).
        "securitate" to Settings.ACTION_SECURITY_SETTINGS, "blocare" to Settings.ACTION_SECURITY_SETTINGS, "biometrie" to Settings.ACTION_SECURITY_SETTINGS,
        "conturi" to Settings.ACTION_SYNC_SETTINGS, "accesibilitate" to Settings.ACTION_ACCESSIBILITY_SETTINGS,
        "acces-notificari" to Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS, "dezvoltator" to Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS,
        "aplicatii-necunoscute" to Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, "vpn" to Settings.ACTION_VPN_SETTINGS,
        "permisiuni" to Settings.ACTION_APPLICATION_SETTINGS, "resetare" to Settings.ACTION_PRIVACY_SETTINGS,
    )

    fun setareCunoscuta(care: String): Boolean = setari.containsKey(care)
    fun deschideSetare(c: Context, care: String): Boolean = porneste(c, Intent(setari[care] ?: Settings.ACTION_SETTINGS))

    fun lanterna(c: Context, pornit: Boolean): Boolean = try {
        val cm = c.getSystemService(CameraManager::class.java)
        val id = cm.cameraIdList.firstOrNull { cm.getCameraCharacteristics(it).get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true }
        if (id == null) false else { cm.setTorchMode(id, pornit); true }
    } catch (_: Exception) { false }

    /** @return nivelul nou, în procente */
    fun volum(c: Context, nivel: Int?, pas: Int?): Int {
        val am = c.getSystemService(AudioManager::class.java)
        val max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
        if (nivel != null) am.setStreamVolume(AudioManager.STREAM_MUSIC, Math.round(nivel.coerceIn(0, 100) * max / 100f), AudioManager.FLAG_SHOW_UI)
        else if (pas != null) repeat(2) { am.adjustStreamVolume(AudioManager.STREAM_MUSIC, if (pas > 0) AudioManager.ADJUST_RAISE else AudioManager.ADJUST_LOWER, AudioManager.FLAG_SHOW_UI) }
        return Math.round(am.getStreamVolume(AudioManager.STREAM_MUSIC) * 100f / max)
    }

    private fun are(c: Context, p: String) = c.checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED

    /**
     * Locația aproximativă: (oraș, lat, lon), coordonatele rotunjite la 0,1° (cam 10 km). Null fără permisiune sau fără o locație recentă.
     * Doar ACCESS_COARSE_LOCATION, doar ultima locație știută de rețea (fără GPS pornit, fără așteptare), mai nouă de 3 ore. Orașul îl dă Geocoder-ul telefonului.
     */
    @Suppress("DEPRECATION", "MissingPermission")
    fun locatieAproximativa(c: Context): Triple<String, Double, Double>? {
        if (!are(c, Manifest.permission.ACCESS_COARSE_LOCATION)) return null
        val lm = c.getSystemService(android.location.LocationManager::class.java) ?: return null
        val l = listOf(android.location.LocationManager.NETWORK_PROVIDER, android.location.LocationManager.PASSIVE_PROVIDER, android.location.LocationManager.FUSED_PROVIDER)
            .mapNotNull { p -> try { if (lm.allProviders.contains(p)) lm.getLastKnownLocation(p) else null } catch (_: Exception) { null } }
            .filter { System.currentTimeMillis() - it.time < 3 * 3_600_000L }.maxByOrNull { it.time } ?: return null
        val lat = Math.round(l.latitude * 10) / 10.0; val lon = Math.round(l.longitude * 10) / 10.0
        val oras = try {
            if (!android.location.Geocoder.isPresent()) "" else android.location.Geocoder(c, java.util.Locale("ro", "RO")).getFromLocation(l.latitude, l.longitude, 1)
                ?.firstOrNull()?.let { it.locality ?: it.subAdminArea ?: it.adminArea }.orEmpty()
        } catch (_: Exception) { "" }
        return Triple(Text.scurt(oras, 60), lat, lon)
    }

    /** @return „sunat" dacă apelul a pornit, „deschis" dacă doar s-a deschis tastatura cu numărul (lipsește permisiunea). */
    fun apel(c: Context, numar: String): String? {
        val uri = Uri.fromParts("tel", numar, null)
        if (are(c, Manifest.permission.CALL_PHONE) && porneste(c, Intent(Intent.ACTION_CALL, uri))) return "sunat"
        return if (porneste(c, Intent(Intent.ACTION_DIAL, uri))) "deschis" else null
    }

    /** @return „trimis" sau „deschis" (mesajul e pregătit, dar îl trimiți tu). */
    fun sms(c: Context, numar: String, text: String): String? {
        if (are(c, Manifest.permission.SEND_SMS)) try {
            val sm = c.getSystemService(SmsManager::class.java)
            val parti = sm.divideMessage(text)
            if (parti.size > 1) sm.sendMultipartTextMessage(numar, null, parti, null, null) else sm.sendTextMessage(numar, null, text, null, null)
            return "trimis"
        } catch (_: Exception) {}
        return if (porneste(c, Intent(Intent.ACTION_SENDTO, Uri.fromParts("smsto", numar, null)).putExtra("sms_body", text))) "deschis" else null
    }

    fun info(c: Context): JSONObject {
        val mi = ActivityManager.MemoryInfo().also { c.getSystemService(ActivityManager::class.java).getMemoryInfo(it) }
        val st = StatFs(Environment.getDataDirectory().path)
        val bm = c.getSystemService(BatteryManager::class.java)
        return JSONObject()
            .put("model", "${Build.MANUFACTURER} ${Build.MODEL}")
            .put("procesor", if (Build.VERSION.SDK_INT >= 31) "${Build.SOC_MANUFACTURER} ${Build.SOC_MODEL}" else Build.HARDWARE)
            .put("android", Build.VERSION.RELEASE).put("api", Build.VERSION.SDK_INT)
            .put("ramTotal", mi.totalMem).put("ramLiber", mi.availMem)
            .put("spatiuTotal", st.totalBytes).put("spatiuLiber", st.availableBytes)
            .put("baterie", bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)).put("laIncarcat", bm.isCharging)
    }
}
