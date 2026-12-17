package app.jarvis.android.nucleu

import kotlinx.coroutines.runBlocking
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class AgentTest {
    private fun ecran(vararg texte: String) = JSONObject().put("aplicatie", "Setări").put("elemente",
        JSONArray().also { a -> texte.forEachIndexed { i, t -> a.put(JSONObject().put("i", i).put("t", t).put("apasa", true)) } })
    private fun bun(e: JSONObject? = null) = JSONObject().put("ok", true).also { if (e != null) it.put("ecran", e) }
    private fun rau(cod: String) = JSONObject().put("ok", false).put("cod", cod).put("mesaj", "mesaj-$cod")

    @Test fun recunoasteSarcinile() {
        for (t in listOf("Deschide Spotify și pune melodia mea", "Intră în Setări și pornește modul întunecat", "te rog caută pizza în Maps", "Șterge alarma de la 7"))
            assertTrue(t, AgentTelefon.eSarcina(t))
        for (t in listOf("Cât face 2 ori 3?", "Ce înseamnă ISO?", "Spune-mi o glumă", "")) assertFalse(t, AgentTelefon.eSarcina(t))
    }

    @Test fun citestePasulDinRaspuns() {
        assertEquals(3, AgentTelefon.citestePas("Sigur:\n```json\n{\"actiune\":\"ecran.apasa\",\"i\":3}\n``` gata")!!.getInt("i"))
        assertEquals("a } b", AgentTelefon.citestePas("{\"actiune\":\"ecran.scrie\",\"i\":1,\"text\":\"a } b\"} {\"actiune\":\"gata\"}")!!.getString("text"))
        assertEquals("gata", AgentTelefon.citestePas("{\"actiune\":\"gata\",\"mesaj\":\"ok\"}")!!.getString("actiune"))
        // Modelul nu poate cere decât pașii din listă: nici apel, nici SMS, nici ceva inventat.
        for (r in listOf("{\"actiune\":\"sms\",\"numar\":\"1\"}", "{\"actiune\":\"apel\"}", "{\"actiune\":\"sterge.tot\"}", "nimic", "{stricat", null, "{\"actiune\":\"ecran.apasa\""))
            assertNull(r, AgentTelefon.citestePas(r))
        assertTrue(Risc.cunoscute.containsAll(AgentTelefon.pasiPermisi))
    }

    @Test fun ecranulPeScurt() {
        val t = AgentTelefon.ecranText(JSONObject().put("aplicatie", "Chat").put("elemente", JSONArray()
            .put(JSONObject().put("i", 0).put("c", "RecyclerView").put("deruleaza", true))
            .put(JSONObject().put("i", 1).put("t", "Mesaj").put("scrie", true).put("apasa", true))
            .put(JSONObject().put("i", 2).put("d", "Trimite").put("apasa", true))
            .put(JSONObject().put("i", 3).put("t", "Wi-Fi").put("bifat", true))))
        assertEquals("Aplicația: Chat\n1 | câmp,buton | Mesaj\n2 | buton | Trimite\n3 | pornit | Wi-Fi", t)
    }

    @Test fun mergePanaLaGata() = runBlocking {
        val raspunsuri = ArrayDeque(listOf("{\"actiune\":\"aplicatie.deschide\",\"nume\":\"Setări\"}", "bla", "{\"actiune\":\"ecran.apasa\",\"i\":1}", "{\"actiune\":\"gata\",\"mesaj\":\"Am pornit Wi-Fi.\"}"))
        val facute = ArrayList<String>(); val cereri = ArrayList<String>(); val anuntate = ArrayList<String>()
        val s = AgentTelefon.ruleaza("Pornește Wi-Fi", { cereri.add(it); raspunsuri.removeFirst() }, { p ->
            facute.add(p.getString("actiune"))
            when (p.getString("actiune")) { "ecran.citeste" -> bun(ecran("Acasă")); "aplicatie.deschide" -> bun(ecran("Rețea", "Wi-Fi")); else -> bun(ecran("Wi-Fi pornit")) }
        }, { anuntate.add(it) })
        assertTrue(s.reusit); assertEquals("Am pornit Wi-Fi.", s.mesaj); assertEquals(2, s.pasi)
        assertEquals(listOf("ecran.citeste", "aplicatie.deschide", "ecran.apasa"), facute)
        assertEquals(listOf("Deschid Setări", "Apăs pe elementul 1"), anuntate)
        assertTrue(cereri.last().contains("Deschid Setări → făcut")); assertTrue(cereri.last().contains("0 | buton | Wi-Fi pornit"))
    }

    @Test fun seOpresteLaAplicatiaDeBaniSiLaRefuz() = runBlocking {
        var s = AgentTelefon.ruleaza("x", { error("nu trebuia întrebat") }, { rau("blocat") })
        assertFalse(s.reusit); assertEquals("mesaj-blocat", s.mesaj); assertEquals(0, s.pasi)
        for (cod in listOf("blocat", "refuzat", "ecran-blocat")) {
            var n = 0
            s = AgentTelefon.ruleaza("x", { "{\"actiune\":\"ecran.apasa\",\"i\":0}" }, { p -> if (p.getString("actiune") == "ecran.citeste") bun(ecran("a")) else { n++; rau(cod) } })
            assertFalse(s.reusit); assertEquals("mesaj-$cod", s.mesaj); assertEquals(1, n)
        }
        // După un pas care a dus într-o aplicație blocată, ecranul nu se mai citește și bucla se oprește.
        s = AgentTelefon.ruleaza("x", { "{\"actiune\":\"ecran.apasa\",\"i\":0}" }, { p -> if (p.getString("actiune") == "ecran.citeste") bun(ecran("a")) else JSONObject().put("ok", true).put("ecranNecitit", "aplicație de bani") })
        assertFalse(s.reusit); assertEquals("aplicație de bani", s.mesaj)
    }

    @Test fun nuMergeLaNesfarsit() = runBlocking {
        // același pas, același ecran
        var n = 0
        var s = AgentTelefon.ruleaza("x", { "{\"actiune\":\"ecran.apasa\",\"i\":0}" }, { p -> if (p.getString("actiune") != "ecran.citeste") n++; bun(ecran("a")) })
        assertFalse(s.reusit); assertEquals(2, n)
        // ecranul se tot schimbă: se oprește la limita de pași
        var k = 0
        s = AgentTelefon.ruleaza("x", { "{\"actiune\":\"ecran.deruleaza\",\"directie\":\"jos\"}" }, { bun(ecran("e" + k++)) }, maxPasi = 5)
        assertFalse(s.reusit); assertEquals(5, s.pasi)
        // răspunsuri fără niciun pas valid
        s = AgentTelefon.ruleaza("x", { "nu știu" }, { bun(ecran("a")) })
        assertFalse(s.reusit); assertEquals(0, s.pasi)
        // oprit de om
        s = AgentTelefon.ruleaza("x", { "{\"actiune\":\"ecran.inapoi\"}" }, { bun(ecran("a")) }, oprit = { true })
        assertEquals("Oprit de tine.", s.mesaj)
    }

    @Test fun eroareaObisnuitaNuOpresteBucla() = runBlocking {
        val r = ArrayDeque(listOf("{\"actiune\":\"ecran.apasa\",\"i\":9}", "{\"actiune\":\"gata\"}"))
        val cereri = ArrayList<String>()
        val s = AgentTelefon.ruleaza("x", { cereri.add(it); r.removeFirst() }, { p -> if (p.getString("actiune") == "ecran.citeste") bun(ecran("a")) else rau("lipsa") })
        assertTrue(s.reusit); assertTrue(cereri.last().contains("nu a mers: mesaj-lipsa"))
    }
}
