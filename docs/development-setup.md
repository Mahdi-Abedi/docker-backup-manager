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

## Run in Development

```bash
npm run tauri dev
```

The first run compiles the Rust backend (5–15 minutes). Subsequent runs are fast (1–3 minutes for frontend changes
only).

Hot reload is enabled for the frontend (React) — save a file and see it in the app immediately.

## Build for Production

```bash
npm run tauri build
```

Installers are created in `src-tauri/target/release/bundle/`:

- **Windows:** `msi\Docker Backup Manager_1.1.0_x64_en-US.msi` and `nsis\...setup.exe`
- **macOS:** `dmg\Docker Backup Manager_1.1.0_x64.dmg`
- **Linux:** `appimage\*.AppImage`, `deb\*.deb`, `rpm\*.rpm`

## Project Structure

```text
docker-backup-manager/
├── src/                      Frontend (React + TypeScript)
│   ├── App.tsx               Main component (all UI)
│   ├── App.css               Styles
│   ├── i18n/
│   │   ├── index.ts          Language config + setup
│   │   └── locales/          Translation files (en, fa, zh)
│   └── main.tsx              Entry point
├── src-tauri/                Backend (Rust)
│   ├── src/
│   │   └── lib.rs            All Tauri commands
│   ├── Cargo.toml
│   ├── tauri.conf.json       App config (name, icons, window)
│   ├── capabilities/         Permissions
│   └── icons/                App icons
├── docs/                     Documentation (VitePress)
├── package.json
└── README.md
```

## Running Docs Locally

```bash
npm run docs:dev
```

Opens at `http://localhost:5173/`.

## Code Style

- **Frontend:** TypeScript strict mode, functional React, hooks
- **Backend:** Rust 2021 edition, `serde` for serialization, async commands
- **Comments:** English only (user-facing text is translated via i18n)

## Common Issues

### `link.exe not found` (Windows)

Install **Visual Studio Build Tools** with the C++ workload.

### First build very slow

That's normal — Rust compiles all dependencies. Subsequent builds are fast.

### `icon.png is not RGBA`

Run `npx @tauri-apps/cli icon src-tauri/icons/source.png` to regenerate all icons.