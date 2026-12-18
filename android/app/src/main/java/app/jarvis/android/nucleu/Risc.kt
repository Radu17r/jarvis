package app.jarvis.android.nucleu

/**
 * Ce acțiuni au nevoie de acordul tău, dat pe telefon, înainte să fie făcute:
 * tot ce trimite, postează, șterge, plătește sau schimbă setări de securitate.
 */
object Risc {
    /** Acțiuni care cer acordul întotdeauna. */
    val mereu = setOf("apel", "sms", "notificare.raspunde")

    /** Acțiunile pe care le știe aplicația. Orice altceva e refuzat. */
    val cunoscute = setOf(
        "ecran.citeste", "ecran.apasa", "ecran.apasa-lung", "ecran.scrie", "ecran.tasta", "ecran.asteapta", "ecran.deruleaza", "ecran.inapoi", "ecran.acasa",
        "ecran.recente", "ecran.notificari", "ecran.setari-rapide",
        "aplicatie.deschide", "aplicatie.inchide", "aplicatii.lista",
        "notificari.citeste", "notificare.raspunde", "notificare.inchide",
        "alarma.pune", "cronometru.pune", "alarme.arata",
        "setare.deschide", "lanterna", "volum", "nu-deranja",
        "apel", "sms", "telefon.info", "verificare.deschide", "locatie.aproximativa",
    )

    /** Acțiuni care privesc ecranul altei aplicații: trec prin lista de blocaj. */
    val peEcran = setOf("ecran.citeste", "ecran.apasa", "ecran.apasa-lung", "ecran.scrie", "ecran.tasta", "ecran.asteapta", "ecran.deruleaza")

    /** Câmpuri în care Enter doar caută. În orice alt câmp, Enter poate trimite un mesaj. */
    private val campDeCautare = Regex("search|cauta|cautare|query|gaseste|find")
    /** Bara de adrese: o adresă scrisă acolo poate duce afară ce a citit Jarvis (R9). Scrisul și Enter în ea cer acord. */
    private val campAdresa = Regex("\\burl\\b|adresa web|address|omnibox|location bar|type url|introdu adresa|tasteaza adresa")
    fun eBaraDeAdrese(numeCamp: String?): Boolean = campAdresa.containsMatchIn(Text.curat(numeCamp).replace('_', ' '))

    private val riscante = Regex(
        "\\b(trimite|trimiteti|send|expediaza|posteaza|post|publica|publish|tweet|distribuie|share|raspunde|reply|" +
            "sterge|stergeti|delete|elimina|remove|goleste|clear all|dezinstaleaza|uninstall|formateaza|reseteaza|reset|erase|wipe|" +
            "plateste|platiti|plata|pay|cumpara|buy|comanda|order|purchase|achizitioneaza|checkout|subscribe|aboneaza|transfer|transfera|doneaza|donate|" +
            "confirma|confirm|accept|accepta|sunt de acord|agree|permite|allow|autorizeaza|authorize|grant|instaleaza|install|" +
            "deconecteaza|sign out|log out|logout|dezactiveaza|disable|blocheaza|block|raporteaza|report|" +
            "apeleaza|suna|call|rezerva|book|" +
            // R7: confirmările scurte și alte limbi
            "permiteti|acceptati|accepta|accepti|instalati|continua|continuati|continue|da|yes|ok|okay|aproba|aprobati|approve|done|inscrie|inscrie-te|sign up|register|inregistreaza|" +
            "senden|absenden|envoyer|enviar|inviare|invia|loschen|supprimer|eliminar|cancella|kaufen|acheter|comprar|zahlen|payer|pagar|bestatigen|confirmer|confirmar|conferma|" +
            "zulassen|autoriser|permitir|consenti|installieren|installer|instalar|akzeptieren|accepter|aceptar|accetta|weiter|abonnieren)\\b"
    )
    private val securitate = Regex(
        "parol|password|\\bpin\\b|model de deblocare|pattern|amprent|fingerprint|biometri|face unlock|recunoastere faciala|" +
            "blocare ecran|screen lock|lock screen|securitate|security|administrator|device admin|surse necunoscute|unknown (apps|sources)|" +
            "instalare aplicatii necunoscute|play protect|criptare|encrypt|\\bsim\\b|vpn|certificat|credential|cont google|google account|" +
            "samsung account|cont samsung|find my|gaseste dispozitivul|developer|dezvoltator|usb debugging|depanare usb|accesibilitate|accessibility|" +
            "acces la notificari|notification access|permisiuni|permissions|resetare|factory"
    )
    private val setariSecuritate = setOf(
        "securitate", "blocare", "biometrie", "conturi", "administrator", "aplicatii-necunoscute", "accesibilitate",
        "acces-notificari", "dezvoltator", "resetare", "permisiuni", "vpn",
    )

