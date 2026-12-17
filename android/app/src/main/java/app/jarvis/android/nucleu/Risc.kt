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
        "apel", "sms", "telefon.info", "verificare.deschide",
    )

    /** Acțiuni care privesc ecranul altei aplicații: trec prin lista de blocaj. */
    val peEcran = setOf("ecran.citeste", "ecran.apasa", "ecran.apasa-lung", "ecran.scrie", "ecran.tasta", "ecran.asteapta", "ecran.deruleaza")

    /** Câmpuri în care Enter doar caută sau deschide o adresă. În orice alt câmp, Enter poate trimite un mesaj. */
    private val campDeCautare = Regex("search|cauta|cautare|\\burl\\b|adresa web|query|gaseste|find")

    private val riscante = Regex(
        "\\b(trimite|trimiteti|send|expediaza|posteaza|post|publica|publish|tweet|distribuie|share|raspunde|reply|" +
            "sterge|stergeti|delete|elimina|remove|goleste|clear all|dezinstaleaza|uninstall|formateaza|reseteaza|reset|erase|wipe|" +
            "plateste|platiti|plata|pay|cumpara|buy|comanda|order|purchase|achizitioneaza|checkout|subscribe|aboneaza|transfer|transfera|doneaza|donate|" +
            "confirma|confirm|accept|accepta|sunt de acord|agree|permite|allow|autorizeaza|authorize|grant|instaleaza|install|" +
            "deconecteaza|sign out|log out|logout|dezactiveaza|disable|blocheaza|block|raporteaza|report|" +
            "apeleaza|suna|call|rezerva|book)\\b"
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
    fun cereAcord(actiune: String, eticheta: String? = null, prinCoordonate: Boolean = false, pachet: String? = null, setare: String? = null): Boolean {
        if (actiune in mereu) return true
        if (actiune == "ecran.tasta") return !campDeCautare.containsMatchIn(Text.curat(eticheta).replace('_', ' '))
        if (actiune == "ecran.apasa" || actiune == "ecran.apasa-lung") {
            // Un buton fără nume poate fi „Trimite": fără etichetă nu apăsăm pe încredere.
            if (prinCoordonate || eticheta.isNullOrBlank()) return true
            if (etichetaRiscanta(eticheta)) return true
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
        "setare.deschide" -> "Jarvis vrea să deschidă o setare de securitate"
        else -> "Jarvis cere acordul"
    }
}
