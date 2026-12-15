# Keyboard Shortcuts

Speed up your workflow with these shortcuts.

## Global

| Shortcut | Action                                   |
|----------|------------------------------------------|
| `Ctrl+K` | Open Command Palette                     |
| `Ctrl+S` | Save All images                          |
| `Ctrl+R` | Refresh all data                         |
| `Ctrl+F` | Focus the search box                     |
| `Ctrl+E` | Export settings                          |
| `Esc`    | Close modals, menus, and command palette |

> On macOS, use `⌘` (Cmd) instead of `Ctrl`.

## Context-Specific

| Shortcut  | Where           | Action                  |
|-----------|-----------------|-------------------------|
| `Delete`  | Backups tab     | Delete selected backups |
| `↑` / `↓` | Command Palette | Navigate results        |
| `Enter`   | Command Palette | Run selected command    |

## Command Palette

Press `Ctrl+K` (or `⌘K`) to open the command palette — a quick way to run any action.

Type to search commands by name or keyword. Examples:

- `save` → Save All, Save Selected
- `dashboard` → Open Dashboard
- `compose` → Parse Docker Compose
- `theme` → Toggle dark/light
- `language` → Switch language
- `snapshot` → Open Snapshots
- `cleanup` → Cleanup suggestions
- `report` → Generate report
- `portable` → Portable backup
- `timeline` → Open Timeline tab

The palette uses fuzzy matching, so partial words work.

## Available Commands (v1.2.0)

The command palette includes all major actions:

| Command            | Action                        |
|--------------------|-------------------------------|
| Refresh            | Reload all data               |
| Save All           | Save every image              |
| Save Selected      | Save checked images only      |
| Load All           | Restore all backups           |
| Dashboard          | Open the dashboard modal      |
| Disk Usage         | Open disk usage viewer        |
| Settings           | Switch to Settings tab        |
| From Compose       | Parse a `docker-compose.yml`  |
| Profiles           | Manage backup profiles        |
| Pull from Registry | Pull a new image              |
| Prune Dangling     | Delete untagged images        |
| Compare            | Compare with another manifest |
| Snapshots          | Open snapshots modal          |
| Cleanup            | Open cleanup suggestions      |
| Report             | Generate a report             |
| Portable Backup    | Export/import portable folder |
| Timeline           | Switch to Timeline tab        |
| Switch Language    | Cycle to next language        |
| Theme              | Toggle dark/light mode        |

## Tips

- Shortcuts are **disabled while typing** in an input (except `Ctrl+K` and `Esc`).
- The Command Palette is the fastest way to switch language, toggle theme, or reach any action.
- All shortcuts are available from both English and Persian UIs — they use physical keys.
- `Esc` closes **everything**: modals, dropdowns, context menu, command palette.
- When a modal is open, `Esc` closes it (the modal, not the whole app).