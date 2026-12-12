# YarNew - Historical Phase 3 Architecture

> Archived design document. The native Android project was retired and removed in December 2026. YarNew is now developed as a Web/PWA application; Android-specific plans below are historical.
## Web Application & Native Android Companion Ecosystem

**تاریخ انتشار:** نوامبر ۲۰۲۶ (Phase 3 Production Foundation)  
**نسخه سند:** 3.0.0  
**مخزن کد:** Local Workspace (`c:\Users\MATRIX\.gemini\antigravity\scratch\YarNew`)  
**مخزن مرجع (Read-Only):** `https://github.com/amiramir5/YarNew`

---

## ۱. نمای کلی سیستم و اهداف محصول (Product Vision)

سامانه مطالعه و آمادگی کنکور **YarNew** یک پلتفرم جامع دوکلاینته است:
1. **وب‌اپلیکیشن اصلی (Web Application):** پلتفرم مرکزی تحلیل، آزمون‌گیری، برنامه‌ریزی هوشمند، کار با هوش مصنوعی مشاور و ثبت جامع آمار بر پایه React 18، TypeScript و Tailwind CSS v4.
2. **اپلیکیشن همراه بومی اندروید (Native Android App):** کلاینت نیتیو کامل توسعه‌یافته با Kotlin، Jetpack Compose، Material 3، Room و Foreground Services برای تجربه کاربری مستقل در تلفن همراه، مدیریت تمرکز (Focus & Distraction Blocker) و تایمر پایدار در پس‌زمینه.
3. **پایگاه داده و بک‌اند ابری مشترک (Shared Supabase Backend + Express Gateway):** مدیریت احراز هویت مشترک، قواعد امنیتی RLS، کانال‌های همگام‌سازی بلادرنگ (WebSockets) و گیت‌وی هوش مصنوعی.

```
                           +-------------------------------------+
                           |         Google Gemini API           |
                           |   (gemini-4-hydrogen / OpenRouter)  |
                           +------------------+------------------+
                                              ^
                                              |
                   +--------------------------+--------------------------+
                   |                                                     |
       +-----------+-----------+                             +-----------+-----------+
       |   Express API Gateway |                             |  Direct Client Calls  |
       |  (/api/ai/* endpoints)|                             |  (Personal API Keys)  |
       +-----------+-----------+                             +-----------+-----------+
                   ^                                                     ^
                   |                                                     |
+------------------+-----------------------------------------------------+------------------+
|                                    YarNew Platform                                        |
|                                                                                           |
|  +------------------------------------+         +--------------------------------------+  |
|  |       YarNew Web Application       |         |       YarNew Native Android App      |  |
|  |     (React 18 + TS + Tailwind)     |         |    (Kotlin + Compose + Material 3)   |  |
|  |                                    |         |                                      |  |
|  | - Complete Redesigned Design System|         | - Clean Architecture + MVI/MVVM      |  |
|  | - Light / Dark / System Themes     |         | - Room Local Persistence (Offline-1st|  |
|  | - Vazirmatn + JetBrains Mono       |         | - WorkManager Sync Engine            |  |
|  | - IndexedDB + LocalStorage Sync    |         | - Foreground Service Timer           |  |
|  | - Autonomous Agent AI Architecture |         | - Focus / Distraction Manager        |  |
|  | - Neutral Shared-Study Space       |         | - Native Jalali / RTL Support        |  |
|  +-----------------+------------------+         +-------------------+------------------+  |
|                    ^                                                ^                     |
|                    |                                                |                     |
|                    +-----------------------+------------------------+                     |
|                                            |                                              |
|                                            v                                              |
|                         +--------------------------------------+                          |
|                         |       Supabase Cloud Database        |                          |
|                         |    (PostgreSQL, RLS, Realtime WSS)   |                          |
|                         |                                      |                          |
|                         | - users / auth                       |                          |
|                         | - sessions / timer records           |                          |
|                         | - exams & mistake notebook           |                          |
|                         | - leitner_cards & history            |                          |
|                         | - plans & progress                   |                          |
|                         | - couple_rooms & live_states         |                          |
|                         +--------------------------------------+                          |
+-------------------------------------------------------------------------------------------+
```

