# Backups Tab

The **Backups** tab manages all your `.tar`, `.tar.gz`, `.tar.zst`, and `.enc` backup files (both images and volumes).

## Table Columns

| Column        | Description                                                                   |
|---------------|-------------------------------------------------------------------------------|
| **Checkbox**  | Select multiple backups                                                       |
| **★**         | Favorite (favorites are never deleted by rotation/cleanup)                    |
| **Image**     | Image name from manifest, or volume name with 💽 badge, or `—` if not tracked |
| **File**      | Backup filename                                                               |
| **Notes**     | Notes and tags preview                                                        |
| **Size (MB)** | File size                                                                     |
| **Modified**  | Last modification date                                                        |

**Badges next to filenames:**

- 💽 **Volume badge** — this is a volume backup (not an image). Shows `volume_name` instead of image
- 🔒 **Lock icon** — SHA256 checksum is stored in the manifest
- 🔐 **Encrypted badge** — file is encrypted (`.enc` extension)
- ⧉ **Split badge** — file is split into parts (`volume_*.part001`, `part002`, ...)
- `gzip` / `zstd` **Compression badge** — compression algorithm used

## Backup Kinds

Docker Backup Manager handles two kinds of backups:

| Kind       | Source        | Icon in table                 |
|------------|---------------|-------------------------------|
| **image**  | Docker image  | (default, shows `image_name`) |
| **volume** | Docker volume | 💽 (shows volume name)        |

The **Filter** button lets you show only images, only volumes, or both.

### What's different for volume backups?

- **Validation** — volume backups don't have a Docker image manifest inside, so validation is skipped (💽 icon in
  Validate All, not ✗)
- **Health Report** — volume backups are counted separately (not as "corrupted")
- **Compare Two** — cannot compare volume backups (only images)
- **Restore as New Tag** — disabled for volume backups (use Volumes tab instead)
- **Restore from Backup** — use the 📥 Load button (same as image backup, but result is files restored to volume folder)

## Actions

### Primary Actions

- **📥 Load All** — Restore all backup files. Existing images are skipped by tag (or by ID if "Compare image IDs" is on).
  Volume backups are restored to their volume folder.
- **⚠ Force Load All** — Load all files regardless of existing images
- **📥 Load Selected** — Load only the checked files
- **🗑 Delete** — Delete checked files (with confirmation)
- **📂 Open Folder** — Open the backup folder in your file manager
- **🔍 Filter** — Open filter modal (with badge showing active filter count)

### Cancel Button

While loading or saving, a **Cancel** button appears in the progress bar. Click it to stop after the current image
finishes.

## Per-Row Actions

Each row has four small buttons:

- **📥** — Load this single backup
- **✓** — Validate this backup (verify layer blobs inside tar — **only for image backups**)
- **📝** — Edit notes / tags / favorite
- **🗑** — Delete this file (with confirmation)

The **✓** button shows:

- `✓` (green) — backup validated successfully
- `✗` (red) — validation failed (hover for reason)
- `…` — currently validating

## Right-Click Menu

Common for all backups:
- **📥 Load** — Load this backup
- **✓ Validate backup** — Verify integrity (only image backups)
- **📝 Edit metadata** — Notes / tags / favorite
- **★ Favorite** / **☆ Unfavorite**
- **📂 Show in folder**
- **📋 Copy path**
- **🗑 Delete**

**Image backups only:**

- **🏷 Restore as New Tag** — Load with a new tag (rollback without overwriting current images)

## Advanced Filter

Click **Filter** in the toolbar to open the filter modal. Options:

| Filter          | What it shows                   |
|-----------------|---------------------------------|
| **Backup kind** | All / Image / Volume            |
| **Encrypted**   | All / Encrypted / Not encrypted |
| **Favorites**   | Only favorites                  |
| **Split**       | Only split backups              |
| **With notes**  | Only backups with notes         |
| **With tags**   | Only backups with tags          |
| **Large**       | Only > 500 MB                   |
| **Old**         | Only > 30 days                  |
| **Recent**      | Only < 7 days                   |
| **Unvalidated** | Never validated                 |
| **Corrupted**   | Validation failed               |

Active filters show as a badge count on the Filter button. **Clear** resets all.

## Validation

Click **✓** on any image backup to validate:

1. Reads `manifest.json` inside the tar
2. Lists all `Layers` and `Config` entries
3. Checks every referenced blob exists in tar
4. Reports:
    - **✓ Valid**: "All 24 blobs verified for 3 image(s)"
    - **✗ Invalid**: "2 of 24 layer files are missing from tar"

**Volume backups** are skipped (they have no image manifest).

## Empty State

If no backups exist, you'll see a hint with a **Save all images** button.

## Tips

- Backups live in **Settings → Backup folder** (default: `~/DockerBackupManager`)
- The `.manifest.json` file tracks metadata (image name, ID, size, checksum, date, notes, tags, kind, compression)
- **Versioned filenames** (in Settings) append dates so you can keep multiple versions
- **File watcher** (in Settings) notifies you when a new `.tar` file appears in the folder — e.g. copied from a USB
  drive
- **Split backups** — large backups split into `.part001`, `.part002`, ... Reassembled automatically on load
- **Secondary backup** — every backup copied to a second location (NAS, USB) if configured