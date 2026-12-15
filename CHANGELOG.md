# Changelog / تاریخچه تغییرات

All notable changes to **Docker Backup Manager**.
تمام تغییرات قابل توجه در **Docker Backup Manager**.

Format based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
فرمت بر اساس [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

---

## English

### [1.2.0] - 2026-12-15

### Added (17 new features)

**Safety & Control**

- **Cancel button** — stop Save/Load operations mid-run
- **AES-256-GCM encryption** — password-protect backups with `.enc` extension
- **Real validation** — verify every layer blob inside a tar
- **Volume safety** — detect containers using a volume before restore; optionally stop and restart them

**Automation**

- **Smart scheduling** — pause auto-backup when battery is below threshold
- **File watcher** — notify when new `.tar` files appear in backup folder
- **Versioned filenames** — `nginx_latest_2026-12-14.tar` preserves history
- **Low-power mode** — auto-backup pauses on battery drain

**Productivity**

- **Snapshots** — save entire backup state; restore or delete
- **Timeline tab** — browse backup history grouped by date
- **Cleanup suggestions** — smart recommendations (dangling, unbacked-up, old)
- **Report generator** — HTML (styled) or Markdown export
- **Portable backup** — one folder, self-contained, USB-friendly
- **Log search** — filter activity logs by keyword
- **Tray quick actions** — Save All, Load Latest, Dashboard from tray menu

**UX**

- **Battery indicator** in status bar (with charging state)
- **Window state** — remembers size and position (via `tauri-plugin-window-state`)

### Changed

- Rust backend grew new dependencies: `aes-gcm`, `getrandom`, `notify`
- New icons from Lucide: `Camera`, `Sparkles`, `Usb`, `Battery`, `Square`, etc.
- Language switcher — dropdown with native names + flags (was cycling)
- Settings tab — added Security section (encryption) and more options
- Volume restore now checks containers first (safety)

### Fixed

- Right-click context menu not appearing (event propagation)
- Search clear button overlapping typed text
- Compose parsing for images without tags
- Compare report (missing/extra/both sections)
- Modal button sizing
- Settings content left-aligned (fixed with flex)
- Volume backup `403 Forbidden` (now uses `docker cp` + local images only)

### Compatibility

- 100% compatible with v1.1.0 backups, settings, and manifests
- No migration required
- Old `.tar` files work as-is
- Encrypted `.enc` files are new — need password to decrypt

### [1.1.0] - 2026-12-14

- 17 new features (manifest, checksums, rotation, compose, profiles, dashboard, ...)
- Complete UI redesign
- Multi-language: English, فارسی (RTL), 中文
- Config-driven language system

### [1.0.0] - Initial release

- Initial release of Docker Backup Manager
- Basic save/load functionality for Docker images
- Multi-language UI foundation

---

## فارسی

### [1.2.0] - 2026-12-15

### افزوده شده (۱۷ قابلیت جدید)

**ایمنی و کنترل**

- **دکمه‌ی لغو** — توقف عملیات ذخیره/بارگذاری در میانه‌ی کار
- **رمزنگاری AES-256-GCM** — محافظت از بک‌آپ با رمز عبور (پسوند `.enc`)
- **اعتبارسنجی واقعی** — بررسی همه‌ی لایه‌های داخل tar
- **ایمنی والیوم** — تشخیص کانتینرهای استفاده‌کننده از والیوم قبل از بازیابی؛ توقف و restart اختیاری

**خودکارسازی**

- **زمان‌بندی هوشمند** — توقف بک‌آپ خودکار وقتی باتری زیر حدآستانه است
- **پایش پوشه** — اعلان هنگام ظاهر شدن فایل‌های `.tar` جدید در پوشه‌ی بک‌آپ
- **نام‌گذاری نسخه‌دار** — `nginx_latest_2026-12-14.tar` تاریخچه را حفظ می‌کند
- **حالت کم‌مصرف** — بک‌آپ خودکار روی باتری کم متوقف می‌شود

**بهره‌وری**

- **اسنپ‌شات** — ذخیره‌ی کل وضعیت بک‌آپ؛ بازیابی یا حذف
- **تب Timeline** — مرور تاریخچه‌ی بک‌آپ بر اساس تاریخ
- **پیشنهاد پاک‌سازی** — توصیه‌های هوشمند (بی‌تگ، بدون بک‌آپ، قدیمی)
- **گزارش‌ساز** — خروجی HTML (با استایل) یا Markdown
- **بک‌آپ پرتابل** — یک پوشه، خودکفا، مناسب فلش
- **جستجو در لاگ** — فیلتر لاگ‌های فعالیت بر اساس کلمه‌ی کلیدی
- **اقدامات سریع tray** — Save All، Load Latest، Dashboard از منوی tray

**تجربه‌ی کاربری**

- **نشانگر باتری** در نوار وضعیت (با وضعیت شارژ)
- **حفظ وضعیت پنجره** — اندازه و موقعیت را به یاد می‌آورد

### تغییر یافته

- بک‌اند Rust با وابستگی‌های جدید: `aes-gcm`، `getrandom`، `notify`
- آیکون‌های جدید از Lucide: `Camera`، `Sparkles`، `Usb`، `Battery`، `Square` و...
- سوئیچر زبان — dropdown با نام بومی + پرچم (جایگزین چرخه‌ای)
- تب تنظیمات — بخش Security اضافه شد (رمزنگاری) و گزینه‌های بیشتر
- بازیابی والیوم اکنون ابتدا کانتینرها را چک می‌کند (ایمنی)

### رفع شده

- منوی راست‌کلیک نمایش داده نمی‌شد (event propagation)
- همپوشانی دکمه‌ی پاک کردن جستجو روی متن
- تجزیه‌ی Compose برای ایمیج‌های بدون تگ
- گزارش Compare (بخش‌های missing/extra/both)
- اندازه‌ی دکمه‌های modal
- محتوای تنظیمات به چپ چسبیده بود (با flex رفع شد)
- بک‌آپ والیوم `403 Forbidden` (اکنون از `docker cp` + ایمیج لوکال استفاده می‌کند)

### سازگاری

- ۱۰۰٪ سازگار با بک‌آپ‌ها، تنظیمات، و manifest نسخه v1.1.0
- نیازی به migrate نیست
- فایل‌های `.tar` قدیمی مثل قبل کار می‌کنند
- فایل‌های `.enc` جدید هستند — نیازمند رمز برای رمزگشایی

### [1.1.0] - 2026-12-14

- ۱۷ قابلیت جدید (manifest، checksum، rotation، compose، profiles، dashboard، ...)
- بازطراحی کامل رابط کاربری
- چندزبانه: English، فارسی (RTL)، 中文
- سیستم زبان مبتنی بر config

### [1.0.0] - انتشار اولیه

- انتشار اولیه‌ی Docker Backup Manager
- قابلیت پایه‌ی ذخیره/بارگذاری ایمیج‌های داکر
- پایه‌ی رابط چندزبانه