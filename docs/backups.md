# Backups Tab

The **Backups** tab manages all your `.tar`, `.tar.gz`, `.tar.zst`, and `.enc` backup files (both images and volumes),
plus backups stored in the local registry.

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
- 🐋 **Registry backend badge** — backup is stored in the local registry (incremental mode), not as a tar file on disk
- 🔒 **Lock icon** — SHA256 checksum is stored in the manifest
- 🔐 **Encrypted badge** — file is encrypted (`.enc` extension)
- ⧉ **Split badge** — file is split into parts (`*.part001`, `part002`, ...)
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

## Backup Backends

Since v1.4.0, image backups can use one of two backends:

| Backend                    | Stored as                            | Where                             | Badge  |
|----------------------------|--------------------------------------|-----------------------------------|--------|
| **tar** (default)          | `.tar` / `.tar.gz` / `.tar.zst` file | Backup folder                     | (none) |
| **registry** (incremental) | Docker image layers                  | Local registry (`localhost:5000`) | 🐋     |

### Tar backend

- Classic backup: full image is written to a single file
- Works offline, portable, can be copied to USB
- Full size on disk per backup (unless compression/split is used)

### Registry backend (incremental)

- Enabled via **Settings → Backup options → Incremental backup (local registry)**
- When saving, the app:
    1. Ensures the local registry is running
    2. Tags the image as `localhost:5000/dbm/<name>:latest`
    3. Pushes the image to the registry
- **Docker automatically deduplicates layers** — only new layers are transferred on repeated saves
- Much faster and smaller on repeated saves of similar images (e.g. rebuilt images with the same base layers)
- Manifest entry gets `backend: "registry"` and `registry_ref: "localhost:5000/..."`
- Table row shows a 🐋 badge instead of a file
- **Load** pulls from the registry and re-tags as the original image name
- **Delete** removes only the manifest entry (registry data stays until you delete it from the Local Registry modal)

> **Note:** The local registry uses a Docker volume mounted at `~/DockerBackupRegistryData`. Delete that folder to fully
> remove registry data.

## Actions

### Primary Actions

- **📥 Load All** — Restore all backup files (and registry entries). Existing images are skipped by tag (or by ID if "
  Compare image IDs" is on). Volume backups are restored to their volume folder.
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
- **✓** — Validate this backup (verify layer blobs inside tar — **only for image backups with tar backend**)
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
- **📂 Show in folder** — (not shown for registry backend)
- **📋 Copy path** — (not shown for registry backend)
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

**Volume backups** and **registry backups** are skipped (no tar file to validate).

## Empty State

If no backups exist, you'll see a hint with a **Save all images** button.

## Tips

- Backups live in **Settings → Backup folder** (default: `~/DockerBackupManager`)
- The `.manifest.json` file tracks metadata (image name, ID, size, checksum, date, notes, tags, kind, backend,
  compression)
- **Versioned filenames** (in Settings) append dates so you can keep multiple versions
- **File watcher** (in Settings) notifies you when a new `.tar` file appears in the folder
- **Split backups** — large backups split into `.part001`, `.part002`, ... Reassembled automatically on load
- **Secondary backup** — every backup copied to a second location (NAS, USB) if configured
- **GFS retention** — keep last N daily + weekly + monthly backups (Settings → Storage)
- **Integrity chain** — SHA256 chain across manifest entries; verifies in Health Report