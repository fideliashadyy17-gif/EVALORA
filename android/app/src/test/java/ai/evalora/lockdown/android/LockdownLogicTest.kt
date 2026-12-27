package ai.evalora.lockdown.android

import org.junit.Assert.assertEquals
import org.junit.Test

class LockdownLogicTest {
    @Test
    fun versionComparisonOrdersReleases() {
        assertEquals(1, UpdateManager.compareVersions("1.0.1", "1.0.0"))
        assertEquals(1, UpdateManager.compareVersions("1.1.3", "1.0.0"))
        assertEquals(0, UpdateManager.compareVersions("1.0.0", "1.0.0"))
        assertEquals(-1, UpdateManager.compareVersions("0.9.9", "1.0.0"))
    }

    @Test
    fun candidateNormalizationMatchesWebAndWindows() {
        assertEquals("john doe", DeviceIdentity.normalize("  John   Doe  "))
        assertEquals("classe a", DeviceIdentity.normalize("Classe\u00A0A"))
        assertEquals("", DeviceIdentity.normalize(null))
    }
}
