package app.jarvis.android.nucleu

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import java.time.ZoneId
import java.time.ZonedDateTime

class StareTest {
    @get:Rule val dosar = TemporaryFolder()

    /* ---------- Coada offline ---------- */
    @Test fun coadaTineMinteSiDupaRepornire() {
        val f = File(dosar.root, "c/coada.json")
        val c = CoadaOffline(f) { 1000 }
        assertTrue(c.pune("Ce mailuri am?")); assertTrue(c.pune("  Cum e vremea?  ")); assertTrue(c.pune("Ce mailuri am?"))
        assertEquals(2, c.marime()); assertFalse(c.pune("   "))
        val d = CoadaOffline(f)
        assertEquals(listOf("Ce mailuri am?", "Cum e vremea?"), d.toate().map { it.text })
        assertTrue(d.scoate(d.toate()[0].id)); assertFalse(d.scoate("nu-exista"))
        assertEquals(listOf("Cum e vremea?"), CoadaOffline(f).toate().map { it.text })
    }

    @Test fun coadaAreLimitaSiSuportaFisierStricat() {
        val f = File(dosar.root, "coada.json"); f.writeText("{stricat")
        val c = CoadaOffline(f)
        assertEquals(0, c.marime())
        repeat(CoadaOffline.MAX) { assertTrue(c.pune("cererea $it")) }
        assertFalse(c.pune("una în plus")); assertEquals(CoadaOffline.MAX, c.marime())
        c.goleste(); assertEquals(0, CoadaOffline(f).marime())
    }

    /* ---------- Comutarea PC / offline ---------- */
    @Test fun pcOpritTreceInOfflineDupaRabdare() {
        val c = ComutareMod(8000)
        assertEquals(ComutareMod.Mod.PC, c.starePagina("conectat", 0))
        assertEquals(ComutareMod.Mod.PC, c.starePagina("pc-oprit", 1000))
        assertEquals(ComutareMod.Mod.PC, c.tic(8000))
        assertEquals(ComutareMod.Mod.OFFLINE, c.tic(9000))
        assertEquals("Mod offline · calculatorul e oprit", c.eticheta())
        assertEquals(ComutareMod.Mod.PC, c.starePagina("conectat", 9500)); assertEquals("", c.eticheta())
    }

    @Test fun oSincopaScurtaNuSchimbaNimic() {
        val c = ComutareMod(8000)
        c.starePagina("conectat", 0); c.starePagina("fara-internet", 1000)
        assertEquals(ComutareMod.Mod.PC, c.starePagina("conectat", 3000))
        assertEquals(ComutareMod.Mod.PC, c.tic(20_000))
    }

    @Test fun faraReteaTreceImediatSiRevineDoarLaConectat() {
        val c = ComutareMod(8000)
        c.starePagina("conectat", 0)
        assertEquals(ComutareMod.Mod.OFFLINE, c.areRetea(false, 100)); assertEquals("Mod offline · fără internet", c.eticheta())
        // Rețeaua a revenit, dar pagina încă nu a vorbit cu calculatorul: rămânem offline, cu ultima stare știută.
        c.starePagina("fara-internet", 150)
        assertEquals(ComutareMod.Mod.OFFLINE, c.areRetea(true, 200))
        assertEquals(ComutareMod.Mod.PC, c.starePagina("conectat", 300))
    }

    @Test fun revocatNuInseamnaOffline() {
        val c = ComutareMod(8000); c.starePagina("conectat", 0)
        assertEquals(ComutareMod.Mod.PC, c.starePagina("revocat", 100)); assertEquals(ComutareMod.Mod.PC, c.tic(60_000))
    }

    /* ---------- Alegerea modelului ---------- */
    @Test fun modelDupaMemorie() {
        val gb = 1024L * 1024 * 1024
        assertEquals(AlegereModel.E4B, AlegereModel.alege(12 * gb)); assertEquals(AlegereModel.E4B, AlegereModel.alege((7.4 * gb).toLong()))
        assertEquals(AlegereModel.E2B, AlegereModel.alege((5.6 * gb).toLong())); assertEquals(AlegereModel.E2B, AlegereModel.alege(4 * gb))
        assertTrue(AlegereModel.preaPutinaMemorie(4 * gb)); assertFalse(AlegereModel.preaPutinaMemorie(6 * gb))
        for (m in AlegereModel.toate) {
            assertTrue(m.url.startsWith("https://huggingface.co/litert-community/")); assertTrue(m.url.endsWith(m.fisier))
            assertEquals(64, m.sha256.length); assertTrue(AlegereModel.spatiuNecesar(m) > m.octeti); assertEquals(m, AlegereModel.dupaId(m.id))
        }
        assertEquals("3,5 GB", AlegereModel.E4B.marimeText)
    }

