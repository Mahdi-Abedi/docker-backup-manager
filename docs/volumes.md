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
> errors on restricted networks. The current version uses **local images only**.

## Restore Behavior

Clicking **📥**:

1. **Checks for containers using the volume** (via `docker ps -a --filter volume=<name>`)
2. If containers are found, shows a **safety modal** with 3 options:
    - **Cancel** — do nothing
    - **Restore without stopping** — restore while containers are running (may cause issues)
    - **Stop containers and restore** — stops them, restores, then starts them again (recommended)
3. If no containers, restores immediately with confirmation

## Volume Safety Modal

When a volume is in use, you see:

```text
⚠ Restore Volume
This volume is used by 2 container(s):
• app_postgres_1
• app_pgadmin_1

Are they stopped during restore and restarted after?

[Cancel]  [Restore without stopping]  [Stop containers and restore]
```

**Recommended:** Always choose **Stop containers and restore** if the volume holds database data or files that
containers actively write to.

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

## Manual Commands (for reference)

The app uses these commands internally:

```bash
# Find containers using a volume
docker ps -a --filter volume=my_volume --format "{{.Names}}"

# Stop a container
docker stop my_container

# Start a container again
docker start my_container
```

## Empty State

If no volumes exist, you'll see a hint with a **Create Volume** button.

## Tips

- **Backup before restore**: Always create a fresh backup first if the current volume has newer data
- **Database volumes**: Stop the database container before restoring (the app's safety modal helps)
- **Portable**: The `.tar.gz` file can be copied to another machine and restored there
- **Volume size**: Sizes come from `docker system df` — may be inaccurate if the volume is in active use