package app.jarvis.android.control

import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.os.Handler
import android.os.Looper
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import app.jarvis.android.Aplicatie
import app.jarvis.android.MainActivity
import app.jarvis.android.R
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.withTimeoutOrNull

/**
 * Cardul de acord. Tot ce trimite, șterge, plătește, sună sau schimbă securitatea așteaptă aici apăsarea ta.
 * Fără răspuns în două minute, cererea se consideră refuzată.
 */
object Acord {
    class Cerere(val id: Int, val titlu: String, val detalii: String) { val raspuns = CompletableDeferred<Boolean>() }

    private const val RABDARE = 120_000L
    private const val NOTIFICARE = 7100
    private var urm = 1
    @Volatile var inAsteptare: Cerere? = null
        private set
    /** Pus de MainActivity cât e pe ecran: arată cererea ca dialog. */
    @Volatile var arataInAplicatie: ((Cerere) -> Unit)? = null
    private val principal = Handler(Looper.getMainLooper())

    suspend fun cere(c: Context, titlu: String, detalii: String): Boolean {
        val q = Cerere(urm++, titlu, detalii)
        inAsteptare = q
        principal.post { arata(c.applicationContext, q) }
        val r = withTimeoutOrNull(RABDARE) { q.raspuns.await() } ?: false
        inAsteptare = null
        principal.post { ascunde(c.applicationContext) }
        return r
    }

    /**
     * M19: „Aprob” contează doar cu telefonul deblocat (cine ține telefonul blocat în mână nu poate aproba un apel sau un SMS).
     * Cu telefonul blocat, apăsarea e ignorată: cererea așteaptă deblocarea, refuzul sau expirarea.
     */
    fun raspunde(id: Int, da: Boolean, c: Context? = null) {
        val ctx = c ?: Aplicatie.instanta
        if (da && ctx != null && ctx.getSystemService(android.app.KeyguardManager::class.java)?.isKeyguardLocked == true) {
            principal.post { android.widget.Toast.makeText(ctx, "Deblochează telefonul, apoi apasă Aprob.", android.widget.Toast.LENGTH_LONG).show() }
            return
        }
        inAsteptare?.takeIf { it.id == id }?.raspuns?.complete(da)
    }

    private fun arata(c: Context, q: Cerere) {
        val inFata = arataInAplicatie
        val acc = ServiciuAccesibilitate.instanta
        when {
            inFata != null -> inFata(q)
            acc != null -> acc.arataCard(q.titlu, q.detalii) { da -> raspunde(q.id, da) }
            else -> notifica(c, q)
        }
    }

    private fun ascunde(c: Context) {
        ServiciuAccesibilitate.instanta?.ascundeCard()
        c.getSystemService(NotificationManager::class.java).cancel(NOTIFICARE)
    }

    private fun notifica(c: Context, q: Cerere) {
        fun buton(da: Boolean) = PendingIntent.getBroadcast(
            c, q.id * 2 + (if (da) 1 else 0),
            Intent(c, ReceptorAcord::class.java).putExtra("id", q.id).putExtra("da", da),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val deschide = PendingIntent.getActivity(c, 0, Intent(c, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE)
        val n = Notification.Builder(c, Aplicatie.CANAL_ACORD)
            .setSmallIcon(android.R.drawable.ic_dialog_alert)
            .setContentTitle(q.titlu).setContentText(q.detalii).setStyle(Notification.BigTextStyle().bigText(q.detalii))
            .setContentIntent(deschide).setAutoCancel(true).setTimeoutAfter(RABDARE)
            .addAction(Notification.Action.Builder(null, "Refuz", buton(false)).build())
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .addAction(Notification.Action.Builder(null, "Aprob", buton(true)).apply { if (android.os.Build.VERSION.SDK_INT >= 31) setAuthenticationRequired(true) }.build())
            .build()
        try { c.getSystemService(NotificationManager::class.java).notify(NOTIFICARE, n) } catch (_: Exception) { raspunde(q.id, false) }
    }

    private fun dp(c: Context, v: Int) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), c.resources.displayMetrics).toInt()

    /** Cardul propriu-zis: titlu, ce urmează să se întâmple, Refuz și Aprob. */
    fun construiesteCard(c: Context, titlu: String, detalii: String, laRaspuns: (Boolean) -> Unit): View {
        val cutie = LinearLayout(c).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(c, 18), dp(c, 44), dp(c, 18), dp(c, 14))
            background = GradientDrawable().apply { setColor(c.getColor(R.color.panou)); setStroke(dp(c, 1), c.getColor(R.color.atentie)) }
        }
        cutie.addView(TextView(c).apply { text = titlu; setTextColor(c.getColor(R.color.atentie)); textSize = 16f; setTypeface(typeface, android.graphics.Typeface.BOLD) })
        // M23: cardul arată tot textul care pleacă (derulabil), nu o bucată din el.
        val corp = TextView(c).apply { text = detalii; setTextColor(c.getColor(R.color.text)); textSize = 15f; setPadding(0, dp(c, 6), 0, dp(c, 10)) }
        cutie.addView(android.widget.ScrollView(c).apply { addView(corp) }, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, if (detalii.length > 400) dp(c, 260) else LinearLayout.LayoutParams.WRAP_CONTENT))
        val rand = LinearLayout(c).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.END }
        fun buton(text: String, da: Boolean) = Button(c).apply {
            this.text = text; isAllCaps = false; textSize = 15f
            setTextColor(if (da) Color.BLACK else c.getColor(R.color.text))
            background = GradientDrawable().apply { cornerRadius = dp(c, 10).toFloat(); setColor(if (da) c.getColor(R.color.accent) else c.getColor(R.color.linie)) }
            setOnClickListener { laRaspuns(da) }
            // S29: „Aprob” se poate apăsa abia după o clipă, ca un deget căzut pe ecran să nu aprobe din greșeală.
            if (da) { isEnabled = false; alpha = 0.5f; postDelayed({ isEnabled = true; alpha = 1f }, 700) }
        }
        rand.addView(buton("Refuz", false), LinearLayout.LayoutParams(dp(c, 120), dp(c, 46)).apply { marginEnd = dp(c, 10) })
        rand.addView(buton("Aprob", true), LinearLayout.LayoutParams(dp(c, 120), dp(c, 46)))
        cutie.addView(rand)
        return cutie
    }
}

class ReceptorAcord : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) { Acord.raspunde(i.getIntExtra("id", -1), i.getBooleanExtra("da", false), c) }
}
