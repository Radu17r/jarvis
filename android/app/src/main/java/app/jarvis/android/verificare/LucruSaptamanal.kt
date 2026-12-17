package app.jarvis.android.verificare

import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import app.jarvis.android.Aplicatie
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.util.concurrent.TimeUnit

/** O dată pe săptămână strânge datele verificării. Raportul pleacă spre calculator la următoarea deschidere a aplicației. */
class LucruSaptamanal(c: Context, p: WorkerParameters) : CoroutineWorker(c, p) {
    override suspend fun doWork(): Result {
        val c = applicationContext
        val acces = Colector.areAccesUtilizare(c)
        if (acces) withContext(Dispatchers.Default) { Colector.aduna(c) }
        val deschide = PendingIntent.getActivity(c, 2, Intent(c, EcranVerificare::class.java), PendingIntent.FLAG_IMMUTABLE)
        val n = Notification.Builder(c, Aplicatie.CANAL_INFO).setSmallIcon(android.R.drawable.ic_menu_info_details)
            .setContentTitle(if (acces) "Verificarea săptămânală a telefonului e gata" else "Jarvis nu poate verifica telefonul")
            .setContentText(if (acces) "Apasă ca să vezi ce a găsit." else "Lipsește accesul la datele de utilizare. Apasă ca să îl dai.")
            .setContentIntent(deschide).setAutoCancel(true).build()
        try { c.getSystemService(NotificationManager::class.java).notify(7300, n) } catch (_: Exception) {}
        return Result.success()
    }

    companion object {
        fun programeaza(c: Context) {
            val cerere = PeriodicWorkRequestBuilder<LucruSaptamanal>(7, TimeUnit.DAYS)
                .setInitialDelay(1, TimeUnit.DAYS)
                .setConstraints(Constraints.Builder().setRequiresBatteryNotLow(true).build()).build()
            try { WorkManager.getInstance(c).enqueueUniquePeriodicWork("verificare-saptamanala", ExistingPeriodicWorkPolicy.KEEP, cerere) } catch (_: Exception) {}
        }
    }
}
