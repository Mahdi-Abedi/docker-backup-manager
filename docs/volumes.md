# Volumes Tab

The **Volumes** tab manages Docker volumes: create, delete, backup, and restore.

## Table Columns

| Column          | Description                             |
|-----------------|-----------------------------------------|
| **Volumes**     | Volume name                             |
| **Driver**      | Volume driver (usually `local`)         |
| **Size**        | Size on disk (from `docker system df`)  |
| **Last Backup** | Date and size of the most recent backup |
| **Actions**     | Quick action buttons                    |

## Actions

### Toolbar

- **➕ Create Volume** — Create a new named volume (prompts for name)
- **🔄 Refresh** — Reload the volume list

### Per-Row Actions

- **💾** — Backup this volume (compressed `.tar.gz`)
- **📥** — Restore from backup (only appears if a backup exists)
- **🗑** — Delete this volume (with confirmation)

## Backup Behavior

Clicking **💾** creates a `.tar.gz` (compressed) or `.tar` (uncompressed) file in your backup folder:

- **Filename:** `volume_<name>.tar.gz` (or `.tar`)
- Uses **`docker cp`** (not `docker run`) — **no registry downloads**
- Works offline — only needs a local Docker image
- Automatically cleans up temporary containers and files

> **Note:** In earlier versions, volume backup required pulling `alpine` from Docker Hub. That caused `403 Forbidden`
> errors on restricted networks. The current version uses local images only.

## Restore Behavior

Clicking **📥**:

1. Shows a confirmation modal
2. **Overwrites** the volume's contents with the backup
3. Files that are in the volume but not in the backup **remain untouched**

> **Tip:** Stop containers using the volume before restoring to avoid data inconsistencies.

## Right-Click Menu

- **📋 Copy name** — Copy volume name
- **📋 Copy mountpoint** — Copy volume's host path
- **💾 Backup (compressed)** — `.tar.gz` backup
- **💾 Backup (uncompressed)** — `.tar` backup
- **📥 Restore** — Restore from latest backup
- **📂 Show backup in folder** — Reveal the backup file
- **🗑 Delete** — Delete volume

## Creating Volumes

Click **➕ Create Volume**, enter a name, and press Enter. A new local volume is created.

## Deleting Volumes

Volumes that are **in use** by a container cannot be deleted. You'll see a clear message:

> ⚠ Cannot delete — volume may be in use by a container

Stop and remove the container first.

## Empty State

If no volumes exist, you'll see a hint with a **Create Volume** button.