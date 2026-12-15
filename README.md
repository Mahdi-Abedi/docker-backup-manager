[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Version](https://img.shields.io/badge/version-1.2.0-blue.svg)](https://github.com/Mahdi-Abedi/docker-backup-manager/releases)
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

- Save all or selected Docker images to `.tar` or `.tar.gz`
- Incremental save (skips already-saved images)
- SHA256 checksums for integrity verification
- AES-256-GCM encryption (optional, per session)
- Automatic rotation (keep last N backups)
- Versioned filenames (`nginx_latest_2026-12-14.tar`)
- Real backup validation (blob-by-blob verification)
- Snapshots — preserve entire backup state at a point in time

**Smart Loading**

- Skip existing images by tag or ID
- Force load option
- Load preview (dry-run)
- Checksum verification
- Drag & drop `.tar` files onto window
- Cancel button for long operations

**Volume Management**

- List volumes with driver, size, mountpoint
- Create and delete volumes
- Backup compressed (`.tar.gz`) or uncompressed (`.tar`)
- Restore with container-safety detection
- Auto-stop containers before restore (optional)

**Automation & Productivity**

- Scheduled auto-backup (battery-aware smart scheduling)
- Auto-backup after pull
- File watcher (notify when new `.tar` files appear)
- Backup profiles (save/apply image selections)
- Command palette (`Ctrl+K`)
- Desktop notifications
- System tray with quick actions (Save All, Load Latest, Dashboard)
- Timeline view — backup history by date
- Cleanup suggestions — smart disk recommendations
- Report generator — HTML or Markdown export
- Portable backup — one folder, everything inside, USB-friendly

**Insights & Diagnostics**

- Dashboard (image/backup stats, health, disk usage)
- Disk usage viewer (`docker system df`)
- Persistent activity logs with search
- Compare with another system's manifest
- Battery indicator in status bar

**Settings & Portability**

- Settings as dedicated tab with unsaved change tracking
- Toggle switches for all boolean settings
- Export/import settings
- Export/import manifest
- Multi-language UI: **English**, **فارسی** (RTL), **中文**
- Config-driven language system (easy to add new languages)

## 📋 Requirements

- **Docker Desktop** (Windows/macOS) or **Docker Engine** (Linux)
- **Windows 10+**, **macOS 11+**, or modern **Linux**

## 🚀 Installation

Download the latest release from the [Releases page](https://github.com/Mahdi-Abedi/docker-backup-manager/releases).

### Windows
```powershell
Download and run "Docker Backup Manager_1.2.0_x64-setup.exe" (NSIS installer)
```

### macOS
```bash
Download the .dmg file and drag to Applications
```

### Linux
```bash
# AppImage
chmod +x "Docker Backup Manager_1.2.0_amd64.AppImage"
./"Docker Backup Manager_1.2.0_amd64.AppImage"

# or install the .deb / .rpm
sudo dpkg -i docker-backup-manager_1.2.0_amd64.deb
```

## 📖 Usage

1. Launch the app (Docker must be running)
2. **Images tab** — See all local images, save/load backups
3. **Backups tab** — Manage saved `.tar`/`.tar.gz` files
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
- **Rust** — Backend (with `aes-gcm`, `sha2`, `notify`, `chrono`)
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

- ذخیره‌ی همه یا ایمیج‌های انتخاب‌شده به `.tar` یا `.tar.gz`
- ذخیره‌ی افزایشی (رد کردن ایمیج‌های ذخیره‌شده)
- SHA256 checksum برای بررسی صحت
- رمزنگاری AES-256-GCM (اختیاری، در هر جلسه)
- چرخش خودکار (نگه‌داشتن N بک‌آپ آخر)
- نام‌گذاری نسخه‌دار (`nginx_latest_2026-12-14.tar`)
- اعتبارسنجی واقعی بک‌آپ (بررسی لایه‌به‌لایه)
- اسنپ‌شات — حفظ کل وضعیت بک‌آپ در یک لحظه

**بارگذاری هوشمند**

- رد کردن ایمیج‌های موجود بر اساس تگ یا ID
- گزینه‌ی بارگذاری اجباری
- پیش‌نمایش بارگذاری (dry-run)
- بررسی checksum
- Drag & Drop فایل‌های `.tar` روی پنجره
- دکمه‌ی لغو برای عملیات طولانی

**مدیریت والیوم‌ها**

- لیست والیوم‌ها با درایور، حجم، مسیر نصب
- ساخت و حذف والیوم
- بک‌آپ فشرده (`.tar.gz`) یا غیرفشرده (`.tar`)
- بازیابی با تشخیص ایمنی کانتینر
- توقف خودکار کانتینرها قبل از بازیابی (اختیاری)

**خودکارسازی و بهره‌وری**

- بک‌آپ خودکار زمان‌بندی‌شده (زمان‌بندی هوشمند با باتری)
- بک‌آپ خودکار بعد از pull
- پایش پوشه (اعلان هنگام ظاهر شدن فایل‌های `.tar` جدید)
- پروفایل‌های بک‌آپ (ذخیره/اعمال انتخاب ایمیج‌ها)
- Command palette (`Ctrl+K`)
- اعلان‌های دسکتاپ
- System tray با اقدامات سریع (Save All، Load Latest، Dashboard)
- نمایش تایم‌لاین — تاریخچه‌ی بک‌آپ بر اساس تاریخ
- پیشنهادهای پاک‌سازی — توصیه‌های هوشمند دیسک
- گزارش‌ساز — خروجی HTML یا Markdown
- بک‌آپ پرتابل — یک پوشه، همه‌چیز داخل، مناسب فلش

**بینش و عیب‌یابی**

- داشبورد (آمار ایمیج/بک‌آپ، سلامت، مصرف دیسک)
- نمایش مصرف دیسک (`docker system df`)
- لاگ‌های پایدار فعالیت با جستجو
- مقایسه با manifest سیستم دیگر
- نشانگر باتری در نوار وضعیت

**تنظیمات و قابل‌حمل بودن**

- تنظیمات به‌عنوان تب جدا با ردیابی تغییرات ذخیره‌نشده
- Toggle switch برای تمام تنظیمات بولی
- خروجی/ورودی تنظیمات
- خروجی/ورودی manifest
- رابط چندزبانه: **English**، **فارسی** (RTL)، **中文**
- سیستم زبان مبتنی بر config (افزودن زبان جدید آسان)

## 📋 پیش‌نیازها

- **Docker Desktop** (ویندوز/مک) یا **Docker Engine** (لینوکس)
- **ویندوز ۱۰+**، **مک ۱۱+**، یا **لینوکس** مدرن

## 🚀 نصب

آخرین نسخه را از [صفحه‌ی Releases](https://github.com/Mahdi-Abedi/docker-backup-manager/releases) دانلود کنید.

### ویندوز
```powershell
فایل "Docker Backup Manager_1.2.0_x64-setup.exe" را دانلود و اجرا کنید (نصب‌کننده‌ی NSIS)
```

### مک
```bash
فایل .dmg را دانلود کرده و به پوشه‌ی Applications بکشید
```

### لینوکس
```bash
# AppImage
chmod +x "Docker Backup Manager_1.2.0_amd64.AppImage"
./"Docker Backup Manager_1.2.0_amd64.AppImage"

# یا نصب .deb / .rpm
sudo dpkg -i docker-backup-manager_1.2.0_amd64.deb
```

## 📖 استفاده

1. برنامه را اجرا کنید (داکر باید در حال اجرا باشد)
2. **تب Images** — مشاهده‌ی همه‌ی ایمیج‌های لوکال، ذخیره/بارگذاری بک‌آپ
3. **تب Backups** — مدیریت فایل‌های `.tar`/`.tar.gz` ذخیره‌شده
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
- **Rust** — بک‌اند (با `aes-gcm`، `sha2`، `notify`، `chrono`)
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