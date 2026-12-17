package app.jarvis.android.model

import android.content.Context
import app.jarvis.android.nucleu.Triere
import com.google.ai.edge.litertlm.Backend
import com.google.ai.edge.litertlm.Contents
import com.google.ai.edge.litertlm.Conversation
import com.google.ai.edge.litertlm.ConversationConfig
import com.google.ai.edge.litertlm.Engine
import com.google.ai.edge.litertlm.EngineConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext

/**
 * Modelul care rulează în telefon (Gemma 4 prin LiteRT-LM). Se încarcă la prima întrebare din modul offline
 * și se descarcă din memorie când aplicația se întoarce la calculator.
 */
object MotorLocal {
    private val rand = Mutex()
    private var motor: Engine? = null
    private var discutie: Conversation? = null
    @Volatile var peGpu = false
        private set
    @Volatile var incarcat = false
        private set

    private fun porneste(c: Context) {
        if (motor != null) return
        val cale = ModelLocal.fisier(c).path
        // Întâi placa grafică (mai rapidă și cu mai puțină memorie); dacă telefonul nu o duce, procesorul.
        var e: Engine? = null
        try {
            e = Engine(EngineConfig(modelPath = cale, backend = Backend.GPU(), cacheDir = c.cacheDir.path))
            e.initialize(); peGpu = true
        } catch (_: Throwable) {
            try { e?.close() } catch (_: Throwable) {}
            e = Engine(EngineConfig(modelPath = cale, backend = Backend.CPU(), cacheDir = c.cacheDir.path))
            e.initialize(); peGpu = false
        }
        motor = e; incarcat = true
    }

    /**
     * Răspunde la o întrebare, ținând minte discuția din sesiunea offline.
     * @param laBucata primește textul strâns până acum, pe măsură ce se scrie
     */
    suspend fun raspunde(c: Context, intrebare: String, laBucata: (String) -> Unit): String = rand.withLock {
        withContext(Dispatchers.Default) {
            porneste(c.applicationContext)
            val d = discutie ?: motor!!.createConversation(ConversationConfig(systemInstruction = Contents.of(Triere.instructiuni))).also { discutie = it }
            val text = StringBuilder()
            d.sendMessageAsync(intrebare).collect { bucata ->
                text.append(bucata.toString())
                laBucata(text.toString())
            }
            text.toString().trim()
        }
    }

    /**
     * O întrebare de sine stătătoare, cu instrucțiunile ei (pașii buclei de control al telefonului). Nu ține minte nimic.
     * Motorul ține o singură discuție o dată, deci discuția offline de până acum se închide.
     */
    suspend fun intreaba(c: Context, sistem: String, text: String): String = rand.withLock {
        withContext(Dispatchers.Default) {
            porneste(c.applicationContext)
            try { discutie?.close() } catch (_: Throwable) {}
            discutie = null
            val d = motor!!.createConversation(ConversationConfig(systemInstruction = Contents.of(sistem)))
            pas = d
            try {
                val b = StringBuilder()
                d.sendMessageAsync(text).collect { b.append(it.toString()) }
                b.toString().trim()
            } finally { pas = null; try { d.close() } catch (_: Throwable) {} }
        }
    }
    @Volatile private var pas: Conversation? = null

    /** Oprește răspunsul în curs. */
    fun opreste() { try { discutie?.cancelProcess() } catch (_: Throwable) {}; try { pas?.cancelProcess() } catch (_: Throwable) {} }

    /** Eliberează memoria. Discuția offline se pierde. */
    suspend fun inchide() = rand.withLock {
        withContext(Dispatchers.Default) {
            try { discutie?.close() } catch (_: Throwable) {}
            try { motor?.close() } catch (_: Throwable) {}
            discutie = null; motor = null; incarcat = false
        }
    }
}
