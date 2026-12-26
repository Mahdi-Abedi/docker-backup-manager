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

```bash
git clone https://github.com/Mahdi-Abedi/docker-backup-manager.git
cd docker-backup-manager
```

## نصب وابستگی‌ها

```bash
npm install
```

**اگر در ایران یا پشت شبکه‌ی محدود هستید**، `cargo` ممکن است نتواند به `crates.io` وصل شود. فایل
`src-tauri/.cargo/config.toml` بسازید تا از mirror استفاده کند:

```toml
[source.crates-io]
replace-with = 'rsproxy-sparse'

[source.rsproxy-sparse]
registry = "sparse+https://rsproxy.cn/index/"
```

گزینه‌های دیگر mirror: `ustc` (`sparse+https://mirrors.ustc.edu.cn/crates.io-index/`) یا `tuna` (
`sparse+https://mirrors.tuna.tsinghua.edu.cn/crates.io-index/`).

## اجرا در حالت توسعه

```bash
npm run tauri dev
```

اولین اجرا backend Rust را کامپایل می‌کند (۵ تا ۱۵ دقیقه). اجراهای بعدی سریع هستند (۱ تا ۳ دقیقه برای تغییرات
فرانت‌اند).

Hot reload برای فرانت‌اند (Angular) فعال است — فایل را ذخیره کنید و بلافاصله در برنامه ببینید.

## ساخت برای Production

```bash
npm run tauri build
```

نصب‌کننده‌ها در `src-tauri/target/release/bundle/` ساخته می‌شوند:

- **ویندوز:** `msi\Docker Backup Manager_1.2.0_x64_en-US.msi` و `nsis\...setup.exe`
- **مک:** `dmg\Docker Backup Manager_1.2.0_x64.dmg`
- **لینوکس:** `appimage\*.AppImage`، `deb\*.deb`، `rpm\*.rpm`

> **نکته:** `npm run tauri build` **قبل از** `vite build`، دستور `tsc` (کامپایلر TypeScript) را اجرا می‌کند. خطاهای
> TypeScript که در `npm run tauri dev` مشکلی ایجاد نمی‌کنند (چون Vite با esbuild type-checking را رد می‌کند) در build
> نهایی **شکست می‌خورند**. همه‌ی خطاهای TypeScript را قبل از build رفع کنید.

## ساختار پروژه

```text
docker-backup-manager/
├── src/                      Frontend (Angular + TypeScript)
│   ├── app/
│   │   ├── app.component.*   Main component (layout + modals)
│   │   ├── core/             Services (toast, lang, confirm, actions, ...)
│   │   ├── features/
│   │   │   ├── images/
│   │   │   ├── backups/
│   │   │   ├── volumes/
│   │   │   ├── timeline/
│   │   │   ├── settings/
│   │   │   ├── analysis/
│   │   │   ├── tools/
│   │   │   ├── advanced/
│   │   │   └── dashboard/
│   │   └── core/i18n/        Translation files (en, fa, zh)
│   ├── styles.css            Global styles (copied from old App.css)
│   └── main.ts               Entry point
├── src-tauri/                Backend (Rust, unchanged)
│   └── src/
│       └── lib.rs            All Tauri commands
│   ├── Cargo.toml            Rust dependencies
│   ├── tauri.conf.json       App config (name, icons, window)
│   ├── capabilities/         Permissions
│   ├── icons/                App icons
│   └── .cargo/config.toml    (optional) Registry mirror
├── docs/                     Documentation (VitePress)
│   ├── .vitepress/           Config + theme
│   ├── *.md                  English pages
│   └── fa/                   Persian pages
├── package.json
├── CHANGELOG.md
├── LICENSE
└── README.md
```

## وابستگی‌های Rust (v1.2.0)

crateهای اصلی در `src-tauri/Cargo.toml`:

