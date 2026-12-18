package app.jarvis.android.nucleu

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** R10: cheile legăturii stau criptate, cu cheia în Keystore. Pe calculator, cheia de probă ține locul celei din Keystore. */
class SeifCheiTest {
    private class CifruProba(val cheie: SecretKey = KeyGenerator.getInstance("AES").apply { init(256) }.generateKey()) : SeifChei.Cifru {
        override fun cripteaza(date: ByteArray): ByteArray {
            val iv = ByteArray(12).also { SecureRandom().nextBytes(it) }
            val c = Cipher.getInstance("AES/GCM/NoPadding"); c.init(Cipher.ENCRYPT_MODE, cheie, GCMParameterSpec(128, iv))
            return iv + c.doFinal(date)
        }
        override fun decripteaza(date: ByteArray): ByteArray {
            val c = Cipher.getInstance("AES/GCM/NoPadding"); c.init(Cipher.DECRYPT_MODE, cheie, GCMParameterSpec(128, date, 0, 12))
            return c.doFinal(date, 12, date.size - 12)
        }
    }
    private class DepozitProba : SeifChei.Depozit {
        val m = HashMap<String, String>()
        override fun citeste(k: String) = m[k]
        override fun scrie(k: String, v: String) { m[k] = v }
        override fun sterge(k: String) { m.remove(k) }
    }
    private val LEGATURA = """{"v":1,"canal":"abc","tok":"t0k","kTP":"cheie-secreta-tp","kPT":"cheie-secreta-pt"}"""

    @Test fun r10_cheileSePastreazaSiSeCitescInapoi_darPeDiscStauDoarCriptate() {
        val d = DepozitProba(); val s = SeifChei(d, CifruProba())
        assertEquals(SeifChei.Citire.Lipsa, s.citeste("legatura"))
        s.scrie("legatura", LEGATURA)
        assertEquals(SeifChei.Citire.Gasit(LEGATURA), s.citeste("legatura"))
        val pePisc = d.m.values.joinToString()
        assertTrue(pePisc.startsWith(SeifChei.VERSIUNE))
        for (bucata in listOf("cheie-secreta", "t0k", "canal", "abc")) assertFalse(bucata, pePisc.contains(bucata))
        // Aceeași legătură scrisă de două ori arată altfel pe disc (IV nou de fiecare dată).
        val prima = d.m.values.first(); s.scrie("legatura", LEGATURA); assertFalse(prima == d.m.values.first())
        s.sterge("legatura"); assertEquals(SeifChei.Citire.Lipsa, s.citeste("legatura")); assertTrue(d.m.isEmpty())
    }

    @Test fun r10_altaCheieSauTextSchimbat_nuDauNimic_siSeSterge() {
        val d = DepozitProba(); SeifChei(d, CifruProba()).scrie("legatura", LEGATURA)
        // Cheia din Keystore s-a pierdut (telefon restaurat, aplicație reinstalată): textul nu se mai poate citi, deci telefonul se leagă din nou.
        assertEquals(SeifChei.Citire.Stricat, SeifChei(d, CifruProba()).citeste("legatura")); assertTrue(d.m.isEmpty())
        // Un octet schimbat pe disc: GCM îl prinde.
        val c = CifruProba(); val s = SeifChei(d, c); s.scrie("legatura", LEGATURA)
        val k = d.m.keys.first(); val v = d.m[k]!!; val b = java.util.Base64.getDecoder().decode(v.removePrefix(SeifChei.VERSIUNE)); b[b.size - 1] = (b[b.size - 1].toInt() xor 1).toByte()
        d.m[k] = SeifChei.VERSIUNE + java.util.Base64.getEncoder().encodeToString(b)
        assertEquals(SeifChei.Citire.Stricat, s.citeste("legatura"))
        // Un text pus de altcineva, necriptat, nu e luat drept legătură.
        d.m[k] = LEGATURA; assertEquals(SeifChei.Citire.Stricat, s.citeste("legatura"))
    }

    @Test fun r10_paginaPoatePuneInSeifDoarLegatura_siNuOrice() {
        val s = SeifChei(DepozitProba(), CifruProba())
        for (n in listOf("altceva", "../legatura", "", "LEGATURA")) try { s.scrie(n, "x"); fail(n) } catch (_: IllegalArgumentException) {}
        try { s.scrie("legatura", "x".repeat(SeifChei.MAX + 1)); fail("prea lung") } catch (_: IllegalArgumentException) {}
        try { s.citeste("altceva"); fail() } catch (_: IllegalArgumentException) {}
        assertNull((s.citeste("legatura") as? SeifChei.Citire.Gasit)?.text)
    }
}
