# Settings Tab

The **Settings** tab controls all application behavior. Changes are **draft-only** until you click **Save changes** — a
yellow dot appears on the tab when you have unsaved changes.

## General

| Setting           | Description                                                                                                                                  |
|-------------------|----------------------------------------------------------------------------------------------------------------------------------------------|
| **Backup folder** | Where `.tar`/`.tar.gz`/`.tar.zst`/`.enc` files are stored. Default: `~/DockerBackupManager`. Click **Change...** to pick a different folder. |

## Automation

| Setting                           | Description                                                     |
|-----------------------------------|-----------------------------------------------------------------|
| **Enable automatic backup**       | If on, saves all images at a fixed interval                     |
| **Interval (minutes)**            | How often to run auto-backup (only shown when the above is on)  |
| **Auto-backup after pull**        | Save an image immediately after `Pull from Registry`            |
| **Smart scheduling**              | Pause automatic backups on battery below minimum level          |
| **Minimum battery (%)**           | Pause auto-backup below this battery level                      |
| **Enable cron scheduling**        | Enable named cron schedule profiles (see Cron section)          |
| **Auto-validate interval (days)** | Run full validation of all backups every N days. `0` = disabled |

### Cron schedules

Full cron expressions are supported in 7-field format: `sec min hour day month dow year`.

Examples:

- `0 0 2 * * * *` — every day at 02:00
- `0 0 3 * * 0 *` — every Sunday at 03:00
- `0 0 4 1 * * *` — first day of every month at 04:00

Schedule profiles are managed from the **Cron** modal (header menu → Cron).

## Backup Options

| Setting                                 | Description                                                                                                                      |
|-----------------------------------------|----------------------------------------------------------------------------------------------------------------------------------|
| **Compare image IDs**                   | Re-save if a tag exists but its ID differs (detects rebuilt images)                                                              |
| **Verify checksums on load**            | Check SHA256 before loading; fails on mismatch                                                                                   |
| **Ask before loading**                  | Show a preview modal when some images already exist                                                                              |
| **Versioned filenames**                 | Append date to filenames to preserve history (e.g. `nginx_latest_2026-12-14.tar`)                                                |
| **Smart backup (only changed)**         | Skip images whose ID hasn't changed since last backup                                                                            |
| **Incremental backup (local registry)** | Save images to a local registry instead of tar files. Docker deduplicates layers automatically. Requires local registry running. |
| **Resume interrupted saves**            | Clean up `.partial` files from interrupted saves on next run                                                                     |
| **Parallel save count**                 | How many images to save simultaneously (1–8). Higher = faster, more disk I/O.                                                    |

## Compression

| Setting                   | Description                                          |
|---------------------------|------------------------------------------------------|
| **Compress backups**      | Save as `.tar.gz` or `.tar.zst` (smaller, slower)    |
| **Compression algorithm** | `gzip` (compatible) or `zstd` (faster, better)       |
| **Compression level**     | `1` (fastest) – `9` (best) for gzip; `1–19` for zstd |

## Storage

| Setting                         | Description                                                                          |
|---------------------------------|--------------------------------------------------------------------------------------|
| **Split large backups (MB)**    | `0` = never split. Files larger than this are split into `.part001`, `.part002`, ... |
| **Secondary backup folder**     | Copy every backup to a second location (e.g. NAS, USB). Empty = disabled.            |
| **Cleanup max age (days)**      | `0` = disabled. Used by Cleanup by Age command.                                      |
| **GFS keep daily**              | Keep last N daily backups (Grandfather-Father-Son rotation)                          |
| **GFS keep weekly**             | Keep last N weekly backups                                                           |
| **GFS keep monthly**            | Keep last N monthly backups                                                          |
| **Disk warning threshold (MB)** | Used by disk forecast to predict "days until full"                                   |
| **Migration include settings**  | Include `settings.json` in migration packages                                        |

## Hooks

| Setting                   | Description                                                            |
|---------------------------|------------------------------------------------------------------------|
| **Pre-save hook script**  | PowerShell (Windows) or shell (Linux/macOS) command to run before Save |
| **Post-save hook script** | Command to run after Save completes                                    |

Hook receives environment variable `DBM_CONTEXT` = `pre_save` or `post_save`.

## Security

| Setting                           | Description                                                                     |
|-----------------------------------|---------------------------------------------------------------------------------|
| **Encrypt backups (AES-256-GCM)** | Requires setting a password each session. Encrypted files get `.enc` extension. |
| **Encryption password**           | Set/change/clear password for the current session. **Not saved to disk**.       |
| **Integrity chain**               | SHA256 chain across manifest entries. Detects tampering.                        |

## System

| Setting                         | Description                                                       |
|---------------------------------|-------------------------------------------------------------------|
| **Close to system tray**        | Hide window to tray instead of quitting                           |
| **Keep last backups per image** | `0` = keep all. Older backups are deleted after successful saves. |
| **Stale warning (hours)**       | Warn in the status bar if no backup in this many hours            |
| **Watch backup folder**         | Notify when new `.tar` files appear in the backup folder          |
| **Export format**               | `docker` (compatible) or `oci` (standards-based)                  |

## Save & Discard

- **Save changes** — Applies the draft settings
- **Discard** — Reverts the draft to the last saved state
- A yellow **unsaved changes** badge appears when the draft differs from saved

## Export & Import

- **📤 Export Settings** — Save all settings to a `.json` file
- **📥 Import Settings** — Load settings from a `.json` file (replaces current)

## Tips

- **Compression** trades speed for space. Great for large images, slower for tiny ones.
- **Compare image IDs** is essential when rebuilding images with the same tag.
- **Keep last N** prevents disk fill-up when auto-backup runs frequently.
- **Smart scheduling** saves battery on laptops.
- **Versioned filenames** lets you roll back to a specific date.
- **Incremental backup** is fastest for repeat saves of large images — Docker only transfers new layers.
- **Parallel save** speeds up many small images, but may slow down on HDD.
- **Cron scheduling** is more flexible than interval — e.g. "every day at 2 AM" vs "every 24 hours".
- **GFS retention** keeps a longer history without filling disk.
- **Disk forecast** needs at least 2 days of history to make a prediction.