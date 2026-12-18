package app.jarvis.android.control

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.view.View
import android.widget.RemoteViews
import app.jarvis.android.Aplicatie
import app.jarvis.android.MainActivity
import app.jarvis.android.R
import app.jarvis.android.nucleu.StareWidget
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Widgetul de pe ecranul principal: butonul „Vorbește”, ultimul răspuns, lucrările în curs și cererile de acord cu Da / Nu.
 * Starea vine de la pagină (tipul „widget” al punții) și se ține minte; regulile sunt în [StareWidget].
 * Da și Nu merg pe același drum ca butoanele notificării de acord ([AcordNotificare], [ReceptorAcordPc]): un singur răspuns, „Da” doar cu telefonul deblocat.
 */
class WidgetJarvis : AppWidgetProvider() {
    override fun onUpdate(c: Context, m: AppWidgetManager, ids: IntArray) { deseneaza(c.applicationContext, m, ids) }
    override fun onAppWidgetOptionsChanged(c: Context, m: AppWidgetManager, id: Int, o: android.os.Bundle?) { deseneaza(c.applicationContext, m, intArrayOf(id)) }

    companion object {
        /** Acțiunea cu care butonul „Vorbește” deschide aplicația. */
        const val VORBESTE = "app.jarvis.android.VORBESTE"
        private const val K_STARE = "widget"
        private var tinut: StareWidget? = null

        @Synchronized private fun stare(c: Context): StareWidget = tinut ?: StareWidget.incarca(Aplicatie.setari(c).getString(K_STARE, null)).also { tinut = it }
        @Synchronized private fun pune(c: Context, s: StareWidget) { tinut = s; Aplicatie.setari(c).edit().putString(K_STARE, s.salveaza()).apply() }

        private fun toate(c: Context, m: AppWidgetManager): IntArray = try { m.getAppWidgetIds(ComponentName(c, WidgetJarvis::class.java)) } catch (_: Exception) { IntArray(0) }

        /** E widgetul pus pe ecran? Pagina trimite starea oricum; ea se desenează doar dacă are unde. */
        fun ePus(c: Context): Boolean = try { toate(c, AppWidgetManager.getInstance(c)).isNotEmpty() } catch (_: Exception) { false }

        /** Pagina a trimis starea de acum. Cererile de acord din ea intră în același registru ca notificările, ca butoanele să aibă la ce răspunde. */
        fun primeste(c: Context, d: JSONObject): JSONObject {
            val s = StareWidget.primeste(d, System.currentTimeMillis())
            for (q in s.acorduri) AcordNotificare.tineMinteCererea(c, q.id)
            pune(c, s); actualizeaza(c)
            return JSONObject().put("pus", ePus(c))
        }

        /** Un răspuns dat din widget sau din notificare: cererea dispare din widget. */
        fun laRaspuns(c: Context, id: String, da: Boolean, livrat: Boolean) {
            val s = stare(c); if (s.acorduri.none { it.id == id }) { actualizeaza(c); return }
            pune(c, s.dupaRaspuns(id, da, livrat)); actualizeaza(c)
        }

        fun actualizeaza(c: Context) {
            try { val m = AppWidgetManager.getInstance(c); deseneaza(c, m, toate(c, m)) } catch (_: Exception) {}
        }

        /** Cere ecranului principal să pună widgetul (Android întreabă omul). Întoarce false dacă ecranul principal nu știe asta. */
        fun cerePunerea(c: Context): Boolean = try {
            val m = AppWidgetManager.getInstance(c)
            m.isRequestPinAppWidgetSupported && m.requestPinAppWidget(ComponentName(c, WidgetJarvis::class.java), null, null)
        } catch (_: Exception) { false }

        private fun deseneaza(c: Context, m: AppWidgetManager, ids: IntArray) {
            if (ids.isEmpty()) return
            val v = stare(c).vedere(System.currentTimeMillis(), AcordNotificare.active(c).toSet()) { SimpleDateFormat("HH:mm", Locale.ROOT).format(Date(it)) }
            val r = RemoteViews(c.packageName, R.layout.widget_jarvis)
            fun text(id: Int, t: String) { r.setTextViewText(id, t); r.setViewVisibility(id, if (t.isEmpty()) View.GONE else View.VISIBLE) }
            r.setTextViewText(R.id.w_stare, v.stare)
            r.setTextViewText(R.id.w_raspuns, if (v.gol) c.getString(R.string.widget_gol) else v.raspuns)
            text(R.id.w_lucrari, v.lucrari)
            text(R.id.w_nota, if (v.acord != null && v.alteAcorduri > 0) "+ ${v.alteAcorduri} cereri de acord în aplicație" else v.nota)
            val deschide = PendingIntent.getActivity(c, 10, Intent(c, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE)
            val vorbeste = PendingIntent.getActivity(c, 11, Intent(c, MainActivity::class.java).setAction(VORBESTE).putExtra("semn", app.jarvis.android.Aplicatie.semn(c)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            r.setOnClickPendingIntent(R.id.w_radacina, deschide); r.setOnClickPendingIntent(R.id.w_raspuns, deschide)
            r.setOnClickPendingIntent(R.id.w_vorbeste, vorbeste)
            val q = v.acord
            r.setViewVisibility(R.id.w_acord, if (q == null) View.GONE else View.VISIBLE)
            if (q != null) {
                r.setTextViewText(R.id.w_acord_titlu, q.titlu.ifEmpty { "Jarvis îți cere acordul" })
                r.setOnClickPendingIntent(R.id.w_da, buton(c, q.id, true)); r.setOnClickPendingIntent(R.id.w_nu, buton(c, q.id, false))
                // Cu o cerere pe ecran, răspunsul lung face loc: două rânduri ajung.
                if (Build.VERSION.SDK_INT >= 31) r.setInt(R.id.w_raspuns, "setMaxLines", 2)
            }
            for (id in ids) try { m.updateAppWidget(id, r) } catch (_: Exception) {}
        }

        // Aceeași intenție ca butoanele notificării, cu alt număr de cerere, ca una să nu o înlocuiască pe cealaltă.
        private fun buton(c: Context, id: String, da: Boolean): PendingIntent = PendingIntent.getBroadcast(
            c, 0x40000000 or ((id.hashCode() and 0x1fffffff) * 2 + (if (da) 1 else 0)),
            Intent(c, ReceptorAcordPc::class.java).setData(Uri.parse("jarvis-acord-widget:$id/" + (if (da) "da" else "nu"))).putExtra("id", id).putExtra("da", da),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
    }
}
