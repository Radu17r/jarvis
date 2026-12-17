package app.jarvis.android.control

import android.content.Context
import android.content.Intent
import app.jarvis.android.Jurnal
import app.jarvis.android.nucleu.Blocaj
import app.jarvis.android.nucleu.PazaAcord
import app.jarvis.android.nucleu.Risc
import app.jarvis.android.nucleu.Secrete
import app.jarvis.android.nucleu.Text
import app.jarvis.android.verificare.EcranVerificare
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.json.JSONObject

/**
 * Singura ușă prin care se fac acțiuni pe telefon, fie că le cere Jarvis de pe calculator, fie modul offline.
 * O singură acțiune o dată. Ordinea e mereu: acțiune cunoscută → lista de blocaj → secrete → acord → execuție → jurnal.
 */
object Executor {
    private lateinit var ctx: Context
    private val rand = Mutex()

    fun porneste(c: Context) { ctx = c.applicationContext }

    private class Stop(val cod: String, mesaj: String) : Exception(mesaj)

    private fun bun(vararg p: Pair<String, Any?>) = JSONObject().put("ok", true).also { o -> p.forEach { (k, v) -> o.put(k, v) } }
    private fun rau(cod: String, mesaj: String) = JSONObject().put("ok", false).put("cod", cod).put("mesaj", mesaj)

    private fun acc(): ServiciuAccesibilitate = ServiciuAccesibilitate.instanta
        ?: throw Stop("fara-accesibilitate", "Jarvis nu are acces la ecran. Pornește-l din Setări, Accesibilitate, Aplicații instalate, Jarvis.")
    private fun notif(): ServiciuNotificari = ServiciuNotificari.instanta
        ?: throw Stop("fara-notificari", "Jarvis nu are acces la notificări. Pornește-l din meniul Telefonul.")

    private suspend fun acord(actiune: String, detalii: String) {
        if (!Acord.cere(ctx, Risc.titlu(actiune), detalii)) throw Stop("refuzat", "Nu ai aprobat, deci nu am făcut nimic.")
        // Cât ai citit cardul, a putut apărea o cerere de acord de pe calculator.
        pazaAcord(actiune)
    }

    /** Cât o cerere de acord de pe calculator își așteaptă răspunsul, nimic nu atinge ecranul: Jarvis nu își poate apăsa singur „Da”. */
    private fun pazaAcord(actiune: String) {
        PazaAcord.motiv(actiune, AcordNotificare.inAsteptare())?.let { throw Stop(PazaAcord.COD, it) }
    }

    suspend fun executa(cerere: JSONObject, sursa: String): JSONObject = rand.withLock {
        val actiune = cerere.optString("actiune")
        val r = try {
            withContext(Dispatchers.Default) { fa(actiune, cerere) }
        } catch (e: Stop) { rau(e.cod, e.message ?: "")
        } catch (e: ServiciuAccesibilitate.Refuz) { rau(e.cod, e.message ?: "")
        } catch (e: Exception) { rau("eroare", "Nu am reușit: " + Text.scurt(e.message ?: e.javaClass.simpleName, 160)) }
        Jurnal.scrie(ctx, "[$sursa] $actiune ${descriere(cerere)} → ${if (r.optBoolean("ok")) "făcut" else r.optString("cod")}")
        r
    }

    /** Pe scurt, pentru jurnal. Textele scrise nu se păstrează întregi. */
    private fun descriere(q: JSONObject): String = listOf("nume", "text", "care", "numar", "directie").mapNotNull { k ->
        if (q.has(k)) k + "=" + Text.scurt(q.optString(k), 40) else null
    }.joinToString(" ")

    /** Acțiuni după care ecranul arată altfel: rezultatul lor aduce și ecranul nou, ca pasul să poată fi verificat pe loc. */
    private val schimbaEcranul = setOf("ecran.apasa", "ecran.apasa-lung", "ecran.scrie", "ecran.tasta", "ecran.deruleaza", "ecran.inapoi", "ecran.acasa",
        "ecran.recente", "ecran.notificari", "ecran.setari-rapide", "ecran.asteapta", "aplicatie.deschide", "aplicatie.inchide", "setare.deschide", "alarme.arata")