    /**
     * R7: pe un buton adevărat (Button, ImageButton, comutator) apăsarea trece fără acord doar dacă eticheta e pe lista celor sigure:
     * navigare, închidere, căutare. Orice alt buton poate fi „Trimite” în altă limbă sau doar cu simbol.
     */
    private val sigure = setOf(
        "inapoi", "back", "navigate up", "navigheaza in sus", "inchide", "close", "anuleaza", "cancel", "renunta", "nu acum", "not now", "mai tarziu", "later",
        "cauta", "cautare", "search", "meniu", "menu", "more options", "mai multe optiuni", "optiuni", "options", "setari", "settings", "redare", "play", "pauza", "pause",
        "vezi mai mult", "see more", "show more", "mai mult", "more", "extinde", "expand", "restrange", "collapse", "ascunde", "hide", "filtre", "filter", "sorteaza", "sort",
        "acasa", "home", "reincarca", "refresh", "ajutor", "help", "info", "detalii", "details", "micsoreaza", "mareste", "zoom in", "zoom out", "sterge textul", "clear text",
    )
    fun eSigur(eticheta: String?): Boolean = Text.curat(eticheta) in sigure
    private val clasaButon = Regex("button|switch|checkbox|toggle|chip|fab", RegexOption.IGNORE_CASE)
    fun eButon(clasa: String?): Boolean = clasa != null && clasaButon.containsMatchIn(clasa)

    /** Eticheta unui buton spune că apăsarea trimite, șterge, plătește sau schimbă securitatea. */
    fun etichetaRiscanta(eticheta: String?): Boolean {
        val t = Text.curat(eticheta)
        if (t.isEmpty()) return false
        return riscante.containsMatchIn(t) || securitate.containsMatchIn(t)
    }

    /**
     * @param eticheta textul sau descrierea elementului pe care s-ar apăsa (null dacă nu are)
     * @param prinCoordonate apăsare oarbă, pe coordonate
     * @param pachet aplicația din față
     */
    fun cereAcord(actiune: String, eticheta: String? = null, prinCoordonate: Boolean = false, pachet: String? = null, setare: String? = null, clasa: String? = null): Boolean {
        if (actiune in mereu) return true
        if (actiune == "ecran.tasta") return eBaraDeAdrese(eticheta) || !campDeCautare.containsMatchIn(Text.curat(eticheta).replace('_', ' '))
        if (actiune == "ecran.scrie") return eBaraDeAdrese(eticheta)
        if (actiune == "ecran.apasa" || actiune == "ecran.apasa-lung") {
            // Un buton fără nume poate fi „Trimite": fără etichetă nu apăsăm pe încredere.
            if (prinCoordonate || eticheta.isNullOrBlank()) return true
            if (etichetaRiscanta(eticheta)) return true
            if (eButon(clasa) && !eSigur(eticheta)) return true
        }
        if (actiune == "setare.deschide" && setare != null && Text.curat(setare).replace(' ', '-') in setariSecuritate) return true
        if (actiune == "nu-deranja") return false
        return false
    }

    /** Titlul cardului de acord, pe scurt. */
    fun titlu(actiune: String): String = when (actiune) {
        "apel" -> "Jarvis vrea să sune"
        "sms" -> "Jarvis vrea să trimită un SMS"
        "notificare.raspunde" -> "Jarvis vrea să răspundă la un mesaj"
        "ecran.apasa", "ecran.apasa-lung" -> "Jarvis vrea să apese"
        "ecran.tasta" -> "Jarvis vrea să apese Enter"
        "ecran.scrie" -> "Jarvis vrea să scrie o adresă web"
        "aplicatie.lucreaza" -> "Jarvis vrea să lucreze într-o aplicație"
        "notificari.citeste" -> "Jarvis vrea să citească notificările"
        "notificare.inchide" -> "Jarvis vrea să închidă o notificare"
        "setare.deschide" -> "Jarvis vrea să deschidă o setare de securitate"
        else -> "Jarvis cere acordul"
    }
}
