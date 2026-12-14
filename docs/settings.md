# Settings Tab

The **Settings** tab controls all application behavior. Changes are **draft-only** until you click **Save changes** — a
yellow dot appears on the tab when you have unsaved changes.

## General

| Setting           | Description                                                                                                                |
|-------------------|----------------------------------------------------------------------------------------------------------------------------|
| **Backup folder** | Where `.tar`/`.tar.gz` files are stored. Default: `~/DockerBackupManager`. Click **Change...** to pick a different folder. |

## Automation

| Setting                     | Description                                                    |
|-----------------------------|----------------------------------------------------------------|
| **Enable automatic backup** | If on, saves all images at a fixed interval                    |
| **Interval (minutes)**      | How often to run auto-backup (only shown when the above is on) |
| **Auto-backup after pull**  | Save an image immediately after `Pull from Registry`           |

## Backup Options

| Setting                      | Description                                                         |
|------------------------------|---------------------------------------------------------------------|
| **Compress backups**         | Save as `.tar.gz` (smaller, slower)                                 |
| **Compare image IDs**        | Re-save if a tag exists but its ID differs (detects rebuilt images) |
| **Verify checksums on load** | Check SHA256 before loading; fails on mismatch                      |
| **Ask before loading**       | Show a preview modal when some images already exist                 |

## System

| Setting                           | Description                                                       |
|-----------------------------------|-------------------------------------------------------------------|
| **Close to system tray**          | Hide window to tray instead of quitting                           |
| **Keep last N backups per image** | `0` = keep all. Older backups are deleted after successful saves. |
| **Stale warning (hours)**         | Warn in the status bar if no backup in this many hours            |

## Save & Discard

- **Save changes** — Applies the draft settings
- **Discard** — Reverts the draft to the last saved state
- A yellow **unsaved changes** badge appears when the draft differs from saved

## Export & Import

- **📤 Export Settings** — Save all settings to a `.json` file
- **📥 Import Settings** — Load settings from a `.json` file (replaces current)

Useful for syncing settings across machines or sharing a team-wide configuration.

## Effects Requiring Restart

Most settings apply immediately. **Close to system tray** and **Backup folder** changes take effect for future
operations without a restart.

## Tips

- **Compression** trades speed for space. Great for large images, slower for tiny ones.
- **Compare image IDs** is essential when rebuilding images with the same tag (e.g. `nginx:latest`).
- **Keep last N** prevents disk fill-up when auto-backup runs frequently.