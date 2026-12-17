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
