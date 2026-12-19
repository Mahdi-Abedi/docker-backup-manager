### [1.4.0] - 2026-12-19

### Added (20 new features)

**Performance**

- Parallel save (configurable count, default 3)
- Resume interrupted saves (`.partial` cleanup)

**Scheduling**

- Cron-based schedule profiles (7-field cron expressions)
- Cron preview (next 3 runs)
- Scheduler background thread
- Scheduled auto-validate (every N days)

**Safety**

- Integrity chain (prev_hash in manifest entries)
- Verify integrity chain command
- Container snapshots (config + env + ports + logs)

**Organization**

- GFS rotation (grandfather-father-son retention)
- Point-in-time restore (restore as of a date)

**Migration**

- Migration package (self-contained folder + restore script)
- Export backup as script (.sh / .ps1)

**Analysis**

- Layer diff (compare layers between two backups)
- Layer search (find backups containing a layer ID)
- Disk forecast (predict days until disk full)
- Size anomaly detection
- Predictive cleanup suggestions

**Advanced**

- Selective restore (extract specific files from tar)
- Import from Docker Hub (by username)
- Local registry push (localhost:5000)
- Search backups by layer ID

### Changed — Sidebar UI

- Replaced top tabs with a collapsible **sidebar** on the left
- 4 new groups: main, Analysis, Tools, Settings
- Sidebar collapse state persisted in localStorage
- Header simplified (only language, refresh, theme, more)
- More menu reduced to 4 items (Dashboard, Disk Usage, Encryption, Command Palette)
- Keyboard shortcuts fixed for non-Latin layouts (`e.code` instead of `e.key`)

### Fixed

- Ctrl+K now works regardless of keyboard layout (Persian, Arabic, etc.)
- Header action buttons now align to the end (right in LTR, left in RTL)
- Duplicate `const now` in filteredBackups
- `onContextmenu` typo (was lowercase `m`)
- Various TypeScript strict-mode errors

### Internal

- New dependency: `reqwest` (Docker Hub API)
- New dependency: `cron` (schedule parsing)
- New dependency: `bollard` (Docker API, future use)
- `ManifestEntry` adds `layer_ids` and `prev_hash` fields
- `Settings` adds 10 new fields

### [1.3.1] - 2026-12-18

### [1.4.0] - 2026-12-19

### افزوده شده (۲۰ قابلیت جدید)

**عملکرد**

- ذخیره‌ی موازی (تعداد قابل تنظیم، پیش‌فرض ۳)
- ادامه‌ی ذخیره‌های قطع‌شده (پاکسازی `.partial`)

**زمان‌بندی**

- پروفایل‌های زمان‌بندی با Cron (عبارت‌های ۷ فیلد)
- پیش‌نمایش Cron (۳ اجرای بعدی)
- thread زمان‌بند در پس‌زمینه
- اعتبارسنجی خودکار زمان‌بندی‌شده (هر N روز)

**ایمنی**

- زنجیره‌ی یکپارچگی (`prev_hash` در ورودی‌های manifest)
- command بررسی زنجیره‌ی یکپارچگی
- اسنپ‌شات کانتینر (config + env + ports + logs)

**سازمان‌دهی**

- چرخش GFS (نگهداری Grandfather-Father-Son)
- بازیابی نقطه‌ای (بازگشت به یک تاریخ)

**انتقال**

- بسته‌ی انتقال (پوشه‌ی خودکفا + اسکریپت بازیابی)
- خروجی بک‌آپ به‌صورت اسکریپت (.sh / .ps1)

**تحلیل**

- مقایسه‌ی لایه‌ها (بین دو بک‌آپ)
- جستجو بر اساس لایه (پیدا کردن بک‌آپ‌های شامل یک ID)
- پیش‌بینی دیسک (تخمین روزهای تا پر شدن)
- تشخیص حجم غیرعادی
- پیشنهاد پاک‌سازی پیش‌گویانه

**پیشرفته**

- بازیابی انتخابی (استخراج فایل‌های خاص از tar)
- ورود از Docker Hub (با نام کاربری)
- push به رجیستری لوکال (localhost:5000)
- جستجوی بک‌آپ‌ها بر اساس ID لایه

### تغییر یافته — UI سایدبار

- جایگزینی تب‌های بالا با **سایدبار** جمع‌شونده در سمت چپ
- ۴ گروه جدید: اصلی، تحلیل، ابزارها، تنظیمات
- وضعیت جمع‌شدن سایدبار در localStorage ذخیره می‌شود
- هدر ساده‌تر شد (فقط زبان، refresh، تم، more)
- منوی More به ۴ آیتم کاهش یافت (Dashboard، Disk Usage، Encryption، Command Palette)
- رفع میانبرهای کیبورد برای layout غیرلاتین (`e.code` به‌جای `e.key`)

### رفع شده

- Ctrl+K حالا مستقل از layout کیبورد کار می‌کند (فارسی، عربی و...)
- دکمه‌های هدر حالا به end تراز می‌شوند (راست در LTR، چپ در RTL)
- تعریف تکراری `const now` در filteredBackups
- تایپوی `onContextmenu` (حرف m کوچک بود)
- خطاهای TypeScript strict-mode

### داخلی

- وابستگی جدید: `reqwest` (API Docker Hub)
- وابستگی جدید: `cron` (تجزیه‌ی زمان‌بندی)
- وابستگی جدید: `bollard` (Docker API، برای آینده)
- `ManifestEntry` فیلدهای `layer_ids` و `prev_hash` را اضافه کرد
- `Settings` ۱۰ فیلد جدید اضافه کرد

### [1.3.1] - 2026-12-18