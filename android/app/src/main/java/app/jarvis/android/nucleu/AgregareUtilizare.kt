package app.jarvis.android.nucleu

import java.time.Instant
import java.time.ZoneId
import java.time.ZonedDateTime
import java.time.temporal.ChronoUnit

/**
 * Din evenimentele de utilizare ale telefonului scoate timpul de ecran pe aplicație, pe zi și pe oră,
 * și de câte ori a fost deschisă fiecare aplicație. Fără Android aici, ca să poată fi testat pe calculator.
 */
object AgregareUtilizare {
    // Codurile din UsageEvents.Event
    const val IN_FATA = 1          // ACTIVITY_RESUMED
    const val IN_SPATE = 2         // ACTIVITY_PAUSED
    const val OPRIT = 23           // ACTIVITY_STOPPED
    const val ECRAN_STINS = 16     // SCREEN_NON_INTERACTIVE
    const val BLOCAT = 17          // KEYGUARD_SHOWN
    const val INCHIDERE = 26       // DEVICE_SHUTDOWN

    data class Eveniment(val pachet: String, val tip: Int, val la: Long)

    class Aplicatie(val pachet: String) {
        var totalMs: Long = 0
        var deschideri: Int = 0
        /** zi (AAAA-LL-ZZ) → 24 de valori, milisecunde pe fiecare oră */
        val peZi: MutableMap<String, LongArray> = sortedMapOf()
    }

    class Rezultat(val aplicatii: Map<String, Aplicatie>) {
        val totalMs: Long get() = aplicatii.values.sumOf { it.totalMs }
        fun peZiTotal(): Map<String, Long> {
            val r = sortedMapOf<String, Long>()
            for (a in aplicatii.values) for ((zi, ore) in a.peZi) r[zi] = (r[zi] ?: 0) + ore.sum()
            return r
        }
        fun peOraTotal(): LongArray {
            val r = LongArray(24)
            for (a in aplicatii.values) for (ore in a.peZi.values) for (h in 0..23) r[h] += ore[h]
            return r
        }
    }

    /** O sesiune fără semn de sfârșit (aplicație omorâtă) nu poate ține mai mult de atât. */
    private const val SESIUNE_MAX = 6 * 3_600_000L

    /**
     * @param evenimente în ordinea în care s-au întâmplat
     * @param pana până când se socotește o sesiune încă deschisă la sfârșitul listei
     */
    fun socoteste(evenimente: List<Eveniment>, zona: ZoneId, deLa: Long, pana: Long): Rezultat {
        val apl = HashMap<String, Aplicatie>()
        var activ: String? = null
        var inceput = 0L
        var pauzaLa = -1L
        var ultimul: String? = null

        fun inchide(la: Long) {
            val p = activ ?: return
            // Dacă aplicația intrase deja în pauză, timpul ei se oprește acolo.
            val sfarsit = minOf(if (pauzaLa > 0) pauzaLa else la, inceput + SESIUNE_MAX, pana)
            val start = maxOf(inceput, deLa)
            if (sfarsit > start) adauga(apl.getOrPut(p) { Aplicatie(p) }, start, sfarsit, zona)
            activ = null; pauzaLa = -1
        }

        for (e in evenimente.sortedBy { it.la }) {
            when (e.tip) {
                IN_FATA -> if (activ == e.pachet) pauzaLa = -1 else {
                    inchide(e.la)
                    activ = e.pachet; inceput = e.la
                    // O deschidere = aplicația vine în față după alta sau după ecran stins, nu la fiecare ecran al ei.
                    if (ultimul != e.pachet && e.la >= deLa) apl.getOrPut(e.pachet) { Aplicatie(e.pachet) }.deschideri++
                    ultimul = e.pachet
                }
                // Pauza singură nu închide: între două ecrane ale aceleiași aplicații vine imediat alt „în față".
                IN_SPATE -> if (activ == e.pachet) pauzaLa = e.la
                OPRIT -> if (activ == e.pachet) inchide(e.la)
                ECRAN_STINS, BLOCAT, INCHIDERE -> { inchide(e.la); ultimul = null }
            }
        }
        inchide(pana)
        return Rezultat(apl)
    }

    private fun adauga(a: Aplicatie, start: Long, sfarsit: Long, zona: ZoneId) {
        a.totalMs += sfarsit - start
        var t = start
        while (t < sfarsit) {
            val z: ZonedDateTime = Instant.ofEpochMilli(t).atZone(zona)
            val oraUrm = z.truncatedTo(ChronoUnit.HOURS).plusHours(1).toInstant().toEpochMilli()
            val pana = minOf(sfarsit, oraUrm)
            val ore = a.peZi.getOrPut(z.toLocalDate().toString()) { LongArray(24) }
            ore[z.hour] += pana - t
            t = pana
        }
    }
}
