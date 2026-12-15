# Settings Tab

The **Settings** tab controls all application behavior. Changes are **draft-only** until you click **Save changes** — a
yellow dot appears on the tab when you have unsaved changes.

## General

| Setting           | Description                                                                                                                       |
|-------------------|-----------------------------------------------------------------------------------------------------------------------------------|
| **Backup folder** | Where `.tar`/`.tar.gz`/`.enc` files are stored. Default: `~/DockerBackupManager`. Click **Change...** to pick a different folder. |

## Automation

| Setting                     | Description                                                                         |
|-----------------------------|-------------------------------------------------------------------------------------|
| **Enable automatic backup** | If on, saves all images at a fixed interval                                         |
| **Interval (minutes)**      | How often to run auto-backup (only shown when the above is on)                      |
| **Auto-backup after pull**  | Save an image immediately after `Pull from Registry`                                |
| **Smart scheduling**        | Pause automatic backups on battery below minimum level                              |
| **Minimum battery (%)**     | Pause auto-backup below this battery level (only shown when Smart scheduling is on) |

## Backup Options

| Setting                      | Description                                                                       |
|------------------------------|-----------------------------------------------------------------------------------|
| **Compress backups**         | Save as `.tar.gz` (smaller, slower)                                               |
| **Compare image IDs**        | Re-save if a tag exists but its ID differs (detects rebuilt images)               |
| **Verify checksums on load** | Check SHA256 before loading; fails on mismatch                                    |
| **Ask before loading**       | Show a preview modal when some images already exist                               |
| **Versioned filenames**      | Append date to filenames to preserve history (e.g. `nginx_latest_2026-12-14.tar`) |
| **Watch backup folder**      | Notify when new `.tar` files appear in the backup folder                          |

## Security

| Setting                           | Description                                                                                                                |
|-----------------------------------|----------------------------------------------------------------------------------------------------------------------------|
| **Encrypt backups (AES-256-GCM)** | Requires setting a password each session. Encrypted files get `.enc` extension.                                            |
| **Encryption password**           | Set/change/clear password for the current session. The password is **not saved to disk** — you must re-enter it each time. |

### Encryption behavior

When encryption is enabled:

- Files are saved as `<name>.tar.enc` or `<name>.tar.gz.enc`
- A password must be set each session (via the **Encryption password** row)
- The password is used to derive a key with SHA-256
- AES-256-GCM provides both confidentiality and integrity
- Files with wrong password fail with a clear error (no partial decryption)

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

## Tips

- **Compression** trades speed for space. Great for large images, slower for tiny ones.
- **Compare image IDs** is essential when rebuilding images with the same tag (e.g. `nginx:latest`).
- **Keep last N** prevents disk fill-up when auto-backup runs frequently.
- **Smart scheduling** saves battery on laptops — no more surprise backups during a meeting.
- **Versioned filenames** lets you roll back to a specific date.