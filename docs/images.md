# Images Tab

The **Images** tab shows all Docker images on your local machine with tools to back them up.

## Table Columns

| Column         | Description                               |
|----------------|-------------------------------------------|
| **Checkbox**   | Select individual images for bulk actions |
| **Repository** | Image name (e.g. `nginx`, `postgres`)     |
| **Tag**        | Version tag (e.g. `latest`, `16.2`)       |
| **ID**         | Short image ID                            |
| **Size**       | Image size on disk                        |

**Click any column header** to sort by that column (ascending/descending).

## Actions

### Primary Actions

- **💾 Save All** — Save every image to a `.tar` file. Images that already have a backup file are skipped (incremental
  save).
- **👁 Preview Save** — See what would be saved before actually doing it (dry-run).
- **💾 Save Selected** — Save only the checked images.

### Actions Menu (▾)

Click the **Actions ▾** dropdown for:

- **📄 From Compose** — Load a `docker-compose.yml` and pick images from it
- **📁 Profiles** — Save/reuse sets of image selections
- **📦 Pull from Registry** — Pull a new image from Docker Hub or any registry
- **🧹 Prune Dangling** — Delete untagged dangling images to free disk space
- **🔍 Compare** — Compare your images with another system's manifest

## Right-Click Menu

Right-click any image for:

- **📋 Copy ID** — Copy image ID to clipboard
- **📋 Copy Name** — Copy `repository:tag`
- **👁 Preview save** — Dry-run for this image
- **💾 Save this image** — Immediately save this image

## Search

The search box filters by **repository**, **tag**, or **ID**. Matches are case-insensitive.

## Empty State

If no images are found, you'll see a hint with a **Pull an image** button that opens the registry pull dialog.

## Progress Bar

While saving, a progress bar appears at the top:

```text
[████████████░░░░░░░░] 5 / 8 (62%)
```

Each image emits events (starting, saved, skipped, failed) that appear in the **Activity** drawer.

## Tips

- **Incremental saves**: The "skip if file exists" behavior means clicking **Save All** repeatedly is fast — only new
  images get saved.
- **Checksums**: Every saved file gets a SHA256 checksum in `.manifest.json` for later verification.
- **Compression**: Enable **Settings → Compress backups** to save as `.tar.gz` (smaller, slower).