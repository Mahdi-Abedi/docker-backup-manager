# Changelog

## [1.1.0] - 2026-12-XX

### ✨ New Features (17 total)

**Backup Management**

- Backup manifest with SHA256 checksums
- Smart rotation (keep last N backups per image)
- Incremental save (skip already-saved images)
- Compressed backups (.tar.gz)
- Volume backup support

**Load & Restore**

- Smart load (skip existing images by tag or ID)
- Force load option
- Load preview (dry-run before executing)
- Checksum verification on load
- Drag & drop .tar files onto window

**Docker Integration**

- Pull from registry
- Auto-backup after pull (optional)
- Docker Compose file parsing
- Docker context warning
- Prune dangling images

**Automation & Productivity**

- Automatic scheduled backups
- Backup profiles (save/apply image selections)
- Command shortcuts (Ctrl+S, Ctrl+R, Ctrl+F, Ctrl+E)
- System tray with minimize-to-tray
- Desktop notifications

**Insights & Diagnostics**

- Dashboard with stats and health
- Disk usage viewer (docker system df)
- Persistent activity logs
- Last backup timestamp with stale warning
- Compare with another system's manifest

**Settings & Portability**

- Custom backup directory
- Export/import settings
- Export/import manifest
- Multi-language UI (English / فارسی with RTL)

### 🎨 UI Redesign

- Modern, minimal interface inspired by VS Code and Linear
- Replaced emojis with Lucide icons
- Grouped toolbar with primary/secondary actions
- Collapsible log drawer (bottom panel)
- Command palette (Ctrl+K) for quick actions
- Cleaner status bar
- Smooth animations and transitions
- Improved dark mode

### 🐛 Fixes

- Fixed duplicate log entries
- Fixed search button overlapping text
- Fixed compose file parsing with missing tags
- Fixed compare report (now shows missing/extra/both)
- Fixed modal button sizing inconsistencies

### 🔄 Compatibility

- Fully backward compatible with v1.0.0 backups
- Old settings files auto-migrate with default values
- No manual migration needed