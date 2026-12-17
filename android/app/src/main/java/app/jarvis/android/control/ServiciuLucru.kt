package app.jarvis.android.control

import android.app.Notification
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import app.jarvis.android.Aplicatie
import app.jarvis.android.MainActivity

/**
 * Ține aplicația în viață cât Jarvis de pe calculator lucrează pe telefon, ca pagina să primească în continuare cererile
 * și când altă aplicație e în față. Se oprește singur după două minute fără nicio cerere.
 */
class ServiciuLucru : Service() {
    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val deschide = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE)
        val opreste = PendingIntent.getService(this, 1, Intent(this, ServiciuLucru::class.java).setAction(OPRESTE), PendingIntent.FLAG_IMMUTABLE)
        if (intent?.action == OPRESTE) { inchide(this); return START_NOT_STICKY }
        val n = Notification.Builder(this, Aplicatie.CANAL_LUCRU)
            .setSmallIcon(android.R.drawable.stat_notify_sync).setContentTitle("Jarvis lucrează pe telefon")
            .setContentText("Apasă ca să vezi ce face.").setContentIntent(deschide).setOngoing(true)
            .addAction(Notification.Action.Builder(null, "Oprește", opreste).build()).build()
        try {
            if (Build.VERSION.SDK_INT >= 34) startForeground(ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE) else startForeground(ID, n)
            activ = true
        } catch (_: Exception) { stopSelf() }
        return START_NOT_STICKY
    }

    override fun onDestroy() { activ = false; laOprire?.invoke(); super.onDestroy() }

    companion object {
        private const val ID = 7200
        private const val OPRESTE = "opreste"
        private const val LINISTE = 120_000L
        @Volatile var activ = false
            private set
        /** Chemat când sesiunea de lucru se termină (pagina poate adormi din nou). */
        @Volatile var laOprire: (() -> Unit)? = null
        private val principal = Handler(Looper.getMainLooper())
        private val stingere = Runnable { Aplicatie.instanta.let { inchide(it) } }

        /** De chemat la fiecare cerere venită de la calculator: pornește serviciul și amână oprirea. */
        fun atinge(c: Context) {
            principal.removeCallbacks(stingere); principal.postDelayed(stingere, LINISTE)
            if (!activ) try { c.startForegroundService(Intent(c, ServiciuLucru::class.java)) } catch (_: Exception) {}
        }

        fun inchide(c: Context) {
            principal.removeCallbacks(stingere)
            try { c.stopService(Intent(c, ServiciuLucru::class.java)) } catch (_: Exception) {}
        }
    }
}
