package app.jarvis.android.control

import android.app.KeyguardManager
import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import app.jarvis.android.Aplicatie
import app.jarvis.android.Jurnal
import app.jarvis.android.MainActivity
import app.jarvis.android.nucleu.AcorduriPc
import app.jarvis.android.nucleu.Text
import org.json.JSONObject

/**
 * Cererile de acord din conversația de pe calculator, arătate ca notificări cu Da și Nu.
 * Răspunsul pleacă înapoi la pagină, care rezolvă aceeași cerere pe toate ecranele.
 * Regulile (ce e arătat, un singur răspuns, păstrarea până la livrare) sunt în [AcorduriPc].
 */
object AcordNotificare {
    private const val NOTIFICARE = 7300
    private const val K_STARE = "acorduri-pc"
    private var registru: AcorduriPc? = null

    /** Pus de punte: trimite paginii un eveniment. Întoarce false dacă pagina nu e încărcată acum. */
    @Volatile var catrePagina: ((JSONObject) -> Boolean)? = null

    @Synchronized private fun reg(c: Context): AcorduriPc =
        registru ?: AcorduriPc.incarca(Aplicatie.setari(c).getString(K_STARE, null)).also { registru = it }

    private fun tineMinte(c: Context) { Aplicatie.setari(c).edit().putString(K_STARE, reg(c).salveaza()).commit() }

    private fun nm(c: Context) = c.getSystemService(NotificationManager::class.java)

    /** Poate aplicația să arate acum notificări de acord? */
    fun permise(c: Context): Boolean = try {
        nm(c).areNotificationsEnabled() && nm(c).getNotificationChannel(Aplicatie.CANAL_ACORD)?.importance != NotificationManager.IMPORTANCE_NONE
    } catch (_: Exception) { false }

    /** E vreo cerere de acord de pe calculator care își așteaptă răspunsul? Cât e, Jarvis nu atinge ecranul. */
    fun inAsteptare(): Boolean = reg(Aplicatie.instanta).areActive()

    fun arata(c: Context, id: String, titlu: String, detalii: String): JSONObject {
        fun nu(motiv: String) = JSONObject().put("arata", false).put("motiv", motiv)
        if (!AcorduriPc.idBun(id)) return nu("gresit")
        // Cererea se ține minte și fără notificare: cardul ei e în pagină, deci Jarvis nu are voie pe ecran cât ea așteaptă.
        val ramas = reg(c).arata(id)
        if (ramas <= 0) return nu("raspuns-dat")
        tineMinte(c)
        if (!permise(c)) return nu("fara-permisiune")
        return try { nm(c).notify(id, NOTIFICARE, construieste(c, id, titlu, detalii, ramas)); JSONObject().put("arata", true) } catch (_: Exception) { nu("eroare") }
    }

    fun inchide(c: Context, id: String) {
        if (!AcorduriPc.idBun(id)) return
        reg(c).inchide(id); tineMinte(c)
        try { nm(c).cancel(id, NOTIFICARE) } catch (_: Exception) {}
    }

    fun inchideTot(c: Context) {
        val ids = reg(c).inchideTot(); tineMinte(c)
        try {
            for (id in ids) nm(c).cancel(id, NOTIFICARE)
            // Și cele rămase de la o pornire mai veche a aplicației.
            for (s in nm(c).activeNotifications) if (s.id == NOTIFICARE) nm(c).cancel(s.tag, NOTIFICARE)
        } catch (_: Exception) {}
    }

    /** Apăsarea pe un buton al notificării. */
    fun raspuns(c: Context, id: String, da: Boolean) {
        val blocat = da && try { c.getSystemService(KeyguardManager::class.java).isDeviceLocked } catch (_: Exception) { true }
        when (reg(c).raspunde(id, da, blocat)) {
            AcorduriPc.Primire.TELEFON_BLOCAT -> return   // notificarea rămâne; „Da” se dă cu telefonul deblocat
            AcorduriPc.Primire.NECUNOSCUT -> {}
            AcorduriPc.Primire.PRIMIT -> {
                tineMinte(c)
                Jurnal.scrie(c, "[notificare] acord cerut de calculator → ${if (da) "Da" else "Nu"}")
            }
        }
        try { nm(c).cancel(id, NOTIFICARE) } catch (_: Exception) {}
        livreaza(c)
    }

    /** Trimite paginii răspunsurile strânse. De chemat și când pagina spune că s-a încărcat. */
    fun livreaza(c: Context) {
        val f = catrePagina ?: return
        val r = reg(c)
        if (!r.areDeLivrat()) return
        if (r.livreaza { f(JSONObject().put("ev", "acord-raspuns").put("id", it.id).put("da", it.da)) } > 0) tineMinte(c)
    }

    private fun construieste(c: Context, id: String, titlu: String, detalii: String, ramas: Long): Notification {
        // Fiecare buton are intenția lui, legată de id și de răspuns, către receptorul aplicației (care nu e deschis altora).
        fun buton(da: Boolean) = PendingIntent.getBroadcast(
            c, (id.hashCode() and 0x3fffffff) * 2 + (if (da) 1 else 0),
            Intent(c, ReceptorAcordPc::class.java).setData(Uri.parse("jarvis-acord:$id/" + (if (da) "da" else "nu"))).putExtra("id", id).putExtra("da", da),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val deschide = PendingIntent.getActivity(c, 0, Intent(c, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE)
        val intrebare = Text.scurt(titlu.trim().ifEmpty { "Jarvis îți cere acordul" }, 120)
        val text = Text.scurt(detalii.trim(), 1000)
        val da = Notification.Action.Builder(null, "Da", buton(true))
        // „Da” cere telefonul deblocat. Pe Android mai vechi, cu ecranul blocat apare doar varianta fără conținut, iar un „Da” dat acolo e refuzat la primire.
        if (Build.VERSION.SDK_INT >= 31) da.setAuthenticationRequired(true)
        val peBlocat = Notification.Builder(c, Aplicatie.CANAL_ACORD).setSmallIcon(android.R.drawable.ic_dialog_alert)
            .setContentTitle("Jarvis îți cere acordul").setContentText("Deblochează telefonul ca să vezi cererea.").build()
        return Notification.Builder(c, Aplicatie.CANAL_ACORD)
            .setSmallIcon(android.R.drawable.ic_dialog_alert)
            .setContentTitle(intrebare).setContentText(Text.scurt(text.replace('\n', ' '), 200)).setStyle(Notification.BigTextStyle().bigText(text))
            .setContentIntent(deschide).setAutoCancel(false).setOngoing(false).setOnlyAlertOnce(true)
            .setCategory(Notification.CATEGORY_MESSAGE).setVisibility(Notification.VISIBILITY_PRIVATE).setPublicVersion(peBlocat)
            .setShowWhen(true).setWhen(System.currentTimeMillis() - (AcorduriPc.VALABIL - ramas)).setTimeoutAfter(ramas)
            .addAction(da.build())
            .addAction(Notification.Action.Builder(null, "Nu", buton(false)).build())
            .build()
    }
}

class ReceptorAcordPc : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        val id = i.getStringExtra("id") ?: return
        if (!i.hasExtra("da")) return
        AcordNotificare.raspuns(c.applicationContext, id, i.getBooleanExtra("da", false))
    }
}
