package app.jarvis.android.nucleu

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class AcorduriPcTest {
    private var t = 1_000_000L
    private val a = AcorduriPc { t }
    private val MIN = 60_000L

    @Test fun arataRaspundeLivreazaOData() {
        assertEquals(AcorduriPc.VALABIL, a.arata("c-1")); assertTrue(a.areActive())
        assertEquals(AcorduriPc.Primire.PRIMIT, a.raspunde("c-1", true))
        assertFalse(a.areActive()); assertTrue(a.areDeLivrat())
        assertEquals(listOf(AcorduriPc.Raspuns("c-1", true, t)), a.iaDeLivrat())
        assertEquals(emptyList<AcorduriPc.Raspuns>(), a.iaDeLivrat()); assertFalse(a.areDeLivrat())
    }

    @Test fun raspunsulPentruUnIdNearatatEIgnorat() {
        assertEquals(AcorduriPc.Primire.NECUNOSCUT, a.raspunde("strain", true))
        a.arata("c-1")
        assertEquals(AcorduriPc.Primire.NECUNOSCUT, a.raspunde("c-2", false))
        assertFalse(a.areDeLivrat()); assertEquals(listOf("c-1"), a.active())
    }

    @Test fun aDouaApasareEIgnorata() {
        a.arata("c-1")
        assertEquals(AcorduriPc.Primire.PRIMIT, a.raspunde("c-1", false))
        assertEquals(AcorduriPc.Primire.NECUNOSCUT, a.raspunde("c-1", true))
        assertEquals(AcorduriPc.Primire.NECUNOSCUT, a.raspunde("c-1", false))
        assertEquals(listOf(false), a.iaDeLivrat().map { it.da })
        // Nici după livrare, nici dacă pagina o cere din nou: la o cerere cu răspuns nu se mai poate răspunde.
        assertEquals(0, a.arata("c-1")); assertFalse(a.areActive())
        assertEquals(AcorduriPc.Primire.NECUNOSCUT, a.raspunde("c-1", true))
    }

    @Test fun daNuSePrimesteCuTelefonulBlocat() {
        a.arata("c-1")
        assertEquals(AcorduriPc.Primire.TELEFON_BLOCAT, a.raspunde("c-1", true, telefonBlocat = true))
        assertTrue(a.areActive()); assertFalse(a.areDeLivrat())
        assertEquals(AcorduriPc.Primire.PRIMIT, a.raspunde("c-1", true, telefonBlocat = false))
        a.arata("c-2")
        assertEquals(AcorduriPc.Primire.PRIMIT, a.raspunde("c-2", false, telefonBlocat = true))
    }

    @Test fun raspunsulAsteaptaPaginaSiTrecePesteRepornire() {
        a.arata("c-1"); a.arata("c-2")
        // Aplicația a fost oprită cu notificările pe ecran, apoi repornită de apăsarea pe buton.
        val b = AcorduriPc.incarca(a.salveaza()) { t }
        assertEquals(listOf("c-1", "c-2"), b.active())
        assertEquals(AcorduriPc.Primire.PRIMIT, b.raspunde("c-2", true))
        t += 3 * MIN
        // Pagina încă nu e încărcată: răspunsul rămâne. După „gata” pleacă o singură dată.
        val c = AcorduriPc.incarca(b.salveaza()) { t }
        assertEquals(listOf("c-1"), c.active())
        assertEquals(AcorduriPc.Primire.NECUNOSCUT, c.raspunde("c-2", false))
        assertEquals(listOf(AcorduriPc.Raspuns("c-2", true, t - 3 * MIN)), c.iaDeLivrat())
        assertFalse(AcorduriPc.incarca(c.salveaza()) { t }.areDeLivrat())
    }

    @Test fun cuPaginaLipsaRaspunsulRamane() {
        a.arata("c-1"); a.arata("c-2"); a.raspunde("c-1", true); a.raspunde("c-2", false)
        assertEquals(0, a.livreaza { false }); assertTrue(a.areDeLivrat())
        val plecate = ArrayList<String>()
        assertEquals(1, a.livreaza { plecate.add(it.id); plecate.size < 2 })   // pagina a dispărut după primul
        assertEquals(1, a.livreaza { plecate.add(it.id) })
        assertEquals(listOf("c-1", "c-2", "c-2"), plecate); assertEquals(0, a.livreaza { plecate.add(it.id) })
    }

    @Test fun expiraDupaZeceMinute() {
        a.arata("c-1"); a.arata("c-2"); a.raspunde("c-2", true)
        t += 4 * MIN
        assertEquals(6 * MIN, a.arata("c-1"))   // arătată din nou: timpul curge de la prima arătare
        t += 6 * MIN - 1
        assertTrue(a.areActive()); assertTrue(a.areDeLivrat())
        t += 1
        assertFalse(a.areActive()); assertFalse(a.areDeLivrat()); assertEquals(emptyList<AcorduriPc.Raspuns>(), a.iaDeLivrat())
        assertEquals(AcorduriPc.Primire.NECUNOSCUT, a.raspunde("c-1", true))
        assertEquals("", a.salveaza())
        assertEquals(AcorduriPc.VALABIL, a.arata("c-2"))   // după expirare id-ul e din nou liber
    }

    @Test fun inchidereaScoateCerereaSiRaspunsulNetrimis() {
        a.arata("c-1"); a.arata("c-2"); a.arata("c-3")
        assertTrue(a.inchide("c-1")); assertFalse(a.inchide("c-1")); assertFalse(a.inchide("necunoscut"))
        assertEquals(AcorduriPc.Primire.NECUNOSCUT, a.raspunde("c-1", true))
        a.raspunde("c-2", true); a.inchide("c-2")
        assertFalse(a.areDeLivrat())
        // Pagina repornită: nimic nu mai e arătat, dar un răspuns deja dat rămâne de trimis.
        a.arata("c-4"); a.raspunde("c-4", false)
        assertEquals(listOf("c-3"), a.inchideTot())
        assertFalse(a.areActive()); assertEquals(listOf("c-4"), a.iaDeLivrat().map { it.id })
    }

    @Test fun idGresitSiDatePastrateStricate() {
        for (id in listOf("", " ", "a b", "a\tb", "a\nb", "x".repeat(81), "ă")) { assertEquals(id, 0, a.arata(id)); assertFalse(AcorduriPc.idBun(id)) }
        assertFalse(AcorduriPc.idBun(null)); assertTrue(AcorduriPc.idBun("3f2c9a1e-7b1d-4e0a-9c55-0d6f3b2a1c44"))
        assertFalse(a.areActive())
        val b = AcorduriPc.incarca("gunoi\nA\tbun\t${t - 5}\nA\tfara-timp\nA\ta b\t$t\nA\tviitor\t${t + 99}\nL\tbun2\t${t - 5}\t1\nX\ty\t1\n\n") { t }
        assertEquals(listOf("bun"), b.active()); assertEquals(listOf(AcorduriPc.Raspuns("bun2", true, t - 5)), b.iaDeLivrat())
        assertFalse(AcorduriPc.incarca(null) { t }.areActive())
    }

    @Test fun numarulDeCereriAratateELimitat() {
        repeat(AcorduriPc.MAX + 5) { assertTrue(a.arata("c-$it") > 0) }
        assertEquals(AcorduriPc.MAX, a.active().size)
        assertEquals("c-5", a.active().first())
    }

    /* ---------- Jarvis nu își apasă singur acordul ---------- */

    @Test fun executorulNuAtingeEcranulCatUnAcordAsteapta() {
        a.arata("c-1")
        for (act in listOf("ecran.apasa", "ecran.apasa-lung", "ecran.scrie", "ecran.tasta", "ecran.deruleaza", "ecran.inapoi", "ecran.recente",
            "ecran.notificari", "ecran.setari-rapide", "notificare.raspunde", "notificare.inchide")) {
            assertEquals(act, PazaAcord.MESAJ, PazaAcord.motiv(act, a.areActive()))
        }
        // Cititul, ieșirea la ecranul principal și ce nu atinge ecranul merg mai departe.
        for (act in listOf("ecran.citeste", "ecran.asteapta", "ecran.acasa", "aplicatie.inchide", "notificari.citeste", "alarma.pune", "volum", "telefon.info"))
            assertNull(act, PazaAcord.motiv(act, a.areActive()))
        a.raspunde("c-1", false)
        for (act in PazaAcord.atingEcranul) assertNull(act, PazaAcord.motiv(act, a.areActive()))
        a.arata("c-2"); assertNotNull(PazaAcord.motiv("ecran.apasa", a.areActive()))
        a.inchide("c-2"); assertNull(PazaAcord.motiv("ecran.apasa", a.areActive()))
        a.arata("c-3"); t += AcorduriPc.VALABIL; assertNull(PazaAcord.motiv("ecran.apasa", a.areActive()))
    }

    @Test fun oriceActiuneCareAtingeEcranulEPazita() {
        // O acțiune nouă pe ecran trebuie pusă ori în listă, ori aici, cu motivul pentru care nu poate ajunge la acord.
        val fara = setOf("ecran.citeste", "ecran.asteapta", "ecran.acasa")
        assertEquals(Risc.cunoscute.filter { it.startsWith("ecran.") }.toSet() - fara, PazaAcord.atingEcranul.filter { it.startsWith("ecran.") }.toSet())
        assertTrue(Risc.cunoscute.containsAll(PazaAcord.atingEcranul))
        assertTrue(PazaAcord.notificareProprie("app.jarvis.android", "app.jarvis.android"))
        assertFalse(PazaAcord.notificareProprie("com.whatsapp", "app.jarvis.android")); assertFalse(PazaAcord.notificareProprie(null, "app.jarvis.android"))
    }

    /* ---------- Aplicația trează în spate ---------- */

    @Test fun treazCatLucreazaCalculatorulCuLimita() {
        val z = TineTreaz { t }
        assertEquals(0, z.panaLa())
        z.lucruPc(true); assertEquals(t + 15 * MIN, z.panaLa()); assertTrue(z.doarPc())
        t += 4 * MIN; z.lucruPc(true); assertEquals(t + 15 * MIN, z.panaLa())
        t += 15 * MIN; assertEquals(0, z.panaLa()); assertFalse(z.doarPc())   // pagina a tăcut un sfert de oră
        z.lucruPc(true); z.actiunePeTelefon(); assertFalse(z.doarPc())
        z.lucruPc(false); assertEquals(t + 2 * MIN, z.panaLa())             // o acțiune pe telefon încă are nevoie de ea
        t += 2 * MIN; assertEquals(0, z.panaLa())
        z.lucruPc(true); z.opreste(); assertEquals(0, z.panaLa())
    }
}
