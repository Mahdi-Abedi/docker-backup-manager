[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Version](https://img.shields.io/badge/version-1.4.0-blue.svg)](https://github.com/Mahdi-Abedi/docker-backup-manager/releases)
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
- Smart backup (skips images whose ID hasn't changed)
- SHA256 checksums for integrity verification
- AES-256-GCM encryption (optional, per session)
- Automatic rotation (keep last N backups, favorites never deleted)
- Versioned filenames (`nginx_latest_2026-12-14.tar`)
- Split large backups into parts (for FAT32 USB drives)
- Dual-location backup (copy to secondary folder / NAS)
- Real backup validation (blob-by-blob verification)
- Snapshots — preserve entire backup state at a point in time
- Pre/post save hooks (run custom scripts)

**Volume Management**
- List volumes with driver, size, mountpoint
- Create and delete volumes
- Backup compressed (`.tar.gz`) or uncompressed (`.tar`)
- Restore with container-safety detection
- Volume backups are visually distinguished from image backups (💽 badge)

**Load & Restore**

- Smart load (skip existing images by tag or ID)
- Force load option
- Load preview (dry-run before executing)
- Restore as new tag (rollback without losing current images)
- Checksum verification on load
- Drag & drop `.tar` files onto window
- Cancel button for long operations

**Insights & Diagnostics**

- Dashboard (image/backup stats, health, disk usage)
- Health report (healthy / corrupted / unvalidated / volume counts)
- Validate all backups (batch verification)
- Compare two backups (side-by-side diff)
- Compare with another system's manifest
- Size history chart (growth over time)
- Disk usage viewer (`docker system df`)
- Deep search (in notes, tags, image names, filenames)
- Cleanup suggestions (dangling, unbacked, old)
- Cleanup by age (delete backups older than N days)
- Report generator — HTML or Markdown export

**Automation & Productivity**

- Automatic scheduled backups (battery-aware smart scheduling)
- Auto-backup after pull
- File watcher (notify when new `.tar` files appear)
- Backup profiles (save/apply image selections)
- Command palette (`Ctrl+K`)
- Desktop notifications
- System tray with quick actions
- Timeline view — backup history by date
- Portable backup — one folder, everything inside, USB-friendly
- Import from anywhere (files or folders)
- Backup notes, tags, and favorites (for organization)
- Advanced filter (10+ filter types including backup kind)

  **Advanced v1.4.0**
- Cron-based schedule profiles (7-field cron expressions)
- Parallel save (up to 8 images simultaneously)
- Resume interrupted saves
- Container snapshots (config + env + ports + logs)
- Migration package (USB-friendly, self-contained)
- Export backup as `.sh` / `.ps1` script
- Layer diff (compare two backups)
- Layer search (find backups by layer ID)
- Point-in-time restore (restore as of a date)
- GFS retention (grandfather-father-son)
- Disk forecast (predict days until full)
- Integrity chain (detect manifest tampering)
- Selective restore (extract specific files from tar)
- Import from Docker Hub (by username)
- Local registry push
- Scheduled auto-validate
- Size anomaly detection
- Predictive cleanup suggestions

**Settings & Portability**
- Settings as dedicated tab with unsaved change tracking
- Compression algorithm selection (gzip / zstd) with levels
- Export/import settings
- Export/import manifest
- Multi-language UI: **English**, **فارسی** (RTL), **中文**
- Config-driven language system (easy to add new languages)

**Docker Awareness**

- Auto-checks Docker every 15 seconds
- Offline banner when Docker stops (auto-refreshes when back)
- Docker context warning banner

## 📋 Requirements

- **Docker Desktop** (Windows/macOS) or **Docker Engine** (Linux)
- **Windows 10+**, **macOS 11+**, or modern **Linux**

## 🚀 Installation

Download the latest release from the [Releases page](https://github.com/Mahdi-Abedi/docker-backup-manager/releases).

### Windows
```powershell
Download and run "Docker Backup Manager_1.3.1_x64-setup.exe" (NSIS installer)
```

### macOS
```bash
Download the .dmg file and drag to Applications
```

### Linux
```bash
# AppImage
chmod +x "Docker Backup Manager_1.3.1_amd64.AppImage"
./"Docker Backup Manager_1.3.1_amd64.AppImage"

# or install the .deb / .rpm
sudo dpkg -i docker-backup-manager_1.3.1_amd64.deb
```

## 📖 Usage

1. Launch the app (Docker Desktop must be running — the app checks automatically)
2. **Images tab** — See all local images, save/load backups
3. **Backups tab** — Manage saved `.tar`/`.tar.gz`/`.tar.zst` files
4. **Volumes tab** — Manage Docker volumes with backup/restore
5. **Timeline tab** — Browse backup history by date
6. **Settings tab** — Configure paths, auto-backup, encryption, preferences

### Keyboard Shortcuts

| Shortcut | Action             |
|----------|--------------------|
| `Ctrl+K` | Command palette    |
| `Ctrl+S` | Save all images    |
| `Ctrl+R` | Refresh            |
| `Ctrl+F` | Focus search       |
| `Ctrl+E` | Export settings    |
| `Delete` | Delete selected    |
| `Esc`    | Close modals/menus |

## 🛠️ Development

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
- **React + TypeScript** — Frontend
- **Rust** — Backend (with `aes-gcm`, `sha2`, `notify`, `chrono`, `zstd`)
- **Lucide** — Icons
- **i18next** — Internationalization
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
- [Lucide](https://lucide.dev/) — Icons (ISC)
- [React](https://react.dev/) — UI framework (MIT)
- [i18next](https://www.i18next.com/) — Internationalization (MIT)
- [VitePress](https://vitepress.dev/) — Documentation (MIT)
- [aes-gcm](https://crates.io/crates/aes-gcm) — Encryption (MIT/Apache 2.0)
- [notify](https://crates.io/crates/notify) — File watcher (CC0-1.0)
- [zstd](https://crates.io/crates/zstd) — Compression (MIT/Apache 2.0)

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
- بک‌آپ هوشمند (رد کردن ایمیج‌هایی که ID آن‌ها از آخرین بک‌آپ تغییر نکرده)
- SHA256 checksum برای بررسی صحت
- رمزنگاری AES-256-GCM (اختیاری، در هر جلسه)
- چرخش خودکار (نگه‌داشتن N بک‌آپ آخر؛ favorites هرگز حذف نمی‌شوند)
- نام‌گذاری نسخه‌دار (`nginx_latest_2026-12-14.tar`)
- تقسیم بک‌آپ‌های بزرگ (برای فلش FAT32)
- بک‌آپ در دو مکان (کپی به پوشه‌ی دوم / NAS)
- اعتبارسنجی واقعی بک‌آپ (بررسی لایه‌به‌لایه)
- اسنپ‌شات — حفظ کل وضعیت بک‌آپ در یک لحظه
- Hook قبل/بعد از ذخیره (اجرای اسکریپت سفارشی)

**مدیریت والیوم‌ها**
- لیست والیوم‌ها با درایور، حجم، مسیر نصب
- ساخت و حذف والیوم
- بک‌آپ فشرده (`.tar.gz`) یا غیرفشرده (`.tar`)
- بازیابی با تشخیص ایمنی کانتینر
- بک‌آپ والیوم به‌وضوح از بک‌آپ ایمیج تفکیک شده (بج 💽)

**بارگذاری و بازیابی**

- بارگذاری هوشمند (رد کردن ایمیج‌های موجود بر اساس تگ یا ID)
- گزینه‌ی بارگذاری اجباری
- پیش‌نمایش بارگذاری (dry-run)
- بازیابی با تگ جدید (rollback بدون از دست دادن ایمیج فعلی)
- بررسی checksum هنگام بارگذاری
- Drag & Drop فایل‌های `.tar` روی پنجره
- دکمه‌ی لغو برای عملیات طولانی

**بینش و عیب‌یابی**

- داشبورد (آمار ایمیج/بک‌آپ، سلامت، مصرف دیسک)
- گزارش سلامت (تعداد سالم / خراب / اعتبارسنجی‌نشده / والیوم)
- اعتبارسنجی همه‌ی بک‌آپ‌ها (batch)
- مقایسه‌ی دو بک‌آپ (side-by-side)
- مقایسه با manifest سیستم دیگر
- نمودار تاریخچه‌ی حجم (رشد در طول زمان)
- نمایش مصرف دیسک (`docker system df`)
- جستجوی عمیق (در یادداشت‌ها، تگ‌ها، نام ایمیج‌ها، نام فایل‌ها)
- پیشنهادهای پاک‌سازی (بی‌تگ، بدون بک‌آپ، قدیمی)
- پاک‌سازی بر اساس سن (حذف بک‌آپ‌های قدیمی‌تر از N روز)
- گزارش‌ساز — خروجی HTML یا Markdown

**خودکارسازی و بهره‌وری**
- بک‌آپ خودکار زمان‌بندی‌شده (زمان‌بندی هوشمند با باتری)
- بک‌آپ خودکار بعد از pull
- پایش پوشه (اعلان هنگام ظاهر شدن فایل‌های `.tar` جدید)
- پروفایل‌های بک‌آپ (ذخیره/اعمال انتخاب ایمیج‌ها)
- Command palette (`Ctrl+K`)
- اعلان‌های دسکتاپ
- System tray با اقدامات سریع
- نمایش تایم‌لاین — تاریخچه‌ی بک‌آپ بر اساس تاریخ
- بک‌آپ پرتابل — یک پوشه، همه‌چیز داخل، مناسب فلش
- ورود از هر مکان (فایل‌ها یا پوشه‌ها)
- یادداشت، تگ، و علاقه‌مندی برای هر بک‌آپ
- فیلتر پیشرفته (۱۰+ نوع فیلتر شامل نوع بک‌آپ)

**پیشرفته v1.4.0**

- پروفایل‌های زمان‌بندی Cron (عبارت‌های ۷ فیلد)
- ذخیره‌ی موازی (تا ۸ ایمیج هم‌زمان)
- ادامه‌ی ذخیره‌های قطع‌شده
- اسنپ‌شات کانتینر (config + env + ports + logs)
- بسته‌ی انتقال (خودکفا، مناسب فلش)
- خروجی بک‌آپ به‌صورت اسکریپت `.sh` / `.ps1`
- مقایسه‌ی لایه‌ها (بین دو بک‌آپ)
- جستجو بر اساس ID لایه
- بازیابی نقطه‌ای (به تاریخ مشخص)
- نگهداری GFS (Grandfather-Father-Son)
- پیش‌بینی دیسک (تخمین روزهای تا پر شدن)
- زنجیره‌ی یکپارچگی (تشخیص دستکاری manifest)
- بازیابی انتخابی (استخراج فایل‌های خاص از tar)
- ورود از Docker Hub (با نام کاربری)
- push به رجیستری لوکال
- اعتبارسنجی خودکار زمان‌بندی‌شده
- تشخیص حجم غیرعادی
- پیشنهاد پاک‌سازی پیش‌گویانه

**تنظیمات و قابل‌حمل بودن**
- تنظیمات به‌عنوان تب جدا با ردیابی تغییرات ذخیره‌نشده
- انتخاب الگوریتم فشرده‌سازی (gzip / zstd) با سطح
- خروجی/ورودی تنظیمات
- خروجی/ورودی manifest
- رابط چندزبانه: **English**، **فارسی** (RTL)، **中文**
- سیستم زبان مبتنی بر config (افزودن زبان جدید آسان)

**آگاهی از وضعیت Docker**

- بررسی خودکار Docker هر ۱۵ ثانیه
- بنر آفلاین هنگام توقف Docker (بازگشت خودکار هنگام راه‌اندازی مجدد)
- بنر هشدار Docker context

## 📋 پیش‌نیازها

- **Docker Desktop** (ویندوز/مک) یا **Docker Engine** (لینوکس)
- **ویندوز ۱۰+**، **مک ۱۱+**، یا **لینوکس** مدرن

## 🚀 نصب

آخرین نسخه را از [صفحه‌ی Releases](https://github.com/Mahdi-Abedi/docker-backup-manager/releases) دانلود کنید.

### ویندوز
```powershell
فایل "Docker Backup Manager_1.3.1_x64-setup.exe" را دانلود و اجرا کنید (نصب‌کننده‌ی NSIS)
```

### مک
```bash
فایل .dmg را دانلود کرده و به پوشه‌ی Applications بکشید
```

### لینوکس
```bash
# AppImage
chmod +x "Docker Backup Manager_1.3.1_amd64.AppImage"
./"Docker Backup Manager_1.3.1_amd64.AppImage"

# یا نصب .deb / .rpm
sudo dpkg -i docker-backup-manager_1.3.1_amd64.deb
```

## 📖 استفاده

1. برنامه را اجرا کنید (Docker Desktop باید در حال اجرا باشد — برنامه به‌طور خودکار چک می‌کند)
2. **تب Images** — مشاهده‌ی همه‌ی ایمیج‌های لوکال، ذخیره/بارگذاری بک‌آپ
3. **تب Backups** — مدیریت فایل‌های `.tar`/`.tar.gz`/`.tar.zst` ذخیره‌شده
4. **تب Volumes** — مدیریت والیوم‌های داکر با بک‌آپ/بازیابی
5. **تب Timeline** — مرور تاریخچه‌ی بک‌آپ بر اساس تاریخ
6. **تب Settings** — تنظیم مسیرها، بک‌آپ خودکار، رمزنگاری، ترجیحات

### میانبرهای کیبورد

| میانبر   | عملکرد                 |
|----------|------------------------|
| `Ctrl+K` | Command palette        |
| `Ctrl+S` | ذخیره‌ی همه‌ی ایمیج‌ها |
| `Ctrl+R` | بروزرسانی              |
| `Ctrl+F` | تمرکز روی جستجو        |
| `Ctrl+E` | خروجی تنظیمات          |
| `Delete` | حذف انتخاب‌شده‌ها      |
| `Esc`    | بستن modalها/منوها     |

## 🛠️ توسعه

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
- **React + TypeScript** — فرانت‌اند
- **Rust** — بک‌اند (با `aes-gcm`، `sha2`، `notify`، `chrono`، `zstd`)
- **Lucide** — آیکون‌ها
- **i18next** — چندزبانه‌سازی
- **VitePress** — مستندات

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
- [Lucide](https://lucide.dev/) — آیکون‌ها (ISC)
- [React](https://react.dev/) — فریم‌ورک UI (MIT)
- [i18next](https://www.i18next.com/) — چندزبانه‌سازی (MIT)
- [VitePress](https://vitepress.dev/) — مستندات (MIT)
- [aes-gcm](https://crates.io/crates/aes-gcm) — رمزنگاری (MIT/Apache 2.0)
- [notify](https://crates.io/crates/notify) — پایش فایل (CC0-1.0)
- [zstd](https://crates.io/crates/zstd) — فشرده‌سازی (MIT/Apache 2.0)