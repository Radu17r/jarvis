package app.jarvis.android.nucleu

import org.json.JSONObject

/**
 * Acordurile de pe telefon: înainte de Accesibilitate, de accesul la notificări, de statisticile de utilizare și de
 * permisiunile obișnuite, omul vede un ecran care spune ce face Jarvis cu ele (cerința Google pentru „prominent disclosure”)
 * și alege „Sunt de acord” sau „Nu acum”. Acordul se ține cu data și cu versiunea textului; se retrage din Setări telefon.
 * Doar logică: fără nimic din Android, ca să poată fi verificată pe calculator. Informare, nu consultanță juridică.
 */
class AcorduriTelefon(private val acum: () -> Long = System::currentTimeMillis) {
    data class Dezvaluire(val titlu: String, val text: String)
    data class Acord(val la: Long, val versiune: Int) { val valabil get() = versiune == VERSIUNE }

    private val date = LinkedHashMap<String, Acord>()

    fun are(fel: String): Boolean = date[fel]?.valabil == true
    fun acord(fel: String): Acord? = date[fel]
    fun da(fel: String) { require(fel in FELURI) { "acord necunoscut: $fel" }; date[fel] = Acord(acum(), VERSIUNE) }
    fun retrage(fel: String) { date.remove(fel) }
    fun toate(): Map<String, Acord> = LinkedHashMap(date)

    /** Ce se salvează în SharedPreferences: {fel: {la, versiune}}. */
    fun json(): String = JSONObject().apply { for ((k, a) in date) put(k, JSONObject().put("la", a.la).put("versiune", a.versiune)) }.toString()

    companion object {
        /** Crește când se schimbă textele de mai jos: acordurile vechi trebuie cerute din nou. */
        const val VERSIUNE = 1
        const val ECRAN = "ecran"; const val NOTIFICARI_CITITE = "notificari-citite"; const val UTILIZARE = "utilizare"
        const val NOTIFICARI = "notificari"; const val MICROFON = "microfon"; const val APELURI = "apeluri"; const val SMS = "sms"; const val MEDIA = "media"; const val LOCATIE = "locatie"
        val FELURI = listOf(ECRAN, NOTIFICARI_CITITE, UTILIZARE, NOTIFICARI, MICROFON, APELURI, SMS, MEDIA, LOCATIE)

        /** Din ce s-a salvat; ce e stricat sau necunoscut se ignoră (se cere din nou). */
        fun din(json: String?, acum: () -> Long = System::currentTimeMillis): AcorduriTelefon {
            val a = AcorduriTelefon(acum)
            try {
                val o = JSONObject(json ?: "{}")
                for (k in o.keys()) {
                    if (k !in FELURI) continue
                    val x = o.optJSONObject(k) ?: continue
                    val la = x.optLong("la", 0); if (la <= 0) continue
                    a.date[k] = Acord(la, x.optInt("versiune", 0))
                }
            } catch (_: Exception) {}
            return a
        }

        private const val FARA = "Jarvis nu vinde aceste date, nu le folosește pentru reclame și nu le trimite altcuiva decât calculatorului tău, criptat, și modelului AI care îți răspunde."

        /** Textul arătat înainte de fiecare acces. Spune ce date, de ce, unde ajung și cum se retrage. */
        val DEZVALUIRI: Map<String, Dezvaluire> = mapOf(
            ECRAN to Dezvaluire("Jarvis folosește serviciul de Accesibilitate",
                "Jarvis folosește API-ul AccessibilityService ca să vadă ce e pe ecran (textul și butoanele ferestrei deschise) și să apese, să scrie și să deruleze pentru tine, doar când îi ceri un pas pe telefon. " +
                "Ce e pe ecran ajunge criptat la calculatorul tău și la modelul AI care decide pasul următor. Nu citește aplicațiile de bancă, plăți, crypto și parole, iar trimiterea, ștergerea, apelurile și plățile cer acordul tău de fiecare dată. " +
                "$FARA Poți opri accesul oricând din Setări › Accesibilitate › Jarvis."),
            NOTIFICARI_CITITE to Dezvaluire("Jarvis citește notificările",
                "Cu accesul la notificări, Jarvis citește notificările primite (aplicația, titlul și textul) ca să ți le spună când îl întrebi și să răspundă la un mesaj, doar cu acordul tău. " +
                "Textul notificărilor ajunge criptat la calculatorul tău și la modelul AI doar când îl ceri. $FARA Accesul se oprește din Setări › Notificări › Acces la notificări."),
            UTILIZARE to Dezvaluire("Jarvis vede statisticile de utilizare",
                "Pentru verificarea săptămânală, Jarvis citește cât timp ai folosit fiecare aplicație, datele mobile și spațiul ocupat. Raportul se face pe telefon și ajunge, criptat, doar la calculatorul tău. " +
                "$FARA Accesul se oprește din Setări › Acces la date de utilizare."),
            NOTIFICARI to Dezvaluire("Jarvis îți trimite notificări",
                "Notificările sunt pentru cererile de acord (cu Da și Nu, și cu ecranul blocat) și pentru verificarea săptămânală. Nu sunt reclame. Le oprești din Setări › Aplicații › Jarvis › Notificări."),
            MICROFON to Dezvaluire("Jarvis folosește microfonul",
                "Microfonul pornește doar cât vorbești cu Jarvis. Recunoașterea vorbirii o face serviciul de voce al telefonului (de obicei Google), apoi textul merge criptat la calculatorul tău și la modelul AI. Nu se înregistrează nimic pe telefon. Accesul se retrage din Setări › Aplicații › Jarvis › Permisiuni."),
            APELURI to Dezvaluire("Jarvis poate suna",
                "Jarvis sună doar după ce aprobi fiecare apel, pe numărul arătat în cererea de acord. Accesul se retrage din Setări › Aplicații › Jarvis › Permisiuni."),
            SMS to Dezvaluire("Jarvis poate trimite SMS",
                "Jarvis trimite un SMS doar după ce aprobi textul și destinatarul, de fiecare dată. Nu citește SMS-urile primite. Accesul se retrage din Setări › Aplicații › Jarvis › Permisiuni."),
            MEDIA to Dezvaluire("Jarvis vede mărimea pozelor și filmelor",
                "Pentru verificarea spațiului, Jarvis citește doar numele, data și mărimea pozelor și filmelor mari, nu conținutul lor. Lista rămâne pe telefon și în raportul trimis criptat calculatorului tău. Accesul se retrage din Setări › Aplicații › Jarvis › Permisiuni."),
            LOCATIE to Dezvaluire("Jarvis află orașul în care ești",
                "Când întrebi de vreme de pe telefon, Jarvis cere telefonului locația aproximativă (cam la nivel de oraș, nu adresa) și trimite calculatorului tău, criptat, doar numele orașului. " +
                "Nu urmărește unde mergi, nu cere locația în fundal și nu o păstrează: calculatorul o ține minte cel mult 30 de minute. $FARA Accesul se retrage din Setări › Aplicații › Jarvis › Permisiuni."),
        )
    }
}