| Crate                  | کاربرد                                                    |
|------------------------|-----------------------------------------------------------|
| `tauri`                | فریم‌ورک دسکتاپ (با feature `tray-icon`)                  |
| `tauri-plugin-*`       | Opener، notification، dialog، fs، autostart، window-state |
| `serde` / `serde_json` | سریالایز                                                  |
| `serde_yaml`           | تجزیه‌ی فایل Compose                                      |
| `flate2`               | فشرده‌سازی Gzip (`.tar.gz`)                               |
| `chrono`               | فرمت تاریخ/زمان                                           |
| `sha2`                 | SHA-256 checksum (همچنین برای مشتق‌سازی کلید رمزنگاری)    |
| `aes-gcm`              | رمزنگاری AES-256-GCM برای بک‌آپ‌ها                        |
| `getrandom`            | تولید nonce تصادفی برای AES-GCM                           |
| `notify`               | پایش پوشه‌ی بک‌آپ                                         |

## وابستگی‌های فرانت‌اند

- `@angular/core` + `@angular/common` + `@angular/router`
- `@tauri-apps/api` + `@tauri-apps/plugin-*`
- `@lucide/angular` (آیکون‌ها)
- Angular CLI (build + dev server)

وابستگی‌های dev شامل `@angular/cli`, `typescript`, `@tauri-apps/cli`.

## اجرای مستندات به‌صورت محلی

```bash
npm run docs:dev
```

در `http://localhost:5173/docker-backup-manager/` باز می‌شود.

برای ساخت سایت مستندات:

```bash
npm run docs:build
```

خروجی در `docs/.vitepress/dist/` قرار می‌گیرد.

> **نکته درباره‌ی code fence:** در این مخزن، برخی فایل‌های `.md` از
````` به‌جای سه بک‌تیک به‌عنوان code fence استفاده می‌کنند. VitePress برای رندر code block به سه بک‌تیک نیاز دارد. اگر مستندات را ویرایش کردید، برای یکدستی با بقیه‌ی مخزن از `````
> استفاده کنید، ولی قبل از build به سه بک‌تیک برگردانید (در issues بپرسید).

## سبک کد

- **فرانت‌اند:** حالت سخت‌گیرانه‌ی TypeScript، کامپوننت‌های standalone در Angular، سیگنال‌ها (signal، computed)
- **بک‌اند:** Rust 2021 edition، `serde` برای سریالایز، دستورات async
- **کامنت‌ها:** فقط انگلیسی (متن کاربر از طریق i18n ترجمه می‌شود)
- **کلیدهای i18n:** انگلیسی، مقادیر ترجمه‌شده
  **- قالب‌ها (Templates):** از کنترل‌جریان Angular استفاده کنید (@if، @for، @switch)
  **- فیلدهای استفاده‌شده در template نباید private باشند** (قالب‌های Angular نمی‌توانند به اعضای private دسترسی داشته
  باشند)

## مشکلات رایج

### `link.exe not found` (ویندوز)

**Visual Studio Build Tools** را با workload C++ نصب کنید.

### `error: failed to get 'aes-gcm' as a dependency`

مشکل شبکه برای دسترسی به `crates.io`. راه‌اندازی mirror را در بالا ببینید.

### `error: no method named 'timestamp_opt' found for struct 'chrono::Local'`

`TimeZone` را به imports اضافه کنید:

```rust
use chrono::{Local, TimeZone};
```

### اولین ساخت خیلی کند است

طبیعی است — Rust همه‌ی وابستگی‌ها را کامپایل می‌کند. ساخت‌های بعدی سریع هستند.

### `icon.png is not RGBA`

دستور `npx @tauri-apps/cli icon src-tauri/icons/source.png` را برای بازتولید همه‌ی آیکون‌ها اجرا کنید.

### خطاهای TypeScript که در `tauri dev` مشکلی ندارند ولی `tauri build` را می‌شکنند

`tauri dev` از Vite (esbuild) استفاده می‌کند که type-checking را رد می‌کند. `tauri build` ابتدا `tsc` را اجرا می‌کند.
همه‌ی خطاهایی که IDE نشان می‌دهد (مثل unused imports، unused variables) را قبل از build رفع کنید.

### `icon.ico` یا `.icns` گم شده

دستور `npx @tauri-apps/cli icon src-tauri/icons/source.png` را از ریشه‌ی مخزن اجرا کنید.