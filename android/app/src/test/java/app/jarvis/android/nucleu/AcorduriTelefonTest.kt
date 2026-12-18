package app.jarvis.android.nucleu

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class AcorduriTelefonTest {
    private var t = 1_766_000_000_000L

    @Test fun acordulSeDaSeTineMinteSiSeRetrage() {
        val a = AcorduriTelefon { t }
        assertFalse(a.are(AcorduriTelefon.ECRAN))
        a.da(AcorduriTelefon.ECRAN)
        assertTrue(a.are(AcorduriTelefon.ECRAN)); assertEquals(t, a.acord(AcorduriTelefon.ECRAN)?.la)
        val b = AcorduriTelefon.din(a.json()) { t }
        assertTrue(b.are(AcorduriTelefon.ECRAN)); assertEquals(t, b.acord(AcorduriTelefon.ECRAN)?.la)
        b.retrage(AcorduriTelefon.ECRAN); assertFalse(b.are(AcorduriTelefon.ECRAN)); assertNull(b.acord(AcorduriTelefon.ECRAN))
    }

    @Test(expected = IllegalArgumentException::class) fun unAcordNecunoscutERefuzat() { AcorduriTelefon { t }.da("totul") }

    @Test fun ceEStricatVechiSauNecunoscutNuTine() {
        assertTrue(AcorduriTelefon.din("stricat").toate().isEmpty())
        assertTrue(AcorduriTelefon.din(null).toate().isEmpty())
        val a = AcorduriTelefon.din("""{"ecran":{"la":5,"versiune":0},"altceva":{"la":5,"versiune":1},"microfon":{"versiune":1}}""")
        assertFalse("textul s-a schimbat de atunci: se cere din nou", a.are(AcorduriTelefon.ECRAN))
        assertEquals(setOf(AcorduriTelefon.ECRAN), a.toate().keys)
    }

    @Test fun fiecareAccesAreDezvaluireaLui() {
        assertEquals(AcorduriTelefon.FELURI.toSet(), AcorduriTelefon.DEZVALUIRI.keys)
        for ((fel, d) in AcorduriTelefon.DEZVALUIRI) {
            assertTrue(fel, d.titlu.isNotBlank() && d.text.length > 80)
            assertTrue("$fel: spune cum se retrage", d.text.contains("Setări"))
        }
        // Cerința Google: textul pentru Accesibilitate numește API-ul, datele și scopul.
        val e = AcorduriTelefon.DEZVALUIRI.getValue(AcorduriTelefon.ECRAN).text
        assertTrue(e.contains("AccessibilityService")); assertTrue(e.contains("ce e pe ecran")); assertTrue(e.contains("acordul tău"))
    }
}
