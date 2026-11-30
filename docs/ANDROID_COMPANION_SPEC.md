# YarNew Android Companion App — Technical Architecture Specification

**سند فنی و معماری اپلیکیشن مکمل اندروید YarNew**  
**نسخه:** 1.0.0 (Phase 1 Foundation)  
**زبان و بستر توسعه:** Kotlin (Latest LTS) + Jetpack Compose + Material 3  
**هدف محصول:** ارائه قابلیت‌های سطح سیستم‌عامل (قفل تمرکز، پایش اپلیکیشن‌ها، مدیریت حواس‌پرتی) به عنوان مکمل وب‌اپلیکیشن اصلی YarNew.

---

## ۱. فلسفه طراحی و تفکیک مسئولیت‌ها (Separation of Concerns)

وب‌اپلیکیشن YarNew هسته مرکزی برنامه، ثبت آمار مطالعه، جعبه لایتنر، آزمون‌ها و هوش مصنوعی باقی می‌ماند. اپلیکیشن اندروید منحصراً مسئول قابلیت‌هایی است که در محیط مرورگر (Web/PWA) به دلیل محدودیت‌های امنیتی سندباکس امکان‌پذیر نیستند:

1. **تشخیص لحظه‌ای برنامه فعال (Foreground App Detection)**
2. **قفل نرم و مقاوم تمرکز (Soft App Lock & Distraction Blocker)**
3. **پایش دقیق زمان استفاده از گوشی و برنامه‌ها (App Usage Telemetry)**
4. **حفظ پایداری سرویس تایمر در پس‌زمینه بدون کشته شدن توسط سیستم‌عامل**
5. **همگام‌سازی دوطرفه وضعیت با پایگاه داده Supabase و وب‌اپ YarNew**

---

## ۲. پشته فناوری (Technology Stack)

- **UI Framework:** Jetpack Compose (Declarative UI) با پشتیبانی کامل از Material 3 و چیدمان راست‌به‌چپ (RTL).
- **Architecture:** Clean Architecture + MVI / MVVM با StateFlow و Coroutines.
- **Local Storage:** Android Jetpack DataStore (Preferences & Proto) برای ذخیره تنظیمات و لیست سفید برنامه‌ها.
- **Background Execution:** Android Foreground Service (با نوع `specialUse` / `systemExempted`) + WorkManager برای وظایف پس‌زمینه غیرآنی.
- **Network & Sync:** Supabase Kotlin SDK (Auth, PostgREST, Realtime WebSockets).
- **Dependency Injection:** Hilt / Koin.

---

## ۳. بررسی دقیق APIهای سطح سیستم‌عامل

### ۳.۱. پایش استفاده با `UsageStatsManager`
- **مجوز لازم:** `android.permission.PACKAGE_USAGE_STATS` (دسترسی ویژه در تنظیمات سیستم‌عامل).
- **کاربرد:**
  - استخراج آمار روزانه استفاده از اینستاگرام، تلگرام، بازی‌ها و سایر اپلیکیشن‌ها.
  - محاسبه تفکیکی زمان مفید در برابر زمان حواس‌پرتی.
- **نحوه عملکرد:**
  ```kotlin
  val usageStatsManager = context.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
  val time = System.currentTimeMillis()
  val stats = usageStatsManager.queryUsageStats(
      UsageStatsManager.INTERVAL_DAILY,
      startOfDayMillis,
      time
  )
  ```
- **محدودیت واقعی سیستم‌عامل:** داده‌های `UsageStatsManager` با تأخیر ۱ تا ۵ ثانیه‌ای به‌روزرسانی می‌شوند و برای مسدودسازی آنی و صدم‌ثانیه‌ای باز شدن یک اپلیکیشن به تنهایی کافی نیستند.

---

### ۳.۲. رهگیری بلادرنگ با `AccessibilityService` (سرویس دسترسی‌پذیری)
- **مجوز لازم:** فعال‌سازی صریح توسط کاربر در `Settings -> Accessibility`.
- **کاربرد:**
  - دریافت لحظه‌ای رویدادهای `TYPE_WINDOW_STATE_CHANGED`.
  - تشخیص نام پکیج (Package Name) اپلیکیشن در حال اجرا در زمان صفر (زیر ۵۰ میلی‌ثانیه).
- **کد رهگیری و بلاک:**
  ```kotlin
  override fun onAccessibilityEvent(event: AccessibilityEvent?) {
      if (event?.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
          val packageName = event.packageName?.toString() ?: return
          if (FocusManager.isFocusSessionActive() && !FocusManager.isPackageAllowed(packageName)) {
              FocusBlockerOverlay.show(applicationContext, packageName)
          }
      }
  }
  ```
- **محدودیت و سیاست Google Play:**
  گوگل پلی استفاده از AccessibilityService را برای مواردی غیر از معلولیت شدیداً رصد می‌کند. برای انتشار در استور باید از رده «Digital Wellbeing / Parental Control» و اعلامیه شفاف افشای اطلاعات (Prominent Disclosure) استفاده شود. در استفاده شخصی، نصب به صورت Sideload یا APK مستقل بدون محدودیت فعال می‌شود.