---

## ۲. مدل داده و تفکیک موجودیت‌ها (Data Model & Schema Contract)

تمام اطلاعات برنامه از طریق اسکیمای اشتراکی ذخیره و تبادل می‌شوند:

| جدول / موجودیت | کلید اصلی | کلید اشتراک کاربر | هدف و دامنه داده |
|---|---|---|---|
| `sessions` | `id` (UUID) | `user_id` / `user_email` | جلسات ثبت‌شده مطالعه، دقایق، درس، مبحث، تعداد تست، بازه زمانی |
| `exams` | `id` (UUID) | `user_id` / `user_email` | کارنامه‌ها و آزمون‌های آزمایشی، تراز، درصد هر درس، تحلیل خطاها |
| `mistakes` | `id` (UUID) | `user_id` / `user_email` | دفترچه اشتباهات و جعبه لایتنر (خانه ۱ تا ۵، تاریخ مرور بعدی، علت خطا) |
| `plans` | `id` (UUID) | `user_id` / `user_email` | برنامه‌ریزی‌های روزانه و هفتگی، پارت‌های پیشنهادی و اعمال‌شده |
| `progress` | `id` (UUID) | `user_id` / `user_email` | پیشرفت سرفصل‌های دروس کنکور (درصد تسلط، وضعیت مطالعه) |
| `notes` | `id` (UUID) | `user_id` / `user_email` | یادداشت‌های سریع و نکات حاشیه‌نویسی درسی |
| `couple_rooms` | `id` (UUID) | `created_by` | اتاق‌های مطالعه اشتراکی دونفره (بی‌طرف از نظر جنسیت/نسبت) |
| `couple_live_states`| `id` (UUID) | `room_id` + `user_id` | وضعیت برخط لحظه‌ای (درس، وضعیت تایمر، دقایق کل امروز) |

---

## ۳. هوش مصنوعی، مدل‌ها و عیب‌یابی (AI Architecture & Reliability)

### ۳.۱. ریشه‌یابی و حل مشکل عدم تطابق تست پینگ با چت واقعی
- **مسئله رصدشده:** تست پینگ موفق می‌شود ولی چت و تحلیل در برخی مواقع با خطا مواجه می‌شود.
- **علل فنی کشف‌شده:**
  1. **عدم پشتیبانی از مدل‌های جدید در فهرست مجاز:** مدل پیشنهادی رسمی `gemini-4-hydrogen` در فهرست‌های `ALLOWED_GEMINI_MODELS` و `CANDIDATE_MODELS` سرور و کلاینت تعریف نشده بود و سیستم ناخواسته به مدل نامعتبر بازمی‌گشت.
  2. **تنظیمات Thinking Config ناسازگار:** مدل‌های خانواده Gemini 2.5 و Gemini 4 رفتار متفاوتی در پارامترهای تفکر دارند. مدل `gemini-4-hydrogen` از سطوح `low`, `medium`, `high`, `xhigh` پشتیبانی می‌کند در حالی که مقادیر نامعتبر سبب خطای 400 Bad Request در API گوگل می‌شوند.
  3. **مدیریت جریان SSE (Streaming):** هنگام بروز قطعی یا بسته شدن زودهنگام جریان SSE، سیستم باید به صورت شفاف و بدون ایجاد وقفه به حالت غیراستریم fallback کند و تا پیش از دریافت پاسخ متوقف نشود.
  4. **پروتکل مستقل تست سلامت در ۷ گام:** تست‌های تشخیصی به ۷ سطح مستقل تفکیک می‌شوند: اتصال سرور، در دسترس بودن مدل، تولید متن واقعی، مکالمه چندنوبته، فراخوانی ابزار، اجرای ابزار تأییدشده، و جابجایی خودکار به ارائه‌دهنده پشتیبان.

### ۳.۲. مدل‌های تأییدشده
- **Google Gemini:** `gemini-4-hydrogen` (پیش‌فرض پیشنهادی با سطح تفکر کنترل‌شده), `gemini-2.5-flash`, `gemini-2.0-flash`.
- **OpenRouter (اختیاری):** `deepseek/deepseek-chat`, `meta-llama/llama-3.3-70b-instruct`, `minimax/minimax-m3.1-flash:free`.

