package app.jarvis.android.verificare

import android.Manifest
import android.app.AppOpsManager
import android.app.usage.NetworkStats
import android.app.usage.NetworkStatsManager
import android.app.usage.StorageStatsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.os.Build
import android.os.Process
import android.os.storage.StorageManager
import android.provider.MediaStore
import app.jarvis.android.Aplicatie
import app.jarvis.android.control.Intentii
import app.jarvis.android.nucleu.AgregareUtilizare
import app.jarvis.android.nucleu.Blocaj
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.time.Instant
import java.time.ZoneId

/**
 * Verificarea săptămânală a telefonului: timp de ecran, deschideri, date, spațiu, aplicații nefolosite, versiuni.
 * Doar citește și propune. Nu șterge și nu dezinstalează nimic: fiecare propunere așteaptă apăsarea ta.
 */
object Colector {
    private const val ZI = 86_400_000L
    private const val K_TRIMIS = "raport-trimis"

    fun areAccesUtilizare(c: Context): Boolean {
        val ao = c.getSystemService(AppOpsManager::class.java)
        val mod = if (Build.VERSION.SDK_INT >= 29) ao.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), c.packageName)
        else @Suppress("DEPRECATION") ao.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), c.packageName)
        return mod == AppOpsManager.MODE_ALLOWED
    }

    fun areAccesMedia(c: Context): Boolean = permisiuniMedia().any { c.checkSelfPermission(it) == PackageManager.PERMISSION_GRANTED }
    fun permisiuniMedia(): Array<String> = if (Build.VERSION.SDK_INT >= 33)
        arrayOf(Manifest.permission.READ_MEDIA_IMAGES, Manifest.permission.READ_MEDIA_VIDEO, Manifest.permission.READ_MEDIA_AUDIO)
    else arrayOf(Manifest.permission.READ_EXTERNAL_STORAGE)

    private fun fisier(c: Context) = File(c.filesDir, "verificare/ultima.json")

    fun ultimul(c: Context): JSONObject? = try { JSONObject(fisier(c).readText()) } catch (_: Exception) { null }
    fun eTrimis(c: Context): Boolean = Aplicatie.setari(c).getBoolean(K_TRIMIS, false)
    fun marcheazaTrimis(c: Context) { Aplicatie.setari(c).edit().putBoolean(K_TRIMIS, true).apply() }

    /** Strânge totul și păstrează rezultatul pe telefon. Durează câteva secunde; de chemat de pe un fir de lucru. */
    fun aduna(c: Context, acum: Long = System.currentTimeMillis()): JSONObject {
        val zona = ZoneId.systemDefault()
        // Ultimele 7 zile întregi plus ziua de azi până acum.
        val deLa = Instant.ofEpochMilli(acum).atZone(zona).toLocalDate().minusDays(7).atStartOfDay(zona).toInstant().toEpochMilli()
        val lipsa = JSONArray()
        val pm = c.packageManager
        val utilizare = areAccesUtilizare(c)
        if (!utilizare) lipsa.put("utilizare")

        val ecran = if (utilizare) timpDeEcran(c, zona, deLa, acum) else AgregareUtilizare.Rezultat(emptyMap())
        val ultimaFolosire = if (utilizare) ultimaFolosire(c, acum) else emptyMap()
        val date = if (utilizare) dateFolosite(c, deLa, acum) else emptyMap()
        val cuLansator = Intentii.aplicatii(c).associate { it.pachet to it.nume }

        val aplicatii = JSONArray()
        val nefolosite = JSONArray()
        val propuneri = JSONArray()
        val ssm = c.getSystemService(StorageStatsManager::class.java)
        var spatiuAplicatii = 0L

        for (p in pm.getInstalledPackages(0).sortedBy { it.packageName }) {
            val ai = p.applicationInfo ?: continue
            val pachet = p.packageName
            val sistem = ai.flags and ApplicationInfo.FLAG_SYSTEM != 0 && ai.flags and ApplicationInfo.FLAG_UPDATED_SYSTEM_APP == 0
            val e = ecran.aplicatii[pachet]
            val d = date[ai.uid]
            // Aplicațiile de sistem fără ecran și fără trafic nu spun nimic: le sărim, ca raportul să rămână mic.
            if (sistem && e == null && !cuLansator.containsKey(pachet) && (d == null || d.first + d.second < 5_000_000)) continue
            val nume = cuLansator[pachet] ?: try { pm.getApplicationLabel(ai).toString() } catch (_: Exception) { pachet }
            val financiar = Blocaj.motiv(pachet, nume) == Blocaj.Motiv.FINANCIAR
            val o = JSONObject().put("pachet", pachet).put("nume", nume).put("versiune", p.versionName ?: "")
                .put("cod", p.longVersionCode).put("instalata", p.firstInstallTime).put("actualizata", p.lastUpdateTime).put("sistem", sistem)
            if (financiar) o.put("financiar", true)
            if (e != null && e.totalMs >= 60_000) {
                o.put("ecranMin", e.totalMs / 60_000).put("deschideri", e.deschideri)
                val peZi = JSONObject()
                for ((zi, ore) in e.peZi) peZi.put(zi, JSONArray().also { a -> ore.forEach { a.put(Math.round(it / 60_000.0)) } })
                o.put("peZi", peZi)
            }
            if (d != null && (d.first > 0 || d.second > 0)) o.put("dateWifi", d.first).put("dateMobile", d.second)
            var total = 0L; var cache = 0L
            if (utilizare) try {
                val s = ssm.queryStatsForPackage(StorageManager.UUID_DEFAULT, pachet, Process.myUserHandle())
                total = s.appBytes + s.dataBytes; cache = s.cacheBytes
                o.put("spatiu", JSONObject().put("aplicatie", s.appBytes).put("date", s.dataBytes).put("cache", s.cacheBytes))
                spatiuAplicatii += total
            } catch (_: Exception) {}
            val ultima = maxOf(ultimaFolosire[pachet] ?: 0L, e?.let { acum } ?: 0L)
            if (utilizare) o.put("ultimaFolosire", ultima)
            aplicatii.put(o)

            // Propuneri. Niciuna nu se execută de aici.
            val veche = !sistem && cuLansator.containsKey(pachet) && pachet != c.packageName && utilizare &&
                acum - p.firstInstallTime > 30 * ZI && acum - ultima > 30 * ZI
            if (veche) {
                nefolosite.put(pachet)
                if (!financiar) propuneri.put(JSONObject().put("tip", "dezinstaleaza").put("pachet", pachet).put("nume", nume).put("octeti", total)
                    .put("motiv", if (ultima == 0L) "Nefolosită de peste un an." else "Nefolosită de ${(acum - ultima) / ZI} zile."))
            }
            if (!financiar && cache > 300L * 1024 * 1024) propuneri.put(JSONObject().put("tip", "goleste-cache").put("pachet", pachet).put("nume", nume).put("octeti", cache)
                .put("motiv", "Fișiere temporare mari. Se golesc din Setări, la aplicație, Stocare."))
        }

        val media = if (areAccesMedia(c)) media(c) else { lipsa.put("media"); JSONObject() }
        media.optJSONArray("fisiereMari")?.let { a ->
            for (i in 0 until minOf(a.length(), 10)) a.getJSONObject(i).let { f ->
                if (f.optLong("octeti") > 200L * 1024 * 1024) propuneri.put(JSONObject().put("tip", "fisier-mare").put("nume", f.optString("nume"))
                    .put("cale", f.optString("cale")).put("uri", f.optString("uri")).put("octeti", f.optLong("octeti")).put("motiv", "Fișier mare. Vezi dacă îl mai vrei."))
            }
        }

        val peZi = JSONObject(); for ((zi, ms) in ecran.peZiTotal()) peZi.put(zi, ms / 60_000)
        val peOra = JSONArray(); ecran.peOraTotal().forEach { peOra.put(it / 60_000) }
        val r = JSONObject().put("v", 1).put("tip", "verificare-telefon").put("generat", Instant.ofEpochMilli(acum).toString())
            .put("perioada", JSONObject().put("deLa", deLa).put("panaLa", acum).put("zona", zona.id))
            .put("telefon", Intentii.info(c))
            .put("ecran", JSONObject().put("totalMin", ecran.totalMs / 60_000).put("peZi", peZi).put("peOra", peOra))
            .put("aplicatii", aplicatii).put("spatiuAplicatii", spatiuAplicatii).put("nefolosite", nefolosite)
            .put("stocare", media).put("propuneri", propuneri).put("lipsa", lipsa)
        try { fisier(c).apply { parentFile?.mkdirs() }.writeText(r.toString()) } catch (_: Exception) {}
        Aplicatie.setari(c).edit().putBoolean(K_TRIMIS, false).apply()
        return r
    }

    private fun timpDeEcran(c: Context, zona: ZoneId, deLa: Long, pana: Long): AgregareUtilizare.Rezultat {
        val usm = c.getSystemService(UsageStatsManager::class.java)
        val lista = ArrayList<AgregareUtilizare.Eveniment>()
        val ev = usm.queryEvents(deLa, pana) ?: return AgregareUtilizare.Rezultat(emptyMap())
        val e = UsageEvents.Event()
        while (ev.hasNextEvent()) {
            ev.getNextEvent(e)
            when (e.eventType) {
                AgregareUtilizare.IN_FATA, AgregareUtilizare.IN_SPATE, AgregareUtilizare.OPRIT, AgregareUtilizare.ECRAN_STINS,
                AgregareUtilizare.BLOCAT, AgregareUtilizare.INCHIDERE -> lista.add(AgregareUtilizare.Eveniment(e.packageName ?: "", e.eventType, e.timeStamp))
            }
        }
        return AgregareUtilizare.socoteste(lista, zona, deLa, pana)
    }

    private fun ultimaFolosire(c: Context, acum: Long): Map<String, Long> {
        val usm = c.getSystemService(UsageStatsManager::class.java)
        val r = HashMap<String, Long>()
        for (s in usm.queryUsageStats(UsageStatsManager.INTERVAL_YEARLY, acum - 400 * ZI, acum) ?: emptyList())
            if (s.totalTimeInForeground > 0) r[s.packageName] = maxOf(r[s.packageName] ?: 0, s.lastTimeUsed)
        return r
    }

    /** uid → (octeți pe Wi-Fi, octeți pe date mobile) */
    private fun dateFolosite(c: Context, deLa: Long, pana: Long): Map<Int, Pair<Long, Long>> {
        val nsm = c.getSystemService(NetworkStatsManager::class.java)
        val r = HashMap<Int, Pair<Long, Long>>()
        fun aduna(tip: Int, wifi: Boolean) {
            try {
                val st = nsm.querySummary(tip, null, deLa, pana)
                val b = NetworkStats.Bucket()
                while (st.hasNextBucket()) {
                    st.getNextBucket(b)
                    val n = b.rxBytes + b.txBytes; val v = r[b.uid] ?: (0L to 0L)
                    r[b.uid] = if (wifi) (v.first + n) to v.second else v.first to (v.second + n)
                }
                st.close()
            } catch (_: Exception) {}
        }
        @Suppress("DEPRECATION") aduna(ConnectivityManager.TYPE_WIFI, true)
        @Suppress("DEPRECATION") aduna(ConnectivityManager.TYPE_MOBILE, false)
        return r
    }

    /** Cele mai mari dosare și fișiere dintre poze, filme și muzică. */
    private fun media(c: Context): JSONObject {
        class Dosar { var octeti = 0L; var fisiere = 0 }
        val dosare = HashMap<String, Dosar>()
        val mari = ArrayList<JSONObject>()
        val peTip = longArrayOf(0, 0, 0)
        val col = arrayOf(MediaStore.Files.FileColumns._ID, MediaStore.Files.FileColumns.DISPLAY_NAME, MediaStore.Files.FileColumns.RELATIVE_PATH,
            MediaStore.Files.FileColumns.SIZE, MediaStore.Files.FileColumns.MEDIA_TYPE, MediaStore.Files.FileColumns.DATE_MODIFIED)
        val baza = MediaStore.Files.getContentUri(MediaStore.VOLUME_EXTERNAL)
        try {
            c.contentResolver.query(baza, col, null, null, null)?.use { q ->
                while (q.moveToNext()) {
                    val marime = q.getLong(3); if (marime <= 0) continue
                    val tip = q.getInt(4)
                    val cale = q.getString(2) ?: ""
                    dosare.getOrPut(cale) { Dosar() }.let { it.octeti += marime; it.fisiere++ }
                    when (tip) { MediaStore.Files.FileColumns.MEDIA_TYPE_IMAGE -> peTip[0] += marime; MediaStore.Files.FileColumns.MEDIA_TYPE_VIDEO -> peTip[1] += marime; MediaStore.Files.FileColumns.MEDIA_TYPE_AUDIO -> peTip[2] += marime }
                    if (marime > 50L * 1024 * 1024) mari.add(JSONObject().put("nume", q.getString(1) ?: "").put("cale", cale).put("octeti", marime)
                        .put("tip", when (tip) { 1 -> "imagine"; 3 -> "video"; 2 -> "audio"; else -> "altul" }).put("data", q.getLong(5) * 1000)
                        .put("uri", android.content.ContentUris.withAppendedId(baza, q.getLong(0)).toString()))
                }
            }
        } catch (_: Exception) {}
        val d = JSONArray()
        for ((cale, x) in dosare.entries.sortedByDescending { it.value.octeti }.take(15)) d.put(JSONObject().put("cale", cale).put("octeti", x.octeti).put("fisiere", x.fisiere))
        val f = JSONArray(); mari.sortedByDescending { it.optLong("octeti") }.take(30).forEach { f.put(it) }
        return JSONObject().put("dosare", d).put("fisiereMari", f).put("peTip", JSONObject().put("imagini", peTip[0]).put("video", peTip[1]).put("audio", peTip[2]))
    }

    /** Ecranul sistemului unde omul confirmă dezinstalarea. Aplicația nu dezinstalează nimic singură. */
    fun intentDezinstalare(pachet: String): Intent = Intent(Intent.ACTION_DELETE, android.net.Uri.fromParts("package", pachet, null))
}
