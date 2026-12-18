# Changelog / تاریخچه تغییرات

All notable changes to **Docker Backup Manager**.
تمام تغییرات قابل توجه در **Docker Backup Manager**.

Format based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
فرمت بر اساس [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

---

## English

### [1.3.1] - 2026-12-18

### Fixed

- **Volume/image backup distinction** — volume backups are now stored in manifest with `kind: "volume"` and visually
  distinguished from image backups
    - Health report no longer marks volume backups as "corrupted"
    - Health report shows separate "Volume backups" count card
    - Validate All displays `💽` icon for volume backups (instead of `✗`)
    - Compare Two rejects volume backups with clear message
    - Restore as New Tag is disabled for volume backups (right-click menu hidden)
    - Backups table shows volume name with 💽 badge in Image column
    - Filter modal adds "Backup kind" section (All / Image / Volume)
- Duplicate `const now` declaration in `filteredBackups` (parse error)

### Changed — UX improvements

- **Auto-check Docker every 15 seconds**
    - Removed manual Refresh button from header
    - Red offline banner appears when Docker stops
    - Toast notification when Docker comes back online (auto-refreshes data)
    - Toast notification when Docker stops
- **Icon-only refresh buttons** — all 7 refresh buttons converted to icon-only (toolbar, disk usage, snapshots,
  dashboard, cleanup, health, size history)
- **Health Report modal opens instantly** — data loads async in background
- **Flat "More" menu** — replaced nested submenu with flat layout + category headers (`ANALYSIS`, `TOOLS`)
    - No more clipping by viewport edges
    - No more scrollbar
    - Works in both LTR and RTL

### Added

- `menu.analysis` and `menu.tools` i18n keys (EN / FA / ZH)
- `backupKind.*` i18n keys (EN / FA / ZH)
- `docker.*` i18n keys (EN / FA / ZH)
- `health.volumeBackups` i18n key
- `validateAll.volume` i18n key
- `compareTwo.noVolume` i18n key
- `restoreAsNewTag.notVolume` i18n key

### [1.3.0] - 2026-12-15

### Added (19 new features)

**Metadata & Organization**

- Backup notes, tags, and favorites
- Advanced filter (10+ filters: encrypted, favorites, split, with notes, with tags, large, old, recent, unvalidated,
  corrupted)
- Deep search (in notes, tags, image names, filenames)

**Analysis & Validation**

- Compare two backups (side-by-side diff)
- Validate all backups (batch verification)
- Health report (healthy / corrupted / unvalidated counts, oldest backup, missing backups)
- Size history chart (growth over time)

**Restore & Transfer**

- Restore as new tag (rollback without losing current images)
- Import from anywhere (files or folders)
- Cleanup by age (delete backups older than N days)

**Storage**

- Compression algorithm selection (gzip / zstd) with levels
- Split large backups into parts (for FAT32 USB drives)
- Dual-location backup (copy to secondary folder / NAS)

**Automation**

- Smart backup (skip unchanged images)
- Pre/post save hooks (run custom scripts)
- OCI export format option

### [1.2.0] - 2026-12-15

### Added (17 new features)

- Cancel button (stop Save/Load mid-run)
- AES-256-GCM encryption (password-protect backups)
- Real validation (blob-by-blob verification inside tar)
- Smart scheduling (pause auto-backup on low battery)
- File watcher (notify when new `.tar` files appear)
- Versioned filenames (`nginx_latest_2026-12-14.tar`)
- Snapshots (save/restore entire backup state)
- Timeline tab (backup history by date)
- Cleanup suggestions (smart disk recommendations)
- Report generator (HTML or Markdown)
- Portable backup (one folder, USB-friendly)
- Log search (filter activity logs)
- Tray quick actions
- Battery indicator
- Volume safety (detect containers before restore)
- Low-power mode
- Window state (remember size/position)

### [1.1.0] - 2026-12-14

### Added (17 new features)

- Backup manifest with SHA256 checksums
- Automatic rotation (keep last N backups)
- Incremental save (skip already-saved)
- Compressed backups (`.tar.gz`)
- Smart load (skip existing by tag or ID)
- Force load option
- Load preview (dry-run)
- Checksum verification on load
- Drag & drop `.tar` files
- Pull from registry
- Auto-backup after pull
- Docker Compose parsing
- Docker context warning banner
- Prune dangling images
- Automatic scheduled backups
- Backup profiles
- Command palette (`Ctrl+K`)
- Keyboard shortcuts
- System tray
- Desktop notifications
- Dashboard
- Disk usage viewer
- Persistent activity logs
- Compare with another system's manifest
- Settings as dedicated tab
- Export/import settings and manifest
- Multi-language: English, فارسی (RTL), 中文

### Changed — UI Redesign (3 sessions)

- Complete visual overhaul with design tokens
- Minimal header with brand + 4 icon buttons
- Replaced emojis with Lucide icons
- Chrome-style tabs
- Collapsible activity drawer
- Toggle switches in settings
- Skeleton loading
- Custom themed scrollbars
- Reduced-motion support

### [1.0.0] - Initial release
- Initial release of Docker Backup Manager
- Basic save/load functionality
- Multi-language UI foundation

---

## فارسی

### [1.3.1] - 2026-12-18

### رفع شده

- **تفکیک بک‌آپ والیوم از ایمیج** — بک‌آپ‌های والیوم اکنون با فیلد `kind: "volume"` در manifest ذخیره می‌شوند و به‌وضوح
  از بک‌آپ‌های ایمیج تفکیک شده‌اند
    - گزارش سلامت دیگر والیوم‌ها را به‌عنوان «خراب» علامت نمی‌زند
    - گزارش سلامت کارت جداگانه‌ی «بک‌آپ‌های والیوم» دارد
    - اعتبارسنجی همه‌ی بک‌آپ‌ها آیکون `💽` برای والیوم‌ها نمایش می‌دهد (به‌جای `✗`)
    - مقایسه‌ی دو بک‌آپ والیوم‌ها را با پیام واضح رد می‌کند
    - بازیابی با تگ جدید برای والیوم‌ها غیرفعال است (منوی راست‌کلیک پنهان)
    - جدول بک‌آپ‌ها نام والیوم را با بج 💽 در ستون Image نشان می‌دهد
    - modal فیلتر بخش «نوع بک‌آپ» اضافه شد (همه / ایمیج / والیوم)
- تعریف تکراری `const now` در `filteredBackups` (خطای parse)

### تغییر یافته — بهبود UX

- **بررسی خودکار Docker هر ۱۵ ثانیه**
    - حذف دکمه‌ی Refresh دستی از هدر
    - بنر قرمز آفلاین هنگام توقف Docker
    - اعلان Toast هنگام بازگشت Docker (بروزرسانی خودکار داده‌ها)
    - اعلان Toast هنگام توقف Docker
- **دکمه‌های Refresh آیکون-فقط** — همه‌ی ۷ دکمه‌ی Refresh به آیکون-فقط تبدیل شدند (نوار ابزار، مصرف دیسک، اسنپ‌شات،
  داشبورد، پاک‌سازی، سلامت، تاریخچه‌ی حجم)
- **باز شدن فوری modal گزارش سلامت** — داده‌ها async در پس‌زمینه لود می‌شوند
- **منوی More به‌صورت flat** — زیرمنوی تودرتو با چیدمان flat + تیترهای دسته‌بندی (`تحلیل`, `ابزارها`) جایگزین شد
    - دیگر توسط لبه‌های viewport بریده نمی‌شود
    - دیگر اسکرول‌بار ندارد
    - در LTR و RTL درست کار می‌کند

### افزوده شده

- کلیدهای i18n جدید: `menu.analysis`, `menu.tools`, `backupKind.*`, `docker.*`, `health.volumeBackups`,
  `validateAll.volume`, `compareTwo.noVolume`, `restoreAsNewTag.notVolume`

### [1.3.0] - 2026-12-15

### افزوده شده (۱۹ قابلیت جدید)

**متادیتا و سازمان‌دهی**

- یادداشت، تگ، و علاقه‌مندی برای هر بک‌آپ
- فیلتر پیشرفته (۱۰+ فیلتر: رمزگذاری‌شده، علاقه‌مندی، تقسیم‌شده، با یادداشت، با تگ، بزرگ، قدیمی، اخیر، اعتبارسنجی‌نشده،
  خراب)
- جستجوی عمیق (در یادداشت‌ها، تگ‌ها، نام ایمیج‌ها، نام فایل‌ها)

**تحلیل و اعتبارسنجی**

- مقایسه‌ی دو بک‌آپ (side-by-side)
- اعتبارسنجی همه‌ی بک‌آپ‌ها (batch)
- گزارش سلامت (تعداد سالم / خراب / اعتبارسنجی‌نشده، قدیمی‌ترین بک‌آپ، بک‌آپ‌های گم‌شده)
- نمودار تاریخچه‌ی حجم (رشد در طول زمان)

**بازیابی و انتقال**

- بازیابی با تگ جدید (rollback بدون از دست دادن ایمیج فعلی)
- ورود از هر مکان (فایل یا پوشه)
- پاک‌سازی بر اساس سن (حذف بک‌آپ‌های قدیمی‌تر از N روز)

**ذخیره‌سازی**

- انتخاب الگوریتم فشرده‌سازی (gzip / zstd) با سطح
- تقسیم بک‌آپ‌های بزرگ (برای فلش FAT32)
- بک‌آپ در دو مکان (کپی به پوشه‌ی دوم / NAS)

**خودکارسازی**

- بک‌آپ هوشمند (رد کردن ایمیج‌های تغییرنکرده)
- Hook قبل/بعد از ذخیره (اجرای اسکریپت سفارشی)
- گزینه‌ی فرمت خروجی OCI

### [1.2.0] - 2026-12-15

### افزوده شده (۱۷ قابلیت جدید)

- دکمه‌ی لغو (توقف Save/Load در میانه‌ی کار)
- رمزنگاری AES-256-GCM (محافظت با رمز عبور)
- اعتبارسنجی واقعی (بررسی blob-by-blob داخل tar)
- زمان‌بندی هوشمند (توقف بک‌آپ خودکار روی باتری کم)
- پایش پوشه (اعلان هنگام ظاهر شدن فایل‌های `.tar` جدید)
- نام‌گذاری نسخه‌دار (`nginx_latest_2026-12-14.tar`)
- اسنپ‌شات (ذخیره/بازیابی کل وضعیت بک‌آپ)
- تب Timeline (تاریخچه‌ی بک‌آپ بر اساس تاریخ)
- پیشنهادهای پاک‌سازی (توصیه‌های هوشمند دیسک)
- گزارش‌ساز (خروجی HTML یا Markdown)
- بک‌آپ پرتابل (یک پوشه، مناسب فلش)
- جستجو در لاگ (فیلتر لاگ‌های فعالیت)
- اقدامات سریع Tray
- نشانگر باتری
- ایمنی والیوم (تشخیص کانتینرها قبل از بازیابی)
- حالت کم‌مصرف
- حفظ وضعیت پنجره (اندازه/موقعیت)

### [1.1.0] - 2026-12-14

### افزوده شده (۱۷ قابلیت جدید)

- Manifest بک‌آپ با SHA256 checksum
- چرخش خودکار (نگه‌داشتن N بک‌آپ آخر)
- ذخیره‌ی افزایشی (رد کردن ایمیج‌های ذخیره‌شده)
- بک‌آپ فشرده (`.tar.gz`)
- بارگذاری هوشمند (رد کردن ایمیج‌های موجود بر اساس تگ یا ID)
- گزینه‌ی بارگذاری اجباری
- پیش‌نمایش بارگذاری (dry-run)
- بررسی checksum هنگام بارگذاری
- Drag & Drop فایل‌های `.tar`
- دریافت از رجیستری
- بک‌آپ خودکار بعد از pull
- تجزیه‌ی Docker Compose
- بنر هشدار Docker context
- پاک‌سازی ایمیج‌های بی‌تگ
- بک‌آپ خودکار زمان‌بندی‌شده
- پروفایل‌های بک‌آپ
- Command palette (`Ctrl+K`)
- میانبرهای کیبورد
- System tray
- اعلان‌های دسکتاپ
- داشبورد
- نمایش مصرف دیسک
- لاگ‌های پایدار فعالیت
- مقایسه با manifest سیستم دیگر
- تنظیمات به‌عنوان تب جدا
- خروجی/ورودی تنظیمات و manifest
- چندزبانه: English، فارسی (RTL)، 中文

### تغییر یافته — بازطراحی UI (۳ جلسه)

- بازطراحی کامل بصری با design token
- هدر مینیمال با برند + ۴ دکمه‌ی آیکونی
- جایگزینی ایموجی‌ها با Lucide icon
- تب‌های Chrome-style
- drawer جمع‌شونده‌ی فعالیت
- Toggle switch در تنظیمات
- Skeleton loading
- Custom scrollbar با تم
- پشتیبانی از reduced-motion

### [1.0.0] - انتشار اولیه
- انتشار اولیه‌ی Docker Backup Manager
- قابلیت پایه‌ی ذخیره/بارگذاری
- پایه‌ی رابط چندزبانه