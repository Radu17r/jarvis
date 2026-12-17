package app.jarvis.android.nucleu

/** În modul offline: ce poate răspunde modelul din telefon și ce trebuie să aștepte calculatorul. */
object Triere {
    const val SEMN_PC = "[PC]"
    private val dePc = Regex(
        "\\b(e ?mail(ul|uri|urile)?|gmail|yahoo|inbox|calendar(ul)?|premiere|lightroom|montaj(ul)?|secventa|timeline|" +
            "proiect(ul|e|ele)?|client(ul|ii|i)?|contract(ul|e)?|oferta|factura|facturi|site(ul|uri|urile)?|" +
            "fisier(ul|e|ele)?|document(ul|e|ele)?|pdf|word|excel|calculator(ul)?|pc|laptop|" +
            "internet|google|cauta pe|stiri(le)?|vremea|prognoza|vant(ul)?|pret(ul|uri|urile)?|" +
            "posteaza|postare|tiktok|youtube|instagram|facebook|drive|agent(ul|ii)?|task(uri|urile)?|taskul)\\b"
    )

    /** Cererea are nevoie de calculator (conectori, fișiere, internet). */
    fun areNevoieDePc(text: String?): Boolean = dePc.containsMatchIn(Text.curat(text))

    /** Modelul a spus singur că nu poate fără calculator. */
    fun modelulCerePc(raspuns: String?): Boolean = (raspuns ?: "").trimStart().startsWith(SEMN_PC)

    val instructiuni: String = """
        Ești Jarvis, asistentul personal, și acum rulezi direct pe telefon, fără internet și fără calculator.
        Răspunzi în română, scurt și clar, cu rezultatul întâi.
        Nu ai acces la e-mail, fișiere, internet, vreme, știri sau proiecte. Nu inventa astfel de date.
        Dacă cererea are nevoie de ele, răspunzi doar cu $SEMN_PC și nimic altceva.
        Nu ceri și nu scrii niciodată parole, PIN-uri, numere de card sau coduri.
    """.trimIndent()
}
