package app.jarvis.android

import android.Manifest
import android.app.Activity
import android.app.ActivityManager
import android.app.AlertDialog
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.widget.LinearLayout
import app.jarvis.android.control.Casca
import app.jarvis.android.control.ServiciuAccesibilitate
import app.jarvis.android.control.ServiciuNotificari
import app.jarvis.android.model.ModelLocal
import app.jarvis.android.nucleu.AcorduriTelefon
import app.jarvis.android.nucleu.AlegereModel
import app.jarvis.android.verificare.Colector
import app.jarvis.android.verificare.EcranVerificare

/** Tot ce ține de telefon, într-un singur loc: accesele date lui Jarvis, modelul offline, verificarea, jurnalul. */
class EcranTelefon : Activity() {
    private lateinit var col: LinearLayout
    private val ceas = Handler(Looper.getMainLooper())
    private val tic = object : Runnable {
        override fun run() {
            val s = ModelLocal.stare(this@EcranTelefon)
            if (s == ModelLocal.Stare.SE_DESCARCA || s == ModelLocal.Stare.SE_VERIFICA) {
                Thread { ModelLocal.finalizeaza(applicationContext); runOnUiThread { arata() } }.start()
            }
            ceas.postDelayed(this, 2500)
        }
    }

    companion object { const val K_ACORDURI = "acorduri-legale" }

    override fun onCreate(b: Bundle?) { super.onCreate(b); col = Ui.pagina(this) }
    override fun onResume() { super.onResume(); arata(); ceas.postDelayed(tic, 2500) }
    override fun onPause() { ceas.removeCallbacks(tic); super.onPause() }
    override fun onRequestPermissionsResult(cod: Int, p: Array<out String>, r: IntArray) { arata() }

    private fun areEcran(): Boolean = ServiciuAccesibilitate.instanta != null ||
        (Settings.Secure.getString(contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES) ?: "").contains(ComponentName(this, ServiciuAccesibilitate::class.java).flattenToString())
    private fun areNotificari(): Boolean = ServiciuNotificari.instanta != null ||
        (Settings.Secure.getString(contentResolver, "enabled_notification_listeners") ?: "").contains(packageName)
    private fun are(p: String) = checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED
    private fun deschide(actiune: String) { try { startActivity(Intent(actiune)) } catch (_: Exception) { try { startActivity(Intent(Settings.ACTION_SETTINGS)) } catch (_: Exception) {} } }

