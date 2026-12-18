package app.jarvis.android.control

import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.provider.Settings
import app.jarvis.android.Aplicatie
import app.jarvis.android.EcranTelefon
import app.jarvis.android.nucleu.AcorduriTelefon

/**
 * După o actualizare a aplicației instalate din fișier, Android (văzut pe 17) oprește singur serviciul de Accesibilitate.
 * Dacă omul îl pornise (are acordul dat), îi spunem asta o dată, cu o notificare care duce direct în meniul Telefonul.
 */
class ReceptorActualizare : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        if (i.action != Intent.ACTION_MY_PACKAGE_REPLACED) return
        val acorduri = AcorduriTelefon.din(Aplicatie.setari(c).getString(EcranTelefon.K_ACORDURI, null))
        if (!acorduri.are(AcorduriTelefon.ECRAN) || ePornit(c)) return
        val nm = c.getSystemService(NotificationManager::class.java)
        if (!nm.areNotificationsEnabled()) return
        val deschide = PendingIntent.getActivity(c, 7, Intent(c, EcranTelefon::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE)
        val n = Notification.Builder(c, Aplicatie.CANAL_INFO).setSmallIcon(android.R.drawable.ic_menu_info_details)
            .setContentTitle("Jarvis nu mai vede ecranul")
            .setContentText("Android a oprit Accesibilitatea după actualizare. Apasă ca să o pornești din nou.")
            .setStyle(Notification.BigTextStyle().bigText("Android a oprit Accesibilitatea pentru Jarvis după actualizare. Apasă aici, apoi Deschide Accesibilitate › Jarvis și pornește comutatorul."))
            .setContentIntent(deschide).setAutoCancel(true).build()
        try { nm.notify(ID, n) } catch (_: SecurityException) {}
    }

    private fun ePornit(c: Context): Boolean =
        (Settings.Secure.getString(c.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES) ?: "")
            .contains(ComponentName(c, ServiciuAccesibilitate::class.java).flattenToString())

    companion object { const val ID = 4107 }
}
