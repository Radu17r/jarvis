package app.jarvis.android.nucleu

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ComenziTest {
    private fun a(t: String) = ComenziLocale.citeste(t)?.optString("actiune")

    @Test fun aplicatii() {
        val c = ComenziLocale.citeste("Deschide WhatsApp")!!
        assertEquals("aplicatie.deschide", c.getString("actiune")); assertEquals("whatsapp", c.getString("nume"))
        assertEquals("camera", ComenziLocale.citeste("pornește aplicația Camera.")!!.getString("nume"))
        assertEquals("aplicatie.inchide", a("închide aplicația"))
    }

    @Test fun alarme() {
        var c = ComenziLocale.citeste("Pune alarma la 7")!!
        assertEquals("alarma.pune", c.getString("actiune")); assertEquals(7, c.getInt("ora")); assertEquals(0, c.getInt("minut"))
        c = ComenziLocale.citeste("trezește-mă la 6:45")!!; assertEquals(6, c.getInt("ora")); assertEquals(45, c.getInt("minut"))
        c = ComenziLocale.citeste("alarmă la 7 și jumătate seara")!!; assertEquals(19, c.getInt("ora")); assertEquals(30, c.getInt("minut"))
        assertNull(ComenziLocale.citeste("alarma la 27"))
        assertEquals("alarme.arata", a("arată alarmele mele, ce alarme am"))
    }

    @Test fun cronometru() {
        assertEquals(300, ComenziLocale.citeste("cronometru de 5 minute")!!.getInt("secunde"))
        assertEquals(5400, ComenziLocale.citeste("timer 1 ora 30 minute")!!.getInt("secunde"))
        assertEquals(45, ComenziLocale.citeste("pune un cronometru de 45 secunde")!!.getInt("secunde"))
        assertNull(ComenziLocale.citeste("cronometru"))
    }

    @Test fun lanternaVolumNotificari() {
        assertTrue(ComenziLocale.citeste("aprinde lanterna")!!.getBoolean("pornit"))
        assertFalse(ComenziLocale.citeste("stinge lanterna")!!.getBoolean("pornit"))
        assertEquals(40, ComenziLocale.citeste("volum la 40%")!!.getInt("nivel"))
        assertEquals(1, ComenziLocale.citeste("dă volumul mai tare")!!.getInt("pas"))
        assertEquals("notificari.citeste", a("ce notificări am?"))
        assertEquals("ecran.citeste", a("ce e pe ecran"))
        assertEquals("ecran.inapoi", a("Înapoi")); assertEquals("ecran.acasa", a("acasă"))
        assertEquals("verificare.deschide", a("verifică telefonul")); assertEquals("telefon.info", a("câtă baterie am"))
    }

    @Test fun setari() {
        assertEquals("wifi", ComenziLocale.citeste("deschide setările wifi")!!.getString("care"))
        assertEquals("bluetooth", ComenziLocale.citeste("pornește bluetooth")!!.getString("care"))
        assertEquals("setari", ComenziLocale.citeste("setări")!!.getString("care"))
    }

    @Test fun apelSiSms() {
        val c = ComenziLocale.citeste("sună la 0722 123 456")!!
        assertEquals("apel", c.getString("actiune")); assertEquals("0722123456", c.getString("numar"))
        val s = ComenziLocale.citeste("Trimite sms la 0722123456: Ajung în zece minute, Șerban")!!
        assertEquals("sms", s.getString("actiune")); assertEquals("0722123456", s.getString("numar")); assertEquals("Ajung în zece minute, Șerban", s.getString("text"))
        assertNull(ComenziLocale.citeste("sună-l pe Mihai")) // fără număr nu ghicim
    }

    @Test fun intrebarileObisnuiteNuSuntComenzi() {
        for (t in listOf("Cât face 12 ori 14?", "Scrie-mi o urare de ziua lui Andrei", "Ce înseamnă ISO la aparatul foto?", "", "Rezumă-mi ideea asta în două rânduri"))
            assertNull(t, ComenziLocale.citeste(t))
    }

    @Test fun triere() {
        for (t in listOf("Ce e-mailuri noi am?", "Cum stă proiectul Alfa?", "Cum e vremea mâine la Cluj?", "Verifică site-ul", "Caută pe internet prețul la DJI", "Deschide secvența în Premiere"))
            assertTrue(t, Triere.areNevoieDePc(t))
        for (t in listOf("Cât face 12 ori 14?", "Dă-mi trei idei de titlu pentru un reel", "Tradu în engleză: mulțumesc frumos"))
            assertFalse(t, Triere.areNevoieDePc(t))
        assertTrue(Triere.modelulCerePc("[PC]")); assertTrue(Triere.modelulCerePc("  [PC] nu pot")); assertFalse(Triere.modelulCerePc("Sigur, uite:"))
        assertTrue(Triere.instructiuni.contains(Triere.SEMN_PC))
    }

    @Test fun formulare() {
        assertEquals("Am pus alarma la 07:00.", Formulare.text(JSONObject().put("actiune", "alarma.pune"), JSONObject().put("ok", true).put("ora", "07:00")))
        assertEquals("Am pornit cronometrul: 5 min.", Formulare.text(JSONObject().put("actiune", "cronometru.pune"), JSONObject().put("ok", true).put("secunde", 300)))
        assertEquals("Nu ai notificări.", Formulare.text(JSONObject().put("actiune", "notificari.citeste"), JSONObject().put("ok", true)))
        assertEquals("Aici e o aplicație de bani. Nu citesc și nu fac nimic în ea.",
            Formulare.text(JSONObject().put("actiune", "ecran.citeste"), JSONObject().put("ok", false).put("cod", "blocat").put("mesaj", Blocaj.mesaj(Blocaj.Motiv.FINANCIAR))))
    }

    @Test fun fiecareComandaLocalaEOActiuneCunoscuta() {
        for (t in listOf("deschide whatsapp", "alarma la 7", "cronometru 5 minute", "aprinde lanterna", "volum la 30", "ce notificari am", "ce e pe ecran",
            "inapoi", "acasa", "suna la 0722123456", "trimite sms la 0722123456: salut", "setari wifi", "inchide", "nu deranja", "verifica telefonul", "cata baterie am", "deruleaza in jos"))
            assertTrue(t, a(t) in Risc.cunoscute)
    }
}
