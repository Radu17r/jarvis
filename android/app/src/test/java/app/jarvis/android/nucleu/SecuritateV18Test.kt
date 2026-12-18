package app.jarvis.android.nucleu

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Auditul v1.8: fiecare test e un atac care trebuie oprit (R6–R10). */
class SecuritateV18Test {
    @Test fun r7_confirmarileScurteSiAlteLimbiCerAcord() {
        for (e in listOf("Permiteți", "Acceptați", "Instalați", "Da", "OK", "Continuă", "Continue", "Yes", "Senden", "Envoyer", "Enviar", "Kaufen", "Bestätigen", "Zulassen", "Aprobă"))
            assertTrue(e, Risc.cereAcord("ecran.apasa", e))
    }

    @Test fun r7_peUnButonTreceDoarCeEPeListaSigura() {
        for (e in listOf("Următorul", "Ion Popescu", "Poza 3", "➤", "Gata pentru azi", "Salvează"))
            assertTrue(e, Risc.cereAcord("ecran.apasa", e, clasa = "Button") || e.isBlank())
        assertTrue(Risc.cereAcord("ecran.apasa", "➤", clasa = "ImageButton"))
        for (e in listOf("Înapoi", "Navigate up", "Închide", "Anulează", "Caută", "Meniu", "More options", "Not now"))
            assertFalse(e, Risc.cereAcord("ecran.apasa", e, clasa = "Button"))
        // Elementele care nu sunt butoane (rânduri de listă, chaturi) trec dacă nu au o etichetă riscantă.
        assertFalse(Risc.cereAcord("ecran.apasa", "Ion Popescu", clasa = "ViewGroup"))
        assertTrue(Risc.cereAcord("ecran.apasa", "Trimite", clasa = "ViewGroup"))
        assertTrue(Risc.cereAcord("ecran.apasa", "Permite", clasa = "Switch"))
    }

    @Test fun r6_r9_acordulPeAplicatieCadeDupaOCitireDinAlta() {
        AcordSesiune.uita()
        assertTrue(AcordSesiune.trebuie("com.whatsapp", 0))
        AcordSesiune.aproba("com.whatsapp", 0); AcordSesiune.aproba("com.android.chrome", 0)
        assertFalse(AcordSesiune.trebuie("com.whatsapp", 1000)); assertFalse(AcordSesiune.trebuie("com.android.chrome", 1000))
        // Jarvis citește un mesaj din WhatsApp: primul pas în Chrome cere iar acord (mesajul nu poate duce singur datele pe o adresă).
        AcordSesiune.citit("com.whatsapp")
        assertFalse(AcordSesiune.trebuie("com.whatsapp", 1000)); assertTrue(AcordSesiune.trebuie("com.android.chrome", 1000))
        // Notificările citite fac la fel.
        AcordSesiune.aproba("com.android.chrome", 1000); AcordSesiune.aproba(AcordSesiune.NOTIFICARI, 1000); AcordSesiune.citit(AcordSesiune.NOTIFICARI)
        assertTrue(AcordSesiune.trebuie("com.android.chrome", 2000)); assertTrue(AcordSesiune.trebuie("com.whatsapp", 2000)); assertFalse(AcordSesiune.trebuie(AcordSesiune.NOTIFICARI, 2000))
        // Acordul expiră după un sfert de oră.
        assertTrue(AcordSesiune.trebuie(AcordSesiune.NOTIFICARI, 1000 + AcordSesiune.DURATA))
        AcordSesiune.uita()
    }

    @Test fun r8_blocajulDupaContinut() {
        assertEquals(Blocaj.Motiv.SECRETE, Blocaj.ecranSensibil("com.oarecare", listOf("Utilizator"), areParola = true))
        assertEquals(Blocaj.Motiv.SECRETE, Blocaj.ecranSensibil("com.android.chrome", listOf("Număr card", "CVV", "Data expirării"), areParola = false))
        assertEquals(Blocaj.Motiv.SECRETE, Blocaj.ecranSensibil("com.google.android.apps.messaging", listOf("Codul de verificare este 482913"), areParola = false))
        assertEquals(Blocaj.Motiv.FINANCIAR, Blocaj.ecranSensibil("com.android.chrome", listOf("Bine ai venit"), areParola = false, url = "https://ib.bancatransilvania.ro/login"))
        assertEquals(Blocaj.Motiv.FINANCIAR, Blocaj.ecranSensibil("com.android.chrome", emptyList(), areParola = false, url = "www.paypal.com"))
        assertEquals(Blocaj.Motiv.FINANCIAR, Blocaj.ecranSensibil("org.mozilla.firefox", emptyList(), areParola = false, url = "mybank.example.com"))
        assertEquals(Blocaj.Motiv.SISTEM, Blocaj.ecranSensibil("com.android.settings", listOf("Blocare ecran", "Amprentă"), areParola = false))
        assertNull(Blocaj.ecranSensibil("com.android.chrome", listOf("Rețete de cozonac"), areParola = false, url = "https://www.bucataras.ro/cozonac"))
        assertNull(Blocaj.ecranSensibil("com.whatsapp", listOf("Ion Popescu", "Ne vedem la 5?"), areParola = false))
        assertNull(Blocaj.ecranSensibil("com.android.settings", listOf("Wi-Fi", "Bluetooth"), areParola = false))
    }

    @Test fun r8_listaTaDeBlocajDoarCreste() {
        assertFalse(Blocaj.esteBlocat("ro.aplicatia.mea.de.facturi"))
        Blocaj.adauga(listOf("ro.aplicatia.mea.de.facturi", " "))
        assertTrue(Blocaj.esteBlocat("ro.aplicatia.mea.de.facturi")); assertTrue(Blocaj.esteBlocat("RO.APLICATIA.MEA.DE.FACTURI"))
    }

    @Test fun m21_coduriDespartiteSauCuLitereSuntAscunse() {
        for (t in listOf("G-482913 is your Google verification code", "Codul tău de acces: 482 913", "Ihr Bestätigungscode lautet 482-913", "Your login code: AB12CD", "Kod: 4829"))
            assertFalse(t, Regex("482|AB12CD|4829").containsMatchIn(Mascare.text(t)))
        assertEquals("Ne vedem la 17:30, masa 12", Mascare.text("Ne vedem la 17:30, masa 12"))
    }

    @Test fun r10_adresaNouaSeConfirmaSiSchimbareaAreAvertisment() {
        assertEquals("jarvis.exemplu.ro", Adresa.gazda("https://jarvis.exemplu.ro/#c=abc"))
        assertTrue(Adresa.deConfirmat(null, "https://jarvis.exemplu.ro/#c=abc")!!.contains("jarvis.exemplu.ro"))
        assertNull(Adresa.deConfirmat("https://jarvis.exemplu.ro/", "https://jarvis.exemplu.ro/#c=nou"))
        val m = Adresa.deConfirmat("https://jarvis.exemplu.ro/", "https://site-strain.example/#c=abc")!!
        assertTrue(m.startsWith("Atenție")); assertTrue(m.contains("jarvis.exemplu.ro")); assertTrue(m.contains("site-strain.example"))
        // Un link cu utilizator în adresă nu ascunde gazda adevărată.
        assertNull(Adresa.gazda("https://jarvis.exemplu.ro@rau.example/"))
    }
}
