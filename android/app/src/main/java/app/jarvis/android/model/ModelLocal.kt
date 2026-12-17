package app.jarvis.android.model

import android.app.ActivityManager
import android.app.DownloadManager
import android.content.Context
import android.database.Cursor
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.StatFs
import app.jarvis.android.Aplicatie
import app.jarvis.android.nucleu.AlegereModel
import org.json.JSONObject
import java.io.File
import java.security.MessageDigest

/**
 * Modelul care răspunde fără internet. Nu e în APK: se descarcă o singură dată, doar pe Wi-Fi,
 * din depozitul public al modelului, și se verifică octet cu octet (SHA-256) înainte de folosire.
 */
object ModelLocal {
    enum class Stare { LIPSA, SE_DESCARCA, SE_VERIFICA, GATA, EROARE }

    private const val K_MODEL = "model-id"
    private const val K_DESCARCARE = "model-descarcare"
    private const val K_VERIFICAT = "model-verificat-"
    private const val K_EROARE = "model-eroare"
    const val K_INTREBAT = "model-intrebat"
    @Volatile private var verific = false

    fun ramTotal(c: Context): Long = ActivityManager.MemoryInfo().also { c.getSystemService(ActivityManager::class.java).getMemoryInfo(it) }.totalMem

    /** Modelul ales pentru acest telefon: cel ales de om, altfel cel mai mare care încape în memorie. */
    fun ales(c: Context): AlegereModel.Model = AlegereModel.dupaId(Aplicatie.setari(c).getString(K_MODEL, null)) ?: AlegereModel.alege(ramTotal(c))

    fun alege(c: Context, m: AlegereModel.Model) { Aplicatie.setari(c).edit().putString(K_MODEL, m.id).remove(K_EROARE).apply() }

    private fun dosar(c: Context): File = File(c.getExternalFilesDir(null) ?: c.filesDir, "modele").apply { mkdirs() }
    fun fisier(c: Context, m: AlegereModel.Model = ales(c)): File = File(dosar(c), m.fisier)
    private fun partial(c: Context, m: AlegereModel.Model): File = File(dosar(c), m.fisier + ".part")

