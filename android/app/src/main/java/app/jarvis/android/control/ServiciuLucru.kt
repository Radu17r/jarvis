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
import app.jarvis.android.nucleu.TineTreaz

/**
 * Ține aplicația în viață cât Jarvis de pe calculator lucrează pe telefon, ca pagina să primească în continuare cererile
 * și când altă aplicație e în față. Se oprește singur după două minute fără nicio cerere.
 * La fel cât Jarvis lucrează pe calculator și poate cere oricând acordul: pagina anunță, iar fără o veste nouă de la ea se oprește după un sfert de oră.
 */
class ServiciuLucru : Service() {
    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val deschide = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE)
        val opreste = PendingIntent.getService(this, 1, Intent(this, ServiciuLucru::class.java).setAction(OPRESTE), PendingIntent.FLAG_IMMUTABLE)
        if (intent?.action == OPRESTE) { inchide(this); return START_NOT_STICKY }
        val pc = treaz.doarPc()
        val n = Notification.Builder(this, Aplicatie.CANAL_LUCRU)
            .setSmallIcon(android.R.drawable.stat_notify_sync).setContentTitle(if (pc) "Jarvis lucrează" else "Jarvis lucrează pe telefon")
            .setContentText(if (pc) "Îți poate cere acordul printr-o notificare." else "Apasă ca să vezi ce face.").setContentIntent(deschide).setOngoing(true)
            .addAction(Notification.Action.Builder(null, "Oprește", opreste).build()).build()
        try {
            if (Build.VERSION.SDK_INT >= 34) startForeground(ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE) else startForeground(ID, n)
            activ = true; aratPc = pc
        } catch (_: Exception) { stopSelf() }
        return START_NOT_STICKY
    }

    override fun onDestroy() { activ = false; laOprire?.invoke(); super.onDestroy() }

    companion object {
        private const val ID = 7200
        private const val OPRESTE = "opreste"
        @Volatile var activ = false
            private set
        /** Chemat când sesiunea de lucru se termină (pagina poate adormi din nou). */
        @Volatile var laOprire: (() -> Unit)? = null
        private val principal = Handler(Looper.getMainLooper())
        private val treaz = TineTreaz()
        private var aratPc = false
        private val stingere = Runnable { programeaza(Aplicatie.instanta) }

        /** De chemat la fiecare cerere de acțiune pe telefon: pornește serviciul și amână oprirea. */
        fun atinge(c: Context) { treaz.actiunePeTelefon(); programeaza(c) }

        /** Pagina spune că Jarvis lucrează pe calculator (sau că a terminat). Cu `true` repetat, oprirea se amână. */
        fun lucruPc(c: Context, lucreaza: Boolean) { treaz.lucruPc(lucreaza); programeaza(c) }

        private fun programeaza(c: Context) {
            principal.removeCallbacks(stingere)
            val pana = treaz.panaLa()
            if (pana == 0L) { inchide(c); return }
            principal.postDelayed(stingere, pana - System.currentTimeMillis() + 50)
            // Pornit acum sau, dacă s-a schimbat motivul, doar cu textul notificării adus la zi.
            try {
                if (!activ) c.startForegroundService(Intent(c, ServiciuLucru::class.java))
                else if (aratPc != treaz.doarPc()) c.startService(Intent(c, ServiciuLucru::class.java))
            } catch (_: Exception) {}
        }

        fun inchide(c: Context) {
            principal.removeCallbacks(stingere)
            treaz.opreste()
            val era = activ
            try { c.stopService(Intent(c, ServiciuLucru::class.java)) } catch (_: Exception) {}
            // Dacă serviciul nu a apucat să pornească, pagina tot trebuie să afle că poate adormi.
            if (!era) laOprire?.invoke()
        }
    }
}
