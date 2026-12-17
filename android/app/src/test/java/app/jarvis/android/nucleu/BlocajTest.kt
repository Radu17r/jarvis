package app.jarvis.android.nucleu

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class BlocajTest {
    @Test fun banciRomanesti() {
        for (p in listOf(
            "ro.btrl.mobile", "ro.btrl.pay", "ro.bcr.georgego", "ro.brd.youbrd", "com.brd.mybrdmobile",
            "ro.ing.mobile.banking.android.activity", "ro.raiffeisen.smartmobile", "ro.cec.mobile.banking",
            "eu.unicredit.mobile.ro", "com.garantibank.cepsubesiro", "ro.librabank.mobile", "ro.firstbank.app",
            "ro.otpbank.smartbank", "ro.alphabank.mybank", "ro.saltbank.app", "ro.btrl.altceva.nou",
        )) assertEquals(p, Blocaj.Motiv.FINANCIAR, Blocaj.motiv(p))
    }

    @Test fun platiSiPortofele() {
        for (p in listOf(
            "com.revolut.revolut", "com.revolut.business", "com.paypal.android.p2pmobile", "com.transferwise.android",
            "com.google.android.apps.walletnfcrel", "com.google.android.apps.nbu.paisa.user",
            "com.samsung.android.spay", "com.samsung.android.spayfw", "com.samsung.android.samsungpay.gear",
            "de.number26.android", "com.squareup.cash", "com.venmo", "ro.netopia.mobilpay", "com.klarna.app",
        )) assertEquals(p, Blocaj.Motiv.FINANCIAR, Blocaj.motiv(p))
    }

    @Test fun cryptoSiBrokeri() {
        for (p in listOf(
            "com.binance.dev", "com.coinbase.android", "io.metamask", "com.wallet.crypto.trustapp", "com.kraken.trade",
            "co.mona.android", "com.bybit.app", "com.ledger.live", "com.etoro.openbook", "com.avuscapital.trading212",
            "com.xtb.xmobile2", "com.robinhood.android", "ro.tradeville", "com.binance.us",
        )) assertEquals(p, Blocaj.Motiv.FINANCIAR, Blocaj.motiv(p))
    }

    @Test fun paroleSiCoduri() {
        for (p in listOf(
            "com.google.android.apps.authenticator2", "com.azure.authenticator", "com.authy.authy", "com.x8bit.bitwarden",
            "com.agilebits.onepassword", "com.lastpass.lpandroid", "com.samsung.android.samsungpass", "org.fedorahosted.freeotp",
        )) assertEquals(p, Blocaj.Motiv.SECRETE, Blocaj.motiv(p))
        assertEquals(Blocaj.Motiv.SECRETE, Blocaj.motiv("org.exemplu.authenticator.pro"))
    }

    @Test fun ecraneDeSistem() {
        for (p in listOf("com.android.permissioncontroller", "com.google.android.packageinstaller", "com.android.vending"))
            assertEquals(p, Blocaj.Motiv.SISTEM, Blocaj.motiv(p))
    }

    @Test fun necunoscuteDarCuNumeDeBani() {
        // Aplicații care nu sunt în listă, dar al căror nume le trădează.
        for (p in listOf(
            "com.mybank.app", "com.nouabanca.mobile", "md.maib.bank", "com.example.mobilebanking", "com.super.wallet",
            "io.newcrypto.app", "com.shop.pay", "com.foo.gpay", "com.x.payments", "org.bitcoin.wallet", "com.acme.trading",
            "com.acme.investitii", "com.acme.moneymanager", "hu.otp.mobile", "com.bank.x", "com.cryptoexchange.pro",
        )) assertTrue(p, Blocaj.esteBlocat(p))
    }

    @Test fun dupaEticheta() {
        assertTrue(Blocaj.esteBlocat("com.necunoscut.abc", "Banca Mea"))
        assertTrue(Blocaj.esteBlocat("com.necunoscut.abc", "BT Pay"))
        assertTrue(Blocaj.esteBlocat("com.necunoscut.abc", "Portofel"))
        assertTrue(Blocaj.esteBlocat("com.necunoscut.abc", "Smart Wallet"))
        assertEquals(Blocaj.Motiv.SECRETE, Blocaj.motiv("com.necunoscut.abc", "Authenticator"))
        assertFalse(Blocaj.esteBlocat("com.necunoscut.abc", "Google Play Jocuri"))
        assertFalse(Blocaj.esteBlocat("com.necunoscut.abc", "Display"))
    }

    @Test fun dupaCategorie() {
        assertTrue(Blocaj.esteBlocat("com.necunoscut.abc", null, "FINANCE"))
        assertTrue(Blocaj.esteBlocat("com.necunoscut.abc", null, "finance"))
        assertFalse(Blocaj.esteBlocat("com.necunoscut.abc", null, "PRODUCTIVITY"))
    }

    @Test fun aplicatiiObisnuiteRamanLibere() {
        for (p in listOf(
            "com.whatsapp", "com.google.android.youtube", "com.google.android.apps.maps", "com.android.settings",
            "com.sec.android.app.launcher", "com.google.android.apps.photos", "com.spotify.music", "com.android.chrome",
            "com.google.android.gm", "com.samsung.android.messaging", "com.samsung.android.dialer", "com.google.android.play.games",
            "com.instagram.android", "com.zhiliaoapp.musically", "com.booking", "ro.emag.android", "com.netflix.mediaclient",
            "com.google.android.deskclock", "com.sec.android.app.clockpackage", "com.samsung.android.calendar", "app.jarvis.android",
            "com.android.systemui", "com.google.android.googlequicksearchbox", "org.telegram.messenger", "com.waze",
            "com.sec.android.gallery3d", "com.samsung.android.app.notes", "com.display.settings", "ro.ingineri.app",
        )) assertNull(p, Blocaj.motiv(p))
    }

    @Test fun valoriGoale() {
        assertNull(Blocaj.motiv(null)); assertNull(Blocaj.motiv("")); assertNull(Blocaj.motiv("  "))
        assertFalse(Blocaj.vreunulBlocat(listOf(null, "com.whatsapp")))
    }

    @Test fun oSinguraFereastraBlocataBlocheazaTot() {
        // Ecran împărțit: WhatsApp sus, banca jos. Jarvis nu citește nimic.
        assertTrue(Blocaj.vreunulBlocat(listOf("com.whatsapp", "ro.bcr.georgego")))
    }

    @Test fun litereMari() {
        assertTrue(Blocaj.esteBlocat("COM.REVOLUT.REVOLUT"))
        assertTrue(Blocaj.esteBlocat("com.Plus500"))
        assertTrue(Blocaj.esteBlocat("com.plus500"))
    }

    @Test fun fiecareMotivAreMesaj() { for (m in Blocaj.Motiv.values()) assertTrue(Blocaj.mesaj(m).isNotBlank()) }
}