    /* ---------- Timpul de ecran ---------- */
    private val zona = ZoneId.of("Europe/Bucharest")
    private fun t(zi: Int, ora: Int, min: Int = 0) = ZonedDateTime.of(2026, 12, zi, ora, min, 0, 0, zona).toInstant().toEpochMilli()
    private fun e(p: String, tip: Int, la: Long) = AgregareUtilizare.Eveniment(p, tip, la)

    @Test fun timpPeAplicatiePeZiSiOra() {
        val ev = listOf(
            e("a", AgregareUtilizare.IN_FATA, t(10, 9, 50)),
            e("a", AgregareUtilizare.IN_SPATE, t(10, 10, 20)),         // 30 min: 10 în ora 9, 20 în ora 10
            e("b", AgregareUtilizare.IN_FATA, t(10, 10, 20)),
            e("b", AgregareUtilizare.IN_SPATE, t(10, 10, 25)), e("b", AgregareUtilizare.IN_FATA, t(10, 10, 25)), // alt ecran al aceleiași aplicații
            e("b", AgregareUtilizare.OPRIT, t(10, 10, 50)),             // 30 min
            e("a", AgregareUtilizare.IN_FATA, t(10, 23, 50)),
            e("", AgregareUtilizare.ECRAN_STINS, t(11, 0, 10)),         // 20 min peste miezul nopții
        )
        val r = AgregareUtilizare.socoteste(ev, zona, t(10, 0), t(12, 0))
        val a = r.aplicatii["a"]!!; val b = r.aplicatii["b"]!!
        assertEquals(50 * 60_000L, a.totalMs); assertEquals(30 * 60_000L, b.totalMs)
        assertEquals(2, a.deschideri); assertEquals(1, b.deschideri)
        assertEquals(10 * 60_000L, a.peZi["2026-12-10"]!![9]); assertEquals(20 * 60_000L, a.peZi["2026-12-10"]!![10])
        assertEquals(10 * 60_000L, a.peZi["2026-12-10"]!![23]); assertEquals(10 * 60_000L, a.peZi["2026-12-11"]!![0])
        assertEquals(80 * 60_000L, r.totalMs)
        assertEquals(70 * 60_000L, r.peZiTotal()["2026-12-10"]); assertEquals(50 * 60_000L, r.peOraTotal()[10])
    }

    @Test fun sesiuneRamasaDeschisaSeInchideLaCapat() {
        val r = AgregareUtilizare.socoteste(listOf(e("a", AgregareUtilizare.IN_FATA, t(10, 9))), zona, t(10, 0), t(10, 9, 30))
        assertEquals(30 * 60_000L, r.aplicatii["a"]!!.totalMs)
        // Fără semn de sfârșit, o sesiune nu poate ține zile întregi.
        val lung = AgregareUtilizare.socoteste(listOf(e("a", AgregareUtilizare.IN_FATA, t(10, 9))), zona, t(10, 0), t(14, 0))
        assertEquals(6 * 3_600_000L, lung.aplicatii["a"]!!.totalMs)
    }

    @Test fun ceEInainteDePerioadaNuSeNumara() {
        val r = AgregareUtilizare.socoteste(listOf(e("a", AgregareUtilizare.IN_FATA, t(9, 23, 30)), e("a", AgregareUtilizare.OPRIT, t(10, 0, 30))), zona, t(10, 0), t(11, 0))
        assertEquals(30 * 60_000L, r.aplicatii["a"]!!.totalMs); assertEquals(0, r.aplicatii["a"]!!.deschideri)
    }

    @Test fun listaGoala() { assertEquals(0L, AgregareUtilizare.socoteste(emptyList(), zona, 0, 1000).totalMs) }
}
