package app.jarvis.android.nucleu

import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/** Cererile făcute fără legătură, păstrate pe disc până revine calculatorul. */
class CoadaOffline(private val fisier: File, private val acum: () -> Long = System::currentTimeMillis) {
    data class Cerere(val id: String, val text: String, val la: Long)

    companion object { const val MAX = 50; const val TEXT_MAX = 8000 }

    private val lista = ArrayList<Cerere>()

    init {
        try {
            val a = JSONArray(fisier.readText())
            for (i in 0 until a.length()) a.getJSONObject(i).let { lista.add(Cerere(it.getString("id"), it.getString("text"), it.getLong("la"))) }
        } catch (_: Exception) { /* fișier lipsă sau stricat: coadă goală */ }
    }

    @Synchronized fun toate(): List<Cerere> = lista.toList()
    @Synchronized fun marime(): Int = lista.size

    /** Pune o cerere. Aceeași cerere pusă de două ori rămâne o singură dată. Întoarce false dacă e goală sau coada e plină. */
    @Synchronized fun pune(text: String): Boolean {
        val t = text.trim().take(TEXT_MAX)
        if (t.isEmpty()) return false
        if (lista.any { it.text == t }) return true
        if (lista.size >= MAX) return false
        lista.add(Cerere(java.util.UUID.randomUUID().toString(), t, acum()))
        scrie(); return true
    }

    /** Scoate cererea abia după ce a plecat spre calculator. */
    @Synchronized fun scoate(id: String): Boolean {
        val scos = lista.removeAll { it.id == id }
        if (scos) scrie()
        return scos
    }

    @Synchronized fun goleste() { lista.clear(); scrie() }

    private fun scrie() {
        val a = JSONArray()
        for (c in lista) a.put(JSONObject().put("id", c.id).put("text", c.text).put("la", c.la))
        fisier.parentFile?.mkdirs()
        val tmp = File(fisier.path + ".tmp")
        tmp.writeText(a.toString())
        if (!tmp.renameTo(fisier)) { fisier.writeText(a.toString()); tmp.delete() }
    }
}
