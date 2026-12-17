package app.jarvis.android.nucleu

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class StareWidgetTest {
    private val T = 10_000_000L
    private val ora = { _: Long -> "10:30" }
    private fun dePePagina() = JSONObject()
        .put("stare", "  lucrează  ").put("raspuns", "Gata.\n\nAm mutat 14 fișiere.")
        .put("lucrari", JSONArray(listOf("Randare · 62%", "", "Rulare Claude Code", "Export", "Copie", "A cincea", "A șasea", "A șaptea")))
        .put("acorduri", JSONArray(listOf(
            JSONObject().put("id", "q-1").put("titlu", "Trimit e-mailul?"),
            JSONObject().put("id", "id cu spatiu").put("titlu", "rău"),
            JSONObject().put("id", "q-1").put("titlu", "dublat"),
            JSONObject().put("id", "q-2").put("titlu", "x".repeat(300)),
        )))

    @Test fun stareaDePePaginaECuratataSiScurtata() {
        val s = StareWidget.primeste(dePePagina(), T)
        assertEquals("lucrează", s.stare); assertEquals("Gata. Am mutat 14 fișiere.", s.raspuns); assertEquals(T, s.la)
        assertEquals(listOf("Randare · 62%", "Rulare Claude Code", "Export", "Copie", "A cincea"), s.lucrari)
        assertEquals(listOf("q-1", "q-2"), s.acorduri.map { it.id }); assertEquals(120, s.acorduri[1].titlu.length)
        assertEquals(400, StareWidget.primeste(JSONObject().put("raspuns", "y".repeat(900)), T).raspuns.length)
        assertEquals(StareWidget(la = T), StareWidget.primeste(JSONObject(), T))
    }

    @Test fun seArataPrimaCerereVieSiCelMultTreiLucrari() {
        val s = StareWidget.primeste(dePePagina(), T)
        val v = s.vedere(T + 1000, setOf("q-1", "q-2"), ora)
        assertEquals("lucrează", v.stare); assertEquals("q-1", v.acord?.id); assertEquals(1, v.alteAcorduri); assertFalse(v.gol)
        assertEquals("Randare · 62%\nRulare Claude Code\nExport\n+ 2", v.lucrari)
        // Cererea rezolvată pe alt ecran sau expirată nu mai e în registru, deci nu mai are butoane în widget.
        val dupa = s.vedere(T + 1000, setOf("q-2"), ora)
        assertEquals("q-2", dupa.acord?.id); assertEquals(0, dupa.alteAcorduri)
        assertNull(s.vedere(T + 1000, emptySet(), ora).acord)
    }

    @Test fun oStareVecheNuMaiSpuneCaLucreaza() {
        val s = StareWidget.primeste(dePePagina(), T)
        val v = s.vedere(T + StareWidget.VECHI, setOf("q-1"), ora)
        assertEquals("actualizat la 10:30", v.stare); assertEquals("", v.lucrari); assertEquals("Gata. Am mutat 14 fișiere.", v.raspuns)
        assertEquals("q-1", v.acord?.id)
        // Ceas dat înapoi: o stare „din viitor” e tot veche.
        assertEquals("actualizat la 10:30", s.vedere(T - 5 * 60_000, emptySet(), ora).stare)
        assertEquals("lucrează", s.vedere(T + StareWidget.VECHI - 1, emptySet(), ora).stare)
    }

    @Test fun faraNicioStareWidgetulEGol() {
        val v = StareWidget().vedere(T, setOf("q-1"), ora)
        assertTrue(v.gol); assertNull(v.acord)
        assertTrue(StareWidget.incarca(null).vedere(T, emptySet(), ora).gol)
        assertTrue(StareWidget.incarca("nu e json").vedere(T, emptySet(), ora).gol)
    }

    @Test fun dupaRaspunsCerereaDispareSiRamaneUnRand() {
        val s = StareWidget.primeste(dePePagina(), T)
        val da = s.dupaRaspuns("q-1", da = true, livrat = true)
        assertEquals(listOf("q-2"), da.acorduri.map { it.id }); assertEquals("Ai răspuns Da.", da.nota)
        val nu = s.dupaRaspuns("q-2", da = false, livrat = false)
        assertEquals("Ai răspuns Nu. Pleacă la calculator când deschizi Jarvis.", nu.nota)
        // O stare nouă de la pagină șterge rândul.
        assertEquals("", StareWidget.primeste(dePePagina(), T + 5).nota)
    }

    @Test fun stareaTrecePesteORepornire() {
        val s = StareWidget.primeste(dePePagina(), T).dupaRaspuns("q-1", da = true, livrat = false)
        assertEquals(s, StareWidget.incarca(s.salveaza()))
    }

    @Test fun raspunsulDinWidgetTrecePrinAcelasiRegistruCaNotificarea() {
        var t = T
        val reg = AcorduriPc { t }
        // Widgetul înregistrează cererea ca și notificarea; un singur răspuns contează, oricare buton ar fi apăsat primul.
        assertTrue(reg.arata("q-1") > 0)
        assertEquals(AcorduriPc.Primire.TELEFON_BLOCAT, reg.raspunde("q-1", true, telefonBlocat = true))
        assertEquals(AcorduriPc.Primire.PRIMIT, reg.raspunde("q-1", true))
        assertEquals(AcorduriPc.Primire.NECUNOSCUT, reg.raspunde("q-1", false))
        assertEquals(0, reg.arata("q-1"))
        t += AcorduriPc.VALABIL
        assertFalse(reg.areDeLivrat())
    }
}