    /* ---------- Acordurile: întâi ecranul care spune ce face, apoi setarea sistemului ---------- */
    private fun acorduri() = AcorduriTelefon.din(Aplicatie.setari(this).getString(K_ACORDURI, null))
    private fun salveaza(a: AcorduriTelefon) { Aplicatie.setari(this).edit().putString(K_ACORDURI, a.json()).apply() }
    private fun cuAcord(fel: String, la: () -> Unit) {
        if (acorduri().are(fel)) return la()
        val d = AcorduriTelefon.DEZVALUIRI.getValue(fel)
        AlertDialog.Builder(this).setTitle(d.titlu).setMessage(d.text)
            .setPositiveButton("Sunt de acord") { _, _ -> salveaza(acorduri().apply { da(fel) }); la() }
            .setNegativeButton("Nu acum", null).show()
    }
    private fun cand(ms: Long): String = java.text.DateFormat.getDateTimeInstance(java.text.DateFormat.LONG, java.text.DateFormat.SHORT).format(java.util.Date(ms))
    private fun detaliiAplicatie() { try { startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null))) } catch (_: Exception) {} }

    private fun rand(fel: String, nume: String, lamurire: String, pornit: Boolean, buton: String, retrage: () -> Unit = { detaliiAplicatie() }, la: () -> Unit) {
        val c = Ui.cutie(this)
        c.addView(Ui.text(this, (if (pornit) "✓  " else "○  ") + nume))
        c.addView(Ui.text(this, lamurire, true))
        val a = acorduri().acord(fel)
        if (a != null) c.addView(Ui.text(this, if (a.valabil) "Acord dat pe ${cand(a.la)}." else "Textul acordului s-a schimbat: ți-l arăt din nou.", true))
        if (!pornit) c.addView(Ui.cuSpatiu(Ui.buton(this, buton, true) { cuAcord(fel, la) }, 6))
        if (pornit || a != null) c.addView(Ui.cuSpatiu(Ui.buton(this, "Retrage acordul") {
            AlertDialog.Builder(this).setMessage(if (pornit) "Șterg acordul și îți deschid setarea, ca să oprești și accesul din sistem." else "Șterg acordul dat pe telefon.")
                .setPositiveButton("Retrage") { _, _ -> salveaza(acorduri().apply { retrage(fel) }); if (pornit) retrage(); arata() }.setNegativeButton("Renunță", null).show()
        }, 6))
        col.addView(Ui.cuSpatiu(c, 8))
    }

    /** Șterge tot ce ține Jarvis pe telefon (setări, legătura cu calculatorul, modelul offline, jurnalul); Android închide aplicația. */
    private fun stergeTot() {
        AlertDialog.Builder(this).setTitle("Ștergi datele lui Jarvis de pe telefon?")
            .setMessage("Se șterg legătura cu calculatorul, acordurile, jurnalul și modelul offline descărcat. Nu se poate anula. Datele de pe calculator rămân; acolo se șterg din Setări › Confidențialitate.")
            .setPositiveButton("Șterge tot") { _, _ -> Seif.uitaTot(this); (getSystemService(ACTIVITY_SERVICE) as ActivityManager).clearApplicationUserData() }
            .setNegativeButton("Renunță", null).show()
    }

    private fun arata() {
        col.removeAllViews()
        col.addView(Ui.titlu(this, "Ce poate face Jarvis pe telefon"))
        col.addView(Ui.text(this, "Dai doar accesele pe care le vrei. Jarvis nu citește și nu atinge aplicațiile de bancă, plăți, crypto și parole, iar înainte să trimită, să șteargă, să sune sau să plătească îți cere acordul.", true))

        val A = AcorduriTelefon
        rand(A.ECRAN, "Vede ecranul și apasă", "Deschide aplicații, citește ce e pe ecran, apasă, scrie, derulează. Setări, Accesibilitate, Aplicații instalate, Jarvis.", areEcran(), "Deschide Accesibilitate", { deschide(Settings.ACTION_ACCESSIBILITY_SETTINGS) }) { deschide(Settings.ACTION_ACCESSIBILITY_SETTINGS) }
        rand(A.NOTIFICARI_CITITE, "Citește notificările", "Îți spune ce notificări ai și poate răspunde la un mesaj, cu acordul tău.", areNotificari(), "Dă accesul la notificări", { deschide(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS) }) { deschide(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS) }
        rand(A.UTILIZARE, "Verifică telefonul săptămânal", "Timp de ecran, date și spațiu pe aplicații.", Colector.areAccesUtilizare(this), "Dă accesul la utilizare", { deschide(Settings.ACTION_USAGE_ACCESS_SETTINGS) }) { deschide(Settings.ACTION_USAGE_ACCESS_SETTINGS) }
        if (Build.VERSION.SDK_INT >= 33) rand(A.NOTIFICARI, "Îți trimite notificări", "Pentru cererile de acord și pentru verificarea săptămânală.", are(Manifest.permission.POST_NOTIFICATIONS), "Permite notificările") { requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1) }
        rand(A.MICROFON, "Te aude", "Microfonul, pentru vorbit cu Jarvis.", are(Manifest.permission.RECORD_AUDIO), "Permite microfonul") { requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), 2) }
        rand(A.APELURI, "Sună", "Doar după ce aprobi fiecare apel. Fără acest acces, îți deschide tastatura cu numărul.", are(Manifest.permission.CALL_PHONE), "Permite apelurile") { requestPermissions(arrayOf(Manifest.permission.CALL_PHONE), 3) }
        rand(A.SMS, "Trimite SMS", "Doar după ce aprobi fiecare mesaj. Fără acest acces, îți pregătește mesajul și îl trimiți tu.", are(Manifest.permission.SEND_SMS), "Permite SMS-urile") { requestPermissions(arrayOf(Manifest.permission.SEND_SMS), 4) }
        rand(A.MEDIA, "Vede pozele și filmele mari", "Doar mărimea lor, pentru verificarea spațiului.", Colector.areAccesMedia(this), "Permite pozele și filmele") { requestPermissions(Colector.permisiuniMedia(), 5) }
        rand(A.LOCATIE, "Știe în ce oraș ești", "Doar orașul, doar când întrebi de vreme de pe telefon. Fără locație precisă și fără urmărire.", are(Manifest.permission.ACCESS_COARSE_LOCATION), "Permite locația aproximativă") { requestPermissions(arrayOf(Manifest.permission.ACCESS_COARSE_LOCATION), 6) }

        col.addView(Ui.text(this, "Dacă un comutator e gri și scrie „Setare restricționată”: deschide informațiile aplicației, apasă cele trei puncte din colț și alege „Permiteți setări restricționate”.", true))
        col.addView(Ui.cuSpatiu(Ui.buton(this, "Deschide informațiile aplicației") {
            try { startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null))) } catch (_: Exception) {}
        }))

        /* ---------- Modelul offline ---------- */
        col.addView(Ui.titlu(this, "Modelul pentru modul offline"))
        val m = ModelLocal.ales(this)
        val stare = ModelLocal.stare(this)
        val c = Ui.cutie(this)
        c.addView(Ui.text(this, "${m.nume} · ${m.marimeText}"))
        c.addView(Ui.text(this, when (stare) {
            ModelLocal.Stare.GATA -> "Descărcat. Răspunde când calculatorul e oprit sau nu ai internet."
            ModelLocal.Stare.SE_DESCARCA -> "Se descarcă: ${Ui.marime(ModelLocal.descarcat(this))} din ${m.marimeText}. Doar pe Wi-Fi; poți închide aplicația."
            ModelLocal.Stare.SE_VERIFICA -> "Verific fișierul descărcat."
            ModelLocal.Stare.EROARE -> ModelLocal.eroare(this) ?: "Descărcarea nu a mers."
            ModelLocal.Stare.LIPSA -> "Nu e descărcat. Se descarcă o singură dată, doar pe Wi-Fi."
        }, true))
        if (AlegereModel.preaPutinaMemorie(ModelLocal.ramTotal(this))) c.addView(Ui.text(this, "Telefonul are puțină memorie. Modelul poate merge încet sau deloc.", true))
        when (stare) {
            ModelLocal.Stare.LIPSA, ModelLocal.Stare.EROARE -> c.addView(Ui.cuSpatiu(Ui.buton(this, "Descarcă (${m.marimeText})", true) { descarca() }, 6))
            ModelLocal.Stare.SE_DESCARCA -> c.addView(Ui.cuSpatiu(Ui.buton(this, "Oprește descărcarea") { ModelLocal.anuleaza(this); arata() }, 6))
            ModelLocal.Stare.GATA -> c.addView(Ui.cuSpatiu(Ui.buton(this, "Șterge modelul de pe telefon") {
                AlertDialog.Builder(this).setMessage("Ștergi modelul (${m.marimeText})? Îl poți descărca din nou oricând.")
                    .setPositiveButton("Șterge") { _, _ -> ModelLocal.sterge(this); arata() }.setNegativeButton("Renunță", null).show()
            }, 6))
            else -> {}
        }
        if (stare != ModelLocal.Stare.SE_DESCARCA && stare != ModelLocal.Stare.SE_VERIFICA) {
            val altul = AlegereModel.toate.first { it.id != m.id }
            c.addView(Ui.cuSpatiu(Ui.buton(this, "Folosește ${altul.nume} (${altul.marimeText})") { ModelLocal.anuleaza(this); ModelLocal.alege(this, altul); arata() }, 6))
        }
        col.addView(c)

        /* ---------- Restul ---------- */
        col.addView(Ui.titlu(this, "Widgetul de pe ecranul principal"))
        col.addView(Ui.text(this, "Butonul „Vorbește”, ultimul răspuns, lucrările în curs și cererile de acord, cu Da și Nu, fără să deschizi aplicația.", true))
        col.addView(Ui.cuSpatiu(Ui.buton(this, if (app.jarvis.android.control.WidgetJarvis.ePus(this)) "Mai pune un widget" else "Pune widgetul pe ecranul principal") {
            if (!app.jarvis.android.control.WidgetJarvis.cerePunerea(this)) android.widget.Toast.makeText(this, "Ține apăsat pe ecranul principal, alege Widgeturi, apoi Jarvis.", android.widget.Toast.LENGTH_LONG).show()
        }, 6))

        col.addView(Ui.titlu(this, "Modul cască"))
        col.addView(Ui.text(this, "Când conectezi căștile sau mașina prin Bluetooth, Jarvis trece singur pe răspunsuri scurte, citește anunțurile importante și te întreabă cu voce. Când le deconectezi, revine la normal. Trimiterile, ștergerile, plățile și comenzile rămân de apăsat pe ecran. Modul se poate porni și de mână, din Teren › Cască.", true))
        val automat = Casca.automat(this)
        col.addView(Ui.cuSpatiu(Ui.buton(this, if (automat) "Modul cască automat e pornit: oprește-l" else "Pornește modul cască automat", !automat) { Casca.puneAutomat(this, !automat); arata() }, 6))

        col.addView(Ui.titlu(this, "Verificarea telefonului"))
        col.addView(Ui.buton(this, "Deschide verificarea") { startActivity(Intent(this, EcranVerificare::class.java)) })

        col.addView(Ui.titlu(this, "Legătura cu calculatorul"))
        col.addView(Ui.text(this, Aplicatie.setari(this).getString(MainActivity.K_ADRESA, null) ?: "Neconectat.", true))
        col.addView(Ui.cuSpatiu(Ui.buton(this, "Conectează cu alt link") {
            AlertDialog.Builder(this).setMessage("Aplicația va cere din nou linkul de pe calculator.")
                .setPositiveButton("Continuă") { _, _ -> Aplicatie.setari(this).edit().remove(MainActivity.K_ADRESA).apply(); startActivity(Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP).putExtra("reporneste", true).putExtra("semn", Aplicatie.semn(this))); finish() }
                .setNegativeButton("Renunță", null).show()
        }))

        col.addView(Ui.titlu(this, "Ce a făcut Jarvis pe telefon"))
        val j = Jurnal.citeste(this).take(40)
        if (j.isEmpty()) col.addView(Ui.text(this, "Încă nimic.", true)) else { val cj = Ui.cutie(this); for (l in j) cj.addView(Ui.text(this, l, true)); col.addView(cj) }

        col.addView(Ui.titlu(this, "Datele de pe telefon"))
        col.addView(Ui.text(this, "Răspunsurile lui Jarvis sunt scrise de un asistent AI și pot greși. Ce date pleacă și unde: în aplicație, Meniu › Setări › Confidențialitate.", true))
        col.addView(Ui.cuSpatiu(Ui.buton(this, "Șterge datele de pe telefon") { stergeTot() }, 6))
    }

    private fun descarca() {
        val m = ModelLocal.ales(this)
        AlertDialog.Builder(this).setTitle("Descarci modelul?")
            .setMessage("${m.nume} are ${m.marimeText}. Se descarcă o singură dată, doar pe Wi-Fi, și rămâne pe telefon.")
            .setPositiveButton("Descarcă") { _, _ -> ModelLocal.descarca(this)?.let { AlertDialog.Builder(this).setMessage(it).setPositiveButton("Bine", null).show() }; arata() }
            .setNegativeButton("Nu acum", null).show()
    }
}
