package app.jarvis.android.nucleu

import org.json.JSONArray
import org.json.JSONObject

/**
 * Ce arată widgetul de pe ecranul principal: starea lui Jarvis, ultimul răspuns, lucrările în curs și cererile de acord.
 * Pagina trimite starea gata scrisă (în limba ei); aici se curăță, se ține minte și se hotărăște ce mai e de arătat după un timp.
 * Doar logică: fără nimic din Android, ca să poată fi verificată pe calculator.
 */
data class AcordWidget(val id: String, val titlu: String)

data class StareWidget(
    val stare: String = "",
    val raspuns: String = "",
    val lucrari: List<String> = emptyList(),
    val acorduri: List<AcordWidget> = emptyList(),
    val la: Long = 0,
    val nota: String = "",
) {
    /** Ce se desenează acum. */
    data class Vedere(val stare: String, val raspuns: String, val lucrari: String, val acord: AcordWidget?, val alteAcorduri: Int, val nota: String, val gol: Boolean)

    fun salveaza(): String = JSONObject()
        .put("stare", stare).put("raspuns", raspuns).put("lucrari", JSONArray(lucrari))
        .put("acorduri", JSONArray(acorduri.map { JSONObject().put("id", it.id).put("titlu", it.titlu) }))
        .put("la", la).put("nota", nota).toString()

    /**
     * @param acorduriVii cererile de acord care încă își așteaptă răspunsul (registrul [AcorduriPc]); una expirată sau rezolvată în altă parte nu mai apare
     * @param ora scrie o oră pe înțelesul omului, pentru „actualizat la …”
     */
    fun vedere(acum: Long, acorduriVii: Set<String>, ora: (Long) -> String): Vedere {
        if (la <= 0) return Vedere("", "", "", null, 0, "", true)
        val vechi = acum - la >= VECHI || la > acum + 60_000
        val vii = acorduri.filter { it.id in acorduriVii }
        val randuri = if (vechi) emptyList() else lucrari
        val lucrariText = (randuri.take(RANDURI) + (if (randuri.size > RANDURI) listOf("+ ${randuri.size - RANDURI}") else emptyList())).joinToString("\n")
        // O stare veche nu mai spune „lucrează”: spune de când e.
        return Vedere(if (vechi) "actualizat la ${ora(la)}" else stare, raspuns, lucrariText, vii.firstOrNull(), maxOf(0, vii.size - 1), nota, false)
    }

    /** După apăsarea pe Da sau Nu: cererea dispare din widget și rămâne un rând care spune ce s-a întâmplat cu răspunsul. */
    fun dupaRaspuns(id: String, da: Boolean, livrat: Boolean): StareWidget = copy(
        acorduri = acorduri.filter { it.id != id },
        nota = (if (da) "Ai răspuns Da." else "Ai răspuns Nu.") + (if (livrat) "" else " Pleacă la calculator când deschizi Jarvis."),
    )

    companion object {
        /** După atâta timp fără veste de la pagină, lucrările nu mai sunt de crezut. */
        const val VECHI = 15 * 60_000L
        const val RANDURI = 3
        private const val MAX_LUCRARI = 6
        private const val MAX_ACORDURI = 5

        private fun rand(t: String?, n: Int): String = Text.scurt((t ?: "").replace(Regex("\\s+"), " ").trim(), n)

        /** Starea trimisă de pagină (tipul „widget” al punții). Ce nu e text scurt și curat nu trece. */
        fun primeste(d: JSONObject, acum: Long): StareWidget {
            val l = d.optJSONArray("lucrari"); val a = d.optJSONArray("acorduri")
            val lucrari = (0 until minOf(l?.length() ?: 0, MAX_LUCRARI)).map { rand(l!!.optString(it), 80) }.filter { it.isNotEmpty() }
            val acorduri = (0 until (a?.length() ?: 0)).mapNotNull { a!!.optJSONObject(it) }
                .filter { AcorduriPc.idBun(it.optString("id")) }.map { AcordWidget(it.optString("id"), rand(it.optString("titlu"), 120)) }
                .distinctBy { it.id }.take(MAX_ACORDURI)
            return StareWidget(rand(d.optString("stare"), 40), rand(d.optString("raspuns"), 400), lucrari, acorduri, acum, "")
        }

        fun incarca(text: String?): StareWidget = try {
            val d = JSONObject(text ?: "{}")
            primeste(d, 0).copy(la = d.optLong("la", 0), nota = rand(d.optString("nota"), 120))
        } catch (_: Exception) { StareWidget() }
    }
}
