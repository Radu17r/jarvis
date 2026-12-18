package app.jarvis.android.nucleu

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ModCascaTest {
    @Test fun casteleSuntRecunoscuteDupaTip() {
        assertTrue(ModCasca.conectat(listOf(2, ModCasca.BT_A2DP)))   // difuzorul telefonului și căștile Bluetooth
        assertTrue(ModCasca.conectat(listOf(ModCasca.CASTI_FIR)))
        assertTrue(ModCasca.conectat(listOf(ModCasca.BLE)))
        assertFalse(ModCasca.conectat(listOf(1, 2, 9)))              // receptorul, difuzorul, HDMI
        assertFalse(ModCasca.conectat(emptyList()))
    }

    @Test fun seTrimiteDoarSchimbarea() {
        assertEquals(false, ModCasca.schimbare(null, false))          // prima citire pleacă mereu
        assertEquals(true, ModCasca.schimbare(false, true))
        assertNull(ModCasca.schimbare(true, true))
        assertEquals(false, ModCasca.schimbare(true, false))
    }

    @Test fun evenimentulPentruPagina() {
        assertEquals(mapOf("ev" to "casca", "conectat" to true, "automat" to false), ModCasca.eveniment(true, false))
    }
}
