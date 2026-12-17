package app.jarvis.android.control

import android.app.Notification
import android.app.RemoteInput
import android.content.Intent
import android.os.Bundle
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import app.jarvis.android.nucleu.Blocaj
import app.jarvis.android.nucleu.Mascare
import app.jarvis.android.nucleu.PazaAcord
import app.jarvis.android.nucleu.Text
import org.json.JSONArray
import org.json.JSONObject

/** Citește notificările la cerere și poate răspunde la un mesaj, cu acordul tău. Aplicațiile de bani sunt sărite cu totul. */
class ServiciuNotificari : NotificationListenerService() {
    override fun onListenerConnected() { instanta = this }
    override fun onListenerDisconnected() { instanta = null }
    override fun onDestroy() { instanta = null; super.onDestroy() }

    private fun eticheta(pachet: String): String = try {
        packageManager.getApplicationLabel(packageManager.getApplicationInfo(pachet, 0)).toString()
    } catch (_: Exception) { pachet }

    private fun permise(): List<StatusBarNotification> = try {
        // Notificările aplicației Jarvis (și cererile ei de acord) nu se văd de aici: Jarvis nu își poate răspunde singur.
        activeNotifications.filter { !PazaAcord.notificareProprie(it.packageName, packageName) && !Blocaj.esteBlocat(it.packageName, eticheta(it.packageName)) }
    } catch (_: Exception) { emptyList() }

    private fun actiuneRaspuns(n: Notification): Notification.Action? =
        n.actions?.firstOrNull { a -> a.remoteInputs?.any { it.allowFreeFormInput } == true }

    fun citeste(): JSONArray {
        val a = JSONArray()
        for (s in permise().sortedByDescending { it.postTime }) {
            val n = s.notification
            if (n.flags and Notification.FLAG_GROUP_SUMMARY != 0) continue
            val e = n.extras
            val titlu = e.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty()
            val text = (e.getCharSequence(Notification.EXTRA_BIG_TEXT) ?: e.getCharSequence(Notification.EXTRA_TEXT))?.toString().orEmpty()
            if (titlu.isEmpty() && text.isEmpty()) continue
            a.put(JSONObject().put("cheie", s.key).put("aplicatie", eticheta(s.packageName)).put("pachet", s.packageName)
                .put("titlu", Text.scurt(Mascare.text(titlu), 120)).put("text", Text.scurt(Mascare.text(text), 500))
                .put("la", s.postTime).put("fixa", s.isOngoing).put("raspuns", actiuneRaspuns(n) != null))
            if (a.length() >= 40) break
        }
        return a
    }

    /** Datele unei notificări, pentru cardul de acord. */
    fun descrie(cheie: String): Pair<String, String>? {
        val s = permise().firstOrNull { it.key == cheie } ?: return null
        return eticheta(s.packageName) to (s.notification.extras.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty())
    }

    fun raspunde(cheie: String, text: String): Boolean {
        val s = permise().firstOrNull { it.key == cheie } ?: return false
        val act = actiuneRaspuns(s.notification) ?: return false
        val intent = Intent()
        val b = Bundle()
        for (ri in act.remoteInputs) if (ri.allowFreeFormInput) b.putCharSequence(ri.resultKey, text)
        RemoteInput.addResultsToIntent(act.remoteInputs, intent, b)
        return try { act.actionIntent.send(this, 0, intent); true } catch (_: Exception) { false }
    }

    fun inchide(cheie: String): Boolean {
        val s = permise().firstOrNull { it.key == cheie } ?: return false
        if (s.isOngoing) return false
        cancelNotification(cheie); return true
    }

    fun nuDeranja(pornit: Boolean): Boolean = try {
        requestInterruptionFilter(if (pornit) INTERRUPTION_FILTER_PRIORITY else INTERRUPTION_FILTER_ALL); true
    } catch (_: Exception) { false }

    companion object {
        @Volatile var instanta: ServiciuNotificari? = null
            private set
    }
}
