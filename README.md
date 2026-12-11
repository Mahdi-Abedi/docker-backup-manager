# 🐳 Docker Backup Manager

A cross-platform desktop app to backup and restore Docker images and volumes.

## Features

- 💾 Save all or selected Docker images to `.tar` / `.tar.gz`
- 📥 Load backups with smart skip (existing images) and force mode
- 🌐 Multi-language (English / فارسی) with RTL support
- 🌙 Dark mode
- 🖥 System tray with quick actions
- ⏰ Automatic scheduled backups
- 📦 Pull images from registries
- 💾 Backup and restore Docker volumes
- 🔍 Compare with another system's manifest
- 🔔 Toast notifications

## Tech Stack

- **Backend**: Rust + Tauri 2
- **Frontend**: React 18 + TypeScript + Vite
- **i18n**: i18next + react-i18next

## Development

\`\`\`bash
npm install
npm run tauri dev
\`\`\`

## Build

\`\`\`bash
npm run tauri build
\`\`\`

## Platforms

Windows · macOS · Linux