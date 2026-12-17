package app.jarvis.android

import android.Manifest
import android.app.Activity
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
import app.jarvis.android.control.ServiciuAccesibilitate
import app.jarvis.android.control.ServiciuNotificari
import app.jarvis.android.model.ModelLocal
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

    private fun rand(nume: String, lamurire: String, pornit: Boolean, buton: String, la: () -> Unit) {
        val c = Ui.cutie(this)
        c.addView(Ui.text(this, (if (pornit) "✓  " else "○  ") + nume))
        c.addView(Ui.text(this, lamurire, true))
        if (!pornit) c.addView(Ui.cuSpatiu(Ui.buton(this, buton, true) { la() }, 6))
        col.addView(Ui.cuSpatiu(c, 8))
    }

    private fun arata() {
        col.removeAllViews()
        col.addView(Ui.titlu(this, "Ce poate face Jarvis pe telefon"))
        col.addView(Ui.text(this, "Dai doar accesele pe care le vrei. Jarvis nu citește și nu atinge aplicațiile de bancă, plăți, crypto și parole, iar înainte să trimită, să șteargă, să sune sau să plătească îți cere acordul.", true))

        rand("Vede ecranul și apasă", "Deschide aplicații, citește ce e pe ecran, apasă, scrie, derulează. Setări, Accesibilitate, Aplicații instalate, Jarvis.", areEcran(), "Deschide Accesibilitate") { deschide(Settings.ACTION_ACCESSIBILITY_SETTINGS) }
        rand("Citește notificările", "Îți spune ce notificări ai și poate răspunde la un mesaj, cu acordul tău.", areNotificari(), "Dă accesul la notificări") { deschide(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS) }
        rand("Verifică telefonul săptămânal", "Timp de ecran, date și spațiu pe aplicații.", Colector.areAccesUtilizare(this), "Dă accesul la utilizare") { deschide(Settings.ACTION_USAGE_ACCESS_SETTINGS) }
        if (Build.VERSION.SDK_INT >= 33) rand("Îți trimite notificări", "Pentru cererile de acord și pentru verificarea săptămânală.", are(Manifest.permission.POST_NOTIFICATIONS), "Permite notificările") { requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1) }
        rand("Te aude", "Microfonul, pentru vorbit cu Jarvis.", are(Manifest.permission.RECORD_AUDIO), "Permite microfonul") { requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), 2) }
        rand("Sună", "Doar după ce aprobi fiecare apel. Fără acest acces, îți deschide tastatura cu numărul.", are(Manifest.permission.CALL_PHONE), "Permite apelurile") { requestPermissions(arrayOf(Manifest.permission.CALL_PHONE), 3) }
        rand("Trimite SMS", "Doar după ce aprobi fiecare mesaj. Fără acest acces, îți pregătește mesajul și îl trimiți tu.", are(Manifest.permission.SEND_SMS), "Permite SMS-urile") { requestPermissions(arrayOf(Manifest.permission.SEND_SMS), 4) }
        rand("Vede pozele și filmele mari", "Doar mărimea lor, pentru verificarea spațiului.", Colector.areAccesMedia(this), "Permite pozele și filmele") { requestPermissions(Colector.permisiuniMedia(), 5) }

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

        col.addView(Ui.titlu(this, "Verificarea telefonului"))
        col.addView(Ui.buton(this, "Deschide verificarea") { startActivity(Intent(this, EcranVerificare::class.java)) })

        col.addView(Ui.titlu(this, "Legătura cu calculatorul"))
        col.addView(Ui.text(this, Aplicatie.setari(this).getString(MainActivity.K_ADRESA, null) ?: "Neconectat.", true))
        col.addView(Ui.cuSpatiu(Ui.buton(this, "Conectează cu alt link") {
            AlertDialog.Builder(this).setMessage("Aplicația va cere din nou linkul de pe calculator.")
                .setPositiveButton("Continuă") { _, _ -> Aplicatie.setari(this).edit().remove(MainActivity.K_ADRESA).apply(); startActivity(Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP).putExtra("reporneste", true)); finish() }
                .setNegativeButton("Renunță", null).show()
        }))

        col.addView(Ui.titlu(this, "Ce a făcut Jarvis pe telefon"))
        val j = Jurnal.citeste(this).take(40)
        if (j.isEmpty()) col.addView(Ui.text(this, "Încă nimic.", true)) else { val cj = Ui.cutie(this); for (l in j) cj.addView(Ui.text(this, l, true)); col.addView(cj) }
    }

    private fun descarca() {
        val m = ModelLocal.ales(this)
        AlertDialog.Builder(this).setTitle("Descarci modelul?")
            .setMessage("${m.nume} are ${m.marimeText}. Se descarcă o singură dată, doar pe Wi-Fi, și rămâne pe telefon.")
            .setPositiveButton("Descarcă") { _, _ -> ModelLocal.descarca(this)?.let { AlertDialog.Builder(this).setMessage(it).setPositiveButton("Bine", null).show() }; arata() }
            .setNegativeButton("Nu acum", null).show()
    }
}
