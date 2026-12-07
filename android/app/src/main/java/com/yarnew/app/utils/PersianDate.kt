package com.yarnew.app.utils

import java.time.LocalDate

/**
 * Pure-Kotlin Gregorian → Jalali conversion so every screen shows consistent
 * Persian dates while the database keeps neutral ISO dates. No ICU dependency,
 * works on every API level.
 */
object PersianDate {

    private val monthNames = arrayOf(
        "فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور",
        "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"
    )

    private val weekDayNames = arrayOf(
        "شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه"
    )

    fun todayLong(): String = format(LocalDate.now(), withWeekDay = true)

    fun today(): String = format(LocalDate.now(), withWeekDay = false)

    fun formatIso(isoDate: String, withWeekDay: Boolean = false): String {
        return try {
            format(LocalDate.parse(isoDate), withWeekDay)
        } catch (e: Exception) {
            isoDate
        }
    }

    fun toJalali(date: LocalDate): Triple<Int, Int, Int> =
        gregorianToJalali(date.year, date.monthValue, date.dayOfMonth)

    private fun format(date: LocalDate, withWeekDay: Boolean): String {
        val (year, month, day) = gregorianToJalali(date.year, date.monthValue, date.dayOfMonth)
        val datePart = "$day ${monthNames[month - 1]} $year"
        if (!withWeekDay) return datePart

        val weekDayIndex = (date.dayOfWeek.value + 1) % 7
        return "${weekDayNames[weekDayIndex]} $datePart"
    }

    private fun gregorianToJalali(gy: Int, gm: Int, gd: Int): Triple<Int, Int, Int> {
        val daysInGregorianMonth = intArrayOf(0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334)
        val gy2 = if (gm > 2) gy + 1 else gy

        var days = 355666 + (365 * gy) + ((gy2 + 3) / 4) - ((gy2 + 99) / 100) +
            ((gy2 + 399) / 400) + gd + daysInGregorianMonth[gm - 1]

        var jy = -1595 + (33 * (days / 12053))
        days %= 12053

        jy += 4 * (days / 1461)
        days %= 1461

        if (days > 365) {
            jy += (days - 1) / 365
            days = (days - 1) % 365
        }

        val jm: Int
        val jd: Int
        if (days < 186) {
            jm = 1 + (days / 31)
            jd = 1 + (days % 31)
        } else {
            jm = 7 + ((days - 186) / 30)
            jd = 1 + ((days - 186) % 30)
        }

        return Triple(jy, jm, jd)
    }
}
