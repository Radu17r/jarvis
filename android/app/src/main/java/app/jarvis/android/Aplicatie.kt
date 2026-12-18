package app.jarvis.android

import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.SharedPreferences
import app.jarvis.android.control.Executor
import app.jarvis.android.verificare.LucruSaptamanal
import java.io.File

class Aplicatie : Application() {
    override fun onCreate() {
        super.onCreate()
        instanta = this
        // R8: aplicațiile pe care le-ai blocat tu, pe lângă lista de bănci și parole.
        app.jarvis.android.nucleu.Blocaj.adauga(setari(this).getStringSet(K_BLOCATE, emptySet()) ?: emptySet())
        val nm = getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(CANAL_ACORD, "Cereri de acord", NotificationManager.IMPORTANCE_HIGH))
        nm.createNotificationChannel(NotificationChannel(CANAL_LUCRU, "Jarvis lucrează", NotificationManager.IMPORTANCE_LOW))
        nm.createNotificationChannel(NotificationChannel(CANAL_INFO, "Anunțuri", NotificationManager.IMPORTANCE_DEFAULT))
        Executor.porneste(this)
        LucruSaptamanal.programeaza(this)
    }

    companion object {
        const val CANAL_ACORD = "acord"
        const val CANAL_LUCRU = "lucru"
        const val CANAL_INFO = "info"
        lateinit var instanta: Aplicatie
            private set
        fun setari(c: Context): SharedPreferences = c.getSharedPreferences("jarvis", Context.MODE_PRIVATE)
        const val K_BLOCATE = "blocaj_adaugate"
        /** M22: semnul intențiilor proprii (widget, repornirea legării). MainActivity e deschisă altor aplicații; ele nu au semnul, deci nu pot porni ascultarea sau relegarea. */
        fun semn(c: Context): String = setari(c).getString("semn_intentii", null) ?: java.util.UUID.randomUUID().toString().also { setari(c).edit().putString("semn_intentii", it).apply() }
        fun eAlNostru(c: Context, i: android.content.Intent?): Boolean = i?.getStringExtra("semn") == semn(c)
        /** Adaugă aplicații la blocaj (lista doar crește de aici; scoaterea se face din setările telefonului, ștergând datele aplicației). */
        fun blocheaza(c: Context, pachete: List<String>) {
            app.jarvis.android.nucleu.Blocaj.adauga(pachete)
            setari(c).edit().putStringSet(K_BLOCATE, app.jarvis.android.nucleu.Blocaj.adaugate()).apply()
        }
    }
}

/** Jurnalul acțiunilor făcute pe telefon: ce a cerut Jarvis, de unde și cum s-a terminat. Rămâne doar pe telefon. */
object Jurnal {
    private const val MAX = 400
    private fun fisier(c: Context) = File(c.filesDir, "jurnal-actiuni.txt")

    @Synchronized fun scrie(c: Context, rand: String) {
        try {
            val f = fisier(c)
            val linii = (if (f.exists()) f.readLines() else emptyList()).takeLast(MAX - 1).toMutableList()
            val ora = java.text.SimpleDateFormat("dd.MM HH:mm:ss", java.util.Locale.ROOT).format(java.util.Date())
            linii.add("$ora  ${rand.replace('\n', ' ').take(300)}")
            f.writeText(linii.joinToString("\n"))
        } catch (_: Exception) {}
    }

    @Synchronized fun citeste(c: Context): List<String> = try { fisier(c).readLines().asReversed() } catch (_: Exception) { emptyList() }
}
