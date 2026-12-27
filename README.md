[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Version](https://img.shields.io/badge/version-1.6.0-blue.svg)](https://github.com/Mahdi-Abedi/docker-backup-manager/releases)
[![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-lightgrey.svg)](https://github.com/Mahdi-Abedi/docker-backup-manager/releases)

# 🐳 Docker Backup Manager

A modern, cross-platform desktop application for backing up and restoring Docker images and volumes with a beautiful UI.

---

## 📚 Documentation

Full documentation is available at *
*[mahdi-abedi.github.io/docker-backup-manager](https://mahdi-abedi.github.io/docker-backup-manager/)**.

- [Getting Started](https://mahdi-abedi.github.io/docker-backup-manager/getting-started)
- [Images Tab](https://mahdi-abedi.github.io/docker-backup-manager/images)
- [Backups Tab](https://mahdi-abedi.github.io/docker-backup-manager/backups)
- [Volumes Tab](https://mahdi-abedi.github.io/docker-backup-manager/volumes)
- [Settings](https://mahdi-abedi.github.io/docker-backup-manager/settings)
- [Troubleshooting](https://mahdi-abedi.github.io/docker-backup-manager/troubleshooting)

## ✨ Features

**Backup Management**
- Save all or selected Docker images to `.tar`, `.tar.gz`, or `.tar.zst`
- Incremental save (skips already-saved images)
- **Parallel save** — save up to N images simultaneously
- **True incremental backup** — via local registry (Docker deduplicates layers automatically)
- **Smart backup** — skips images whose ID hasn't changed
- **Resume** — interrupted saves clean up `.partial` files automatically
- SHA256 checksums for integrity verification
- **Integrity chain** — SHA256 chain across manifest entries (detects tampering)
- AES-256-GCM encryption (optional, per session)
- Automatic rotation (keep last N backups, favorites never deleted)
- **GFS retention** — Grandfather-Father-Son rotation (daily + weekly + monthly)
- Versioned filenames (`nginx_latest_2026-12-14.tar`)
- Split large backups into parts (for FAT32 USB drives)
- Dual-location backup (copy to secondary folder / NAS)
- Real backup validation (blob-by-blob verification)
- **Size anomaly detection** — warns on >50% size change
- Snapshots — preserve entire backup state at a point in time
- Pre/post save hooks (run custom scripts)
- **Selective restore** — extract specific files or layers from tar
- **Export backup as script** — generate `.sh` / `.bat` that loads and tags images

**Volume Management**
- List volumes with driver, size, mountpoint
- Create and delete volumes
- Backup compressed (`.tar.gz`) or uncompressed (`.tar`)
- Restore with container-safety detection
- Volume backups are visually distinguished from image backups (💽 badge)

**Local Registry**

- Start/stop a local Docker registry (`localhost:5000`) from the app
- Push/pull/delete images with one click
- Use as incremental backup backend
- List all images with tags and sizes

**Load & Restore**
- Smart load (skip existing images by tag or ID)
- Force load option
- Load preview (dry-run before executing)
- Restore as new tag (rollback without losing current images)
- **Point-in-time restore** — roll back to any date
- Checksum verification on load
- Drag & drop `.tar` files onto window
- Cancel button for long operations
- **Mid-operation Docker health check** — pauses cleanly if daemon stops

**Automation & Scheduling**

- Automatic scheduled backups (battery-aware smart scheduling)
- Auto-backup after pull
- **Cron scheduling** — full cron expressions (7-field format)
- **Schedule profiles** — named cron schedules with their own settings
- **Quick backup from tray** — right-click tray → run any enabled profile
- **Auto-validate** — periodic full validation
- **Migration package** — one-folder export with manifest, settings, and restore script

**Insights & Diagnostics**
- Dashboard (image/backup stats, health, disk usage)
- Health report (healthy / corrupted / unvalidated / volume counts)
- Validate all backups (batch verification)
- Compare two backups (side-by-side diff)
- **Layer diff** — compare two backups layer-by-layer
- **Search by layer** — find backups containing a specific layer ID
- Compare with another system's manifest
- Size history chart (growth over time)
- **Disk forecast** — linear regression on size history; predicts days until disk fills
- Disk usage viewer (`docker system df`)
- Deep search (in notes, tags, image names, filenames)
- Cleanup suggestions (dangling, unbacked, old)
- Cleanup by age (delete backups older than N days)
- **Predictive cleanup** — forecast + cleanup suggestions; flags urgent cleanup
- Report generator — HTML or Markdown export
- **Container snapshots** — save inspect + logs + image list for all containers
- **Restore container snapshot** — recreate containers from a snapshot

**Help & Onboarding**

- **Built-in help** — 37 sections covering every feature (English + Persian)
- **Help search** — filter by title or content
- **Per-modal help** — `?` button in every modal opens the relevant section
- **First-run tour** — guided 7-step walkthrough with driver.js
- **Re-runnable tour** — from the header menu
- **Welcome wizard** — 3-step setup for the first backup
- **Hotkeys modal** (`?`) — visual reference for all shortcuts
- **Feature descriptions** — short hint under every sidebar item

**Productivity**
- Backup profiles (save/apply image selections)
- Command palette (`Ctrl+K`) with search hint in sidebar
- **Collapsible sidebar groups** — Daily / Analysis / Tools / Advanced
- Desktop notifications
- System tray with quick actions
- Timeline view — backup history by date
- Portable backup — one folder, everything inside, USB-friendly
- Import from anywhere (files or folders)
- **Import from Docker Hub** — pull all public repos for a username
- Backup notes, tags, and favorites (for organization)
- Advanced filter (10+ filter types including backup kind)
- File watcher (notify when new `.tar` files appear)
- **Selection-aware toolbar** — when items selected, shows targeted actions
- **Rich toast notifications** — with action buttons (Open Folder, View Backups)
- **Error detail modal** — full error text with Copy button
- **Confirm "don't ask again"** — checkbox in confirmation dialogs

**Settings & Portability**
- Settings as dedicated tab with unsaved change tracking
- **Settings search** — real-time filter of settings sections
- **Basic/Advanced view** — advanced sections hidden by default
- Compression algorithm selection (gzip / zstd) with levels
- Export/import settings
- Export/import manifest
- Multi-language UI: **English**, **فارسی** (RTL)
- Config-driven language system (easy to add new languages)

**Docker Awareness**
- Auto-checks Docker every 15 seconds
- **Docker status indicator** in header (colored dot + context name)
- Offline banner when Docker stops (auto-refreshes when back)
- **Auto-start Docker** from the offline banner (launches Docker Desktop, waits up to 90s)
- Docker context warning banner

**Header & Navigation**

- **Clickable backup directory** — opens folder or Settings
- **Version display** under app title
- **Clickable brand** — jumps to Images tab
- Help button (`?`) — opens built-in help

## 📋 Requirements

- **Docker Desktop** (Windows/macOS) or **Docker Engine** (Linux)
- **Windows 10+**, **macOS 11+**, or modern **Linux**

## 🚀 Installation

Download the latest release from the [Releases page](https://github.com/Mahdi-Abedi/docker-backup-manager/releases).

### Windows
```powershell
Download and run "Docker Backup Manager_1.6.0_x64-setup.exe" (NSIS installer)
```

### macOS
```bash
Download the .dmg file and drag to Applications
```

### Linux
```bash
# AppImage
chmod +x "Docker Backup Manager_1.6.0_amd64.AppImage"
./"Docker Backup Manager_1.6.0_amd64.AppImage"

# or install the .deb / .rpm
sudo dpkg -i docker-backup-manager_1.6.0_amd64.deb
```

## 📖 Usage

1. Launch the app (Docker Desktop must be running — the app checks automatically)
2. On first launch, a tour walks you through the main areas
3. **Images tab** — See all local images, save/load backups
4. **Backups tab** — Manage saved `.tar`/`.tar.gz`/`.tar.zst` files
5. **Volumes tab** — Manage Docker volumes with backup/restore
6. **Timeline tab** — Browse backup history by date
7. **Settings tab** — Configure paths, auto-backup, encryption, preferences

### Keyboard Shortcuts

| Shortcut | Action             |
|----------|--------------------|
| `Ctrl+K` | Command palette    |
| `Ctrl+S` | Save all images    |
| `Ctrl+R` | Refresh            |
| `Ctrl+F` | Focus search       |
| `Ctrl+E` | Export settings    |
| `?`      | Show shortcuts     |
| `Delete` | Delete selected    |
| `Esc`    | Close modals/menus |

## 🛠️ Development

This project uses **Angular** for the frontend and **Tauri 2 + Rust** for the backend.

```bash
# Clone
git clone https://github.com/Mahdi-Abedi/docker-backup-manager.git
cd docker-backup-manager

# Install dependencies
npm install

# Run in development mode
npm run tauri dev

# Build for production
npm run tauri build

# Run docs locally
npm run docs:dev
```

## 🏗️ Tech Stack

- **Tauri 2** — Cross-platform desktop framework
- **Angular** — Frontend
- **Rust** — Backend (with `aes-gcm`, `sha2`, `notify`, `chrono`, `zstd`, `cron`, `reqwest`)
- **Lucide** — Icons
- **driver.js** — First-run tour (MIT)
- **Custom LangService** — Internationalization (JSON-based, English/فارسی)
- **VitePress** — Documentation

## 📝 License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.

You are free to:
- ✅ Use commercially
- ✅ Modify
- ✅ Distribute
- ✅ Use privately

The only requirement is to include the original copyright notice and license text.

## 🙏 Credits

- [Tauri](https://tauri.app/) — Desktop framework (MIT/Apache 2.0)
- [@lucide/angular](https://lucide.dev/) — Angular icon components (ISC)
- [Angular](https://angular.dev/) — UI framework (MIT)
- [driver.js](https://driverjs.com/) — Tour library (MIT)
- [VitePress](https://vitepress.dev/) — Documentation (MIT)
- [aes-gcm](https://crates.io/crates/aes-gcm) — Encryption (MIT/Apache 2.0)
- [notify](https://crates.io/crates/notify) — File watcher (CC0-1.0)
- [zstd](https://crates.io/crates/zstd) — Compression (MIT/Apache 2.0)
- [cron](https://crates.io/crates/cron) — Cron parsing (MIT/Apache 2.0)
- [reqwest](https://crates.io/crates/reqwest) — HTTP client (MIT/Apache 2.0)

---

# 🐳 مدیریت بک‌آپ داکر

یک اپلیکیشن دسکتاپ مدرن و cross-platform برای بک‌آپ و بازیابی ایمیج‌ها و والیوم‌های داکر با رابط کاربری زیبا.

---

## 📚 مستندات

مستندات کامل به زبان فارسی: *
*[mahdi-abedi.github.io/docker-backup-manager/fa](https://mahdi-abedi.github.io/docker-backup-manager/fa/)**

- [شروع](https://mahdi-abedi.github.io/docker-backup-manager/fa/getting-started)
- [تب ایمیج‌ها](https://mahdi-abedi.github.io/docker-backup-manager/fa/images)
- [تب بک‌آپ‌ها](https://mahdi-abedi.github.io/docker-backup-manager/fa/backups)
- [تب والیوم‌ها](https://mahdi-abedi.github.io/docker-backup-manager/fa/volumes)
- [تنظیمات](https://mahdi-abedi.github.io/docker-backup-manager/fa/settings)
- [عیب‌یابی](https://mahdi-abedi.github.io/docker-backup-manager/fa/troubleshooting)

## ✨ امکانات

**مدیریت بک‌آپ**
- ذخیره‌ی همه یا ایمیج‌های انتخاب‌شده به `.tar`، `.tar.gz` یا `.tar.zst`
- ذخیره‌ی افزایشی (رد کردن ایمیج‌های ذخیره‌شده)
- **ذخیره‌ی موازی** — ذخیره‌ی هم‌زمان N ایمیج
- **بک‌آپ افزایشی واقعی** — از طریق رجیستری لوکال (Docker خودکار لایه‌ها را یکپارچه می‌کند)
- **بک‌آپ هوشمند** — رد کردن ایمیج‌هایی که ID آن‌ها از آخرین بک‌آپ تغییر نکرده
- **ادامه (Resume)** — ذخیره‌های قطع‌شده، فایل‌های `.partial` را خودکار پاک‌سازی می‌کنند
- SHA256 checksum برای بررسی صحت
- **زنجیره‌ی یکپارچگی** — زنجیره‌ی SHA256 بین ورودی‌های manifest (تشخیص دستکاری)
- رمزنگاری AES-256-GCM (اختیاری، در هر جلسه)
- چرخش خودکار (نگه‌داشتن N بک‌آپ آخر؛ favorites هرگز حذف نمی‌شوند)
- **چرخش GFS** — چرخش Grandfather-Father-Son (روزانه + هفتگی + ماهانه)
- نام‌گذاری نسخه‌دار (`nginx_latest_2026-12-14.tar`)
- تقسیم بک‌آپ‌های بزرگ (برای فلش FAT32)
- بک‌آپ در دو مکان (کپی به پوشه‌ی دوم / NAS)
- اعتبارسنجی واقعی بک‌آپ (بررسی لایه‌به‌لایه)
- **تشخیص حجم غیرعادی** — هشدار در تغییر >۵۰٪ حجم
- اسنپ‌شات — حفظ کل وضعیت بک‌آپ در یک لحظه
- Hook قبل/بعد از ذخیره (اجرای اسکریپت سفارشی)
- **بازیابی انتخابی** — استخراج فایل‌ها یا لایه‌های خاص از tar
- **خروجی بک‌آپ به اسکریپت** — تولید `.sh` / `.bat` که ایمیج‌ها را load و tag می‌کند

**مدیریت والیوم‌ها**
- لیست والیوم‌ها با درایور، حجم، مسیر نصب
- ساخت و حذف والیوم
- بک‌آپ فشرده (`.tar.gz`) یا غیرفشرده (`.tar`)
- بازیابی با تشخیص ایمنی کانتینر
- بک‌آپ والیوم به‌وضوح از بک‌آپ ایمیج تفکیک شده (بج 💽)

**رجیستری لوکال**

- شروع/توقف رجیستری Docker لوکال (`localhost:5000`) از داخل برنامه
- Push/Pull/Delete ایمیج‌ها با یک کلیک
- استفاده به‌عنوان backend بک‌آپ افزایشی
- لیست همه‌ی ایمیج‌ها با تگ و حجم

**بارگذاری و بازیابی**
- بارگذاری هوشمند (رد کردن ایمیج‌های موجود بر اساس تگ یا ID)
- گزینه‌ی بارگذاری اجباری
- پیش‌نمایش بارگذاری (dry-run)
- بازیابی با تگ جدید (rollback بدون از دست دادن ایمیج فعلی)
- **بازیابی نقطه‌ای (Point-in-time)** — بازگشت به هر تاریخ
- بررسی checksum هنگام بارگذاری
- Drag & Drop فایل‌های `.tar` روی پنجره
- دکمه‌ی لغو برای عملیات طولانی
- **بررسی سلامت Docker حین عملیات** — توقف تمیز در صورت خاموش شدن daemon

**خودکارسازی و زمان‌بندی**

- بک‌آپ خودکار زمان‌بندی‌شده (زمان‌بندی هوشمند با باتری)
- بک‌آپ خودکار بعد از pull
- **زمان‌بندی Cron** — عبارات کامل cron (فرمت ۷ فیلدی)
- **پروفایل‌های زمان‌بندی** — زمان‌بندی‌های cron نام‌دار با تنظیمات مستقل
- **بک‌آپ سریع از tray** — راست‌کلیک tray → اجرای هر پروفایل فعال
- **اعتبارسنجی خودکار** — اعتبارسنجی کامل دوره‌ای
- **بسته‌ی انتقال (Migration)** — خروجی یک‌پوشه‌ای با manifest، تنظیمات، و اسکریپت بازیابی

**بینش و عیب‌یابی**
- داشبورد (آمار ایمیج/بک‌آپ، سلامت، مصرف دیسک)
- گزارش سلامت (تعداد سالم / خراب / اعتبارسنجی‌نشده / والیوم)
- اعتبارسنجی همه‌ی بک‌آپ‌ها (batch)
- مقایسه‌ی دو بک‌آپ (side-by-side)
- **مقایسه‌ی لایه‌ها** — diff لایه‌به‌لایه دو بک‌آپ
- **جستجو بر اساس لایه** — پیدا کردن بک‌آپ‌های حاوی layer ID خاص
- مقایسه با manifest سیستم دیگر
- نمودار تاریخچه‌ی حجم (رشد در طول زمان)
- **پیش‌بینی دیسک** — رگرسیون خطی روی تاریخچه‌ی حجم؛ تخمین روزهای تا پر شدن
- نمایش مصرف دیسک (`docker system df`)
- جستجوی عمیق (در یادداشت‌ها، تگ‌ها، نام ایمیج‌ها، نام فایل‌ها)
- پیشنهادهای پاک‌سازی (بی‌تگ، بدون بک‌آپ، قدیمی)
- پاک‌سازی بر اساس سن (حذف بک‌آپ‌های قدیمی‌تر از N روز)
- **پاک‌سازی پیش‌بینانه** — پیش‌بینی + پیشنهاد پاک‌سازی؛ پرچم‌گذاری فوری
- گزارش‌ساز — خروجی HTML یا Markdown
- **اسنپ‌شات کانتینر** — ذخیره‌ی inspect + logs + لیست ایمیج‌ها
- **بازیابی اسنپ‌شات کانتینر** — بازسازی کانتینرها از اسنپ‌شات

**راهنما و آشنایی**

- **راهنمای درون‌برنامه‌ای** — ۳۷ بخش برای همه‌ی امکانات (انگلیسی + فارسی)
- **جستجو در راهنما** — فیلتر بر اساس عنوان یا محتوا
- **راهنمای هر مودال** — دکمه‌ی ? در هر مودال بخش مربوطه را باز می‌کند
- **تور بار اول** — تور ۷ مرحله‌ای با driver.js
- **اجرای مجدد تور** — از منوی هدر
- **ویزارد خوش‌آمد** — راه‌اندازی ۳ مرحله‌ای برای اولین بک‌آپ
- **مودال میانبرها** (?) — مرجع بصری همه‌ی کلیدهای میانبر
- **توضیح کوتاه ویژگی‌ها** — زیر هر آیتم سایدبار

**بهره‌وری**
- پروفایل‌های بک‌آپ (ذخیره/اعمال انتخاب ایمیج‌ها)
- Command palette (`Ctrl+K`) با hint جستجو در سایدبار
- **گروه‌های collapsible سایدبار** — روزانه / تحلیل / ابزارها / پیشرفته
- System tray با اقدامات سریع
- نمایش تایم‌لاین — تاریخچه‌ی بک‌آپ بر اساس تاریخ
- بک‌آپ پرتابل — یک پوشه، همه‌چیز داخل، مناسب فلش
- ورود از هر مکان (فایل‌ها یا پوشه‌ها)
- **ورود از Docker Hub** — pull همه‌ی مخازن عمومی یک نام کاربری
- یادداشت، تگ، و علاقه‌مندی برای هر بک‌آپ
- فیلتر پیشرفته (۱۰+ نوع فیلتر شامل نوع بک‌آپ)
- پایش پوشه (اعلان هنگام ظاهر شدن فایل‌های `.tar` جدید)
- **Toolbar آگاه به انتخاب** — هنگام انتخاب، اقدامات هدفمند نمایش داده می‌شود
- **Toastهای غنی** — با دکمه‌های action (Open Folder، View Backups)
- **مودال جزئیات خطا** — متن کامل خطا با دکمه‌ی Copy
- **Confirm با «دیگر نپرس» — **checkbox در دیالوگ‌های تأیید

**تنظیمات و قابل‌حمل بودن**
- تنظیمات به‌عنوان تب جدا با ردیابی تغییرات ذخیره‌نشده
- **جستجو در تنظیمات** — فیلتر زنده‌ی بخش‌های تنظیمات
- **نمای Basic/Advanced** — بخش‌های پیشرفته به‌طور پیش‌فرض پنهان
- انتخاب الگوریتم فشرده‌سازی (gzip / zstd) با سطح
- خروجی/ورودی تنظیمات
- خروجی/ورودی manifest
- رابط چندزبانه: **English**، **فارسی** (RTL)
- سیستم زبان مبتنی بر config (افزودن زبان جدید آسان)

**آگاهی از وضعیت Docker**
- بررسی خودکار Docker هر ۱۵ ثانیه
- **نشانگر وضعیت Docker** در هدر (نقطه‌ی رنگی + نام context)
- بنر آفلاین هنگام توقف Docker (بازگشت خودکار هنگام راه‌اندازی)
- **اجرای خودکار Docker** از بنر آفلاین (Docker Desktop را اجرا و تا ۹۰ ثانیه منتظر می‌ماند)
- بنر هشدار Docker context

**هدر و ناوبری**

- **مسیر بک‌آپ کلیک‌پذیر** — باز کردن پوشه یا تنظیمات
- **نمایش نسخه** زیر عنوان برنامه
- **برند کلیک‌پذیر** — رفتن به تب Images
- دکمه‌ی راهنما (?) — باز کردن راهنمای درون‌برنامه‌ای

## 📋 پیش‌نیازها

- **Docker Desktop** (ویندوز/مک) یا **Docker Engine** (لینوکس)
- **ویندوز ۱۰+**، **مک ۱۱+**، یا **لینوکس** مدرن

## 🚀 نصب

آخرین نسخه را از [صفحه‌ی Releases](https://github.com/Mahdi-Abedi/docker-backup-manager/releases) دانلود کنید.

### ویندوز
```powershell
فایل "Docker Backup Manager_1.6.0_x64-setup.exe" را دانلود و اجرا کنید (نصب‌کننده‌ی NSIS)
```

### مک
```bash
فایل .dmg را دانلود کرده و به پوشه‌ی Applications بکشید
```

### لینوکس
```bash
# AppImage
chmod +x "Docker Backup Manager_1.6.0_amd64.AppImage"
./"Docker Backup Manager_1.6.0_amd64.AppImage"

# یا نصب .deb / .rpm
sudo dpkg -i docker-backup-manager_1.6.0_amd64.deb
```

## 📖 استفاده

1. برنامه را اجرا کنید (Docker Desktop باید در حال اجرا باشد — برنامه به‌طور خودکار چک می‌کند)
2. در اولین اجرا، یک تور شما را با بخش‌های اصلی آشنا می‌کند
3. **تب Images** — مشاهده‌ی همه‌ی ایمیج‌های لوکال، ذخیره/بارگذاری بک‌آپ
4. **تب Backups** — مدیریت فایل‌های `.tar`/`.tar.gz`/`.tar.zst` ذخیره‌شده
5. **تب Volumes** — مدیریت والیوم‌های داکر با بک‌آپ/بازیابی
6. **تب Timeline** — مرور تاریخچه‌ی بک‌آپ بر اساس تاریخ
7. **تب Settings** — تنظیم مسیرها، بک‌آپ خودکار، رمزنگاری، ترجیحات

### میانبرهای کیبورد

| میانبر   | عملکرد                 |
|----------|------------------------|
| `Ctrl+K` | Command palette        |
| `Ctrl+S` | ذخیره‌ی همه‌ی ایمیج‌ها |
| `Ctrl+R` | بروزرسانی              |
| `Ctrl+F` | تمرکز روی جستجو        |
| `Ctrl+E` | خروجی تنظیمات          |
| `?`      | نمایش شرتکات ها        |
| `Delete` | حذف انتخاب‌شده‌ها      |
| `Esc`    | بستن modalها/منوها     |

## 🛠️ توسعه

این پروژه از Angular برای فرانت‌اند و Tauri 2 + Rust برای بک‌اند استفاده می‌کند.

```bash
# کلون
git clone https://github.com/Mahdi-Abedi/docker-backup-manager.git
cd docker-backup-manager

# نصب وابستگی‌ها
npm install

# اجرا در حالت توسعه
npm run tauri dev

# ساخت برای production
npm run tauri build

# اجرای مستندات به‌صورت محلی
npm run docs:dev
```

## 🏗️ تکنولوژی‌ها

- **Tauri 2** — فریم‌ورک دسکتاپ cross-platform
- **Angular** — فرانت‌اند
- **Rust** — بک‌اند (با `aes-gcm`، `sha2`، `notify`، `chrono`، `zstd`، `cron`، `reqwest`)
- **Lucide** — آیکون‌ها
- **driver.js** — تور بار اول (MIT)
- **LangService سفارشی** — چندزبانه‌سازی (مبتنی بر JSON، English/فارسی)
  ]()- **VitePress** — مستندات

## 📝 لایسنس

این پروژه تحت **لایسنس MIT** منتشر شده است — برای جزئیات فایل [LICENSE](LICENSE) را ببینید.

شما آزادید:
- ✅ استفاده‌ی تجاری
- ✅ تغییر
- ✅ توزیع
- ✅ استفاده‌ی خصوصی

تنها شرط این است که متن کپی‌رایت اصلی و لایسنس را همراه پروژه نگه دارید.

## 🙏 اعتبارها

- [Tauri](https://tauri.app/) — فریم‌ورک دسکتاپ (MIT/Apache 2.0)
- [@lucide/angular](https://lucide.dev/) — Angular icon components (ISC)
- [Angular](https://angular.dev/) — فریم‌ورک UI (MIT)
- [driver.js](https://driverjs.com/) — کتابخانه تور (MIT)
- [VitePress](https://vitepress.dev/) — مستندات (MIT)
- [aes-gcm](https://crates.io/crates/aes-gcm) — رمزنگاری (MIT/Apache 2.0)
- [notify](https://crates.io/crates/notify) — پایش فایل (CC0-1.0)
- [zstd](https://crates.io/crates/zstd) — فشرده‌سازی (MIT/Apache 2.0)
- [cron](https://crates.io/crates/cron) — تجزیه‌ی Cron (MIT/Apache 2.0)
- [reqwest](https://crates.io/crates/reqwest) — HTTP client (MIT/Apache 2.0)