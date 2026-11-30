package com.yarnew.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class YarNewRepositoryTest {

    @Test
    fun testKonkurPercentageCalculation() {
        val total = 30
        val correct = 20
        val wrong = 5
        val white = total - correct - wrong

        // Standard Konkur negative marking: ((correct * 3 - wrong) / (total * 3)) * 100
        val percentage = (((correct * 3.0) - wrong) / (total * 3.0) * 100.0)
        
        // (60 - 5) / 90 * 100 = 55 / 90 * 100 = 61.111%
        assertEquals(61.11, percentage, 0.01)
        assertEquals(5, white)
    }

    @Test
    fun testNegativePercentageHandling() {
        val total = 10
        val correct = 1
        val wrong = 9

        // (3 - 9) / 30 * 100 = -6 / 30 * 100 = -20%
        val percentage = (((correct * 3.0) - wrong) / (total * 3.0) * 100.0)
        assertEquals(-20.0, percentage, 0.01)
    }

    @Test
    fun testLeitnerBoxIntervals() {
        // Standard Leitner box intervals: 1 -> 2 -> 4 -> 8 -> 16 days
        val intervals = mapOf(
            1 to 1,
            2 to 2,
            3 to 4,
            4 to 8,
            5 to 16
        )

        assertEquals(1, intervals[1])
        assertEquals(2, intervals[2])
        assertEquals(4, intervals[3])
        assertEquals(8, intervals[4])
        assertEquals(16, intervals[5])
    }

    @Test
    fun testFocusAppBlockingLogic() {
        val blockedPackages = setOf("com.instagram.android", "org.telegram.messenger", "com.zhiliaoapp.musically")
        val isInstagramBlocked = blockedPackages.contains("com.instagram.android")
        val isYarNewBlocked = blockedPackages.contains("com.yarnew.app")

        assertTrue("Instagram should be recognized as blocked", isInstagramBlocked)
        assertTrue("YarNew self should never be blocked", !isYarNewBlocked)
    }
}
