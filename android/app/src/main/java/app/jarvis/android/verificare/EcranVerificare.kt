package app.jarvis.android.verificare

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import android.widget.LinearLayout
import app.jarvis.android.Ui
import app.jarvis.android.nucleu.Text
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject

/** Ce a găsit verificarea telefonului și ce propune. Nimic nu se șterge de aici fără apăsarea ta și confirmarea sistemului. */
class EcranVerificare : Activity() {
    private val scop = CoroutineScope(Dispatchers.Main)
    private lateinit var col: LinearLayout
    private var lucreaza = false

    override fun onCreate(b: Bundle?) { super.onCreate(b); col = Ui.pagina(this) }
    override fun onResume() { super.onResume(); arata() }
    override fun onDestroy() { scop.cancel(); super.onDestroy() }

    private fun verifica() {
        if (lucreaza) return
        lucreaza = true; arata()
        scop.launch {
            withContext(Dispatchers.Default) { try { Colector.aduna(applicationContext) } catch (_: Exception) {} }
            lucreaza = false; arata()
        }
    }

    private fun arata() {
        col.removeAllViews()
        col.addView(Ui.titlu(this, "Verificarea telefonului"))
        if (!Colector.areAccesUtilizare(this)) {
            col.addView(Ui.text(this, "Ca să văd timpul de ecran, datele și spațiul pe aplicații, am nevoie de accesul la datele de utilizare. Alege Jarvis din listă și pornește comutatorul."))
            col.addView(Ui.cuSpatiu(Ui.buton(this, "Dă accesul", true) { try { startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)) } catch (_: Exception) {} }))
            return
        }
        if (lucreaza) { col.addView(Ui.text(this, "Verific acum. Durează câteva secunde.", true)); return }
        val r = Colector.ultimul(this)
        if (!Colector.areAccesMedia(this)) {
            col.addView(Ui.text(this, "Fără accesul la poze și filme nu pot arăta cele mai mari fișiere.", true))
            col.addView(Ui.cuSpatiu(Ui.buton(this, "Dă accesul la poze și filme") { requestPermissions(Colector.permisiuniMedia(), 51) }))
        }
        col.addView(Ui.cuSpatiu(Ui.buton(this, if (r == null) "Verifică acum" else "Verifică din nou", r == null) { verifica() }))
        if (r == null) { col.addView(Ui.text(this, "Încă nu am făcut nicio verificare. Se face singură o dată pe săptămână.", true)); return }

        col.addView(Ui.text(this, "Făcută " + r.optString("generat").take(16).replace('T', ' ') + (if (Colector.eTrimis(this)) ". Trimisă la calculator." else ". Pleacă spre calculator când Jarvis de acolo e pornit."), true))

        // Timp de ecran
        val e = r.optJSONObject("ecran") ?: JSONObject()
        col.addView(Ui.titlu(this, "Timp de ecran, 7 zile"))
        val cutie = Ui.cutie(this)
        cutie.addView(Ui.text(this, "Total: " + Ui.durata(e.optLong("totalMin"))))
        e.optJSONObject("peZi")?.let { z -> for (zi in z.keys().asSequence().sorted()) cutie.addView(Ui.text(this, zi.substring(5).split('-').reversed().joinToString(".") + ": " + Ui.durata(z.optLong(zi)), true)) }
        col.addView(cutie)

        val apl = r.optJSONArray("aplicatii")
        val lista = (0 until (apl?.length() ?: 0)).map { apl!!.getJSONObject(it) }
        col.addView(Ui.titlu(this, "Cele mai folosite"))
        val c2 = Ui.cutie(this)
        for (a in lista.filter { it.optLong("ecranMin") > 0 }.sortedByDescending { it.optLong("ecranMin") }.take(10))
            c2.addView(Ui.text(this, "${a.optString("nume")}: ${Ui.durata(a.optLong("ecranMin"))}, ${a.optInt("deschideri")} deschideri"))
        col.addView(c2)

        col.addView(Ui.titlu(this, "Cele mai multe date"))
        val c3 = Ui.cutie(this)
        for (a in lista.filter { it.optLong("dateWifi") + it.optLong("dateMobile") > 5_000_000 }.sortedByDescending { it.optLong("dateWifi") + it.optLong("dateMobile") }.take(8))
            c3.addView(Ui.text(this, "${a.optString("nume")}: ${Ui.marime(a.optLong("dateMobile"))} mobile, ${Ui.marime(a.optLong("dateWifi"))} Wi-Fi"))
        col.addView(c3)

        col.addView(Ui.titlu(this, "Cel mai mult spațiu"))
        val c4 = Ui.cutie(this)
        fun spatiu(a: JSONObject) = a.optJSONObject("spatiu")?.let { it.optLong("aplicatie") + it.optLong("date") + it.optLong("cache") } ?: 0L
        for (a in lista.sortedByDescending { spatiu(it) }.take(8)) if (spatiu(a) > 0) c4.addView(Ui.text(this, "${a.optString("nume")}: ${Ui.marime(spatiu(a))}"))
        r.optJSONObject("stocare")?.optJSONArray("dosare")?.let { d ->
            for (i in 0 until minOf(d.length(), 6)) d.getJSONObject(i).let { c4.addView(Ui.text(this, "Dosar ${it.optString("cale").ifEmpty { "/" }}: ${Ui.marime(it.optLong("octeti"))}, ${it.optInt("fisiere")} fișiere", true)) }
        }
        col.addView(c4)

        // Propuneri
        val p = r.optJSONArray("propuneri")
        col.addView(Ui.titlu(this, "Propuneri"))
        if (p == null || p.length() == 0) { col.addView(Ui.text(this, "Nimic de făcut. Telefonul e în ordine.", true)); return }
        col.addView(Ui.text(this, "Sunt doar propuneri. Nu șterg nimic singur: tu apeși, iar telefonul îți mai cere o dată confirmarea.", true))
        for (i in 0 until p.length()) {
            val x = p.getJSONObject(i)
            val cu = Ui.cutie(this)
            cu.addView(Ui.text(this, x.optString("nume") + " · " + Ui.marime(x.optLong("octeti"))))
            cu.addView(Ui.text(this, x.optString("motiv"), true))
            when (x.optString("tip")) {
                "dezinstaleaza" -> if (packageManager.getLaunchIntentForPackage(x.optString("pachet")) != null)
                    cu.addView(Ui.cuSpatiu(Ui.buton(this, "Dezinstalează") { try { startActivity(Colector.intentDezinstalare(x.optString("pachet"))) } catch (_: Exception) {} }, 6))
                else cu.addView(Ui.text(this, "Dezinstalată între timp.", true))
                "goleste-cache" -> cu.addView(Ui.cuSpatiu(Ui.buton(this, "Deschide setările aplicației") {
                    try { startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", x.optString("pachet"), null))) } catch (_: Exception) {}
                }, 6))
                "fisier-mare" -> cu.addView(Ui.cuSpatiu(Ui.buton(this, "Deschide " + Text.scurt(x.optString("cale"), 24)) {
                    try { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(x.optString("uri"))).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)) } catch (_: Exception) {}
                }, 6))
            }
            col.addView(Ui.cuSpatiu(cu, 8))
        }
    }
}
