package app.jarvis.android.nucleu

/**
 * Modul cască: când sunt căștile (sau mașina, prin Bluetooth) conectate. Fără Android aici, ca să se poată verifica în teste.
 * Tipurile sunt cele din AudioDeviceInfo: căști cu fir, Bluetooth (A2DP și convorbiri), USB, aparate auditive, căști BLE.
 */
object ModCasca {
    const val CU_FIR = 3; const val CASTI_FIR = 4; const val BT_SCO = 7; const val BT_A2DP = 8; const val USB = 22; const val AUDITIV = 23; const val BLE = 26
    val TIPURI = setOf(CU_FIR, CASTI_FIR, BT_SCO, BT_A2DP, USB, AUDITIV, BLE)

    /** E vreo ieșire de sunet de tip cască printre cele de acum? Difuzorul telefonului, HDMI sau alte ieșiri nu contează. */
    fun conectat(tipuri: Collection<Int>): Boolean = tipuri.any { it in TIPURI }

    /** Ce se trimite paginii: starea nouă, doar când s-a schimbat (prima citire se trimite mereu). */
    fun schimbare(inainte: Boolean?, acum: Boolean): Boolean? = if (inainte == acum) null else acum

    /** Evenimentul pentru pagină, ca hartă simplă (Punte îl face JSON): { ev: 'casca', conectat, automat }. */
    fun eveniment(conectat: Boolean, automat: Boolean): Map<String, Any> = mapOf("ev" to "casca", "conectat" to conectat, "automat" to automat)
}
