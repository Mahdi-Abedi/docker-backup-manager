# Getting Started

Get up and running with Docker Backup Manager in 5 minutes.

## Prerequisites

- **Docker Desktop** (Windows/macOS) or **Docker Engine** (Linux) installed and running
- **Windows 10+**, **macOS 11+**, or a modern **Linux** distribution

## Installation

Download the installer for your platform from
the [Releases page](https://github.com/Mahdi-Abedi/docker-backup-manager/releases).

### Windows

Download `Docker Backup Manager_1.1.0_x64-setup.exe` and run it.

### macOS

Download the `.dmg` file and drag **Docker Backup Manager** to your **Applications** folder.

### Linux

```bash
# AppImage
chmod +x "Docker Backup Manager_1.1.0_amd64.AppImage"
./"Docker Backup Manager_1.1.0_amd64.AppImage"

# or .deb
sudo dpkg -i docker-backup-manager_1.1.0_amd64.deb
```

## First Launch

1. Make sure **Docker Desktop is running** (the whale icon in the system tray should be still)
2. Open **Docker Backup Manager**
3. You should see a list of your Docker images

If you see an error about Docker not running, start Docker Desktop and click the **Refresh** button.

## Your First Backup

1. Go to the **Images** tab
2. Click **Save All** (or select specific images and click **Save Selected**)
3. Watch the progress bar at the top
4. After saving, switch to the **Backups** tab to see your `.tar` files

By default, backups are saved in:

- **Windows:** `C:\Users\<you>\DockerBackupManager`
- **macOS / Linux:** `~/DockerBackupManager`

You can change this in **Settings → Backup folder**.

## Restoring Backups

1. Go to the **Backups** tab
2. Click **Load All** to restore everything, or use the per-file **📥** button
3. Images that already exist will be skipped automatically (by tag or ID)

## Next Steps

- [Images tab guide](/images) — everything about managing images
- [Backups tab guide](/backups) — loading, deleting, verifying backups
- [Volumes](/volumes) — backup and restore Docker volumes
- [Settings](/settings) — customize paths, auto-backup, and more