package app.jarvis.android.nucleu

/**
 * Acordul pe aplicație (R6, R9 din auditul v1.8): înainte de primul pas care citește sau atinge o aplicație, omul spune Da o dată,
 * pentru un sfert de oră. După ce Jarvis a citit dintr-o aplicație (sau notificările), acordurile date altor aplicații cad:
 * ce a citit acolo nu poate ajunge într-o altă aplicație fără ca omul să vadă unde.
 */
object AcordSesiune {
    const val DURATA = 15 * 60_000L
    const val NOTIFICARI = "notificari"
    private val pana = HashMap<String, Long>()

    @Synchronized fun trebuie(cheie: String, acum: Long = System.currentTimeMillis()): Boolean = (pana[cheie] ?: 0L) <= acum
    @Synchronized fun aproba(cheie: String, acum: Long = System.currentTimeMillis()) { pana[cheie] = acum + DURATA }

    /** Jarvis a citit din `sursa` (un pachet sau „notificari”): celelalte aplicații cer din nou acord la primul pas. */
    @Synchronized fun citit(sursa: String) { pana.keys.removeAll { it != sursa && it != NOTIFICARI } }

    @Synchronized fun uita() = pana.clear()
}
