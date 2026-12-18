package app.jarvis.android.nucleu

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SecreteRiscTest {
    @Test fun nuScrieCoduriSiCarduri() {
        for (t in listOf("1234", "123456", "12 34 56", "00000000", "4111 1111 1111 1111", "4111111111111111", "5500-0000-0000-0004",
            "cardul meu e 4111 1111 1111 1111 exp 12/27")) assertNotNull(t, Secrete.motiv(t))
    }

    @Test fun textulObisnuitTrece() {
        for (t in listOf("Salut, ajung în 10 minute", "Ne vedem la 18:30", "0722 123 456", "+40711222333", "123", "Strada Lungă 12, ap. 3",
            "1234 5678 9012 3456" /* nu trece verificarea Luhn */, "anul 2026 a fost bun", "")) assertNull(t, Secrete.motiv(t))
    }

    @Test fun luhn() {
        assertTrue(Secrete.luhn("4111111111111111")); assertTrue(Secrete.luhn("79927398713"))
        assertFalse(Secrete.luhn("4111111111111112")); assertFalse(Secrete.luhn("")); assertFalse(Secrete.luhn("41a1"))
    }

    @Test fun campuriSensibile() {
        assertTrue(Secrete.campSensibil(null, null, null, true))
        assertTrue(Secrete.campSensibil("Parolă", null, null, false))
        assertTrue(Secrete.campSensibil("Introdu codul PIN", null, null, false))
        assertTrue(Secrete.campSensibil(null, "com.app:id/card_number", null, false))
        assertTrue(Secrete.campSensibil(null, "com.app:id/et_cvv", null, false))
        assertTrue(Secrete.campSensibil(null, null, "Cod de verificare", false))
        assertTrue(Secrete.campSensibil("OTP", null, null, false))
        assertTrue(Secrete.campSensibil("Password", null, null, false))
        assertFalse(Secrete.campSensibil("Mesaj", "com.whatsapp:id/entry", null, false))
        assertFalse(Secrete.campSensibil("Caută", null, null, false))
        assertFalse(Secrete.campSensibil(null, null, null, false))
    }

    @Test fun mascare() {
        assertEquals("Codul tău este ••••", Mascare.text("Codul tău este 482913"))
        assertEquals("Your verification code: ••••.", Mascare.text("Your verification code: 4829."))
        assertEquals("Card ••••, sold 1.250,00 lei", Mascare.text("Card 4111 1111 1111 1111, sold 1.250,00 lei"))
        assertEquals("Ne vedem la 18:30, pe 2026", Mascare.text("Ne vedem la 18:30, pe 2026"))
        assertEquals("", Mascare.text(null))
    }

    @Test fun apelSmsSiRaspunsulCerMereuAcord() {
        assertTrue(Risc.cereAcord("apel")); assertTrue(Risc.cereAcord("sms")); assertTrue(Risc.cereAcord("notificare.raspunde"))
    }

    @Test fun butoaneCareTrimitStergSauPlatesc() {
        for (e in listOf("Trimite", "Send", "Șterge", "Delete", "Plătește", "Pay now", "Cumpără acum", "Postează", "Publică", "Dezinstalează",
            "Confirmă comanda", "Accept", "Permite", "Allow", "Instalează", "Șterge tot", "Transferă", "Sign out", "Abonează-te", "Răspunde",
            "Blocare ecran", "Schimbă parola", "Amprente", "Administrator dispozitiv", "Resetare la setările din fabrică", "Depanare USB"))
            assertTrue(e, Risc.cereAcord("ecran.apasa", e))
    }

    @Test fun butoaneNevinovate() {
        for (e in listOf("Caută", "Înapoi", "Setări", "Wi-Fi", "Deschide", "Chaturi", "Ion Popescu", "Următorul", "Meniu", "Redare", "Pauză", "Postări", "Vezi mai mult"))
            assertFalse(e, Risc.cereAcord("ecran.apasa", e))
    }

    @Test fun butonFaraNumeSauPeCoordonateCereAcord() {
        assertTrue(Risc.cereAcord("ecran.apasa", null)); assertTrue(Risc.cereAcord("ecran.apasa", "  "))
        assertTrue(Risc.cereAcord("ecran.apasa", "Caută", prinCoordonate = true))
    }

    @Test fun setarileDeSecuritateCerAcord() {
        for (s in listOf("securitate", "blocare", "biometrie", "conturi", "accesibilitate", "aplicatii-necunoscute", "dezvoltator", "vpn"))
            assertTrue(s, Risc.cereAcord("setare.deschide", setare = s))
        for (s in listOf("wifi", "bluetooth", "sunet", "ecran", "baterie")) assertFalse(s, Risc.cereAcord("setare.deschide", setare = s))
    }

    @Test fun cititulNuCereAcord() {
        for (a in listOf("ecran.citeste", "notificari.citeste", "ecran.deruleaza", "alarma.pune", "lanterna", "volum", "aplicatie.deschide", "telefon.info"))
            assertFalse(a, Risc.cereAcord(a))
    }

    @Test fun enterCereAcordInAfaraCautarii() {
        for (c in listOf("Mesaj", "entry", "Scrie un mesaj", "", "comentariu")) assertTrue(c, Risc.cereAcord("ecran.tasta", c))
        for (c in listOf("Caută", "search_src_text", "Căutare în setări")) assertFalse(c, Risc.cereAcord("ecran.tasta", c))
        // R9: în bara de adrese Enter deschide o adresă care poate duce afară ce s-a citit: cere acord, ca și scrisul acolo.
        for (c in listOf("Search or type URL", "url_bar", "Introdu adresa")) { assertTrue(c, Risc.cereAcord("ecran.tasta", c)); assertTrue(c, Risc.cereAcord("ecran.scrie", c)) }
        assertFalse(Risc.cereAcord("ecran.scrie", "Scrie un mesaj"))
        assertTrue(Risc.cereAcord("ecran.apasa-lung", "Șterge")); assertFalse(Risc.cereAcord("ecran.apasa-lung", "Poza 3"))
    }

    @Test fun listeleSeLeaga() {
        assertTrue(Risc.cunoscute.containsAll(Risc.mereu)); assertTrue(Risc.cunoscute.containsAll(Risc.peEcran))
        for (a in Risc.cunoscute) assertTrue(Risc.titlu(a).isNotBlank())
    }
}
