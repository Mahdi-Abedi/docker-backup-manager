# Backups Tab

The **Backups** tab manages all your `.tar` and `.tar.gz` backup files.

## Table Columns

| Column        | Description                                          |
|---------------|------------------------------------------------------|
| **Checkbox**  | Select multiple backups                              |
| **Image**     | Image name from the manifest (or `—` if not tracked) |
| **File**      | Backup filename                                      |
| **Size (MB)** | File size                                            |
| **Modified**  | Last modification date                               |

A **🔒 lock icon** appears next to filenames that have a stored SHA256 checksum.

## Actions

### Primary Actions

- **📥 Load All** — Restore all backup files. Existing images are skipped by tag (or by ID if "Compare image IDs" is on).
- **⚠ Force Load All** — Load all files regardless of existing images (re-imports everything).
- **📥 Load Selected** — Load only the checked files.
- **🗑 Delete** — Delete checked files (with confirmation).
- **📂 Open Folder** — Open the backup folder in your file manager.

## Per-Row Actions

Each row has two small buttons:

- **📥** — Load this single backup
- **🗑** — Delete this file (with confirmation)

## Right-Click Menu

- **📥 Load** — Load this backup
- **📂 Show in folder** — Reveal in file manager
- **📋 Copy path** — Copy full file path
- **🗑 Delete** — Delete file

## Checksums

When **Settings → Verify checksums on load** is enabled, loading a backup:

1. Computes its SHA256
2. Compares with the value in `.manifest.json`
3. Fails with a clear message if they don't match

If a file has no checksum yet, one is computed and stored.

## Preview Before Load

When **Settings → Ask before loading** is on and some images already exist, a modal shows:

- ✅ Images that will be loaded
- ⊘ Images that will be skipped (with reason)

You can review and then click **Proceed**.

## Drag & Drop

Drag any `.tar` or `.tar.gz` file from your file manager **onto the app window** — it loads immediately.

## Empty State

If no backups exist, you'll see a hint with a **Save all images** button.

## Tips

- Backups live in **Settings → Backup folder** (default: `~/DockerBackupManager`)
- The `.manifest.json` file in the same folder tracks metadata (image name, ID, size, checksum, date)
- Files without a manifest entry show `—` in the **Image** column but still work