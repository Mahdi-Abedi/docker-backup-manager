# Advanced Features (v1.4.0)

This page covers the advanced tools added in v1.4.0: schedules, container snapshots, migration, layer analysis, and
more.

## Schedule Profiles (Cron)

Automate backups at exact times using **cron expressions**.

### Creating a Schedule

1. Sidebar → **Schedule Profiles**
2. Click **New Schedule**
3. Fill the form:
    - **Name** — for your reference
    - **Cron expression** — 7-field format: `sec min hour day month dow year`
    - **Images** — comma-separated, or empty for all
    - **Enabled** — toggle
4. Click **Save Schedule**

### Cron Examples

| Expression         | Meaning                       |
|--------------------|-------------------------------|
| `0 0 2 * * * *`    | Every day at 2:00 AM          |
| `0 0 3 * * 1 *`    | Every Monday at 3:00 AM       |
| `0 30 4 1 * * *`   | 1st of every month at 4:30 AM |
| `0 0 0 * * * *`    | Every day at midnight         |
| `0 */30 * * * * *` | Every 30 minutes              |

> **Note:** `cron` uses 7 fields. For "every 30 minutes" use `0 */30 * * * * *` (seconds field is the first).

### Preview Next Runs

Before saving, click **Preview next 3 runs** to verify the cron expression.

### Running a Schedule

Click **▶ (Run now)** on any schedule row to trigger it immediately.

### Enabling the Scheduler

The scheduler thread must be enabled in **Settings → Scheduling → Enable cron scheduler**.

## GFS Retention (Grandfather-Father-Son)

Keep a balanced history without filling your disk.

### How GFS Works

For each image, keep:

- **N daily** — the most recent N backups
- **M weekly** — every 7th among the rest
- **K monthly** — every 30th among the rest
- Delete everything older

### Configuring GFS

1. Sidebar → **GFS Rotation**
2. Set daily / weekly / monthly counts
3. Click **Apply GFS Rotation**

**Recommended:** `7 daily, 4 weekly, 12 monthly` = ~1 year of history.

## Container Snapshots

Capture the entire state of all containers (config, env, ports, volumes) in one bundle.

### What's Saved

For each container:

- `docker inspect` output → `<container>.inspect.json`
- Container logs → `<container>.logs.txt`
- List of images → `images.txt`

### Creating a Snapshot

1. Sidebar → **Container Snapshots**
2. Click **Create Snapshot**
3. Enter a name (or leave empty for timestamp)

**Note:** This is different from backup *profiles*. Profiles save *which images* to back up; container snapshots save
*the state of running containers*.

### Restoring

Click **📥 (Restore)** on a snapshot to attempt to start each container with the same image.

> **Warning:** Restoration is best-effort. Volumes, networks, and secrets may need manual configuration.

## Migration Package

Transfer your backups to another computer via USB drive.

### Creating a Package

1. Sidebar → **Migration Package**
2. Choose a target directory (USB drive, network share, ...)
3. Optionally select specific images
4. Click **Create Package**

### What's Inside

- All backup `.tar` / `.tar.gz` / `.tar.zst` files
- `.manifest.json` — full metadata
- `settings.json` — app settings (if enabled)
- `restore.sh` (Linux/macOS) or `restore.bat` (Windows) — auto-generated script
- `README.txt` — instructions

### Restoring on Another Computer

**Method 1 (script):**

@@@bash
cd /path/to/usb/package
chmod +x restore.sh
./restore.sh
@@@

**Method 2 (app):**

Open the app → Backups tab → **Open Folder** → point to the USB folder → **Load All**.

## Point-in-time Restore

Roll back to any point in time.

### How It Works

Given a date/time, the app:

1. Lists all backups created **before** that date
2. Loads them in chronological order
3. Newer backups are ignored

### Usage

1. Sidebar → **Point-in-time Restore**
2. Pick a date/time
3. Click **Restore**

> **Use case:** "What did my system look like last Friday?" — pick Friday's date, restore everything as of that moment.

## Layer Analysis

### Compare Layers

Compare the layers inside two backup files.

1. Sidebar → **Compare Layers**
2. Pick two `.tar` / `.tar.gz` / `.tar.zst` files
3. Click **Compare**

**Output:**

- **In both** — layers common to both backups
- **Only in file1** — layers unique to first
- **Only in file2** — layers unique to second

**Use case:** "Which layers were rebuilt between two versions of the same image?"

### Search by Layer

Find which backups contain a specific layer ID.

1. Sidebar → **Search by Layer**
2. Enter (part of) a layer ID
3. Click **Search**

**Use case:** "Which backups contain layer `a1b2c3d4`?"

### Selective Restore

Extract only specific files from a `.tar` backup.

1. Right-click any `.tar` backup (not volume, not encrypted)
2. Choose **📦 Selective Restore**
3. Enter patterns (comma-separated, e.g. `etc/nginx/*.conf, app/*.py`)
4. Click **Restore**

**Use case:** Recover a single config file without loading the entire image.

## Export as Script

Generate a standalone script that restores a backup.

1. Right-click any `.tar` backup (not volume, not encrypted)
2. Choose **📜 Export as Script**
3. Save the `.sh` or `.ps1` file

**Example (Linux):**

@@@bash
#!/bin/bash
docker load -i "backup.tar"
docker tag nginx:latest nginx:latest
@@@

**Use case:** Add to CI/CD pipelines, or share with a teammate who doesn't have the app.

## Disk Forecast

Predict when your disk will fill up.

### How It Works

1. Reads the last 7 days of size history
2. Fits a linear regression
3. Estimates days until reaching the threshold

### Configuration

**Settings → Disk warning threshold (MB)** — default: 5000 MB.

### Usage

Sidebar → **Disk Forecast** → shows:

- Current total size
- Daily growth rate
- Days until full

## Integrity Chain

Detect tampering in the manifest.

### How It Works

Each manifest entry stores `prev_hash` = hash of the previous entry's `sha256 + image_name + created_at`. Any
modification breaks the chain.

### Verify

Sidebar → **Verify Integrity** → reports:

- **All N entries verified** — chain is intact
- **Chain broken at 'name'** — tampered entry detected

### Enable

**Settings → Integrity & Migration → Integrity chain**.

## Import from Docker Hub

Pull all public repositories of a Docker Hub user.

### Usage

1. Sidebar → **Import from Docker Hub**
2. Enter username (e.g. `nginx`)
3. Click **Import**

**What happens:** the app fetches the user's public repo list via Docker Hub API, then `docker pull`s each one.

**Note:** Large accounts (100+ repos) may take a long time.

## Parallel Save

Save multiple images simultaneously for speed.

### Configuration

**Settings → Performance → Parallel save count**:

- `1` — sequential (safe, slowest)
- `3` — default (balanced)
- `8` — aggressive (fast, higher CPU/disk usage)

**Use case:** You have 20 small images; parallel save cuts time by 3x.

## Resume Interrupted Saves

If a save is interrupted (power loss, cancel, crash), a `.partial` file is left behind. On next Save All, the app cleans
it up automatically.

### Configuration

**Settings → Performance → Resume interrupted saves** (default: on).