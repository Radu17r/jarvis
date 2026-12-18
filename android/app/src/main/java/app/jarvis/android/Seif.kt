package app.jarvis.android

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import app.jarvis.android.nucleu.SeifChei
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * R10: seiful din aplicație. Cheia AES-256 e generată în Android Keystore (pe telefoanele cu cip de securitate, în el) și nu poate fi citită de nimeni,
 * nici de aplicație; pe disc, în preferințele aplicației (fără copii de siguranță, vezi fara_copii.xml), stă doar textul criptat.
 */
object Seif {
    private const val ALIAS = "jarvis-legatura-v1"
    private const val IV = 12

    private object CifruKeystore : SeifChei.Cifru {
        private fun cheie(): SecretKey {
            val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
            (ks.getKey(ALIAS, null) as? SecretKey)?.let { return it }
            val g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
            g.init(KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256).setRandomizedEncryptionRequired(true).build())
            return g.generateKey()
        }
        override fun cripteaza(date: ByteArray): ByteArray {
            val c = Cipher.getInstance("AES/GCM/NoPadding"); c.init(Cipher.ENCRYPT_MODE, cheie())
            return c.iv + c.doFinal(date)
        }
        override fun decripteaza(date: ByteArray): ByteArray {
            require(date.size > IV)
            val c = Cipher.getInstance("AES/GCM/NoPadding"); c.init(Cipher.DECRYPT_MODE, cheie(), GCMParameterSpec(128, date, 0, IV))
            return c.doFinal(date, IV, date.size - IV)
        }
    }

    private class DepozitPreferinte(c: Context) : SeifChei.Depozit {
        private val p = c.getSharedPreferences("jarvis_seif", Context.MODE_PRIVATE)
        override fun citeste(k: String): String? = p.getString(k, null)
        override fun scrie(k: String, v: String) { p.edit().putString(k, v).commit() }
        override fun sterge(k: String) { p.edit().remove(k).commit() }
    }

    fun pentru(c: Context): SeifChei = SeifChei(DepozitPreferinte(c.applicationContext), CifruKeystore)

    /** „Șterge datele de pe telefon”: textul criptat și cheia din Keystore. */
    fun uitaTot(c: Context) {
        try { c.applicationContext.getSharedPreferences("jarvis_seif", Context.MODE_PRIVATE).edit().clear().commit() } catch (_: Exception) {}
        try { KeyStore.getInstance("AndroidKeyStore").apply { load(null) }.deleteEntry(ALIAS) } catch (_: Exception) {}
    }
}
