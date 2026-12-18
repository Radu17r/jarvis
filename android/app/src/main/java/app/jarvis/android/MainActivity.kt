package app.jarvis.android

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import app.jarvis.android.control.Acord
import app.jarvis.android.control.ServiciuAccesibilitate
import app.jarvis.android.model.ModelLocal
import app.jarvis.android.model.MotorLocal
import app.jarvis.android.nucleu.AlegereModel
import app.jarvis.android.nucleu.CoadaOffline
import app.jarvis.android.nucleu.ComutareMod
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * Ecranul aplicației: aceeași pagină Jarvis ca în browser, într-un WebView, plus bara de sus cu starea și meniul Telefonul.
 * Când calculatorul nu răspunde sau nu e internet, peste pagină vine discuția offline, cu semnul „Mod offline".
 */
class MainActivity : Activity() {
    private val scop = CoroutineScope(Dispatchers.Main + SupervisorJob())
    private val ceas = Handler(Looper.getMainLooper())
    private lateinit var stare: TextView
    private lateinit var butonTelefon: TextView
    private lateinit var cadru: FrameLayout
    private lateinit var coada: CoadaOffline
    private lateinit var panou: PanouOffline
    private var web: WebView? = null
    private var punte: Punte? = null
    private var conectare: View? = null
    private var origine = ""
    private var paginaBuna = false
    private val comutare = ComutareMod()
    private var manual = false
    private var eraOffline = false
    private var coadaTrimisaLa = 0L
    private var dialogAcord: AlertDialog? = null
    private var inFata = false
    private var laNotificari: ((Boolean) -> Unit)? = null

