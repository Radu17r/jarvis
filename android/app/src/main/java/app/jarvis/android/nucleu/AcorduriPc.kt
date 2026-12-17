package app.jarvis.android.nucleu

/**
 * Cererile de acord venite din conversația de pe calculator și arătate pe telefon ca notificări cu Da / Nu.
 * Ține minte ce cereri sunt arătate, primește un singur răspuns pentru fiecare și îl păstrează până ajunge la pagină.
 * Doar logică: fără nimic din Android, ca să poată fi verificată pe calculator.
 */
class AcorduriPc(private val acum: () -> Long = System::currentTimeMillis) {
    data class Raspuns(val id: String, val da: Boolean, val la: Long)

    enum class Primire { PRIMIT, NECUNOSCUT, TELEFON_BLOCAT }

    private val aratate = LinkedHashMap<String, Long>()   // id → când a fost arătată prima dată
    private val raspunse = LinkedHashMap<String, Long>()  // id → când s-a răspuns (a doua apăsare și o nouă arătare sunt ignorate)
    private val deLivrat = ArrayList<Raspuns>()

    private fun curata() {
        val t = acum()
        aratate.values.removeIf { t - it >= VALABIL }
        raspunse.values.removeIf { t - it >= VALABIL }
        deLivrat.removeIf { t - it.la >= VALABIL }
    }

    /**
     * Pagina cere arătarea unei cereri. Întoarce câte milisecunde mai e valabilă (cât stă notificarea),
     * sau 0 dacă nu trebuie arătată: id greșit ori s-a răspuns deja la ea.
     */
    @Synchronized fun arata(id: String): Long {
        curata()
        if (!idBun(id) || id in raspunse) return 0
        if (id !in aratate) {
            while (aratate.size >= MAX) aratate.remove(aratate.keys.first())
            aratate[id] = acum()
        }
        return VALABIL - (acum() - aratate.getValue(id))
    }

    /**
     * Apăsarea pe Da sau Nu. Se primește doar pentru o cerere arătată și fără răspuns.
     * „Da” nu se primește cât telefonul e blocat.
     */
    @Synchronized fun raspunde(id: String, da: Boolean, telefonBlocat: Boolean = false): Primire {
        curata()
        if (id !in aratate) return Primire.NECUNOSCUT
        if (da && telefonBlocat) return Primire.TELEFON_BLOCAT
        aratate.remove(id)
        raspunse[id] = acum()
        deLivrat.add(Raspuns(id, da, acum()))
        return Primire.PRIMIT
    }

    /** Cererea s-a rezolvat în altă parte sau a expirat. Un răspuns netrimis pentru ea nu mai pleacă. */
    @Synchronized fun inchide(id: String): Boolean {
        deLivrat.removeIf { it.id == id }
        return aratate.remove(id) != null
    }

    /** Pagina a pornit din nou: nicio cerere nu mai e arătată. Răspunsurile deja date rămân de trimis. Întoarce ce era arătat. */
    @Synchronized fun inchideTot(): List<String> {
        val ids = aratate.keys.toList()
        aratate.clear()
        return ids
    }

    @Synchronized fun active(): List<String> { curata(); return aratate.keys.toList() }

    /** E vreo cerere de acord care își așteaptă răspunsul? */
    @Synchronized fun areActive(): Boolean { curata(); return aratate.isNotEmpty() }

    @Synchronized fun areDeLivrat(): Boolean { curata(); return deLivrat.isNotEmpty() }

    /**
     * Trimite paginii răspunsurile strânse, în ordine. [trimite] întoarce false dacă pagina nu e acolo: răspunsul rămâne pentru data viitoare.
     * Un răspuns trimis iese de aici, deci pleacă o singură dată. Întoarce câte au plecat.
     */
    @Synchronized fun livreaza(trimite: (Raspuns) -> Boolean): Int {
        curata()
        var n = 0
        val i = deLivrat.iterator()
        while (i.hasNext()) { if (!trimite(i.next())) break; i.remove(); n++ }
        return n
    }

    /** Toate răspunsurile de trimis, scoase din listă. */
    @Synchronized fun iaDeLivrat(): List<Raspuns> { val l = ArrayList<Raspuns>(); livreaza { l.add(it) }; return l }

