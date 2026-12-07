package com.yarnew.app

import com.yarnew.app.utils.PersianDate
import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.LocalDate

class PersianDateTest {

    @Test
    fun `converts known Gregorian dates to Jalali`() {
        assertEquals(Triple(1405, 9, 12), PersianDate.toJalali(LocalDate.of(2026, 12, 3)))
        assertEquals(Triple(1404, 1, 1), PersianDate.toJalali(LocalDate.of(2025, 3, 21)))
        assertEquals(Triple(1403, 1, 1), PersianDate.toJalali(LocalDate.of(2024, 3, 20)))
        assertEquals(Triple(1405, 1, 1), PersianDate.toJalali(LocalDate.of(2026, 3, 21)))
        assertEquals(Triple(1406, 1, 1), PersianDate.toJalali(LocalDate.of(2027, 3, 21)))
    }

    @Test
    fun `formats fallback safely for invalid iso input`() {
        assertEquals("not-a-date", PersianDate.formatIso("not-a-date"))
    }
}