    fun peWifi(c: Context): Boolean {
        val cm = c.getSystemService(ConnectivityManager::class.java)
        val caps = cm.getNetworkCapabilities(cm.activeNetwork ?: return false) ?: return false
        return caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) || caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET)
    }

    fun spatiuLiber(c: Context): Long = StatFs(dosar(c).path).availableBytes

    fun stare(c: Context): Stare {
        val m = ales(c); val s = Aplicatie.setari(c)
        if (fisier(c, m).length() == m.octeti && s.getBoolean(K_VERIFICAT + m.id, false)) return Stare.GATA
        if (verific) return Stare.SE_VERIFICA
        val id = s.getLong(K_DESCARCARE, -1)
        if (id >= 0) return when (stareDescarcare(c, id).first) {
            DownloadManager.STATUS_SUCCESSFUL -> Stare.SE_VERIFICA
            DownloadManager.STATUS_FAILED, -1 -> Stare.EROARE
            else -> Stare.SE_DESCARCA
        }
        return if (s.getString(K_EROARE, null) != null) Stare.EROARE else Stare.LIPSA
    }

    /** (starea din DownloadManager sau -1, octeți descărcați) */
    private fun stareDescarcare(c: Context, id: Long): Pair<Int, Long> {
        val dm = c.getSystemService(DownloadManager::class.java)
        val cur: Cursor = dm.query(DownloadManager.Query().setFilterById(id)) ?: return -1 to 0
        cur.use {
            if (!it.moveToFirst()) return -1 to 0
            return it.getInt(it.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS)) to it.getLong(it.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR))
        }
    }

    fun descarcat(c: Context): Long = Aplicatie.setari(c).getLong(K_DESCARCARE, -1).let { if (it < 0) 0 else stareDescarcare(c, it).second }

    /** Pornește descărcarea. Întoarce null dacă a pornit, altfel motivul pe înțeles. */
    fun descarca(c: Context): String? {
        val m = ales(c)
        if (stare(c) == Stare.GATA || stare(c) == Stare.SE_DESCARCA) return null
        if (!peWifi(c)) return "Modelul are ${m.marimeText}. Se descarcă doar pe Wi-Fi. Conectează-te la Wi-Fi și încearcă din nou."
        if (spatiuLiber(c) < AlegereModel.spatiuNecesar(m)) return "Nu e destul loc pe telefon: modelul are ${m.marimeText}."
        anuleaza(c)
        val cerere = DownloadManager.Request(Uri.parse(m.url))
            .setTitle("Jarvis: modelul pentru modul offline").setDescription(m.nume + ", " + m.marimeText)
            .setAllowedNetworkTypes(DownloadManager.Request.NETWORK_WIFI).setAllowedOverMetered(false).setAllowedOverRoaming(false)
            .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE)
            .setDestinationUri(Uri.fromFile(partial(c, m)))
        val id = try { c.getSystemService(DownloadManager::class.java).enqueue(cerere) } catch (_: Exception) { return "Telefonul nu a putut porni descărcarea." }
        Aplicatie.setari(c).edit().putLong(K_DESCARCARE, id).remove(K_EROARE).remove(K_VERIFICAT + m.id).apply()
        return null
    }

    fun anuleaza(c: Context) {
        val s = Aplicatie.setari(c); val id = s.getLong(K_DESCARCARE, -1)
        if (id >= 0) try { c.getSystemService(DownloadManager::class.java).remove(id) } catch (_: Exception) {}
        for (m in AlegereModel.toate) partial(c, m).delete()
        s.edit().remove(K_DESCARCARE).apply()
    }

    /** Șterge modelul de pe telefon. */
    fun sterge(c: Context) {
        anuleaza(c)
        for (m in AlegereModel.toate) fisier(c, m).delete()
        Aplicatie.setari(c).edit().also { e -> AlegereModel.toate.forEach { e.remove(K_VERIFICAT + it.id) } }.remove(K_EROARE).apply()
    }

    /**
     * De chemat de pe un fir de lucru, din când în când: dacă descărcarea s-a terminat, verifică fișierul și îl pune la locul lui.
     * @return starea de după
     */
    fun finalizeaza(c: Context): Stare {
        val m = ales(c); val s = Aplicatie.setari(c)
        val id = s.getLong(K_DESCARCARE, -1)
        if (id < 0 || verific) return stare(c)
        val (st, _) = stareDescarcare(c, id)
        if (st == DownloadManager.STATUS_FAILED || st == -1) {
            s.edit().remove(K_DESCARCARE).putString(K_EROARE, "Descărcarea s-a oprit. Încearcă din nou pe Wi-Fi.").apply(); partial(c, m).delete()
            return Stare.EROARE
        }
        if (st != DownloadManager.STATUS_SUCCESSFUL) return Stare.SE_DESCARCA
        verific = true
        try {
            val p = partial(c, m)
            val bun = p.length() == m.octeti && sha256(p) == m.sha256
            if (bun && (p.renameTo(fisier(c, m)))) s.edit().remove(K_DESCARCARE).putBoolean(K_VERIFICAT + m.id, true).remove(K_EROARE).apply()
            else { p.delete(); s.edit().remove(K_DESCARCARE).putString(K_EROARE, "Fișierul descărcat nu e cel așteptat și a fost șters. Încearcă din nou.").apply() }
        } finally { verific = false }
        return stare(c)
    }

    fun eroare(c: Context): String? = Aplicatie.setari(c).getString(K_EROARE, null)

    private fun sha256(f: File): String {
        val md = MessageDigest.getInstance("SHA-256")
        f.inputStream().use { i -> val b = ByteArray(1 shl 20); while (true) { val n = i.read(b); if (n < 0) break; md.update(b, 0, n) } }
        return md.digest().joinToString("") { "%02x".format(it) }
    }

    fun stareJson(c: Context): JSONObject {
        val m = ales(c)
        return JSONObject().put("id", m.id).put("nume", m.nume).put("octeti", m.octeti).put("stare", stare(c).name.lowercase()).put("descarcat", descarcat(c))
    }
}
