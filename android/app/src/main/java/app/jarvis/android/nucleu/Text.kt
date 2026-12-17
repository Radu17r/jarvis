package app.jarvis.android.nucleu

import java.text.Normalizer

object Text {
    private val semne = Regex("\\p{M}+")
    private val altele = Regex("[^a-z0-9%:.+ ]+")
    private val spatii = Regex("\\s+")

    /** Litere mici, fără diacritice, fără semne: „Șterge-l!" devine „sterge l". */
    fun curat(s: String?): String {
        if (s == null) return ""
        val fara = Normalizer.normalize(s.lowercase(), Normalizer.Form.NFD).replace(semne, "")
            .replace('ß', 's').replace('đ', 'd')
        return fara.replace(altele, " ").replace(spatii, " ").trim()
    }

    fun scurt(s: String?, max: Int): String {
        val t = s ?: ""
        return if (t.length <= max) t else t.take(max - 1) + "…"
    }
}
