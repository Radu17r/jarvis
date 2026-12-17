package app.jarvis.android.nucleu

import org.json.JSONObject

/**
 * Comenzile de telefon pe care aplicația le înțelege singură, fără model și fără calculator.
 * Întoarce cererea pentru Executor sau null dacă textul nu e o comandă cunoscută.
 */
object ComenziLocale {
    private fun c(actiune: String, vararg p: Pair<String, Any?>): JSONObject =
        JSONObject().put("actiune", actiune).also { o -> p.forEach { (k, v) -> if (v != null) o.put(k, v) } }

    private val ora = Regex("(?:la|pentru|pe)\\s+(?:ora\\s+)?(\\d{1,2})(?:\\s*[:. ]\\s*(\\d{2}))?(?:\\s+si\\s+(un sfert|jumatate))?")
    private val durata = Regex("(\\d+)\\s*(secunde?|sec|s|minute?|min|m|ore|ora|h)\\b")
    private val deschide = Regex("^(?:te rog )?(?:deschide|porneste|lanseaza|intra in|intra pe|du ma (?:in|la|pe))\\s+(?:aplicatia\\s+)?(.+)$")
    private val numar = Regex("\\+?[\\d ]{3,16}")

    private val setari = mapOf(
        "wifi" to "wifi", "wi fi" to "wifi", "internet" to "wifi", "bluetooth" to "bluetooth", "date mobile" to "date",
        "datele mobile" to "date", "mod avion" to "avion", "modul avion" to "avion", "locatie" to "locatie", "locatia" to "locatie", "gps" to "locatie",
        "nfc" to "nfc", "hotspot" to "hotspot", "luminozitate" to "ecran", "luminozitatea" to "ecran", "ecran" to "ecran",
        "sunet" to "sunet", "baterie" to "baterie", "bateria" to "baterie", "stocare" to "stocare", "aplicatii" to "aplicatii",
        "notificari" to "notificari-setari", "setari" to "setari", "setarile" to "setari",
    )

