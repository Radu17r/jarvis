package app.jarvis.android.nucleu

/**
 * R10: adresa paginii Jarvis se confirmă la legare și rămâne fixată. Un cod QR străin nu poate muta telefonul pe alt site fără ca omul
 * să vadă și să aprobe adresa nouă, cu avertisment când diferă de cea de până acum.
 */
object Adresa {
    /** Gazda dintr-un link (fără port și cale), sau null. */
    fun gazda(link: String?): String? {
        val autoritate = link?.trim()?.let { Regex("^[a-zA-Z][a-zA-Z0-9+.-]*://([^/?#]*)").find(it)?.groupValues?.get(1) } ?: return null
        if (autoritate.contains('@')) return null // „https://jarvis.ro@alt-site/” ar arăta o adresă și ar deschide alta
        return autoritate.substringBefore(':').lowercase().takeIf { it.isNotEmpty() }
    }

    /** Textul de confirmare înainte de legare, sau null când linkul duce la aceeași adresă ca până acum. */
    fun deConfirmat(salvata: String?, link: String): String? {
        val noua = gazda(link) ?: return "Linkul nu are o adresă. Copiază-l întreg de pe calculator."
        val veche = gazda(salvata)
        if (veche == noua) return null
        if (veche == null) return "Telefonul se leagă de $noua. Pagina de la adresa asta va putea cere acțiuni pe telefon. Continuă doar dacă e adresa ta de Jarvis, aceeași pe care o vezi pe calculator."
        return "Atenție: până acum telefonul era legat de $veche. Linkul acesta îl mută pe $noua, care va putea cere acțiuni pe telefon. Continuă doar dacă ai schimbat tu adresa lui Jarvis."
    }
}
