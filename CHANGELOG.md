# Changelog / تاریخچه تغییرات

All notable changes to **Docker Backup Manager**.
تمام تغییرات قابل توجه در **Docker Backup Manager**.

Format based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
فرمت بر اساس [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

---

## English

---

## 1.6.0 - 2026-12-27

### Added

**Help & Documentation**

- Built-in help modal with 37 sections covering every feature
- Search inside help (searches both titles and content)
- Per-modal help button (`?`) in every modal header — opens the relevant section
- Multi-language help content (English + Persian)
- Markdown rendering with line breaks for multi-line steps

**Onboarding**

- First-run tour with driver.js (7 steps: Welcome, Sidebar, Search, Toolbar, Content, Activity, Status)
- "Show Tour" button in header menu for re-running
- Welcome wizard for first backup (3 steps: backup directory → first backup → done)

**Keyboard Shortcuts**

- Hotkeys modal (`?` key) listing all shortcuts with visual kbd hints
- New shortcuts: `Ctrl+F` (focus search), `Ctrl+E` (export settings), `?` (hotkeys modal)
- Physical key codes (KeyS, KeyR, etc.) — works on any keyboard language

**Sidebar**

- Collapsible groups (Daily / Analysis / Tools / Advanced) with state persisted in localStorage
- All groups except Daily collapsed by default for cleaner look
- Search hint at top of sidebar (opens Command Palette on click)
- Feature descriptions under each item
- Click brand/logo to navigate to Images
- Version number display under app title

**Header**

- Docker status indicator with colored dot (green=running, red=stopped)
- Docker context name displayed when non-default
- Clickable backup directory path (opens folder or Settings if not set)

**Settings**

- Real-time search that filters settings sections (sticky header)
- Basic/Advanced view toggle (Advanced hidden by default)
- Preserved state in localStorage

**UX Improvements**

- Prominent "Save All Now" / "Load All Now" CTA buttons (larger, bolder)
- Selection-aware toolbar — when items selected, shows count and targeted actions
- Rich toast notifications with action buttons (e.g. "Open Folder" after save)
- Error detail modal with Copy button (accessible by clicking error banner)
- Confirm modal with "Don't ask again this session" checkbox
- Search in Volumes tab

**New Help Sections (37 total)**

- Core: Getting Started, Features, Shortcuts, Troubleshooting
- Feature docs: Schedules, GFS Rotation, Health Report, Migration, Selective Restore, Point-in-Time, Layer Diff, Layer
  Search, Integrity Chain, Cleanup, Backup Snapshots, Container Configs, Disk Forecast, Validate All, Compare Two,
  Search in Backups, Size History, Cleanup by Age, Docker Hub Import, Export Script, Import Anywhere, Portable, Report,
  Registry, Prune, Compose, Profiles, Dashboard, Disk Usage, Encryption, Save Metadata, Filter, Restore as New Tag

### Changed

**Feature Names** (to reduce confusion)

- `Snapshots` → `Backup Snapshots` in UI
- `Container Snapshots` → `Container Configs`
- `Compare Two` → `Compare Two Backups`
- `Compare` → `Compare with Another Machine`
- `Deep Search` → `Search in Backups`
- `Layer Search` → `Search by Layer ID`
- `Force Load All` → `Load All (ignore checks)`

**Sidebar**

- Groups are now collapsible (previously all always-visible)
- Advanced collapsed by default (previously expanded)

**Help content**

- Moved from hardcoded to i18n JSON files (easier to update/translate)

### Removed

- Chinese (中文) language support — only English and Persian remain

### Fixed

- Modal animations (fade + scale for smoother open/close)
- RTL border colors in sidebar (border-inline-end instead of border-right)
- driver.js CSS loading via angular.json (TypeScript 6 compatibility)
- aria-label on close buttons in Help and Hotkeys modals
- Backup directory display updated after settings change
- Context menu closing when clicking inside modals
- Help content duplicate titles (title now shown only in markdown, not twice)
- Multi-line help steps now render with proper line breaks

---

## 1.5.0 - 2026-12-26

- Frontend migrated from React to Angular
- All features and UI preserved

### [1.4.0] - 2026-12-22

### Added (22 new features)

**Performance**

- **Parallel save** — save up to N images simultaneously (`parallel_save_count`, default 3)
- **Resume** — interrupted saves clean up `.partial` files automatically on next run

**Storage & Transfer**

- **True incremental backup** — save images to a local registry backend; Docker deduplicates layers automatically (only
  new layers transferred)
- **Local Registry** — start/stop a local Docker registry (`localhost:5000`), list/push/pull/delete images from UI
- **GFS retention** — Grandfather-Father-Son rotation (keep N daily + weekly + monthly)
- **Selective restore** — extract specific files or layers from a backup tar
- **Export backup as script** — generate `.sh` / `.bat` that loads and tags images
- **Migration package** — one-folder export with manifest, settings, and auto-generated restore script

**Analysis & Diagnostics**

- **Size anomaly detection** — warn when an image's size changes by >50% vs its previous backup
- **Layer diff** — compare two backups layer-by-layer (only in 1 / only in 2 / in both)
- **Search by layer** — find backups containing a specific layer ID
- **Disk forecast** — linear regression on size history; predicts days until disk fills
- **Predictive cleanup** — combines forecast + cleanup suggestions; flags urgent cleanup
- **Integrity chain** — SHA256 chain across manifest entries; `verify_integrity_chain` detects tampering

**Automation & Scheduling**

- **Cron scheduling** — full cron expressions (7-field format: `sec min hour day month dow year`)
- **Schedule profiles** — named cron schedules with their own image list, notes, tags, compression
- **Quick backup from tray** — right-click tray → run any enabled schedule profile
- **Auto-validate** — periodic full validation (`auto_validate_interval_days`)
- **Point-in-time restore** — restore all backups created before a given timestamp

**Container & Migration**

- **Container snapshots** — save inspect + logs + image list for all containers
- **Restore container snapshot** — recreate containers from a snapshot
- **Import from Docker Hub** — list public repos for a username, pull all

**Docker Awareness**

- **Auto-start Docker** — "Start Docker" button in offline banner; launches Docker Desktop and waits up to 90s
- **Mid-operation Docker health check** — before each image in Save/Load, verify Docker is still alive; pause cleanly if
  daemon stops

### Changed

- `ManifestEntry` gained `backend` (`"tar"` | `"registry"`) and `registry_ref`
- `Settings` gained: `parallel_save_count`, `auto_validate_interval_days`, `gfs_keep_daily/weekly/monthly`,
  `disk_warning_threshold_mb`, `cron_enabled`, `integrity_chain_enabled`, `resume_enabled`,
  `migration_include_settings`, `incremental_backup_enabled`
- New i18n sections: `registry`, `sizeAnomaly`, `docker.start/starting/started/stoppedMidOperation`
- Docs updated: `settings`, `backups`, `troubleshooting`, `index`

### Fixed

- `create_container_snapshot` had leftover load-notification code (compile error)
- Docker start button stuck at "0s" (early-return didn't emit `docker-started`; CLI call blocked)
- Unused variable warnings (`app`, `last_scheduled`)

### [1.3.1] - 2026-12-18

### Fixed

- **Volume/image backup distinction** — volume backups now stored in manifest with `kind: "volume"` and visually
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
- **Icon-only refresh buttons** — all 7 refresh buttons converted to icon-only
- **Health Report modal opens instantly** — data loads async in background
- **Flat "More" menu** — replaced nested submenu with flat layout + category headers (`ANALYSIS`, `TOOLS`)

### Added

- `menu.analysis` and `menu.tools` i18n keys (EN / FA / ZH)
- `backupKind.*` i18n keys (EN / FA / ZH)
- `docker.*` i18n keys (EN / FA / ZH)
- `health.volumeBackups`, `validateAll.volume`, `compareTwo.noVolume`, `restoreAsNewTag.notVolume` i18n keys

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

### 1.6.0 - 2026-12-27

### افزوده شده

**راهنما و مستندات**

- مودال راهنمای درون‌برنامه‌ای با ۳۷ بخش برای همه‌ی امکانات
- جستجو در راهنما (هم عنوان و هم محتوا)
- دکمه‌ی راهنما (`?`) در هدر هر مودال — بخش مربوطه را باز می‌کند
- محتوای راهنما به دو زبان (انگلیسی + فارسی)
- رندر Markdown با خط‌های جدا برای مراحل چندخطی

**آشنایی اولیه**

- تور بار اول با driver.js (۷ استپ: خوش‌آمد، سایدبار، جستجو، toolbar، محتوا، Activity، Status)
- دکمه‌ی «نمایش تور» در منوی هدر برای اجرای مجدد
- ویزارد خوش‌آمد برای اولین بک‌آپ (۳ مرحله: پوشه‌ی بک‌آپ ← اولین بک‌آپ ← پایان)

**کلیدهای میانبر**

- مودال میانبرها (کلید `?`) با لیست همه‌ی کلیدها به‌صورت بصری
- میانبرهای جدید: `Ctrl+F` (فوکوس جستجو)، `Ctrl+E` (خروجی تنظیمات)، `?` (مودال میانبرها)
- کد فیزیکی کلید (KeyS، KeyR و...) — روی هر زبان کیبورد کار می‌کند

**سایدبار**

- گروه‌های collapsible (روزانه / تحلیل / ابزارها / پیشرفته) با ذخیره‌ی وضعیت در localStorage
- همه‌ی گروه‌ها به‌جز Daily به‌طور پیش‌فرض بسته برای ظاهر تمیزتر
- hint جستجو در بالای سایدبار (کلیک → Command Palette)
- توضیح کوتاه زیر هر آیتم
- کلیک روی brand/logo → رفتن به تب Images
- نمایش شماره‌ی نسخه زیر عنوان برنامه

**هدر**

- نشانگر وضعیت Docker با نقطه‌ی رنگی (سبز=در حال اجرا، قرمز=متوقف)
- نام Docker context وقتی غیرپیش‌فرض باشد
- مسیر بک‌آپ کلیک‌پذیر (باز کردن پوشه یا تنظیمات اگر تنظیم نشده)

**تنظیمات**

- جستجوی زنده که بخش‌های تنظیمات را فیلتر می‌کند (هدر sticky)
- تاگل Basic/Advanced (بخش‌های پیشرفته به‌طور پیش‌فرض پنهان)
- وضعیت در localStorage ذخیره می‌شود

**بهبود UX**

- دکمه‌های CTA برجسته: «همین حالا همه را ذخیره کن» / «همین حالا همه را بارگذاری کن»
- Toolbar آگاه به انتخاب — هنگام انتخاب، تعداد و اقدامات هدفمند
- Toastهای غنی با دکمه‌های action (مثلاً «Open Folder» بعد از ذخیره)
- مودال جزئیات خطا با دکمه‌ی Copy (کلیک روی بنر خطا)
- Confirm modal با checkbox «این جلسه دیگر نپرس»
- جستجو در تب Volumes

**بخش‌های جدید راهنما (۳۷ بخش)**

- اصلی: شروع سریع، امکانات، میانبرها، عیب‌یابی
- راهنمای ویژگی‌ها: زمان‌بندی، چرخش GFS، گزارش سلامت، انتقال، بازیابی انتخابی، نقطه‌ای، تفاوت لایه‌ها، جستجوی لایه،
  زنجیره‌ی یکپارچگی، پاک‌سازی، اسنپ‌شات‌های بکاپ، کانفیگ کانتینرها، پیش‌بینی دیسک، اعتبارسنجی همه، مقایسه‌ی دو، جستجو در
  بک‌آپ‌ها، تاریخچه‌ی حجم، پاک‌سازی بر اساس سن، ورود از Docker Hub، خروجی اسکریپت، ورود از هر مکان، پرتابل، گزارش،
  رجیستری، پاک‌سازی، Compose، پروفایل‌ها، داشبورد، مصرف دیسک، رمزنگاری، ذخیره با جزئیات، فیلتر، بازیابی با تگ جدید

### تغییر یافته

**نام ویژگی‌ها** (برای کاهش ابهام)

- `Snapshots` → `Backup Snapshots` در UI
- `Container Snapshots` → `Container Configs`
- `Compare Two` → `Compare Two Backups`
- `Compare` → `Compare with Another Machine`
- `Deep Search` → `Search in Backups`
- `Layer Search` → `Search by Layer ID`
- `Force Load All` → `Load All (ignore checks)`

**سایدبار**

- گروه‌ها حالا collapsible هستند (قبلاً همیشه قابل مشاهده)
- Advanced به‌طور پیش‌فرض بسته (قبلاً باز)

**محتوای راهنما**

- از hardcoded به فایل‌های JSON i18n منتقل شد (به‌روزرسانی/ترجمه آسان‌تر)

### حذف‌شده

- پشتیبانی زبان چینی (中文) — فقط انگلیسی و فارسی مانده

### رفع‌شده

- انیمیشن مودال‌ها (fade + scale برای باز/بسته‌ی نرم‌تر)
- رنگ border در RTL (border-inline-end به‌جای border-right)
- بارگذاری CSS driver.js از طریق angular.json (سازگاری با TypeScript 6)
- aria-label روی دکمه‌های close در مودال‌های Help و Hotkeys
- نمایش مسیر بک‌آپ بعد از تغییر تنظیمات
- بسته شدن context menu هنگام کلیک داخل مودال
- عنوان تکراری محتوای راهنما (عنوان حالا فقط در markdown، نه دوبار)
- مراحل چندخطی راهنما حالا با خط‌های جدا رندر می‌شوند

---

### 1.5.0 - 2026-12-26
- مهاجرت از React به Angular
- تمام قابلیت‌ها و رابط کاربری حفظ شد

### [1.4.0] - 2026-12-22

### افزوده شده (۲۲ قابلیت جدید)

**عملکرد**

- **ذخیره‌ی موازی** — ذخیره‌ی هم‌زمان N ایمیج (`parallel_save_count`، پیش‌فرض ۳)
- **ادامه (Resume)** — ذخیره‌های قطع‌شده، فایل‌های `.partial` را در اجرای بعدی خودکار پاک‌سازی می‌کنند

**ذخیره‌سازی و انتقال**

- **بک‌آپ افزایشی واقعی** — ذخیره‌ی ایمیج‌ها به رجیستری لوکال؛ Docker خودکار لایه‌ها را یکپارچه می‌کند (فقط لایه‌های
  جدید منتقل می‌شوند)
- **رجیستری لوکال** — شروع/توقف رجیستری Docker لوکال (`localhost:5000`)، list/push/pull/delete ایمیج‌ها از UI
- **چرخش GFS** — چرخش Grandfather-Father-Son (نگه‌داشتن N روزانه + هفتگی + ماهانه)
- **بازیابی انتخابی** — استخراج فایل‌ها یا لایه‌های خاص از tar بک‌آپ
- **خروجی بک‌آپ به اسکریپت** — تولید `.sh` / `.bat` که ایمیج‌ها را load و tag می‌کند
- **بسته‌ی انتقال (Migration)** — خروجی یک‌پوشه‌ای با manifest، تنظیمات، و اسکریپت بازیابی خودکار

**تحلیل و عیب‌یابی**

- **تشخیص حجم غیرعادی** — هشدار در تغییر >۵۰٪ حجم ایمیج نسبت به بک‌آپ قبلی
- **مقایسه‌ی لایه‌ها** — مقایسه‌ی دو بک‌آپ لایه‌به‌لایه (فقط در ۱ / فقط در ۲ / در هر دو)
- **جستجو بر اساس لایه** — پیدا کردن بک‌آپ‌های حاوی یک layer ID خاص
- **پیش‌بینی دیسک** — رگرسیون خطی روی تاریخچه‌ی حجم؛ تخمین روزهای باقی‌مانده تا پر شدن دیسک
- **پاک‌سازی پیش‌بینانه** — ترکیب پیش‌بینی + پیشنهادهای پاک‌سازی؛ پرچم‌گذاری پاک‌سازی فوری
- **زنجیره‌ی یکپارچگی** — زنجیره‌ی SHA256 بین ورودی‌های manifest؛ `verify_integrity_chain` دستکاری را تشخیص می‌دهد

**خودکارسازی و زمان‌بندی**

- **زمان‌بندی Cron** — عبارات کامل cron (فرمت ۷ فیلدی: `sec min hour day month dow year`)
- **پروفایل‌های زمان‌بندی** — زمان‌بندی‌های cron نام‌دار با لیست ایمیج، یادداشت، تگ، فشرده‌سازی مستقل
- **بک‌آپ سریع از tray** — راست‌کلیک tray → اجرای هر پروفایل فعال
- **اعتبارسنجی خودکار** — اعتبارسنجی کامل دوره‌ای (`auto_validate_interval_days`)
- **بازیابی نقطه‌ای (Point-in-time)** — بازیابی همه‌ی بک‌آپ‌های قبل از یک زمان مشخص

**کانتینر و انتقال**

- **اسنپ‌شات کانتینر** — ذخیره‌ی inspect + logs + لیست ایمیج‌ها برای همه‌ی کانتینرها
- **بازیابی اسنپ‌شات کانتینر** — بازسازی کانتینرها از اسنپ‌شات
- **ورود از Docker Hub** — لیست مخازن عمومی یک نام کاربری، pull همه

**آگاهی از Docker**

- **اجرای خودکار Docker** — دکمه‌ی «اجرای Docker» در بنر آفلاین؛ Docker Desktop را اجرا و تا ۹۰ ثانیه منتظر می‌ماند
- **بررسی سلامت Docker حین عملیات** — قبل از هر ایمیج در Save/Load، بررسی زنده بودن Docker؛ توقف تمیز در صورت خاموش شدن
  daemon

### تغییر یافته

- `ManifestEntry` فیلدهای `backend` (`"tar"` | `"registry"`) و `registry_ref` را گرفت
- `Settings` گرفت: `parallel_save_count`, `auto_validate_interval_days`, `gfs_keep_daily/weekly/monthly`,
  `disk_warning_threshold_mb`, `cron_enabled`, `integrity_chain_enabled`, `resume_enabled`,
  `migration_include_settings`, `incremental_backup_enabled`
- بخش‌های جدید i18n: `registry`, `sizeAnomaly`, `docker.start/starting/started/stoppedMidOperation`
- مستندات به‌روزرسانی شد: `settings`, `backups`, `troubleshooting`, `index`

### رفع شده

- `create_container_snapshot` کد notification مربوط به load را داشت (خطای کامپایل)
- دکمه‌ی «اجرای Docker» روی «0s» گیر می‌کرد (early-return رویداد `docker-started` را نمی‌فرستاد؛ فراخوانی CLI بلاک
  می‌کرد)
- هشدارهای unused variable (`app`, `last_scheduled`)

### [1.3.1] - 2026-12-18

### رفع شده

- **تفکیک بک‌آپ والیوم از ایمیج** — بک‌آپ‌های والیوم اکنون با `kind: "volume"` در manifest ذخیره می‌شوند و از بک‌آپ‌های
  ایمیج تفکیک می‌شوند
    - گزارش سلامت دیگر والیوم‌ها را «خراب» علامت نمی‌زند
    - گزارش سلامت کارت جداگانه‌ی «بک‌آپ‌های والیوم» دارد
    - اعتبارسنجی همه‌ی بک‌آپ‌ها آیکون `💽` برای والیوم‌ها نمایش می‌دهد (به‌جای `✗`)
    - مقایسه‌ی دو بک‌آپ والیوم‌ها را با پیام واضح رد می‌کند
    - بازیابی با تگ جدید برای والیوم‌ها غیرفعال است
    - جدول بک‌آپ‌ها نام والیوم را با بج 💽 نشان می‌دهد
    - modal فیلتر بخش «نوع بک‌آپ» اضافه شد
- تعریف تکراری `const now` در `filteredBackups`

### تغییر یافته — بهبود UX

- **بررسی خودکار Docker هر ۱۵ ثانیه**
    - حذف دکمه‌ی Refresh دستی از هدر
    - بنر قرمز آفلاین هنگام توقف Docker
    - اعلان Toast هنگام بازگشت Docker (بروزرسانی خودکار داده‌ها)
- **دکمه‌های Refresh آیکون-فقط** — همه‌ی ۷ دکمه به آیکون-فقط تبدیل شدند
- **باز شدن فوری modal گزارش سلامت** — داده‌ها async لود می‌شوند
- **منوی More به‌صورت flat** — جایگزینی زیرمنو با چیدمان flat + تیترهای `تحلیل`, `ابزارها`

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