# Changelog / تاریخچه تغییرات

All notable changes to **Docker Backup Manager**.
تمام تغییرات قابل توجه در **Docker Backup Manager**.

Format based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
فرمت بر اساس [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

---

## English

### [1.1.0] - 2026-12-14

### Added (17 new features)

**Backup Management**

- Backup manifest with SHA256 checksums (`.manifest.json`)
- Automatic rotation (keep last N backups per image)
- Incremental save (skip already-saved images)
- Compressed backups (`.tar.gz`)
- Full volume management (list, create, delete, backup, restore)

**Load & Restore**
- Smart load (skip existing images by tag or ID)
- Force load option
- Load preview (dry-run before executing)
- Checksum verification on load
- Drag & drop `.tar` files onto window

**Docker Integration**
- Pull from registry
- Auto-backup after pull (optional)
- Docker Compose file parsing
- Docker context warning banner
- Prune dangling images

**Automation & Productivity**
- Automatic scheduled backups
- Backup profiles (save/apply image selections)
- Command palette (`Ctrl+K`)
- Keyboard shortcuts (`Ctrl+S`, `Ctrl+R`, `Ctrl+F`, `Ctrl+E`, `Delete`, `Esc`)
- System tray with minimize-to-tray
- Desktop notifications
- Last backup timestamp with stale warning

**Insights & Diagnostics**
- Dashboard with stats and health
- Disk usage viewer (`docker system df`)
- Persistent activity logs (daily log files)
- Compare with another system's manifest

**Settings & Portability**

- Settings as dedicated tab (not modal)
- Toggle switches for all boolean settings
- Export/import settings
- Export/import manifest
- Multi-language UI: **English**, **فارسی** (RTL), **中文**
- Config-driven language system (easy to add new languages)

### Changed — UI Redesign (3 sessions)

**Session 1 — Foundation**

- Complete visual overhaul with design tokens
- Minimal header with brand + 4 icon buttons
- Replaced all emojis with Lucide icons
- Chrome-style tabs with underline + counter
- Grouped toolbar with primary + "Actions ▾" dropdown
- Custom dropdown menus for header actions

**Session 2 — Layout**

- Settings moved from modal to dedicated tab
- Toggle switches with descriptions
- Activity log as collapsible bottom drawer (hidden when empty)
- Command palette with fuzzy search
- Empty states with icons, hints, and CTA buttons
- Simplified status bar

**Session 3 — Polish**

- Skeleton loading while refreshing
- Tab content fade-in transitions
- Focus rings and keyboard accessibility
- Custom themed scrollbars
- `prefers-reduced-motion` support
- Responsive layout for narrow windows
- Micro-interactions on button press

### Fixed

- Duplicate log entries from both frontend and backend writers
- Search clear button overlapping typed text
- Compose parsing with images missing tags
- Compare report (now shows missing/extra/both)
- Modal button sizing inconsistencies
- Settings content stuck to left side
- Right-click context menu not appearing (event propagation)
- Volume backup failing due to `403 Forbidden` on Docker Hub (now uses local images)

### Compatibility

- 100% backward compatible with v1.0.0 backups
- Old settings files auto-migrate with sensible defaults
- No manual migration needed
- `.tar` files from v1.0.0 work as-is

### Notes

- Requires Docker Desktop / Docker Engine running
- Supported platforms: Windows, macOS, Linux
- Volume backup uses local Docker images (no registry download needed)

### [1.0.0] - Initial release

- Initial release of Docker Backup Manager
- Basic save/load functionality for Docker images
- Multi-language UI foundation

---

## فارسی

### [1.1.0] - 2026-12-14

### افزوده شده (۱۷ قابلیت جدید)

**مدیریت بک‌آپ**

- Manifest بک‌آپ با SHA256 checksum (`.manifest.json`)
- چرخش خودکار (نگه‌داشتن N بک‌آپ آخر هر ایمیج)
- ذخیره‌ی افزایشی (رد کردن ایمیج‌های ذخیره‌شده)
- بک‌آپ فشرده (`.tar.gz`)
- مدیریت کامل والیوم (لیست، ساخت، حذف، بک‌آپ، بازیابی)

**بارگذاری و بازیابی**

- بارگذاری هوشمند (رد کردن ایمیج‌های موجود بر اساس تگ یا ID)
- گزینه‌ی بارگذاری اجباری
- پیش‌نمایش بارگذاری (dry-run قبل از اجرا)
- بررسی checksum هنگام بارگذاری
- Drag & Drop فایل‌های `.tar` روی پنجره

**یکپارچگی با داکر**

- دریافت ایمیج از رجیستری (pull)
- بک‌آپ خودکار پس از pull (اختیاری)
- تجزیه‌ی فایل Docker Compose
- بنر هشدار Docker context
- پاک‌سازی ایمیج‌های بی‌تگ (prune)

**خودکارسازی و بهره‌وری**

- بک‌آپ زمان‌بندی‌شده‌ی خودکار
- پروفایل‌های بک‌آپ (ذخیره/اعمال انتخاب ایمیج‌ها)
- Command palette (`Ctrl+K`)
- میانبرهای کیبورد (`Ctrl+S`, `Ctrl+R`, `Ctrl+F`, `Ctrl+E`, `Delete`, `Esc`)
- System tray با کوچک‌سازی به tray
- اعلان‌های دسکتاپ
- نمایش زمان آخرین بک‌آپ با هشدار کهنگی

**بینش و عیب‌یابی**

- داشبورد با آمار و سلامت
- نمایش مصرف دیسک (`docker system df`)
- لاگ‌های پایدار فعالیت (فایل‌های روزانه)
- مقایسه با manifest سیستم دیگر

**تنظیمات و قابل‌حمل بودن**

- تنظیمات به‌عنوان تب جدا (نه modal)
- Toggle switch برای تمام تنظیمات بولی
- خروجی/ورودی تنظیمات
- خروجی/ورودی manifest
- رابط چندزبانه: **English**، **فارسی** (RTL)، **中文**
- سیستم زبان مبتنی بر config (افزودن زبان جدید آسان)

### تغییر یافته — بازطراحی رابط کاربری (۳ جلسه)

**جلسه ۱ — پایه**

- بازطراحی کامل بصری با design token
- هدر مینیمال با برند + ۴ دکمه‌ی آیکونی
- جایگزینی همه‌ی ایموجی‌ها با Lucide icon
- تب‌های Chrome-style با underline و شمارنده
- نوار ابزار گروه‌بندی‌شده با "Actions ▾"
- منوهای dropdown سفارشی برای اقدامات هدر

**جلسه ۲ — چیدمان**

- انتقال تنظیمات از modal به تب جدا
- Toggle switch با توضیحات
- لاگ فعالیت به‌صورت drawer جمع‌شونده‌ی پایین (پنهان وقتی خالی است)
- Command palette با جستجوی فازی
- Empty state با آیکون، راهنما و دکمه‌ی CTA
- نوار وضعیت ساده‌تر

**جلسه ۳ — پولیش**

- Skeleton loading هنگام بروزرسانی
- انیمیشن fade-in محتوای تب
- Focus ring و دسترسی‌پذیری کیبورد
- Custom scrollbar با تم
- پشتیبانی از `prefers-reduced-motion`
- چیدمان responsive برای پنجره‌های باریک
- Micro-interaction هنگام فشار دکمه

### رفع شده

- لاگ‌های تکراری (هم frontend و هم backend در فایل می‌نوشتند)
- همپوشانی دکمه‌ی پاک کردن جستجو روی متن تایپ‌شده
- تجزیه‌ی Compose برای ایمیج‌های بدون تگ
- گزارش Compare (اکنون missing/extra/both را نشان می‌دهد)
- اندازه‌های نامتوازن دکمه‌های modal
- محتوای Settings چسبیده به سمت چپ
- منوی راست‌کلیک نمایش داده نمی‌شد (event propagation)
- بک‌آپ والیوم شکست می‌خورد به دلیل `403 Forbidden` در Docker Hub (اکنون از ایمیج‌های لوکال استفاده می‌کند)

### سازگاری

- ۱۰۰٪ سازگار با بک‌آپ‌های نسخه v1.0.0
- فایل‌های تنظیمات قدیمی خودکار migrate می‌شوند
- نیازی به migrate دستی نیست
- فایل‌های `.tar` نسخه v1.0.0 بدون تغییر کار می‌کنند

### نکات

- نیازمند Docker Desktop / Docker Engine در حال اجرا
- پلتفرم‌های پشتیبانی‌شده: Windows، macOS، Linux
- بک‌آپ والیوم از ایمیج‌های لوکال داکر استفاده می‌کند (بدون نیاز به دانلود از رجیستری)

### [1.0.0] - انتشار اولیه

- انتشار اولیه‌ی Docker Backup Manager
- قابلیت پایه‌ی ذخیره/بارگذاری ایمیج‌های داکر
- پایه‌ی رابط چندزبانه