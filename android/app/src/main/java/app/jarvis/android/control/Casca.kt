package app.jarvis.android.control

import android.content.Context
import android.media.AudioDeviceCallback
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.os.Handler
import android.os.Looper
import app.jarvis.android.Aplicatie
import app.jarvis.android.nucleu.ModCasca

/**
 * Urmărește căștile: la conectare și la deconectare spune paginii `{ ev:'casca', conectat, automat }`.
 * Pagina (casca.mjs) pornește sau oprește modul cască pe calculator doar dacă omul a pornit „Modul cască automat” în ecranul telefonului.
 * Nu ascultă nimic și nu schimbă sunetul: doar citește ce ieșiri audio sunt conectate.
 */
class Casca(private val ctx: Context, private val laSchimbare: (Boolean) -> Unit) {
    private val am = ctx.getSystemService(AudioManager::class.java)
    private var ultim: Boolean? = null
    @Volatile var conectat = false
        private set

    private val cb = object : AudioDeviceCallback() {
        override fun onAudioDevicesAdded(d: Array<out AudioDeviceInfo>?) = verifica()
        override fun onAudioDevicesRemoved(d: Array<out AudioDeviceInfo>?) = verifica()
    }

    fun porneste() { verifica(); try { am?.registerAudioDeviceCallback(cb, Handler(Looper.getMainLooper())) } catch (_: Exception) {} }
    fun opreste() { try { am?.unregisterAudioDeviceCallback(cb) } catch (_: Exception) {} }

    private fun verifica() {
        val c = ModCasca.conectat(am?.getDevices(AudioManager.GET_DEVICES_OUTPUTS)?.map { it.type } ?: emptyList())
        conectat = c
        ModCasca.schimbare(ultim, c)?.let { ultim = it; laSchimbare(it) }
    }

    companion object {
        const val K_AUTOMAT = "casca_automat"
        fun automat(c: Context): Boolean = Aplicatie.setari(c).getBoolean(K_AUTOMAT, false)
        fun puneAutomat(c: Context, v: Boolean) { Aplicatie.setari(c).edit().putBoolean(K_AUTOMAT, v).apply() }
    }
}
