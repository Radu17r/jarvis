package app.jarvis.android.nucleu

import java.util.Base64

/**
 * R10: seiful pentru cheile legăturii cu calculatorul. Textul se criptează cu o cheie care stă în Android Keystore (nu iese din telefon)
 * și ajunge pe disc doar criptat. Aici e doar regula, fără Android: cifrul și locul de păstrare vin din afară, ca să poată fi probate pe calculator.
 */
class SeifChei(private val depozit: Depozit, private val cifru: Cifru) {
    /** Criptarea: AES-GCM cu cheia din Keystore în aplicație; în teste, o cheie de probă. */
    interface Cifru { fun cripteaza(date: ByteArray): ByteArray; fun decripteaza(date: ByteArray): ByteArray }
    /** Unde stau textele criptate (SharedPreferences în aplicație). */
    interface Depozit { fun citeste(k: String): String?; fun scrie(k: String, v: String); fun sterge(k: String) }

    /** Ce se citește înapoi: textul, sau motivul pentru care lipsește. */
    sealed class Citire { data class Gasit(val text: String) : Citire(); object Lipsa : Citire(); object Stricat : Citire() }

    fun scrie(nume: String, text: String) {
        verifica(nume)
        require(text.length <= MAX) { "Textul e prea lung pentru seif." }
        depozit.scrie(PREFIX_CHEIE + nume, VERSIUNE + Base64.getEncoder().encodeToString(cifru.cripteaza(text.toByteArray(Charsets.UTF_8))))
    }

    /** Un text stricat (cheia Keystore pierdută după o restaurare, fișier schimbat) nu se dă mai departe: se șterge, iar telefonul se leagă din nou. */
    fun citeste(nume: String): Citire {
        verifica(nume)
        val v = depozit.citeste(PREFIX_CHEIE + nume) ?: return Citire.Lipsa
        return try {
            require(v.startsWith(VERSIUNE))
            Citire.Gasit(String(cifru.decripteaza(Base64.getDecoder().decode(v.removePrefix(VERSIUNE))), Charsets.UTF_8))
        } catch (_: Exception) { depozit.sterge(PREFIX_CHEIE + nume); Citire.Stricat }
    }

    fun sterge(nume: String) { verifica(nume); depozit.sterge(PREFIX_CHEIE + nume) }

    private fun verifica(nume: String) = require(nume in NUME) { "Seiful ține doar cheile legăturii." }

    companion object {
        /** Doar ce are nevoie de seif: legătura cu calculatorul. Pagina nu poate pune altceva aici. */
        val NUME = setOf("legatura")
        const val MAX = 64 * 1024
        const val VERSIUNE = "v1:"
        const val PREFIX_CHEIE = "seif_"
    }
}
