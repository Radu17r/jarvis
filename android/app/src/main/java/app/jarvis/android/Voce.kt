package app.jarvis.android

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import org.json.JSONObject
import java.util.Locale

/**
 * Vocea și urechea telefonului, puse la dispoziția paginii. WebView nu are vocea și recunoașterea din browser,
 * așa că pagina primește aceleași funcții, făcute de Android.
 */
class Voce(private val act: Activity, private val eveniment: (JSONObject) -> Unit) {
    private val principal = Handler(Looper.getMainLooper())
    private var tts: TextToSpeech? = null
    private var areRomana: Boolean? = null
    private var rec: SpeechRecognizer? = null
    private var ascult = 0
    private var asteaptaPermisiunea: (() -> Unit)? = null

    fun porneste() {
        tts = TextToSpeech(act.applicationContext) { stare ->
            val t = tts
            if (stare == TextToSpeech.SUCCESS && t != null) {
                val r = try { t.setLanguage(Locale.forLanguageTag("ro-RO")) } catch (_: Exception) { TextToSpeech.LANG_NOT_SUPPORTED }
                areRomana = r >= TextToSpeech.LANG_AVAILABLE
                t.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                    private fun spune(id: String?, faza: String) { id?.toIntOrNull()?.let { eveniment(JSONObject().put("ev", "tts").put("id", it).put("faza", faza)) } }
                    override fun onStart(id: String?) = spune(id, "start")
                    override fun onDone(id: String?) = spune(id, "gata")
                    @Deprecated("vechi") override fun onError(id: String?) = spune(id, "eroare")
                    override fun onError(id: String?, cod: Int) = spune(id, "eroare")
                    override fun onStop(id: String?, intrerupt: Boolean) = spune(id, "gata")
                    override fun onRangeStart(id: String?, start: Int, end: Int, frame: Int) = spune(id, "cuvant")
                })
            } else areRomana = false
            anuntaVoci()
        }
    }

    /** Spune paginii dacă telefonul are voce românească. */
    fun anuntaVoci() { areRomana?.let { eveniment(JSONObject().put("ev", "tts-voci").put("are", it)) } }

    fun spune(id: Int, text: String, viteza: Float) {
        val t = tts
        if (t == null || areRomana != true || text.isBlank()) { eveniment(JSONObject().put("ev", "tts").put("id", id).put("faza", "eroare")); return }
        t.setSpeechRate(viteza.coerceIn(0.5f, 2f))
        t.speak(text.take(3900), TextToSpeech.QUEUE_ADD, Bundle(), id.toString())
    }

    fun taci() { try { tts?.stop() } catch (_: Exception) {} }

    /* ---------- Recunoașterea vorbirii ---------- */

    private fun asr(id: Int, faza: String, text: String? = null, cod: String? = null) =
        eveniment(JSONObject().put("ev", "asr").put("id", id).put("faza", faza).also { if (text != null) it.put("text", text); if (cod != null) it.put("cod", cod) })

    fun asculta(id: Int, limba: String, partial: Boolean, indicii: List<String> = emptyList()) {
        if (act.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            asteaptaPermisiunea = { asculta(id, limba, partial, indicii) }
            act.requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), CERERE_MICROFON)
            return
        }
        if (!SpeechRecognizer.isRecognitionAvailable(act)) { asr(id, "eroare", cod = "service-not-allowed"); asr(id, "gata"); return }
        inchideRec()
        ascult = id
        val r = SpeechRecognizer.createSpeechRecognizer(act)
        rec = r
        r.setRecognitionListener(object : RecognitionListener {
            private fun primul(b: Bundle?) = b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull().orEmpty()
            private fun gata() { if (ascult == id) { ascult = 0; inchideRec() }; asr(id, "gata") }
            override fun onReadyForSpeech(p: Bundle?) = asr(id, "start")
            override fun onPartialResults(p: Bundle?) { val t = primul(p); if (t.isNotEmpty()) asr(id, "partial", t) }
            override fun onResults(p: Bundle?) { val t = primul(p); if (t.isNotEmpty()) asr(id, "final", t); gata() }
            override fun onError(cod: Int) {
                val c = when (cod) {
                    SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "not-allowed"
                    SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT, SpeechRecognizer.ERROR_SERVER -> "network"
                    SpeechRecognizer.ERROR_AUDIO -> "audio-capture"
                    SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "no-speech"
                    else -> "aborted"
                }
                asr(id, "eroare", cod = c); gata()
            }
            override fun onBeginningOfSpeech() {}
            override fun onRmsChanged(v: Float) {}
            override fun onBufferReceived(b: ByteArray?) {}
            override fun onEndOfSpeech() {}
            override fun onEvent(t: Int, p: Bundle?) {}
        })
        val cerere = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, limba).putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, limba)
            .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, partial).putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
            // Tăcerea după care telefonul încheie singur (unele servicii de voce o ignoră; pagina oprește oricum mai devreme, după sens: router.mjs).
            // Ca Int: serviciul de voce Google le citește cu getInt și ignoră un Long (văzut în jurnal pe Android 17).
            .putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 700)
            .putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 500)
        if (Build.VERSION.SDK_INT >= 33) {
            // Numele „Jarvis” înaintea altor cuvinte asemănătoare („Charles”) și textul cu punctuație și majuscule, unde serviciul de voce le are.
            // Plus vocabularul personal din setările lui Jarvis (vorbire.hotwords), trimis de pagină. Serviciile care nu știu de indicii îi ignoră.
            cerere.putExtra(RecognizerIntent.EXTRA_BIASING_STRINGS, ArrayList(LinkedHashSet(listOf("Jarvis", "Hei Jarvis", "Jarvis, ce vreme e") + indicii)))
            cerere.putExtra(RecognizerIntent.EXTRA_ENABLE_FORMATTING, RecognizerIntent.FORMATTING_OPTIMIZE_LATENCY)
        }
        r.startListening(cerere)
    }

    /** Răspunsul la cererea de permisiune pentru microfon. */
    fun laPermisiune(cod: Int, date: Boolean) {
        if (cod != CERERE_MICROFON) return
        val f = asteaptaPermisiunea; asteaptaPermisiunea = null
        if (date) f?.invoke()
    }

    fun opresteAscultarea(id: Int) { if (ascult == id) try { rec?.stopListening() } catch (_: Exception) {} }
    fun anuleaza(id: Int) { if (ascult == id) { ascult = 0; inchideRec() } }

    private fun inchideRec() { val r = rec; rec = null; if (r != null) principal.post { try { r.cancel(); r.destroy() } catch (_: Exception) {} } }

    fun inchide() { inchideRec(); try { tts?.shutdown() } catch (_: Exception) {}; tts = null }

    companion object {
        const val CERERE_MICROFON = 41
        /** Indiciile de vocabular venite de la pagină: doar texte scurte, cel mult 100. */
        fun indicii(a: org.json.JSONArray?): List<String> {
            if (a == null) return emptyList()
            val r = ArrayList<String>()
            for (i in 0 until minOf(a.length(), 100)) a.optString(i).trim().takeIf { it.isNotEmpty() && it.length <= 60 }?.let { r.add(it) }
            return r.distinct()
        }
    }
}
