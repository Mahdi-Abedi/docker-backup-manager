# Development Setup

How to build Docker Backup Manager from source.

## Prerequisites

You need three things installed:

1. **Rust** — [rustup.rs](https://rustup.rs)
2. **Node.js** (v18 or later) — [nodejs.org](https://nodejs.org)
3. **C++ build tools**:
    - **Windows:** [Visual Studio Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) with "Desktop
      development with C++"
    - **macOS:** `xcode-select --install`
    - **Linux:**
      `sudo apt install libwebkit2gtk-4.1-dev build-essential libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev`

## Clone

```bash
git clone https://github.com/Mahdi-Abedi/docker-backup-manager.git
cd docker-backup-manager
```

## Install Dependencies

```bash
npm install
```

**If you're in Iran or behind a restricted network**, `cargo` may fail to reach `crates.io`. Create
`src-tauri/.cargo/config.toml` to use a mirror:

```toml
[source.crates-io]
replace-with = 'rsproxy-sparse'

[source.rsproxy-sparse]
registry = "sparse+https://rsproxy.cn/index/"
```

Other mirror options: `ustc` (`sparse+https://mirrors.ustc.edu.cn/crates.io-index/`) or `tuna` (
`sparse+https://mirrors.tuna.tsinghua.edu.cn/crates.io-index/`).

## Run in Development

```bash
npm run tauri dev
```

The first run compiles the Rust backend (5–15 minutes). Subsequent runs are fast (1–3 minutes for frontend changes
only).

Hot reload is enabled for the frontend (Angular) — save a file and see it in the app immediately.
## Build for Production

```bash
npm run tauri build
```

Installers are created in `src-tauri/target/release/bundle/`:

- **Windows:** `msi\Docker Backup Manager_1.2.0_x64_en-US.msi` and `nsis\...setup.exe`
- **macOS:** `dmg\Docker Backup Manager_1.2.0_x64.dmg`
- **Linux:** `appimage\*.AppImage`, `deb\*.deb`, `rpm\*.rpm`

> **Note:** `npm run tauri build` runs `tsc` (TypeScript compiler) **before** `vite build`. Type errors that don't block
`npm run tauri dev` (Vite's esbuild skips type-checking) **will** fail production builds. Fix all TypeScript errors
> before building.

## Project Structure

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

## Rust Dependencies (v1.2.0)

Key crates used in `src-tauri/Cargo.toml`:

| Crate                  | Purpose                                                     |
|------------------------|-------------------------------------------------------------|
| `tauri`                | Desktop framework (with `tray-icon` feature)                |
| `tauri-plugin-*`       | Opener, notification, dialog, fs, autostart, window-state   |
| `serde` / `serde_json` | Serialization                                               |
| `serde_yaml`           | Compose file parsing                                        |
| `flate2`               | Gzip compression (`.tar.gz`)                                |
| `chrono`               | Date/time formatting                                        |
| `sha2`                 | SHA-256 checksums (also used for encryption key derivation) |
| `aes-gcm`              | AES-256-GCM encryption for backups                          |
| `getrandom`            | Random nonce generation for AES-GCM                         |
| `notify`               | File watcher (backup folder)                                |

## Frontend Dependencies

- `@angular/core` + `@angular/common` + `@angular/router`
- `@tauri-apps/api` + `@tauri-apps/plugin-*`
- `@lucide/angular` (icons)
- Angular CLI (build + dev server)

Dev dependencies include `@angular/cli`, `typescript`, `@tauri-apps/cli`.

## Running Docs Locally

```bash
npm run docs:dev
```

Opens at `http://localhost:5173/docker-backup-manager/`.

To build the docs site:

```bash
npm run docs:build
```

Output goes to `docs/.vitepress/dist/`.

> **Note about code fences:** In this repository, some `.md` files use
````` instead of triple backticks as code fences. VitePress needs triple backticks to render code blocks. If you edit docs, use `````
> for consistency with the rest of the repo, but convert back before building (see `docs/README.md` if present, or ask in
> issues).

## Code Style

- **Frontend:** TypeScript strict mode, Angular standalone components, signals (`signal`, `computed`)
- **Backend:** Rust 2021 edition, `serde` for serialization, async commands
- **Comments:** English only (user-facing text is translated via i18n)
- **i18n keys:** English keys, translated values
- **Templates:** Use Angular control flow (`@if`, `@for`, `@switch`)
- **No `private` on template-used fields** (Angular templates cannot access `private` members)

## Common Issues

### `link.exe not found` (Windows)

Install **Visual Studio Build Tools** with the C++ workload.

### `error: failed to get 'aes-gcm' as a dependency`

Network issue reaching `crates.io`. See the mirror setup above.

### `error: no method named 'timestamp_opt' found for struct 'chrono::Local'`

Add `TimeZone` to your imports:

```rust
use chrono::{Local, TimeZone};
```

### First build very slow

That's normal — Rust compiles all dependencies. Subsequent builds are fast.

### `icon.png is not RGBA`

Run `npx @tauri-apps/cli icon src-tauri/icons/source.png` to regenerate all icons.

### TypeScript errors that don't fail `tauri dev` but fail `tauri build`

`tauri dev` uses Vite (esbuild) which skips type-checking. `tauri build` runs `tsc` first. Fix all errors reported by
your IDE (e.g. unused imports, unused variables) before building.

### `icon.ico` or `.icns` missing

Run `npx @tauri-apps/cli icon src-tauri/icons/source.png` from the repo root.