package app.jarvis.android.nucleu

import org.json.JSONObject

/** Spune pe românește, scurt, ce s-a întâmplat după o acțiune pe telefon. Folosit în modul offline. */
object Formulare {
    private fun gb(octeti: Long) = String.format(java.util.Locale.ROOT, "%.1f GB", octeti / 1e9)

    fun text(cerere: JSONObject, r: JSONObject): String {
        if (!r.optBoolean("ok")) return r.optString("mesaj").ifEmpty { "Nu am reușit." }
        return when (cerere.optString("actiune")) {
            "aplicatie.deschide" -> "Am deschis ${r.optString("aplicatie")}."
            "aplicatie.inchide", "ecran.acasa" -> "Am ieșit la ecranul principal."
            "alarma.pune" -> "Am pus alarma la ${r.optString("ora")}."
            "cronometru.pune" -> {
                val s = r.optInt("secunde"); val m = s / 60; val rest = s % 60
                "Am pornit cronometrul: " + listOfNotNull(if (m > 0) "$m min" else null, if (rest > 0) "$rest s" else null).joinToString(" ") + "."
            }
            "lanterna" -> if (r.optBoolean("pornit")) "Am aprins lanterna." else "Am stins lanterna."
            "volum" -> "Volumul e la ${r.optInt("nivel")}%."
            "nu-deranja" -> if (r.optBoolean("pornit")) "Am pornit Nu deranja." else "Am oprit Nu deranja."
            "setare.deschide" -> "Am deschis setările."
            "apel" -> r.optString("nota").ifEmpty { "Sun acum." }
            "sms" -> r.optString("nota").ifEmpty { "Am trimis mesajul." }
            "notificari.citeste" -> {
                val a = r.optJSONArray("notificari")
                if (a == null || a.length() == 0) "Nu ai notificări." else buildString {
                    append("Ai ${a.length()} ${if (a.length() == 1) "notificare" else "notificări"}:\n")
                    for (i in 0 until minOf(a.length(), 12)) a.getJSONObject(i).let { n ->
                        append("• ${n.optString("aplicatie")}: ${listOf(n.optString("titlu"), n.optString("text")).filter { it.isNotEmpty() }.joinToString(" – ").take(160)}\n")
                    }
                }.trim()
            }
            "ecran.citeste" -> {
                val e = r.optJSONObject("ecran"); val a = e?.optJSONArray("elemente")
                if (a == null || a.length() == 0) "Nu văd nimic de citit pe ecran." else buildString {
                    append("Pe ecran, în ${e.optString("aplicatie").ifEmpty { "aplicația din față" }}:\n")
                    var n = 0
                    for (i in 0 until a.length()) {
                        val t = a.getJSONObject(i).let { it.optString("t").ifEmpty { it.optString("d") } }
                        if (t.isNotEmpty() && t != "[ascuns]") { append("• ${t.take(120)}\n"); if (++n >= 25) break }
                    }
                }.trim()
            }
            "telefon.info" -> r.optJSONObject("telefon")?.let { t ->
                "${t.optString("model")}, Android ${t.optString("android")}. Baterie ${t.optInt("baterie")}%. " +
                    "Loc liber ${gb(t.optLong("spatiuLiber"))} din ${gb(t.optLong("spatiuTotal"))}. Memorie ${gb(t.optLong("ramTotal"))}."
            } ?: "Gata."
            "verificare.deschide" -> "Am deschis verificarea telefonului."
            else -> "Gata."
        }
    }
}