---

## ۴. بازطراحی سیستم طراحی وب (Design System Specification)

- **فلسفه بصری:** استودیوی تمرکز و مطالعه حرفه‌ای، پاکیزه، بدون زرق‌وبرق‌های نئونی، متکی بر تایپوگرافی اصیل و فاصله‌گذاری هندسی دقیق.
- **حالت‌های تم:** کامل و یکپارچه در سه حالت Light، Dark و System بدون فلیکر هنگام لود.
- **تایپوگرافی:** فونت رسمی **Vazirmatn** برای متون فارسی و **JetBrains Mono** برای ارقام، تایمر، درصدها و کدها.
- **بخش‌های بازطراحی‌شده:**
  1. هدر و سایدبار و نوار ناوبری موبایل (Mobile BottomNav)
  2. پیشخوان و داشبورد اصلی (HomeView)
  3. تایمر مرکزی و مدیریت جلسات (TimerView)
  4. برنامه‌ریزی هوشمند روزانه و بودجه‌بندی (PlanView)
  5. تقویم ماهانه و زنجیره مطالعه (MonthlyView)
  6. سرفصل‌ها و تسلط مباحث (SimulatorView)
  7. مدیریت آزمون‌ها و تحلیل درصدها (ExamsView)
  8. دفترچه اشتباهات و جعبه لایتنر (MistakesView)
  9. دستیار هوشمند و تحلیل داده‌ها (AIView)
  10. فضای اشتراکی دونفره با ادبیات بی‌طرف (CoupleView / SharedStudySpace)
  11. گزارش‌ها و نمودارهای تجمیعی (StatsView)
  12. تنظیمات، پشتیبان‌گیری و عیب‌یابی (SettingsView)

---

## ۵. فضای مطالعه اشتراکی بی‌طرف (Universal Shared Study Space)

- **حذف ادبیات جنسیتی و زناشویی:** حذف کامل کلمات همسر، زن، شوهر، و جایگزینی با عبارات استاندارد: «هم‌مطالعه‌ای»، «پارتنر درسی»، «عضو ۱ و عضو ۲»، «فضای مطالعه اشتراکی»، «وضعیت اتصال».
- **حفظ حریم خصوصی:** یادداشت‌های شخصی، خطاهای دفترچه اشتباهات، کلیدهای API و آزمون‌های خصوصی هرگز به پارتنر درسی ارسال نمی‌شوند. تنها داده‌های توافق‌شده (درس جاری، فعال بودن تایمر، مجموع ساعات امروز، و پیام تشویق) مبادله می‌گردد.
- **پایداری اتصال:** رفع مشکل قطعی پس از رفرش با تمدید خودکار اشتراک Realtime و مدیریت ایمن قطع ارتباط پارتنر.

---

## ۶. معماری اپلیکیشن بومی اندروید (Android Companion App Architecture)

- **بستر توسعه:** Kotlin + Jetpack Compose + Material 3 + AndroidX.
- **معماری:** Clean Architecture + Repository Pattern + ViewModel + StateFlow.
- **پایداری داده محلی:** Android Room با پشتیبانی از کش آفلاین و همگام‌سازی ناهمگام.
- **سرویس پس‌زمینه تایمر:** Foreground Service اختصاصی با نوتیفیکیشن کنترل و جلوگیری از توقف سیستم‌عامل.
- **ماژول قفل تمرکز (Focus & Distraction Manager):**
  - استفاده از `UsageStatsManager` با مجوز `PACKAGE_USAGE_STATS`.
  - استفاده اختیاری از `AccessibilityService` جهت تشخیص بلادرنگ پکیج‌های غیرمجاز (مانند اینستاگرام یا بازی‌ها) در حین پارت فعال مطالعه.
  - پنجره قفل نرم (`SYSTEM_ALERT_WINDOW`) با امکان خروج اضطراری و بازگشت به صفحه مطالعه.
  - قابلیت «بیدار نگه داشتن صفحه نمایش» (Keep Screen Awake) در زمان فعال بودن تایمر.