---

### ۳.۳. نمایش صفحه مسدودکننده با `SYSTEM_ALERT_WINDOW`
- **مجوز لازم:** `android.permission.SYSTEM_ALERT_WINDOW` («نمایش روی سایر برنامه‌ها»).
- **کاربرد:**
  - نمایش یک پنجره شناور فول‌اسکرین زیبا بر روی اپلیکیشن غیرمجاز (مانند اینستاگرام) به محض ورود کاربر در زمان مطالعه.
- **مشخصات صفحه قفل (Blocker Overlay):**
  - نمایش زمان باقی‌مانده از پارت مطالعه کنونی.
  - نمایش پیام انگیزشی و تصویر انیمیشنی پویا (Poofy Mascot).
  - دکمه اضطراری «استراحت اضطراری ۵ دقیقه‌ای» (با جریمه ثبت در گزارش روزانه).
  - امکان برقراری تماس تلفنی و عملکردهای حیاتی (Dialer / Phone App همیشه در لیست سفید است).
  - بستن اپلیکیشن غیرمجاز با ارسال اینتنت `Intent.ACTION_MAIN, Intent.CATEGORY_HOME`.

---

### ۳.۴. پایداری اجرای سرویس با Foreground Service
- **مجوزها:**
  - `android.permission.FOREGROUND_SERVICE`
  - `android.permission.POST_NOTIFICATIONS`
  - `android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`
- **ویژگی‌ها:**
  - نوتیفیکیشن دائم (Ongoing Notification) با دکمه‌های «پایان پارت» و «استراحت».
  - استفاده از `PARTIAL_WAKE_LOCK` کنترل‌شده جهت جلوگیری از به خواب رفتن CPU هنگام محاسبه زمان.
  - ثبت درخواست خروج از بهینه‌سازی باتری در تولیدکننده‌های خاص (Xiaomi MIUI/HyperOS, Samsung OneUI, Huawei) برای جلوگیری از کشته شدن سرویس در پس‌زمینه.

---

## ۴. طراحی Soft App Lock (قفل نرم مقاوم)

یک اپلیکیشن همراه کنکور نباید رفتاری شبیه به باج‌افزار (Ransomware) داشته باشد یا گوشی را به صورت غیرقابل بازگشت قفل کند. در عوض، یک **قفل نرم و مقاوم** طراحی می‌شود:

| مؤلفه | سازوکار |
|---|---|
| **برنامه‌های همیشه مجاز** | تماس (Phone)، پیامک ضروری، ساعت و آلارم، تنظیمات سیستم (برای امنیت). |
| **برنامه‌های درسی اختیاری** | ماشین‌حساب، مرورگر فایل PDF جزوه، دیکشنری، اپلیکیشن آزمون (قلم‌چی/ماز). |
| **برنامه‌های پیش‌فرض مسدود** | اینستاگرام، تلگرام، تیک‌تاک، توییتر، یوتیوب، بازی‌ها و اپ‌های ویدیویی. |
| **خروج اضطراری** | ورود رمز عددی والدین/پارتنر، یا تأیید ۵ ثانیه‌ای «تسلیم شدم» با ثبت اثر منفی در کارنامه هفتگی. |

---

## ۵. پروتکل همگام‌سازی با وب‌اپ YarNew

اپ اندروید به پایگاه داده Supabase متصل است و از همان جداول و کانال‌های بلادرنگ استفاده می‌کند:

```
[ YarNew WebApp (React) ] <--- Supabase Realtime ---> [ YarNew Android App (Kotlin) ]
         |                                                       |
   شروع تایمر در وب                                    فعال‌سازی خودکار قفل تمرکز
         |                                                       |
   توقف پارت مطالعه                                     آزادباش برنامه‌ها و ثبت آمار
```

- **کانال Realtime:** `couple_live_states` و `sessions`
- هنگامی که کاربر در وب‌اپلیکیشن دکمه شروع تایمر را می‌زند، رکورد حضور به‌روزرسانی شده و اپ اندروید در کمتر از ۲۰۰ میلی‌ثانیه حالت **Focus Lockdown** را فعال می‌کند.
- برعکس، اگر کاربر مطالعه را از طریق ویجت گوشی شروع کند، وب‌اپلیکیشن فوراً تایمر را همگام می‌کند.

---

## ۶. نقشه راه پیاده‌سازی (برای فاز سوم)

1. **فاز ۱ (وضعیت فعلی):** مستندسازی کامل معماری، نیازمندی‌ها، مجوزها و طراحی قرارداد تبادل داده.
2. **فاز ۲:** آماده‌سازی توکن‌ها و وب‌هوک‌های Realtime اختصاصی در سرور و پایگاه داده.
3. **فاز ۳:** کدنویسی پروژه مستقل اندروید در مخزن جداگانه یا زیرپوشه `android/` با Jetpack Compose.
