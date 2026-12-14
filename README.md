[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Version](https://img.shields.io/badge/version-1.1.0-blue.svg)](https://github.com/Mahdi-Abedi/docker-backup-manager/releases)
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
- [Development Setup](https://mahdi-abedi.github.io/docker-backup-manager/development-setup)
- [Adding a Language](https://mahdi-abedi.github.io/docker-backup-manager/adding-language)

## ✨ Features

- **Save images** — Save all or selected Docker images to `.tar` or `.tar.gz`
- **Smart load** — Skip images that already exist (by tag or ID)
- **Checksums** — SHA256 verification for backup integrity
- **Manifest** — Automatic `.manifest.json` tracking all backups
- **Volumes** — Full volume management (create, delete, backup, restore)
- **Auto-backup** — Scheduled or triggered by pull
- **Rotation** — Keep last N backups per image
- **Docker Compose** — Parse `docker-compose.yml` and save those images
- **Profiles** — Save/reuse image selections
- **Dashboard** — Image/backup stats, disk usage, health
- **Prune** — Clean dangling images
- **Compare** — Compare against another system's manifest
- **Multi-language** — English, فارسی (RTL), 中文
- **Command palette** — `Ctrl+K` for everything
- **System tray** — Minimize to tray, background notifications
- **Dark mode** — Follows system or manual toggle

## 📋 Requirements

- Docker Desktop (Windows/macOS) or Docker Engine (Linux)
- Windows 10+, macOS 11+, or modern Linux

## 🚀 Installation

Download the latest release from the [Releases page](https://github.com/Mahdi-Abedi/docker-backup-manager/releases).

### Windows

```powershell
Download and run "Docker Backup Manager_1.1.0_x64-setup.exe" (NSIS installer)
```

### macOS

```bash
Download the .dmg file and drag to Applications
```

### Linux

```bash
# AppImage
chmod +x "Docker Backup Manager_1.1.0_amd64.AppImage"
./"Docker Backup Manager_1.1.0_amd64.AppImage"

# or install the .deb / .rpm
sudo dpkg -i docker-backup-manager_1.1.0_amd64.deb
```

## 📖 Usage

1. Launch the app (Docker must be running)
2. **Images tab** — See all local images, save/load backups
3. **Backups tab** — Manage saved `.tar`/`.tar.gz` files
4. **Volumes tab** — Manage Docker volumes with backup/restore
5. **Settings tab** — Configure paths, auto-backup, preferences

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
```

## 🏗️ Tech Stack

- **Tauri 2** — Cross-platform desktop framework
- **React + TypeScript** — Frontend
- **Rust** — Backend
- **Lucide** — Icons
- **i18next** — Internationalization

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
- [Vite](https://vitejs.dev/) — Build tool (MIT)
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
- [راه‌اندازی توسعه](https://mahdi-abedi.github.io/docker-backup-manager/fa/development-setup)
- [افزودن زبان جدید](https://mahdi-abedi.github.io/docker-backup-manager/fa/adding-language)

## ✨ امکانات

- **ذخیره‌ی ایمیج‌ها** — ذخیره‌ی همه یا ایمیج‌های انتخاب‌شده به `.tar` یا `.tar.gz`
- **بارگذاری هوشمند** — رد کردن ایمیج‌هایی که از قبل موجود هستند (بر اساس تگ یا ID)
- **Checksum** — بررسی SHA256 برای اطمینان از صحت بک‌آپ
- **Manifest** — فایل `.manifest.json` خودکار برای پیگیری بک‌آپ‌ها
- **والیوم‌ها** — مدیریت کامل والیوم (ساخت، حذف، بک‌آپ، بازیابی)
- **بک‌آپ خودکار** — زمان‌بندی‌شده یا پس از pull
- **چرخش** — نگه‌داشتن N بک‌آپ آخر هر ایمیج
- **Docker Compose** — تجزیه‌ی `docker-compose.yml` و ذخیره‌ی ایمیج‌های آن
- **پروفایل‌ها** — ذخیره/استفاده‌ی مجدد از انتخاب ایمیج‌ها
- **داشبورد** — آمار ایمیج/بک‌آپ، مصرف دیسک، سلامت
- **Prune** — پاک‌سازی ایمیج‌های بی‌تگ
- **مقایسه** — مقایسه با manifest سیستم دیگر
- **چندزبانه** — English، فارسی (RTL)، 中文
- **Command palette** — `Ctrl+K` برای همه‌چیز
- **System tray** — کوچک‌سازی به tray، اعلان پس‌زمینه
- **حالت تاریک** — پیرو سیستم یا تغییر دستی

## 📋 پیش‌نیازها

- Docker Desktop (ویندوز/مک) یا Docker Engine (لینوکس)
- ویندوز ۱۰+، مک ۱۱+، یا لینوکس مدرن

## 🚀 نصب

آخرین نسخه را از [صفحه‌ی Releases](https://github.com/Mahdi-Abedi/docker-backup-manager/releases) دانلود کنید.

### ویندوز

```powershell
فایل "Docker Backup Manager_1.1.0_x64-setup.exe" را دانلود و اجرا کنید (نصب‌کننده‌ی NSIS)
```

### مک

```bash
فایل .dmg را دانلود کرده و به پوشه‌ی Applications بکشید
```

### لینوکس

```bash
# AppImage
chmod +x "Docker Backup Manager_1.1.0_amd64.AppImage"
./"Docker Backup Manager_1.1.0_amd64.AppImage"

# یا نصب .deb / .rpm
sudo dpkg -i docker-backup-manager_1.1.0_amd64.deb
```

## 📖 استفاده

1. برنامه را اجرا کنید (داکر باید در حال اجرا باشد)
2. **تب Images** — مشاهده‌ی همه‌ی ایمیج‌های لوکال، ذخیره/بارگذاری بک‌آپ
3. **تب Backups** — مدیریت فایل‌های `.tar`/`.tar.gz` ذخیره‌شده
4. **تب Volumes** — مدیریت والیوم‌های داکر با بک‌آپ/بازیابی
5. **تب Settings** — تنظیم مسیرها، بک‌آپ خودکار، ترجیحات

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
```

## 🏗️ تکنولوژی‌ها

- **Tauri 2** — فریم‌ورک دسکتاپ cross-platform
- **React + TypeScript** — فرانت‌اند
- **Rust** — بک‌اند
- **Lucide** — آیکون‌ها
- **i18next** — چندزبانه‌سازی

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
- [Vite](https://vitejs.dev/) — ابزار build (MIT)