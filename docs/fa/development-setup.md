# راه‌اندازی توسعه

نحوه‌ی ساخت Docker Backup Manager از سورس.

## پیش‌نیازها

به سه چیز نیاز دارید:

1. **Rust** — [rustup.rs](https://rustup.rs)
2. **Node.js** (v18 یا بالاتر) — [nodejs.org](https://nodejs.org)
3. **ابزارهای ساخت C++**:
    - **ویندوز:** [Visual Studio Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) با «Desktop
      development with C++»
    - **مک:** `xcode-select --install`
    - **لینوکس:**
      `sudo apt install libwebkit2gtk-4.1-dev build-essential libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev`

## کلون

@@@bash
git clone https://github.com/Mahdi-Abedi/docker-backup-manager.git
cd docker-backup-manager
@@@

## نصب وابستگی‌ها

@@@bash
npm install
@@@

## اجرا در حالت توسعه

@@@bash
npm run tauri dev
@@@

اولین اجرا backend Rust را کامپایل می‌کند (۵ تا ۱۵ دقیقه). اجراهای بعدی سریع هستند (۱ تا ۳ دقیقه برای تغییرات
فرانت‌اند).

Hot reload برای فرانت‌اند (React) فعال است — فایل را ذخیره کنید و بلافاصله در برنامه ببینید.

## ساخت برای Production

@@@bash
npm run tauri build
@@@

نصب‌کننده‌ها در `src-tauri/target/release/bundle/` ساخته می‌شوند:

- **ویندوز:** `msi\Docker Backup Manager_1.1.0_x64_en-US.msi` و `nsis\...setup.exe`
- **مک:** `dmg\Docker Backup Manager_1.1.0_x64.dmg`
- **لینوکس:** `appimage\*.AppImage`، `deb\*.deb`، `rpm\*.rpm`

## ساختار پروژه

@@@text
docker-backup-manager/
├── src/ Frontend (React + TypeScript)
│ ├── App.tsx Main component (all UI)
│ ├── App.css Styles
│ ├── i18n/
│ │ ├── index.ts Language config + setup
│ │ └── locales/ Translation files (en, fa, zh)
│ └── main.tsx Entry point
├── src-tauri/ Backend (Rust)
│ ├── src/
│ │ └── lib.rs All Tauri commands
│ ├── Cargo.toml
│ ├── tauri.conf.json App config (name, icons, window)
│ ├── capabilities/ Permissions
│ └── icons/ App icons
├── docs/ Documentation (VitePress)
├── package.json
└── README.md
@@@

## اجرای مستندات به‌صورت محلی

@@@bash
npm run docs:dev
@@@

در `http://localhost:5173/` باز می‌شود.

## سبک کد

- **فرانت‌اند:** TypeScript strict mode، React تابعی، hooks
- **بک‌اند:** Rust 2021 edition، `serde` برای سریالایز، دستورات async
- **کامنت‌ها:** فقط انگلیسی (متن کاربر از طریق i18n ترجمه می‌شود)

## مشکلات رایج

### `link.exe not found` (ویندوز)

**Visual Studio Build Tools** را با workload C++ نصب کنید.

### اولین ساخت خیلی کند است

طبیعی است — Rust همه‌ی وابستگی‌ها را کامپایل می‌کند. ساخت‌های بعدی سریع هستند.

### `icon.png is not RGBA`

دستور `npx @tauri-apps/cli icon src-tauri/icons/source.png` را برای بازتولید همه‌ی آیکون‌ها اجرا کنید.