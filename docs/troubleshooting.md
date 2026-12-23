# Troubleshooting

Common issues and how to fix them.

## Docker is not running

**Symptom:** Red offline banner at the top of the app; some features unavailable

**Behavior since v1.3.1:** The app **auto-checks Docker every 15 seconds**. When Docker stops:
- A red banner appears: "Docker is not running. Some features are unavailable."
- A toast notification shows "Docker stopped"
- Features that need Docker (list images, save, load, volumes) are disabled

When Docker starts again:
- The banner disappears automatically
- A green toast shows "Docker is back online"
- Data refreshes automatically

**Auto-start (v1.4.0):** The offline banner now has a **Start Docker** button. Clicking it:

- Launches Docker Desktop (Windows: `Docker Desktop.exe`, macOS: `open -a Docker`, Linux: `systemctl start docker`)
- Waits up to **90 seconds** for the daemon to become ready
- Shows a live counter ("Starting... 12s")
- Once ready, shows a success toast and refreshes data

**Fix (manual):**
1. Start Docker Desktop
2. Wait for the whale icon in the system tray to stop animating
3. The app will auto-detect within 15 seconds

On Linux: `sudo systemctl start docker` (or use Docker Desktop for Linux)

> **Note:** In v1.3.0 and earlier, there was a manual Refresh button in the header. It was removed in v1.3.1 because the
> app now auto-detects Docker state.

## Docker stops during an operation

**Behavior (v1.4.0):** Before each image in Save/Load, the app verifies Docker is still alive (`docker ps -q`).

If Docker stops mid-operation:

- The current operation **pauses cleanly**
- A yellow toast appears: "Docker stopped during operation. The process was paused."
- The Activity log shows the same warning
- Remaining images are not processed
- The offline banner appears (next 15-second poll)

**Fix:**

1. Click **Start Docker** in the banner (or start it manually)
2. Wait for it to become ready
3. Re-run the operation — already-completed images will be skipped (incremental)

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

## Local Registry not starting

**Symptom:** Clicking "Start" in the Local Registry modal does nothing, or shows an error.

**Cause:** Docker Desktop must be running first, and port 5000 must be free.

**Fix:**

1. Start Docker Desktop first (or use the Start Docker button)
2. Make sure port 5000 is free:
    - Windows: `netstat -an | findstr :5000`
    - Linux/macOS: `lsof -i :5000`
3. If another process uses 5000, stop it
4. Try again

### Registry container not starting (Windows)

The registry container is named `dbm-local-registry` and mounts `~/DockerBackupRegistryData`. If it fails to start:

```powershell
# Remove old container
docker rm -f dbm-local-registry
# Then click "Start" again in the app
```

### Registry data cleanup

To completely remove the registry and its data:

```bash
# Stop and remove container
docker rm -f dbm-local-registry

# Delete data (Linux/macOS)
rm -rf ~/DockerBackupRegistryData

# Delete data (Windows)
rmdir /s /q %USERPROFILE%\DockerBackupRegistryData
```

## Volume backup shows "corrupted" in Health Report

**Behavior in v1.3.0:** Volume backups were mistakenly reported as corrupted because they don't have a Docker image
manifest inside.

**Fixed in v1.3.1:** Volume backups are now:
- Registered in manifest with `kind: "volume"`
- Shown with separate **Volume backups** card in Health Report
- Skipped by validation (icon 💽 instead of ✗)
- Filterable (Filter → Backup kind → Volume)

**If you upgraded from v1.3.0:** Existing volume backups are auto-detected by filename prefix (`volume_`) — no migration
needed.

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

**Cause:** The tar file is corrupt — some layer blobs referenced in `manifest.json` are missing.

**Note:** Volume backups and registry backups are skipped by validation. You'll see 💽 (volume) or nothing (registry)
instead.

**Fix:** Re-save the image. Use **Save All** or right-click the image → **Save this image**.

## Compare Two says "Cannot compare volume backups"

**Behavior:** When you try to compare a volume backup with another file, the app rejects it with a clear message.

**Why:** Volume backups don't have Docker image tags or layers, so there's nothing to compare.

**Fix:** Select only image backups for comparison. Use the Volumes tab for volume operations.

## Restore as New Tag is missing for volume backups

**Behavior:** Right-clicking a volume backup shows fewer options — no "Restore as New Tag".

**Why:** Volume backups don't have image tags to rename.

**Fix:** Use the Volumes tab → 📥 Restore for volume backups.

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

**This is intentional** — stopping `docker save` mid-stream would produce a corrupt partial file.

## File watcher not detecting new files

**Expected:** A blue banner appears when a new `.tar` file is copied to the backup folder.

**Cause:** **Settings → Watch backup folder** is off, OR the file was already present when the app started.

**Fix:**
1. Enable **Settings → Watch backup folder**
2. Copy a new `.tar` file to the backup folder
3. Banner should appear within 1-2 seconds

## Smart scheduling not pausing on low battery

**Expected:** Auto-backup pauses when battery is below threshold.

**Cause:**
- **Settings → Smart scheduling** is off, OR
- Battery is above **Minimum battery (%)**, OR
- Battery is charging

**Fix:**
1. Verify **Settings → Smart scheduling** is on
2. Check **Minimum battery (%)** value (default: 20)
3. Check battery status in the status bar

## Cron schedule not running

**Symptom:** A cron profile is enabled but never triggers.

**Cause:**

- **Settings → Enable cron scheduling** is off
- The scheduler thread checks every 60 seconds; a schedule that fires exactly once may take up to 60s to run
- The cron expression is invalid (silently skipped)
- Battery is low and **Smart scheduling** is on
- Docker is not running

**Fix:**

1. Verify **Settings → Enable cron scheduling** is on
2. Test the expression with `parse_cron_expression` (in the UI's cron editor, it shows next 5 runs)
3. Cron format is **7 fields**: `sec min hour day month dow year`
    - `0 0 2 * * * *` = every day at 2:00 AM
    - `0 0 2 * * 1 *` = every Monday at 2:00 AM
4. Check Activity log for `schedule-triggered` events

## Integrity chain verification failed

**Symptom:** Health Report shows "Integrity chain: broken at `<entry>`".

**Cause:** The `.manifest.json` was edited manually, or a backup entry was modified without updating the chain.

**Fix:**

1. If you trust the current manifest, go to **Settings → System** and toggle **Integrity chain** off, then back on — the
   chain is recomputed on next Save
2. If the manifest may be tampered, restore from a backup copy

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

- **In the app:** Click the **Activity** bar at the bottom. Use the search box to filter.
- **On disk:**
    - Windows: `%APPDATA%\com.dockerbackup.manager\logs\`
    - macOS / Linux: `~/.config/com.dockerbackup.manager/logs/`

Logs are rotated daily (one file per day).

## Where is the manifest?

- In your backup folder: `.manifest.json`
- Contains metadata for every backup: image name, ID, size, checksum, date, notes, tags, kind, backend, compression
- If deleted, it's regenerated on the next Save All (existing backups lose metadata but still work)

## Where are encryption passwords stored?

**They are NOT stored anywhere.** By design:
- Password only held in memory for the current session
- Closing the app clears it
- You must re-enter it on next launch

## Still stuck?

Open an issue on [GitHub](https://github.com/Mahdi-Abedi/docker-backup-manager/issues) with:
- The exact error message
- What you were trying to do
- Your OS and Docker version
- Relevant lines from the Activity log