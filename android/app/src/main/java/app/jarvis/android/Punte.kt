package app.jarvis.android

import android.content.Intent
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.webkit.WebView
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebMessageCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import app.jarvis.android.control.Executor
import app.jarvis.android.control.Intentii
import app.jarvis.android.control.ServiciuAccesibilitate
import app.jarvis.android.control.ServiciuLucru
import app.jarvis.android.control.ServiciuNotificari
import app.jarvis.android.model.ModelLocal
import app.jarvis.android.verificare.Colector
import app.jarvis.android.verificare.EcranVerificare
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import org.json.JSONObject

/**
 * Puntea cu pagina: primește cererile ei (acțiuni pe telefon, voce, raportul săptămânal) și îi trimite evenimente.
 * Ascultă doar adresa paginii Jarvis și doar fereastra principală; orice altă pagină nu vede nimic din toate astea.
 */
class Punte(private val act: MainActivity, private val web: WebView, private val origine: String, private val scop: CoroutineScope) : WebViewCompat.WebMessageListener {
    private val principal = Handler(Looper.getMainLooper())
    private var raspuns: JavaScriptReplyProxy? = null
    val voce = Voce(act) { eveniment(it) }

    fun instaleaza(): Boolean {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER) || !WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) return false
        val script = act.assets.open("punte.js").bufferedReader().use { it.readText() }
        WebViewCompat.addWebMessageListener(web, "__jarvisNativ", setOf(origine), this)
        WebViewCompat.addDocumentStartJavaScript(web, script, setOf(origine))
        voce.porneste()
        ServiciuLucru.laOprire = { eveniment(JSONObject().put("ev", "treaz").put("v", false)) }
        return true
    }

    /** Trimite paginii un eveniment. Se poate chema de pe orice fir. */
    fun eveniment(o: JSONObject) { principal.post { try { raspuns?.postMessage(o.toString()) } catch (_: Exception) {} } }

    private fun raspunde(id: Int, date: Any?) { if (id > 0) eveniment(JSONObject().put("r", id).put("ok", true).put("date", date ?: JSONObject.NULL)) }
    private fun refuza(id: Int, mesaj: String) { if (id > 0) eveniment(JSONObject().put("r", id).put("ok", false).put("eroare", mesaj)) }

    override fun onPostMessage(view: WebView, message: WebMessageCompat, sourceOrigin: Uri, isMainFrame: Boolean, replyProxy: JavaScriptReplyProxy) {
        if (!isMainFrame || sourceOrigin.toString().trimEnd('/') != origine) return
        val m = try { JSONObject(message.data ?: return) } catch (_: Exception) { return }
        raspuns = replyProxy
        val id = m.optInt("id", 0)
        val d = m.optJSONObject("date") ?: JSONObject()
        when (m.optString("tip")) {
            "gata" -> { voce.anuntaVoci(); if (ServiciuLucru.activ) eveniment(JSONObject().put("ev", "treaz").put("v", true)) }
            "stare-pagina" -> act.starePagina(d.optString("stare"))
            "tts-spune" -> voce.spune(d.optInt("id"), d.optString("text"), d.optDouble("viteza", 1.0).toFloat())
            "tts-taci" -> voce.taci()
            "asr-porneste" -> voce.asculta(d.optInt("id"), d.optString("limba", "ro-RO"), d.optBoolean("partial", true))
            "asr-opreste" -> voce.opresteAscultarea(d.optInt("id"))
            "asr-anuleaza" -> voce.anuleaza(d.optInt("id"))
            "coada-trimisa" -> act.coadaTrimisa(d.optString("id"))
            "info" -> raspunde(id, info())
            "actiune" -> scop.launch {
                // Cererea vine de la Jarvis de pe calculator: aplicația rămâne trează cât ține lucrul, și când altă aplicație e în față.
                ServiciuLucru.atinge(act.applicationContext)
                eveniment(JSONObject().put("ev", "treaz").put("v", true))
                raspunde(id, Executor.executa(d, "calculator"))
            }
            "raport" -> raspunde(id, JSONObject().put("raport", Colector.ultimul(act) ?: JSONObject.NULL).put("trimis", Colector.eTrimis(act)))
            "raport-trimis" -> { Colector.marcheazaTrimis(act); raspunde(id, null) }
            "deschide" -> {
                when (d.optString("ecran")) {
                    "verificare" -> act.startActivity(Intent(act, EcranVerificare::class.java))
                    else -> act.startActivity(Intent(act, EcranTelefon::class.java))
                }
                raspunde(id, null)
            }
            else -> refuza(id, "Aplicația nu știe cererea asta.")
        }
    }

    private fun info(): JSONObject = JSONObject()
        .put("versiune", BuildConfig.VERSION_NAME)
        .put("telefon", Intentii.info(act))
        .put("acces", JSONObject()
            .put("ecran", ServiciuAccesibilitate.instanta != null)
            .put("notificari", ServiciuNotificari.instanta != null)
            .put("utilizare", Colector.areAccesUtilizare(act)))
        .put("model", ModelLocal.stareJson(act))
        .put("offline", act.eOffline())

    fun inchide() { voce.inchide(); ServiciuLucru.laOprire = null; raspuns = null }
}
