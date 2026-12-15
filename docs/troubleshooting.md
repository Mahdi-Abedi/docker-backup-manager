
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

## Backup validation failed

**Error:** `✗ Invalid backup: N of M layer files are missing from tar`

**Cause:** The tar file is corrupt — some layer blobs referenced in `manifest.json` are missing. This can happen if
`docker save` was interrupted (e.g. disk full, killed process).

**Fix:** Re-save the image. Use **Save All** or right-click the image → **Save this image**.

The validation uses **blob-by-blob verification**, not just checksum. Checksums only detect changes to a file — they
can't tell if a backup is *actually loadable*.

## Wrong password for encrypted backup

**Error:** `✗ Failed to load: decrypt: Wrong password or corrupted file`

**Cause:** The password entered for this session doesn't match the one used to encrypt the file.

**Fix:**

1. Go to **Settings → Security**
2. Click **Set/Change password**
3. Enter the correct password
4. Try loading again

**Important:** The password is **never saved to disk**. You must set it each session.

## Encrypted backup shows "password required"

**Error:** `✗ Failed to load: password required`

**Cause:** The file is encrypted (`.enc` extension) but no password is set for this session.

**Fix:** Go to **Settings → Security** → **Set password**, then try again.

## Cancel button doesn't stop immediately

**Behavior:** Clicking **Cancel** during Save/Load doesn't stop *instantly*.

**Why:** The current image finishes saving/loading first. The cancel request takes effect on the *next* image.

**This is intentional** — stopping `docker save` mid-stream would produce a corrupt partial file. Better to finish the
current one cleanly.

## File watcher not detecting new files

**Expected:** A blue banner appears when a new `.tar` file is copied to the backup folder.

**Cause:** **Settings → Watch backup folder** is off, OR the file was already present when the app started (watcher only
detects *new* changes).

**Fix:**

1. Enable **Settings → Watch backup folder**
2. Copy a new `.tar` file to the backup folder
3. Banner should appear within 1-2 seconds

**Note:** Watcher runs only when the app is running. Files copied while the app is closed are detected on next **Refresh
**.

## Smart scheduling not pausing on low battery

**Expected:** Auto-backup pauses when battery is below threshold.

**Cause:**

- **Settings → Smart scheduling** is off, OR
- Battery is above **Minimum battery (%)**, OR
- Battery is charging (charging = always allowed)

**Fix:**

1. Verify **Settings → Smart scheduling** is on
2. Check **Minimum battery (%)** value (default: 20)
3. Check battery status in the status bar at the bottom

**On desktop (no battery):** Smart scheduling is ignored — auto-backup runs normally.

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

- **In the app:** Click the **Activity** bar at the bottom to expand the log drawer. Use the search box to filter.
- **On disk:**
    - Windows: `%APPDATA%\com.dockerbackup.manager\logs\`
    - macOS / Linux: `~/.config/com.dockerbackup.manager/logs/`

Logs are rotated daily (one file per day).

## Where is the manifest?

- In your backup folder: `.manifest.json`
- Contains metadata for every backup: image name, ID, size, checksum, date, encrypted flag
- If deleted, it's regenerated on the next Save All (existing backups lose metadata but still work)

## Where are encryption passwords stored?

**They are NOT stored anywhere.** This is by design for security:

- The password is only held in memory for the current session
- Closing the app clears it
- You must re-enter it on next launch
- No plaintext file, no OS keychain integration (yet)

## Still stuck?

Open an issue on [GitHub](https://github.com/Mahdi-Abedi/docker-backup-manager/issues) with:
- The exact error message
- What you were trying to do
- Your OS and Docker version
- Relevant lines from the Activity log