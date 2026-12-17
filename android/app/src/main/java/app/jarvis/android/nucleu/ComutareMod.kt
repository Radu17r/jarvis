package app.jarvis.android.nucleu

/**
 * Hotărăște când trece aplicația pe modelul din telefon și când se întoarce la calculator.
 * Trecerea în offline așteaptă puțin, ca o sincopă de rețea să nu schimbe ecranul; întoarcerea e imediată.
 */
class ComutareMod(private val rabdareMs: Long = 8_000) {
    enum class Mod { PC, OFFLINE }
    enum class Motiv { NIMIC, FARA_INTERNET, PC_OPRIT }

    var mod: Mod = Mod.PC; private set
    var motiv: Motiv = Motiv.NIMIC; private set
    private var raudeLa: Long = -1
    private var retea = true
    private var pagina = "necunoscut"

    /** Starea spusă de pagină: „conectat", „pc-oprit", „fara-internet" (sau „revocat", care nu schimbă modul). */
    fun starePagina(stare: String, acum: Long): Mod { pagina = stare; return socoteste(acum) }

    /** Ce spune telefonul despre rețea. */
    fun areRetea(da: Boolean, acum: Long): Mod { retea = da; return socoteste(acum) }

    /** De chemat din când în când, ca răbdarea să expire și fără evenimente noi. */
    fun tic(acum: Long): Mod = socoteste(acum)

    private fun socoteste(acum: Long): Mod {
        val rau = when {
            !retea -> Motiv.FARA_INTERNET
            pagina == "pc-oprit" -> Motiv.PC_OPRIT
            pagina == "fara-internet" -> Motiv.FARA_INTERNET
            else -> Motiv.NIMIC
        }
        if (rau == Motiv.NIMIC) {
            // Fără veste de la pagină nu ne întoarcem singuri din offline: doar „conectat" dovedește că PC-ul răspunde.
            if (mod == Mod.OFFLINE && pagina != "conectat") return mod
            raudeLa = -1; mod = Mod.PC; motiv = Motiv.NIMIC
            return mod
        }
        if (raudeLa < 0) raudeLa = acum
        motiv = rau
        // Fără rețea deloc nu are rost să așteptăm.
        if (!retea || acum - raudeLa >= rabdareMs) mod = Mod.OFFLINE
        return mod
    }

    fun eticheta(): String = when {
        mod == Mod.PC -> ""
        motiv == Motiv.PC_OPRIT -> "Mod offline · calculatorul e oprit"
        else -> "Mod offline · fără internet"
    }
}
