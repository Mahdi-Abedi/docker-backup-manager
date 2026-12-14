# Troubleshooting

Common issues and how to fix them.

## Docker is not running

**Error:** `Docker is not running. Please start Docker Desktop...`

**Cause:** Docker Desktop (or the Docker daemon on Linux) isn't running.

**Fix:**

1. Start Docker Desktop
2. Wait for the whale icon in the system tray to stop animating
3. Click **Refresh** in the app

On Linux: `sudo systemctl start docker`

## Docker CLI not found

**Error:** `Docker CLI not found. Please install Docker...`

**Cause:** The `docker` command isn't on your `PATH`.

**Fix:**

1. Install Docker Desktop / Docker Engine
2. Verify `docker --version` works in a terminal
3. Restart the app

## Permission denied

**Error:** `Permission denied. Try running Docker Desktop as Administrator...`

**Cause:** Your user doesn't have access to the Docker socket.

**Fix (Linux):**

```bash
sudo usermod -aG docker $USER
# log out and log back in
```

**Fix (Windows/macOS):** Run Docker Desktop as Administrator for the first launch.

## Volume backup failed

**Error:** `Volume '<name>' failed: ...`

**Possible causes:**

1. **No local images**: Volume backup needs at least one local Docker image (used as the tar runner). Pull any image
   first:
   ```bash
   docker pull alpine
   ```

2. **Disk space**: Check available disk space in the backup folder.

3. **Backup folder not shared** (Docker Desktop on Windows/macOS):
    - Docker Desktop → Settings → Resources → File Sharing
    - Add your backup folder (e.g. `C:\Users\<you>\DockerBackupManager`)
    - Apply & Restart

## Volume delete failed

**Error:** `Cannot delete — volume may be in use by a container`

**Cause:** One or more containers (running or stopped) reference this volume.

**Fix:** Remove the containers first:

```bash
docker ps -a --filter volume=<name>
docker rm <container_id>
```

## Checksum mismatch

**Error:** `Checksum mismatch (expected abc123, got def456)`

**Cause:** The backup file changed on disk after it was saved, OR the manifest was edited manually.

**Options:**

- If the file is trusted, use **⚠ Force Load All** to load anyway
- If the file may be corrupted, re-save the image
- Disable **Settings → Verify checksums on load** if you trust your storage

## Compose file has no images

**Error:** `No images found in this compose file`

**Cause:** The YAML doesn't contain any `image:` entries under `services:`.

**Fix:** Ensure the file has entries like:

```yaml
services:
web:
image: nginx:latest
```

## App won't start

**Windows:** Make sure **WebView2** is installed (usually pre-installed on Windows 10+).

**Linux:** Install the WebKitGTK library:

```bash
sudo apt install libwebkit2gtk-4.1-0
```

**macOS:** Ensure macOS 11 (Big Sur) or later.

## Where are logs?

- **In the app:** Click the **Activity** bar at the bottom to expand the log drawer
- **On disk:**
    - Windows: `%APPDATA%\com.dockerbackup.manager\logs\`
    - macOS / Linux: `~/.config/com.dockerbackup.manager/logs/`

Logs are rotated daily (one file per day).

## Still stuck?

Open an issue on [GitHub](https://github.com/Mahdi-Abedi/docker-backup-manager/issues) with:

- The exact error message
- What you were trying to do
- Your OS and Docker version
- Relevant lines from the Activity log