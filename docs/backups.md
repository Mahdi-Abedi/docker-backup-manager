# Backups Tab

The **Backups** tab manages all your `.tar`, `.tar.gz`, and `.enc` backup files.

## Table Columns

| Column        | Description                                          |
|---------------|------------------------------------------------------|
| **Checkbox**  | Select multiple backups                              |
| **Image**     | Image name from the manifest (or `—` if not tracked) |
| **File**      | Backup filename                                      |
| **Size (MB)** | File size                                            |
| **Modified**  | Last modification date                               |

**Badges next to filenames:**

- 🔒 **Lock icon** — SHA256 checksum is stored in the manifest
- 🔐 **Encrypted badge** — the file is encrypted (`.enc` extension)

## Actions

### Primary Actions

- **📥 Load All** — Restore all backup files. Existing images are skipped by tag (or by ID if "Compare image IDs" is on).
- **⚠ Force Load All** — Load all files regardless of existing images (re-imports everything).
- **📥 Load Selected** — Load only the checked files.
- **🗑 Delete** — Delete checked files (with confirmation).
- **📂 Open Folder** — Open the backup folder in your file manager.

### Cancel Button

While loading or saving, a **Cancel** button appears in the progress bar. Click it to stop the operation after the
current image finishes. Remaining images are skipped.

## Per-Row Actions

Each row has three small buttons:

- **📥** — Load this single backup
- **✓** — Validate this backup (verify layer blobs inside tar)
- **🗑** — Delete this file (with confirmation)

The **✓** button shows:

- `✓` (green) — backup was validated successfully
- `✗` (red) — validation failed (hover for reason)
- `…` — currently validating

## Right-Click Menu

- **📥 Load** — Load this backup
- **✓ Validate backup** — Verify integrity (check all blobs)
- **📂 Show in folder** — Reveal in file manager
- **📋 Copy path** — Copy full file path
- **🗑 Delete** — Delete file

## Checksums

When **Settings → Verify checksums on load** is enabled, loading a backup:

1. Computes its SHA256
2. Compares with the value in `.manifest.json`
3. Fails with a clear message if they don't match

If a file has no checksum yet, one is computed and stored.

## Encrypted Files

Backups with `.enc` extension are encrypted with **AES-256-GCM**:

- Loading an encrypted file prompts for a password (if not already set in session)
- Wrong password → clear error message
- Password is **never saved to disk**
- You must set the password in **Settings → Security** each session

## Preview Before Load

When **Settings → Ask before loading** is on and some images already exist, a modal shows:

- ✅ Images that will be loaded
- ⊘ Images that will be skipped (with reason)

You can review and then click **Proceed**.

## Validation

Click the **✓** button on any backup to validate it. The validation:

1. Reads `manifest.json` from inside the tar
2. Lists all `Layers` and `Config` entries
3. Checks that every referenced blob file actually exists in the tar
4. Reports:
    - **✓ Valid**: "All 24 blobs verified for 3 image(s)"
    - **✗ Invalid**: "2 of 24 layer files are missing from tar"

**Why it matters:** A file can have a valid checksum (not modified since save) but still be corrupt if the original save
failed partway. Validation actually opens the tar and verifies every layer.

## Drag & Drop

Drag any `.tar`, `.tar.gz`, or `.enc` file from your file manager **onto the app window** — it loads immediately.

## Empty State

If no backups exist, you'll see a hint with a **Save all images** button.

## Tips

- Backups live in **Settings → Backup folder** (default: `~/DockerBackupManager`)
- The `.manifest.json` file in the same folder tracks metadata (image name, ID, size, checksum, date, encrypted flag)
- Files without a manifest entry show `—` in the **Image** column but still work
- **Versioned filenames** (in Settings) append dates to files so you can keep multiple versions of the same image tag
- **File watcher** (in Settings) notifies you when a new `.tar` file appears in the folder — e.g. copied from a USB
  drive