    fun citeste(text: String?): JSONObject? {
        val t = Text.curat(text)
        if (t.isEmpty()) return null

        // Lanternă
        if (t.contains("lantern")) {
            val stinge = Regex("\\b(stinge|opreste|inchide)\\b").containsMatchIn(t)
            return c("lanterna", "pornit" to !stinge)
        }
        // Alarmă
        if (Regex("\\b(alarm[a-z]*|trezeste ma|desteptator)\\b").containsMatchIn(t)) {
            if (Regex("\\b(arata|ce alarme|vezi)\\b").containsMatchIn(t)) return c("alarme.arata")
            val m = ora.find(t) ?: return null
            var h = m.groupValues[1].toInt()
            var min = m.groupValues[2].toIntOrNull() ?: 0
            when (m.groupValues[3]) { "un sfert" -> min = 15; "jumatate" -> min = 30 }
            if (Regex("\\b(seara|dupa amiaza|dupa masa|pm)\\b").containsMatchIn(t) && h in 1..11) h += 12
            if (h !in 0..23 || min !in 0..59) return null
            return c("alarma.pune", "ora" to h, "minut" to min)
        }
        // Cronometru
        if (Regex("\\b(cronometru|timer|temporizator|numaratoare)\\b").containsMatchIn(t) || Regex("^anunta ma (in|peste)\\b").containsMatchIn(t)) {
            var total = 0
            for (m in durata.findAll(t)) {
                val n = m.groupValues[1].toInt()
                total += when (m.groupValues[2][0]) { 's' -> n; 'm' -> n * 60; else -> n * 3600 }
            }
            if (total <= 0 || total > 86_400) return null
            return c("cronometru.pune", "secunde" to total)
        }
        // Volum
        if (Regex("\\b(volum|volumul|sonor|sonorul)\\b").containsMatchIn(t) || Regex("^(da|pune) (mai )?(tare|incet)").containsMatchIn(t)) {
            Regex("(\\d{1,3})\\s*%?").find(t)?.let { return c("volum", "nivel" to it.groupValues[1].toInt().coerceIn(0, 100)) }
            if (Regex("\\b(mut|fara sunet|zero)\\b").containsMatchIn(t)) return c("volum", "nivel" to 0)
            if (Regex("\\b(mai tare|creste|mareste|sus)\\b").containsMatchIn(t)) return c("volum", "pas" to 1)
            if (Regex("\\b(mai incet|scade|micsoreaza|jos)\\b").containsMatchIn(t)) return c("volum", "pas" to -1)
            return null
        }
        if (Regex("\\bnu deranja\\b").containsMatchIn(t)) return c("nu-deranja", "pornit" to !Regex("\\b(opreste|scoate|dezactiveaza|inchide)\\b").containsMatchIn(t))
        // Notificări și ecran
        if (Regex("\\b(ce|citeste|arata|am)\\b.*\\bnotificari(le)?\\b").containsMatchIn(t) && !t.contains("setari")) return c("notificari.citeste")
        if (Regex("\\b(ce e|ce este|ce scrie|citeste|ce vezi)\\b.*\\becran(ul)?\\b").containsMatchIn(t)) return c("ecran.citeste")
        if (t == "inapoi" || t == "mergi inapoi" || t == "da inapoi") return c("ecran.inapoi")
        if (t == "acasa" || t == "mergi acasa" || t == "ecranul principal") return c("ecran.acasa")
        if (Regex("^(deruleaza|da|mergi) (mai )?(in )?jos$").matches(t)) return c("ecran.deruleaza", "directie" to "jos")
        if (Regex("^(deruleaza|da|mergi) (mai )?(in )?sus$").matches(t)) return c("ecran.deruleaza", "directie" to "sus")
        // Verificarea telefonului
        if (Regex("\\b(verifica|verificare|verificarea)\\b.*\\btelefon(ul|ului)?\\b").containsMatchIn(t)) return c("verificare.deschide")
        if (Regex("\\b(cata baterie|cat spatiu|cata memorie|starea telefonului)\\b").containsMatchIn(t)) return c("telefon.info")
        // Apel și SMS: mereu cu acord
        Regex("^(?:suna|apeleaza)(?: pe| la)?\\s+(.+)$").find(t)?.let { m ->
            val n = numar.find(m.groupValues[1])?.value?.replace(" ", "") ?: return null
            if (n.filter { it.isDigit() }.length < 3) return null
            return c("apel", "numar" to n)
        }
        Regex("^(?:trimite|scrie)(?: un)? (?:sms|mesaj)(?: la| catre| pe)?\\s+(\\+?[\\d ]{3,16})\\s*[:.]?\\s*(.*)$").find(t)?.let { m ->
            // Textul mesajului se ia din ce a scris omul, nu din forma fără diacritice.
            val brut = (text ?: "").trim()
            val dupa = Regex("[\\d ]{3,16}\\s*[:.]?\\s*").find(brut)?.let { brut.substring(it.range.last + 1).trim() } ?: m.groupValues[2]
            if (dupa.isBlank()) return null
            return c("sms", "numar" to m.groupValues[1].replace(" ", ""), "text" to dupa)
        }
        // Setări
        Regex("^(?:deschide |arata |du ma la )?setari(?:le)?(?: de| pentru)?\\s*(.*)$").find(t)?.let { m ->
            val care = m.groupValues[1].trim()
            return c("setare.deschide", "care" to (setari[care] ?: if (care.isEmpty()) "setari" else care.replace(' ', '-')))
        }
        Regex("^(?:porneste|opreste|activeaza|dezactiveaza|inchide|deschide)\\s+(.+)$").find(t)?.let { m ->
            setari[m.groupValues[1].trim()]?.let { if (it != "setari" && it != "aplicatii") return c("setare.deschide", "care" to it) }
        }
        // Aplicații
        if (Regex("^(inchide|iesi din) aplicatia$").matches(t) || t == "inchide") return c("aplicatie.inchide")
        deschide.find(t)?.let { m ->
            val nume = m.groupValues[1].trim().trim('.', ':', ' ')
            if (nume.isNotEmpty() && nume.split(' ').size <= 4) return c("aplicatie.deschide", "nume" to nume)
        }
        return null
    }
}
