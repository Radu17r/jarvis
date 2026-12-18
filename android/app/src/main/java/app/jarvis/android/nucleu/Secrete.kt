package app.jarvis.android.nucleu

/** Jarvis nu scrie niciodată parole, PIN-uri, numere de card sau coduri primite prin SMS. */
object Secrete {
    private val campSensibil = Regex("parol|passw|passcode|\\bpin\\b|cvv|cvc|\\bcvn\\b|card|\\botp\\b|cod de|cod sms|cod unic|verification|verificare|security code|one.?time|2fa|token|iban|cnp|seria")
    private val doarCifre = Regex("^\\d{4,8}$")
    private val pareCard = Regex("^[\\d \\-]{13,23}$")

    /** Câmpul în care s-ar scrie e unul de parolă, cod sau card. */
    fun campSensibil(indiciu: String?, id: String?, descriere: String?, esteParola: Boolean): Boolean {
        if (esteParola) return true
        val t = Text.curat(listOfNotNull(indiciu, id?.substringAfterLast('/'), descriere).joinToString(" ").replace('_', ' '))
        return t.isNotEmpty() && campSensibil.containsMatchIn(t)
    }

    /** De ce nu poate fi scris textul, sau null dacă e în regulă. */
    fun motiv(text: String?): String? {
        val t = (text ?: "").trim()
        if (t.isEmpty()) return null
        if (doarCifre.matches(t.replace(" ", "")) && t.replace(" ", "").length in 4..8) return "Pare un cod sau un PIN. Scrie-l tu."
        if (pareCard.matches(t)) {
            val cifre = t.filter { it.isDigit() }
            if (cifre.length in 13..19 && luhn(cifre)) return "Pare un număr de card. Scrie-l tu."
        }
        // Un număr de card ascuns într-un text mai lung.
        Regex("(?:\\d[ \\-]?){13,19}").findAll(t).forEach { m ->
            val cifre = m.value.filter { it.isDigit() }
            if (cifre.length in 13..19 && luhn(cifre)) return "Textul conține un număr de card. Scrie-l tu."
        }
        return null
    }

    fun luhn(cifre: String): Boolean {
        if (cifre.isEmpty() || cifre.any { !it.isDigit() }) return false
        var suma = 0
        var dublu = false
        for (i in cifre.length - 1 downTo 0) {
            var c = cifre[i] - '0'
            if (dublu) { c *= 2; if (c > 9) c -= 9 }
            suma += c
            dublu = !dublu
        }
        return suma % 10 == 0
    }
}

/** Ascunde codurile și numerele de card din textele citite de pe ecran sau din notificări, înainte să plece mai departe. */
object Mascare {
    private val cuvantCod = Regex("\\b(cod|codul|code|otp|pin|parola|password|passcode|verificare|verification|autentificare|authentication|token|cvv|cvc|3d ?secure|tranzactie|confirmare|" +
        // M21: mai multe limbi și formulări
        "kod|codigo|codice|bestatigungscode|sicherheitscode|einmalcode|einmal|login|sign in|signin|log in|unic|activare|one time|2fa|mfa|verify|securitate|security|access|acces)\\b")
    private val cifre = Regex("(?<![\\d.,])\\d{4,8}(?![\\d])")
    /** Coduri despărțite sau cu litere: „123 456”, „123-456”, „G-482913”, „AB12CD”. */
    private val codDespartit = Regex("(?<![\\w.,])(?:[A-Z]{1,3}-)?\\d{3}[ -]\\d{3}(?![\\w])|(?<![\\w])[A-Z]{1,3}-\\d{4,8}(?![\\w])|(?<![\\w])(?=[A-Z0-9]{6,8}(?![\\w]))(?=[A-Z0-9]*\\d)(?=[A-Z0-9]*[A-Z])[A-Z0-9]{6,8}")
    private val card = Regex("(?:\\d[ \\-]?){13,19}")

    fun text(s: String?): String {
        var t = s ?: return ""
        t = card.replace(t) { m -> val c = m.value.filter { it.isDigit() }; if (c.length in 13..19 && Secrete.luhn(c)) "••••" else m.value }
        if (cuvantCod.containsMatchIn(Text.curat(t))) t = cifre.replace(codDespartit.replace(t, "••••"), "••••")
        return t
    }
}