    private suspend fun fa(actiune: String, q: JSONObject): JSONObject {
        if (actiune !in Risc.cunoscute) throw Stop("necunoscut", "Nu știu acțiunea „$actiune”.")
        pazaAcord(actiune)
        val r = faPas(actiune, q)
        if (r.optBoolean("ok") && actiune in schimbaEcranul && !q.optBoolean("faraEcran") && ServiciuAccesibilitate.instanta != null) {
            when (val e = ecranDupa()) { is JSONObject -> r.put("ecran", e); is String -> r.put("ecranNecitit", e) }
        }
        return r
    }

    /** Așteaptă să se așeze ecranul (două citiri la fel) și îl întoarce. Dacă a ajuns în față o aplicație blocată, întoarce doar motivul. */
    private suspend fun ecranDupa(): Any {
        delay(350)
        var ultim: String? = null
        var e = JSONObject()
        for (k in 0 until 6) {
            e = try { acc().citeste() } catch (x: ServiciuAccesibilitate.Refuz) { return x.message ?: "blocat" }
            val s = e.toString()
            if (s == ultim) return e
            ultim = s; delay(300)
        }
        return e
    }

    private suspend fun faPas(actiune: String, q: JSONObject): JSONObject {
        when (actiune) {
            "ecran.citeste" -> return bun("ecran" to acc().citeste())

            "ecran.apasa", "ecran.apasa-lung" -> {
                val lung = actiune == "ecran.apasa-lung"
                val a = acc(); a.verificaBlocajul()
                val aplicatie = a.pacheteVizibile().firstOrNull().orEmpty()
                if (q.has("x") && q.has("y")) {
                    val x = q.getDouble("x").toFloat(); val y = q.getDouble("y").toFloat()
                    acord(actiune, "Apasă pe ecran în punctul (${x.toInt()}, ${y.toInt()}), în $aplicatie. Nu știu ce e acolo.")
                    return if (a.apasaLa(x, y, lung)) bun() else rau("esuat", "Apăsarea nu a mers.")
                }
                val n = a.gaseste(if (q.has("i")) q.getInt("i") else null, q.optString("text").ifEmpty { null })
                    ?: throw Stop("lipsa", "Nu găsesc pe ecran ce trebuie apăsat.")
                val eticheta = a.etichetaNod(n)
                if (Risc.cereAcord(actiune, eticheta)) {
                    // Cardul arată și ce e scris acum în câmp: așa vezi exact ce pleacă.
                    val scris = a.textScris()?.let { "\nText scris: „$it”" } ?: ""
                    acord(actiune, (if (eticheta.isBlank()) "Apasă un buton fără nume, în $aplicatie." else "Apasă „${Text.scurt(eticheta, 80)}”, în $aplicatie.") + scris)
                    // Cât ai citit cardul, ecranul s-a putut schimba: elementul se caută din nou și trebuie să fie același.
                    a.verificaBlocajul()
                    if (!n.refresh() || a.etichetaNod(n) != eticheta) throw Stop("ecran-schimbat", "Ecranul s-a schimbat între timp. Nu am apăsat.")
                }
                return if (if (lung) a.apasaLungNod(n) else a.apasaNod(n)) bun("apasat" to Text.scurt(eticheta, 80)) else rau("esuat", "Apăsarea nu a mers.")
            }

            "ecran.scrie" -> {
                val text = q.optString("text")
                Secrete.motiv(text)?.let { throw Stop("secret", it) }
                val a = acc(); a.verificaBlocajul()
                val tinta = if (q.has("i") || q.optString("camp").isNotEmpty()) a.gaseste(if (q.has("i")) q.getInt("i") else null, q.optString("camp").ifEmpty { null }) else null
                return if (a.scrie(tinta, text)) bun() else rau("esuat", "Nu am putut scrie acolo.")
            }

            "ecran.tasta" -> {
                // „Enter” în câmpul în care e cursorul: caută, trece mai departe sau, în aplicațiile de mesaje, trimite.
                val a = acc(); a.verificaBlocajul()
                val camp = a.campInFocus() ?: throw Stop("lipsa", "Nu e niciun câmp de scris activ.")
                val aplicatie = a.pacheteVizibile().firstOrNull().orEmpty()
                val nume = a.numeCamp(camp)
                if (Risc.cereAcord(actiune, nume)) {
                    acord(actiune, "Apasă Enter în $aplicatie. Poate trimite ce e scris." + (a.textScris()?.let { "\nText scris: „$it”" } ?: ""))
                    a.verificaBlocajul()
                }
                return if (a.enter(camp)) bun() else rau("esuat", "Enter nu a mers aici. Apasă butonul de pe ecran.")
            }

            "ecran.asteapta" -> {
                val text = Text.curat(q.optString("text"))
                val secunde = q.optInt("secunde", if (text.isEmpty()) 2 else 8).coerceIn(1, 15)
                val a = acc()
                if (text.isEmpty()) { delay(secunde * 1000L); return bun() }
                val capat = System.currentTimeMillis() + secunde * 1000L
                while (System.currentTimeMillis() < capat) {
                    a.verificaBlocajul()
                    if (a.gaseste(null, text) != null) return bun("gasit" to true)
                    delay(400)
                }
                return bun("gasit" to false)
            }

            "ecran.deruleaza" -> {
                val d = q.optString("directie", "jos")
                if (d !in setOf("sus", "jos", "stanga", "dreapta")) throw Stop("gresit", "Direcția poate fi sus, jos, stanga sau dreapta.")
                return if (acc().deruleaza(d)) bun() else rau("esuat", "Nu am putut derula.")
            }

            // Cât e o aplicație de bani în față, singurul lucru permis e ieșirea la ecranul principal.
            "ecran.inapoi", "ecran.recente", "ecran.notificari", "ecran.setari-rapide" -> {
                val a = acc(); a.verificaBlocajul()
                return if (a.global(actiune.removePrefix("ecran."))) bun() else rau("esuat", "Nu a mers.")
            }
            "ecran.acasa", "aplicatie.inchide" -> return if (acc().global("acasa")) bun() else rau("esuat", "Nu a mers.")

            "aplicatii.lista" -> return bun("aplicatii" to Intentii.listaAplicatii(ctx))
            "aplicatie.deschide" -> {
                val a = Intentii.gasesteAplicatia(ctx, q.optString("nume").ifEmpty { null }, q.optString("pachet").ifEmpty { null })
                    ?: throw Stop("lipsa", "Nu găsesc aplicația „${q.optString("nume", q.optString("pachet"))}”.")
                Blocaj.motiv(a.pachet, a.nume)?.let { throw Stop("blocat", "Nu deschid ${a.nume}. " + Blocaj.mesaj(it)) }
                return if (Intentii.deschide(ctx, a)) { delay(600); bun("aplicatie" to a.nume, "pachet" to a.pachet) } else rau("esuat", "Nu am putut deschide ${a.nume}.")
            }

            "notificari.citeste" -> return bun("notificari" to notif().citeste())
            "notificare.raspunde" -> {
                val text = q.optString("text"); val cheie = q.optString("cheie")
                if (text.isBlank()) throw Stop("gresit", "Lipsește textul răspunsului.")
                Secrete.motiv(text)?.let { throw Stop("secret", it) }
                val (aplicatie, cui) = notif().descrie(cheie) ?: throw Stop("lipsa", "Notificarea nu mai există.")
                acord(actiune, "În $aplicatie, către $cui:\n$text")
                return if (notif().raspunde(cheie, text)) bun() else rau("esuat", "La notificarea asta nu se poate răspunde de aici.")
            }
            "notificare.inchide" -> return if (notif().inchide(q.optString("cheie"))) bun() else rau("esuat", "Notificarea nu poate fi închisă.")

            "alarma.pune" -> {
                val h = q.optInt("ora", -1); val m = q.optInt("minut", 0)
                if (h !in 0..23 || m !in 0..59) throw Stop("gresit", "Ora nu e bună.")
                return if (Intentii.alarma(ctx, h, m, q.optString("eticheta").ifEmpty { null })) bun("ora" to String.format(java.util.Locale.ROOT, "%02d:%02d", h, m)) else rau("esuat", "Nu am putut pune alarma.")
            }
            "cronometru.pune" -> {
                val s = q.optInt("secunde", 0)
                if (s !in 1..86_400) throw Stop("gresit", "Durata nu e bună.")
                return if (Intentii.cronometru(ctx, s, q.optString("eticheta").ifEmpty { null })) bun("secunde" to s) else rau("esuat", "Nu am putut porni cronometrul.")
            }
            "alarme.arata" -> return if (Intentii.arataAlarme(ctx)) bun() else rau("esuat", "Nu am putut deschide alarmele.")

            "setare.deschide" -> {
                val care = Text.curat(q.optString("care", "setari")).replace(' ', '-')
                if (!Intentii.setareCunoscuta(care)) throw Stop("lipsa", "Nu știu setarea „$care”.")
                if (Risc.cereAcord(actiune, setare = care)) acord(actiune, "Deschide setările: $care.")
                return if (Intentii.deschideSetare(ctx, care)) bun("deschis" to care) else rau("esuat", "Nu am putut deschide setarea.")
            }
            "lanterna" -> return if (Intentii.lanterna(ctx, q.optBoolean("pornit", true))) bun("pornit" to q.optBoolean("pornit", true)) else rau("esuat", "Telefonul nu are lanternă sau e folosită de cameră.")
            "volum" -> return bun("nivel" to Intentii.volum(ctx, if (q.has("nivel")) q.getInt("nivel") else null, if (q.has("pas")) q.getInt("pas") else null))
            "nu-deranja" -> return if (notif().nuDeranja(q.optBoolean("pornit", true))) bun("pornit" to q.optBoolean("pornit", true)) else rau("esuat", "Nu am putut schimba modul Nu deranja.")

            "apel" -> {
                val numar = q.optString("numar").replace(" ", "")
                if (!Regex("^\\+?\\d{3,15}$").matches(numar)) throw Stop("gresit", "Numărul nu e bun.")
                acord(actiune, "Sună la $numar.")
                return when (Intentii.apel(ctx, numar)) { "sunat" -> bun("stare" to "sunat"); "deschis" -> bun("stare" to "deschis", "nota" to "Am deschis tastatura cu numărul. Apasă tu pe apel."); else -> rau("esuat", "Nu am putut suna.") }
            }
            "sms" -> {
                val numar = q.optString("numar").replace(" ", ""); val text = q.optString("text")
                if (!Regex("^\\+?\\d{3,15}$").matches(numar) || text.isBlank()) throw Stop("gresit", "Lipsește numărul sau textul.")
                Secrete.motiv(text)?.let { throw Stop("secret", it) }
                acord(actiune, "SMS către $numar:\n$text")
                return when (Intentii.sms(ctx, numar, text)) { "trimis" -> bun("stare" to "trimis"); "deschis" -> bun("stare" to "deschis", "nota" to "Am pregătit mesajul. Apasă tu pe Trimite."); else -> rau("esuat", "Nu am putut trimite.") }
            }

            "telefon.info" -> return bun("telefon" to Intentii.info(ctx))
            "verificare.deschide" -> return if (Intentii.porneste(ctx, Intent(ctx, EcranVerificare::class.java))) bun() else rau("esuat", "Nu am putut deschide verificarea.")
        }
        throw Stop("necunoscut", "Nu știu acțiunea „$actiune”.")
    }
}