    /** Starea, ca text, ca să treacă peste o repornire a aplicației. */
    @Synchronized fun salveaza(): String {
        curata()
        val b = StringBuilder()
        for ((id, la) in aratate) b.append("A\t").append(id).append('\t').append(la).append('\n')
        for ((id, la) in raspunse) b.append("R\t").append(id).append('\t').append(la).append('\n')
        for (r in deLivrat) b.append("L\t").append(r.id).append('\t').append(r.la).append('\t').append(if (r.da) 1 else 0).append('\n')
        return b.toString()
    }

    companion object {
        /** Atât ține o cerere de acord pe calculator. */
        const val VALABIL = 600_000L
        const val MAX = 20
        private val forma = Regex("[A-Za-z0-9._:-]{1,80}")

        fun idBun(id: String?): Boolean = id != null && forma.matches(id)

        fun incarca(text: String?, acum: () -> Long = System::currentTimeMillis): AcorduriPc {
            val a = AcorduriPc(acum)
            for (rand in (text ?: "").lineSequence()) {
                val p = rand.split('\t')
                val la = p.getOrNull(2)?.toLongOrNull() ?: continue
                // O oră din viitor (ceas dat înapoi) nu trebuie să țină o cerere vie la nesfârșit.
                if (!idBun(p[1]) || la > acum()) continue
                when (p[0]) {
                    "A" -> if (a.aratate.size < MAX) a.aratate[p[1]] = la
                    "R" -> a.raspunse[p[1]] = la
                    "L" -> a.deLivrat.add(Raspuns(p[1], p.getOrNull(3) == "1", la))
                }
            }
            a.curata()
            return a
        }
    }
}

/**
 * Jarvis nu își poate da singur acordul. Cât o cerere de acord de pe calculator își așteaptă răspunsul
 * (notificarea cu Da / Nu și cardul din pagină sunt pe telefon), nu atinge ecranul deloc: nici apăsări, nici scris,
 * nici derulări, nici deschiderea panoului de notificări. Cititul ecranului și ieșirea la ecranul principal rămân.
 */
object PazaAcord {
    const val COD = "asteapta-acord"
    const val MESAJ = "Aștept răspunsul tău la o cerere de acord. Până atunci nu ating ecranul."

    /** Acțiunile care ating ecranul și ar putea ajunge la notificarea sau la cardul de acord. */
    val atingEcranul = setOf(
        "ecran.apasa", "ecran.apasa-lung", "ecran.scrie", "ecran.tasta", "ecran.deruleaza",
        "ecran.inapoi", "ecran.recente", "ecran.notificari", "ecran.setari-rapide",
        "notificare.raspunde", "notificare.inchide",
    )

    /** Motivul refuzului, sau null dacă acțiunea poate rula acum. */
    fun motiv(actiune: String, acordInAsteptare: Boolean): String? = if (acordInAsteptare && actiune in atingEcranul) MESAJ else null

    /** Notificările aplicației Jarvis nu se citesc, nu primesc răspuns și nu se închid prin Jarvis. */
    fun notificareProprie(pachet: String?, pachetJarvis: String): Boolean = pachet == pachetJarvis
}

/**
 * Cât rămâne aplicația trează în spate: două minute după ultima acțiune pe telefon și cel mult
 * un sfert de oră după ce pagina a spus ultima dată că Jarvis lucrează pe calculator.
 */
class TineTreaz(private val acum: () -> Long = System::currentTimeMillis) {
    private var telefon = 0L
    private var pc = 0L

    @Synchronized fun actiunePeTelefon() { telefon = acum() + DUPA_ACTIUNE }
    @Synchronized fun lucruPc(activ: Boolean) { pc = if (activ) acum() + DUPA_LUCRU else 0 }
    @Synchronized fun opreste() { telefon = 0; pc = 0 }

    /** Până când trebuie ținută trează (ms), sau 0 dacă nu mai e nevoie. */
    @Synchronized fun panaLa(): Long = maxOf(telefon, pc).let { if (it > acum()) it else 0 }

    /** Trează doar pentru lucrul de pe calculator (nu se lucrează pe telefon). */
    @Synchronized fun doarPc(): Boolean = pc > acum() && telefon <= acum()

    companion object {
        const val DUPA_ACTIUNE = 120_000L
        const val DUPA_LUCRU = 900_000L
    }
}