    /* ---------- Pornire ---------- */

    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        coada = CoadaOffline(File(filesDir, "coada.json"))
        val radacina = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setBackgroundColor(getColor(R.color.fundal)) }
        val bara = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; setPadding(Ui.dp(this@MainActivity, 14), 0, Ui.dp(this@MainActivity, 6), 0) }
        stare = TextView(this).apply { textSize = 13f; setTextColor(getColor(R.color.text_stins)); maxLines = 1; setOnClickListener { comutaManual() } }
        butonTelefon = TextView(this).apply {
            text = "Telefonul"; textSize = 13f; setTextColor(getColor(R.color.accent)); gravity = Gravity.CENTER
            setPadding(Ui.dp(this@MainActivity, 12), 0, Ui.dp(this@MainActivity, 12), 0)
            setOnClickListener { startActivity(Intent(this@MainActivity, EcranTelefon::class.java)) }
        }
        bara.addView(stare, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1f).also { stare.gravity = Gravity.CENTER_VERTICAL })
        bara.addView(butonTelefon, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.MATCH_PARENT))
        cadru = FrameLayout(this)
        radacina.addView(bara, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, Ui.dp(this, 36)))
        radacina.addView(cadru, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
        // Marginile sistemului și tastatura: conținutul nu intră sub ele.
        radacina.setOnApplyWindowInsetsListener { v, i ->
            val s = i.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout()); val t = i.getInsets(WindowInsets.Type.ime())
            v.setPadding(s.left, s.top, s.right, maxOf(s.bottom, t.bottom)); i
        }
        setContentView(radacina)

        panou = PanouOffline(this, scop, coada)
        panou.view.visibility = View.GONE

        getSystemService(ConnectivityManager::class.java).let { cm ->
            comutare.areRetea(areInternet(cm), System.currentTimeMillis())
            try { cm.registerDefaultNetworkCallback(retea) } catch (_: Exception) {}
        }
        val adresa = Aplicatie.setari(this).getString(K_ADRESA, null)
        val primit = linkDinIntent(intent)
        if (adresa != null) pornestePagina(adresa, adresa) else arataConectarea(null)
        // Un link primit de la altă aplicație nu conectează nimic singur: pagina aceea ar primi acces la telefon.
        primit?.let { intreabaConectarea(it) }
        aplicaModul()
        cereVorbit(intent)
    }

    override fun onNewIntent(i: Intent) {
        super.onNewIntent(i)
        if (i.getBooleanExtra("reporneste", false) && Aplicatie.eAlNostru(this, i)) { arataConectarea(null); return }
        linkDinIntent(i)?.let { intreabaConectarea(it) }
        cereVorbit(i)
    }

    // Butonul „Vorbește” al widgetului: pagina începe să asculte de îndată ce e încărcată.
    private var vorbitCerut = false
    private fun cereVorbit(i: Intent?) { if (i?.action == app.jarvis.android.control.WidgetJarvis.VORBESTE && Aplicatie.eAlNostru(this, i)) { i.action = null; vorbitCerut = true; trimiteVorbit() } }
    fun trimiteVorbit() {
        val p = punte ?: return
        if (!vorbitCerut || !p.paginaGata) return
        vorbitCerut = false
        p.eveniment(JSONObject().put("ev", "vorbeste"))
    }

    private fun intreabaConectarea(link: String) {
        val gazda = Uri.parse(link).host ?: return
        val schimbare = app.jarvis.android.nucleu.Adresa.deConfirmat(Aplicatie.setari(this).getString(K_ADRESA, null), link)
        AlertDialog.Builder(this).setTitle("Conectezi telefonul la $gazda?")
            .setMessage(schimbare ?: "Pagina de la această adresă va putea cere acțiuni pe telefon. Acceptă doar linkul luat de tine din Jarvis de pe calculator.")
            .setPositiveButton("Conectează") { _, _ -> conecteaza(link)?.let { Toast.makeText(this, it, Toast.LENGTH_LONG).show() } }
            .setNegativeButton("Renunță", null).show()
    }

    private fun linkDinIntent(i: Intent?): String? {
        if (i?.action != Intent.ACTION_SEND) return null
        return Regex(if (BuildConfig.DEBUG) "https?://\\S+" else "https://\\S+").find(i.getStringExtra(Intent.EXTRA_TEXT) ?: return null)?.value
    }

    /* ---------- Conectarea cu calculatorul ---------- */

    private fun arataConectarea(motiv: String?) {
        conectare?.let { cadru.removeView(it) }
        val col = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setBackgroundColor(getColor(R.color.fundal)); setPadding(Ui.dp(this@MainActivity, 22), Ui.dp(this@MainActivity, 10), Ui.dp(this@MainActivity, 22), Ui.dp(this@MainActivity, 22)); isClickable = true }
        col.addView(Ui.titlu(this, "Conectează telefonul"))
        col.addView(Ui.text(this, "Pe calculator, în Jarvis: Setări › General › Pașii de configurare › Telefon › Arată codul pentru telefon. Scanează codul sau lipește linkul aici.", true))
        val camp = EditText(this).apply {
            hint = "Linkul de pe calculator"; textSize = 15f; setTextColor(getColor(R.color.text)); setHintTextColor(getColor(R.color.text_stins))
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI; maxLines = 3
        }
        val gresit = Ui.text(this, motiv ?: "").apply { setTextColor(getColor(R.color.atentie)) }
        col.addView(Ui.cuSpatiu(Ui.buton(this, "Scanează codul", true) { scaneaza { camp.setText(it); incearca(it, gresit) } }, 16))
        col.addView(Ui.cuSpatiu(camp, 14))
        col.addView(Ui.cuSpatiu(Ui.buton(this, "Conectează") { incearca(camp.text.toString(), gresit) }))
        col.addView(gresit)
        cadru.addView(col, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        conectare = col
    }

    private fun incearca(link: String, gresit: TextView) {
        // R10: adresa nouă (prima legare sau alt site decât până acum) se arată și se confirmă înainte de orice.
        val intrebare = app.jarvis.android.nucleu.Adresa.deConfirmat(Aplicatie.setari(this).getString(K_ADRESA, null), link.trim())
        if (intrebare == null || app.jarvis.android.nucleu.Adresa.gazda(link.trim()) == null) { conecteaza(link.trim())?.let { gresit.text = it }; return }
        AlertDialog.Builder(this).setTitle("Confirmi adresa?").setMessage(intrebare)
            .setPositiveButton("Da, e adresa mea") { _, _ -> conecteaza(link.trim())?.let { gresit.text = it } }
            .setNegativeButton("Renunță", null).show()
    }

    private fun scaneaza(la: (String) -> Unit) {
        try {
            val opt = GmsBarcodeScannerOptions.Builder().setBarcodeFormats(Barcode.FORMAT_QR_CODE).build()
            GmsBarcodeScanning.getClient(this, opt).startScan()
                .addOnSuccessListener { cod -> cod.rawValue?.let(la) }
                .addOnFailureListener { Toast.makeText(this, "Scanarea nu a mers. Lipește linkul.", Toast.LENGTH_LONG).show() }
        } catch (_: Exception) { Toast.makeText(this, "Scanarea nu e disponibilă. Lipește linkul.", Toast.LENGTH_LONG).show() }
    }

    /** Pornește pagina de la linkul de conectare. Întoarce null dacă linkul e bun, altfel ce e greșit. */
    private fun conecteaza(link: String): String? {
        val u = try { Uri.parse(link) } catch (_: Exception) { null }
        // Varianta de probă acceptă și pagina de test de pe calculator: văzută din emulator (10.0.2.2) sau adusă cu „adb reverse” sub un nume
        // care se termină în .localhost (doar acolo pagina are criptarea browserului: WebView o dă numai pe https și pe localhost).
        val deProba = BuildConfig.DEBUG && u?.scheme == "http" && (u.host == "10.0.2.2" || u.host?.endsWith(".localhost") == true)
        if (u == null || (u.scheme != "https" && !deProba) || u.host.isNullOrBlank()) return "Linkul trebuie să înceapă cu https://. Copiază-l întreg de pe calculator."
        val adresa = u.buildUpon().fragment(null).clearQuery().build().toString().let { if (u.path.isNullOrEmpty()) "$it/" else it }
        Aplicatie.setari(this).edit().putString(K_ADRESA, adresa).apply()
        pornestePagina(adresa, if (u.fragment.isNullOrEmpty()) adresa else adresa + "#" + u.encodedFragment)
        return null
    }

    /* ---------- Pagina ---------- */

    @SuppressLint("SetJavaScriptEnabled")
    private fun pornestePagina(adresa: String, deIncarcat: String) {
        conectare?.let { cadru.removeView(it) }; conectare = null
        val u = Uri.parse(adresa)
        val nouaOrigine = u.scheme + "://" + u.host + (if (u.port > 0) ":" + u.port else "")
        if (web != null && nouaOrigine == origine) { web?.loadUrl(deIncarcat); return }
        inchidePagina()
        origine = nouaOrigine
        val w = PaginaWeb(this)
        w.setBackgroundColor(getColor(R.color.fundal))
        w.settings.apply {
            javaScriptEnabled = true; domStorageEnabled = true; mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false; allowContentAccess = false; setSupportMultipleWindows(false)
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW; cacheMode = WebSettings.LOAD_DEFAULT
            userAgentString = "$userAgentString JarvisAndroid/${BuildConfig.VERSION_NAME}"
        }
        w.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean {
                if (origineaLui(r.url) == origine) return false
                // Orice altă adresă se deschide în browser, nu aici: puntea cu telefonul rămâne doar a paginii Jarvis.
                if (r.hasGesture()) try { startActivity(Intent(Intent.ACTION_VIEW, r.url)) } catch (_: Exception) {}
                return true
            }
            override fun onPageStarted(v: WebView, url: String?, f: Bitmap?) { paginaBuna = true; punte?.paginaIncepe() }
            override fun onReceivedError(v: WebView, r: WebResourceRequest, e: WebResourceError) { if (r.isForMainFrame) paginaBuna = false }
            override fun onRenderProcessGone(v: WebView, d: RenderProcessGoneDetail): Boolean { ceas.post { inchidePagina(); pornestePagina(adresa, adresa) }; return true }
        }
        w.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(r: PermissionRequest) {
                val audio = r.resources.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE) && origineaLui(r.origin) == origine &&
                    checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
                if (audio) r.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) else r.deny()
            }
        }
        val p = Punte(this, w, origine, scop)
        if (!p.instaleaza()) {
            AlertDialog.Builder(this).setMessage("Telefonul are o versiune veche de Android System WebView. Actualizeaz-o din Magazin Play și deschide Jarvis din nou.").setPositiveButton("Bine", null).show()
        }
        punte = p; web = w
        cadru.addView(w, 0, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        if (panou.view.parent == null) cadru.addView(panou.view, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        w.loadUrl(deIncarcat)
    }

    private fun origineaLui(u: Uri?): String = if (u == null) "" else u.scheme + "://" + u.host + (if (u.port > 0) ":" + u.port else "")

    private fun inchidePagina() {
        punte?.inchide(); punte = null
        web?.let { cadru.removeView(it); it.destroy() }; web = null
    }

    /* ---------- Calculator sau offline ---------- */

    private fun areInternet(cm: ConnectivityManager): Boolean {
        val caps = cm.getNetworkCapabilities(cm.activeNetwork ?: return false) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }

    private val retea = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(n: Network) { ceas.post { comutare.areRetea(true, System.currentTimeMillis()); if (!paginaBuna) web?.reload(); aplicaModul() } }
        override fun onLost(n: Network) { ceas.post { comutare.areRetea(areInternet(getSystemService(ConnectivityManager::class.java)), System.currentTimeMillis()); aplicaModul() } }
    }

    private val tic = object : Runnable {
        override fun run() { comutare.tic(System.currentTimeMillis()); aplicaModul(); ceas.postDelayed(this, 2000) }
    }

    /** Chemată de punte la fiecare răspuns al releului: „conectat", „pc-oprit", „fara-internet", „revocat". */
    fun starePagina(s: String) {
        comutare.starePagina(s, System.currentTimeMillis())
        aplicaModul()
        if (s == "conectat") { intreabaDeModel(); if (coada.marime() > 0) trimiteCoada() }
    }

    fun eOffline(): Boolean = comutare.mod == ComutareMod.Mod.OFFLINE

    private fun comutaManual() {
        if (web == null) return
        if (eOffline() && !manual) { Toast.makeText(this, "Pagina revine singură când răspunde calculatorul.", Toast.LENGTH_SHORT).show(); return }
        manual = !manual; aplicaModul()
    }

    private fun aplicaModul() {
        val offline = eOffline()
        val aratPanoul = (offline || manual) && web != null
        // Cât modelul din telefon scrie un răspuns, nu îi luăm ecranul de sub el.
        if (!aratPanoul && panou.lucreaza) return
        panou.view.visibility = if (aratPanoul) View.VISIBLE else View.GONE
        // Pagina acoperită de discuția offline nu trebuie văzută de cititorul de ecran (nici de Jarvis, când citește ecranul).
        web?.importantForAccessibility = if (aratPanoul) View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS else View.IMPORTANT_FOR_ACCESSIBILITY_AUTO
        if (aratPanoul) panou.actualizeaza()
        stare.text = when {
            offline -> comutare.eticheta()
            manual -> "Mod offline · de probă (apasă ca să revii)"
            else -> "Jarvis"
        }
        stare.setTextColor(getColor(if (offline || manual) R.color.atentie else R.color.text_stins))
        butonTelefon.text = if (ServiciuAccesibilitate.instanta == null) "Telefonul •" else "Telefonul"
        if (eraOffline && !offline) {
            // Calculatorul a revenit: modelul din telefon eliberează memoria.
            if (!manual) scop.launch { MotorLocal.inchide() }
        }
        eraOffline = offline
    }

    /** Trimite paginii cererile strânse cât a lipsit calculatorul. */
    private fun trimiteCoada() {
        val acum = System.currentTimeMillis()
        if (acum - coadaTrimisaLa < 60_000 || punte == null) return
        coadaTrimisaLa = acum
        val toate = coada.toate()
        ceas.postDelayed({
            val a = JSONArray(); for (c in toate) a.put(JSONObject().put("id", c.id).put("text", c.text))
            punte?.eveniment(JSONObject().put("ev", "coada").put("lista", a))
            Toast.makeText(this, if (toate.size == 1) "Calculatorul a revenit. Trimit cererea din coadă." else "Calculatorul a revenit. Trimit ${toate.size} cereri din coadă.", Toast.LENGTH_LONG).show()
        }, 2500)
    }

    fun coadaTrimisa(id: String) { coada.scoate(id); panou.actualizeaza() }

    /** O singură dată, după prima conectare: vrei modelul pentru modul offline? */
    private fun intreabaDeModel() {
        val s = Aplicatie.setari(this)
        if (s.getBoolean(ModelLocal.K_INTREBAT, false) || ModelLocal.stare(this) != ModelLocal.Stare.LIPSA) return
        s.edit().putBoolean(ModelLocal.K_INTREBAT, true).apply()
        val m = ModelLocal.ales(this)
        AlertDialog.Builder(this).setTitle("Jarvis și fără internet?")
            .setMessage("Cu un model descărcat pe telefon, Jarvis răspunde și când calculatorul e oprit sau nu ai internet.\n\n${m.nume}, ${m.marimeText}. Se descarcă o singură dată, doar pe Wi-Fi." +
                (if (AlegereModel.preaPutinaMemorie(ModelLocal.ramTotal(this))) "\n\nTelefonul are puțină memorie: modelul poate merge încet." else ""))
            .setPositiveButton("Descarcă") { _, _ -> ModelLocal.descarca(this)?.let { Toast.makeText(this, it, Toast.LENGTH_LONG).show() } }
            .setNegativeButton("Nu acum") { _, _ -> Toast.makeText(this, "Îl găsești oricând în meniul Telefonul.", Toast.LENGTH_LONG).show() }.show()
    }

    /* ---------- Viața ecranului ---------- */

    override fun onResume() {
        super.onResume()
        inFata = true
        Acord.arataInAplicatie = { q -> arataAcord(q) }
        Acord.inAsteptare?.let { arataAcord(it) }
        ceas.removeCallbacks(tic); ceas.post(tic)
        Thread { ModelLocal.finalizeaza(applicationContext) }.start()
    }

    override fun onPause() {
        inFata = false
        Acord.arataInAplicatie = null
        ceas.removeCallbacks(tic)
        super.onPause()
    }

    private fun arataAcord(q: Acord.Cerere) {
        dialogAcord?.dismiss()
        dialogAcord = AlertDialog.Builder(this).setTitle(q.titlu).setMessage(q.detalii).setCancelable(false)
            .setPositiveButton("Aprob") { _, _ -> Acord.raspunde(q.id, true) }
            .setNegativeButton("Refuz") { _, _ -> Acord.raspunde(q.id, false) }.show()
    }

    /**
     * Cere permisiunea de notificări, o singură dată, pentru cererile de acord. Întoarce false dacă nu o poate cere acum
     * (a mai fost cerută, aplicația nu e în față sau Android nu are dialogul); altfel [la] primește alegerea, cel târziu într-un minut.
     */
    fun cereNotificari(la: (Boolean) -> Unit): Boolean {
        val s = Aplicatie.setari(this)
        if (Build.VERSION.SDK_INT < 33 || !inFata || laNotificari != null || s.getBoolean(K_NOTIFICARI_CERUTE, false)) return false
        s.edit().putBoolean(K_NOTIFICARI_CERUTE, true).apply()
        laNotificari = la
        ceas.postDelayed({ raspunsNotificari(false) }, 60_000)
        requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), CERERE_NOTIFICARI)
        return true
    }

    private fun raspunsNotificari(date: Boolean) { val f = laNotificari ?: return; laNotificari = null; f(date) }

    override fun onRequestPermissionsResult(cod: Int, p: Array<out String>, r: IntArray) {
        if (cod == CERERE_NOTIFICARI) { raspunsNotificari(r.isNotEmpty() && r[0] == PackageManager.PERMISSION_GRANTED); return }
        punte?.voce?.laPermisiune(cod, r.isNotEmpty() && r[0] == PackageManager.PERMISSION_GRANTED)
    }

    @Deprecated("Android vechi")
    override fun onBackPressed() {
        when {
            manual -> { manual = false; aplicaModul() }
            panou.view.visibility == View.VISIBLE -> moveTaskToBack(true)
            web?.canGoBack() == true -> web?.goBack()
            else -> moveTaskToBack(true)
        }
    }

    override fun onDestroy() {
        try { getSystemService(ConnectivityManager::class.java).unregisterNetworkCallback(retea) } catch (_: Exception) {}
        ceas.removeCallbacksAndMessages(null)
        inchidePagina()
        scop.cancel()
        super.onDestroy()
    }

    companion object {
        const val K_ADRESA = "adresa"
        private const val K_NOTIFICARI_CERUTE = "notificari-cerute"
        private const val CERERE_NOTIFICARI = 42
    }
}
