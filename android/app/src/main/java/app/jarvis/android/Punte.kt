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
import app.jarvis.android.control.AcordNotificare
import app.jarvis.android.control.Casca
import app.jarvis.android.control.Executor
import app.jarvis.android.control.Intentii
import app.jarvis.android.control.ServiciuAccesibilitate
import app.jarvis.android.control.ServiciuLucru
import app.jarvis.android.control.ServiciuNotificari
import app.jarvis.android.control.WidgetJarvis
import app.jarvis.android.model.ModelLocal
import app.jarvis.android.nucleu.ModCasca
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
    private var seIncarca = false
    /** Pagina a spus „gata” și poate primi evenimente (de exemplu „vorbeste”, de la widget). */
    @Volatile var paginaGata = false
        private set
    private val ctx = act.applicationContext
    val voce = Voce(act) { eveniment(it) }
    /** Căștile conectate sau nu: pagina pornește modul cască singură, dacă omul a cerut asta în ecranul telefonului. */
    private val casca = Casca(ctx) { c -> eveniment(JSONObject(ModCasca.eveniment(c, Casca.automat(ctx)))) }

    fun instaleaza(): Boolean {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER) || !WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) return false
        val script = act.assets.open("punte.js").bufferedReader().use { it.readText() }
        WebViewCompat.addWebMessageListener(web, "__jarvisNativ", setOf(origine), this)
        WebViewCompat.addDocumentStartJavaScript(web, script, setOf(origine))
        voce.porneste()
        casca.porneste()
        ServiciuLucru.laOprire = { treaz(false) }
        // Răspunsurile date în notificările de acord pleacă doar către o pagină încărcată; altfel așteaptă.
        AcordNotificare.catrePagina = { o -> val r = raspuns; if (r == null || seIncarca) false else try { r.postMessage(o.toString()); true } catch (_: Exception) { false } }
        return true
    }

    /** Trimite paginii un eveniment. Se poate chema de pe orice fir. */
    fun eveniment(o: JSONObject) { principal.post { try { raspuns?.postMessage(o.toString()) } catch (_: Exception) {} } }

    /** Pagina rămâne trează (sau poate adormi din nou) cât aplicația e în spate. */
    private fun treaz(v: Boolean) {
        principal.post { (web as? PaginaWeb)?.tineTreaza(v) }
        eveniment(JSONObject().put("ev", "treaz").put("v", v))
    }

    private fun raspunde(id: Int, date: Any?) { if (id > 0) eveniment(JSONObject().put("r", id).put("ok", true).put("date", date ?: JSONObject.NULL)) }
    private fun refuza(id: Int, mesaj: String) { if (id > 0) eveniment(JSONObject().put("r", id).put("ok", false).put("eroare", mesaj)) }

    override fun onPostMessage(view: WebView, message: WebMessageCompat, sourceOrigin: Uri, isMainFrame: Boolean, replyProxy: JavaScriptReplyProxy) {
        if (!isMainFrame || sourceOrigin.toString().trimEnd('/') != origine) return
        val m = try { JSONObject(message.data ?: return) } catch (_: Exception) { return }
        raspuns = replyProxy; seIncarca = false
        AcordNotificare.livreaza(ctx)
        val id = m.optInt("id", 0)
        val d = m.optJSONObject("date") ?: JSONObject()
        when (m.optString("tip")) {
            "gata" -> { voce.anuntaVoci(); if (ServiciuLucru.activ) treaz(true); paginaGata = true; principal.post { act.trimiteVorbit() } }
            "widget" -> raspunde(id, WidgetJarvis.primeste(ctx, d))
            "stare-pagina" -> act.starePagina(d.optString("stare"))
            "tts-spune" -> voce.spune(d.optInt("id"), d.optString("text"), d.optDouble("viteza", 1.0).toFloat())
            "tts-taci" -> voce.taci()
            "asr-porneste" -> voce.asculta(d.optInt("id"), d.optString("limba", "ro-RO"), d.optBoolean("partial", true), Voce.indicii(d.optJSONArray("indicii")))
            "asr-opreste" -> voce.opresteAscultarea(d.optInt("id"))
            "asr-anuleaza" -> voce.anuleaza(d.optInt("id"))
            "coada-trimisa" -> act.coadaTrimisa(d.optString("id"))
            "info" -> raspunde(id, info())
            // R10: cheile legăturii cu calculatorul, în seiful cu cheie din Android Keystore (nu în localStorage-ul paginii).
            "seif-citeste" -> scop.launch { try { val r = Seif.pentru(ctx).citeste(d.optString("nume")); raspunde(id, JSONObject().put("text", if (r is app.jarvis.android.nucleu.SeifChei.Citire.Gasit) r.text else JSONObject.NULL).put("stricat", r is app.jarvis.android.nucleu.SeifChei.Citire.Stricat)) } catch (e: Exception) { refuza(id, e.message ?: "Seiful nu a răspuns.") } }
            "seif-scrie" -> scop.launch { try { Seif.pentru(ctx).scrie(d.optString("nume"), d.optString("text")); raspunde(id, null) } catch (e: Exception) { refuza(id, e.message ?: "Seiful nu a răspuns.") } }
            "seif-sterge" -> scop.launch { try { Seif.pentru(ctx).sterge(d.optString("nume")); raspunde(id, null) } catch (e: Exception) { refuza(id, e.message ?: "Seiful nu a răspuns.") } }
            "casca-stare" -> raspunde(id, JSONObject().put("conectat", casca.conectat).put("automat", Casca.automat(ctx)))
            "acord-arata" -> acordArata(id, d)
            "acord-inchide" -> { AcordNotificare.inchide(ctx, d.optString("id")); raspunde(id, null) }
            "acord-inchide-tot" -> { AcordNotificare.inchideTot(ctx); raspunde(id, null) }
            "lucru" -> {
                // Jarvis lucrează pe calculator și poate cere acordul oricând: pagina rămâne trează și cu altă aplicație în față.
                val lucreaza = d.optBoolean("activ")
                ServiciuLucru.lucruPc(ctx, lucreaza)
                if (lucreaza) treaz(true)
                raspunde(id, null)
            }
            "actiune" -> scop.launch {
                // Cererea vine de la Jarvis de pe calculator: aplicația rămâne trează cât ține lucrul, și când altă aplicație e în față.
                ServiciuLucru.atinge(act.applicationContext)
                treaz(true)
                raspunde(id, Executor.executa(d, "calculator"))
            }
            "blocheaza" -> {
                // R8: lista ta de aplicații în care Jarvis nu intră. De aici doar se adaugă.
                val l = d.optJSONArray("pachete"); val p = ArrayList<String>()
                if (l != null) for (k in 0 until minOf(l.length(), 50)) l.optString(k).trim().takeIf { Regex("^[A-Za-z0-9_.]{3,120}$").matches(it) }?.let { p.add(it) }
                Aplicatie.blocheaza(ctx, p); raspunde(id, JSONObject().put("blocate", org.json.JSONArray(app.jarvis.android.nucleu.Blocaj.adaugate().toList())))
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

    /** O pagină nouă începe să se încarce: până spune „gata”, evenimentele nu au cui să fie trimise. */
    fun paginaIncepe() { seIncarca = true; paginaGata = false }

    private fun acordArata(id: Int, d: JSONObject) {
        val arata = { AcordNotificare.arata(ctx, d.optString("id"), d.optString("titlu"), d.optString("detalii")) }
        val r = arata()
        // Fără permisiunea de notificări: se cere o singură dată, cu aplicația în față, și răspunsul ține cont de ce alegi.
        if (r.optString("motiv") == "fara-permisiune" && act.cereNotificari { raspunde(id, arata()) }) return
        raspunde(id, r)
    }

    private fun info(): JSONObject = JSONObject()
        .put("versiune", BuildConfig.VERSION_NAME)
        .put("cod", BuildConfig.VERSION_CODE) // „ce versiune e pe telefon?”: Jarvis de pe PC răspunde cu ambele
        .put("telefon", Intentii.info(act))
        .put("acces", JSONObject()
            .put("ecran", ServiciuAccesibilitate.instanta != null)
            .put("notificari", ServiciuNotificari.instanta != null)
            .put("utilizare", Colector.areAccesUtilizare(act)))
        .put("model", ModelLocal.stareJson(act))
        .put("offline", act.eOffline())
        .put("acorduri", AcordNotificare.permise(ctx))
        .put("widget", WidgetJarvis.ePus(ctx))
        .put("casca", JSONObject().put("conectat", casca.conectat).put("automat", Casca.automat(ctx)))

    fun inchide() { (web as? PaginaWeb)?.tineTreaza(false); voce.inchide(); casca.opreste(); ServiciuLucru.laOprire = null; AcordNotificare.catrePagina = null; raspuns = null }
}

/**
 * Pagina Jarvis. Cât Jarvis lucrează și aplicația e în spate, WebView-ul trebuie să creadă că e încă pe ecran:
 * altfel, după câteva secunde, ceasurile paginii mai bat doar o dată pe minut și cererile ajung cu întârziere.
 */
class PaginaWeb(c: android.content.Context) : WebView(c) {
    private var treaza = false

    fun tineTreaza(v: Boolean) {
        if (treaza == v) return
        treaza = v
        super.onWindowVisibilityChanged(if (v) VISIBLE else windowVisibility)
    }

    override fun onWindowVisibilityChanged(visibility: Int) { super.onWindowVisibilityChanged(if (treaza) VISIBLE else visibility) }
}
