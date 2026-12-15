// =========================================================================
// Docker Backup Manager — Rust backend (v1.2.0)
// =========================================================================

use chrono::{Local, TimeZone};
use flate2::read::GzDecoder;
use flate2::write::GzEncoder;
use flate2::Compression as GzCompression;
use notify::{RecommendedWatcher, RecursiveMode, Watcher};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::{Duration, SystemTime};
use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager,
};
use tauri_plugin_autostart::MacosLauncher;
use tauri_plugin_notification::NotificationExt;

use aes_gcm::{
    aead::{Aead, KeyInit},
    Aes256Gcm, Key, Nonce,
};

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x08000000;

// ==================== CONSTANTS ====================
const ENC_MAGIC: &[u8; 4] = b"DBM1";
const ENC_NONCE_LEN: usize = 12;
const ENC_TAG_LEN: usize = 16;

// ==================== DATA TYPES ====================
#[derive(Serialize, Deserialize, Clone)]
pub struct ImageInfo {
    pub repository: String,
    pub tag: String,
    pub id: String,
    pub size: String,
}

#[derive(Serialize, Clone)]
pub struct BackupFile {
    pub name: String,
    pub path: String,
    pub size_mb: f64,
    pub modified: i64,
    pub image_name: Option<String>,
    pub image_id: Option<String>,
    pub sha256: Option<String>,
    pub encrypted: bool,
}

#[derive(Serialize, Clone)]
pub struct VolumeInfo {
    pub name: String,
    pub driver: String,
    pub mountpoint: String,
    pub size: String,
}

#[derive(Serialize, Clone)]
struct SaveProgress {
    current: usize,
    total: usize,
    image: String,
    status: String,
}

#[derive(Serialize, Clone)]
struct LoadProgress {
    current: usize,
    total: usize,
    file: String,
    status: String,
}

#[derive(Serialize, Clone)]
struct SaveResult {
    saved: usize,
    skipped: usize,
    failed: usize,
    dir: String,
    rotated: usize,
}

#[derive(Serialize, Clone)]
struct LoadResult {
    loaded: usize,
    skipped: usize,
    failed: usize,
}

#[derive(Serialize, Clone)]
struct PreviewItem {
    name: String,
    action: String,
    reason: Option<String>,
}

#[derive(Serialize, Clone)]
struct LogLine {
    time: String,
    kind: String,
    message: String,
}

#[derive(Serialize, Clone)]
pub struct DiskUsageRow {
    pub kind: String,
    pub total_count: u64,
    pub active: u64,
    pub size: String,
    pub reclaimable: String,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct Profile {
    pub name: String,
    pub images: Vec<String>,
    pub created_at: String,
}

#[derive(Serialize, Clone)]
struct PruneResult {
    reclaimed: String,
    output: String,
}

#[derive(Serialize, Clone)]
struct CompareResult {
    missing_local: Vec<String>,
    extra_local: Vec<String>,
    in_both: Vec<String>,
}

#[derive(Serialize, Clone)]
struct ValidationResult {
    valid: bool,
    message: String,
    image_count: usize,
    blob_count_expected: usize,
    blob_count_found: usize,
}

#[derive(Serialize, Clone)]
struct SnapshotInfo {
    name: String,
    path: String,
    created_at: String,
    image_count: usize,
    size_mb: f64,
}

#[derive(Serialize, Clone)]
struct CleanupSuggestion {
    kind: String,
    message: String,
    images: Vec<String>,
}

#[derive(Serialize, Clone)]
struct BatteryInfo {
    has_battery: bool,
    percent: u8,
    charging: bool,
}

#[derive(Serialize, Clone)]
struct TimelineGroup {
    date: String,
    entries: Vec<BackupFile>,
}

#[derive(Serialize, Deserialize, Clone, Default)]
pub struct BackupManifest {
    pub entries: HashMap<String, ManifestEntry>,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct ManifestEntry {
    pub image_name: String,
    pub image_id: String,
    pub size_mb: f64,
    pub created_at: String,
    #[serde(default)]
    pub sha256: String,
    #[serde(default)]
    pub encrypted: bool,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(default)]
pub struct Settings {
    pub backup_dir: String,
    pub auto_backup_enabled: bool,
    pub auto_backup_interval_minutes: u64,
    pub compress_backups: bool,
    pub compare_image_ids: bool,
    pub confirm_load: bool,
    pub keep_last_backups: u64,
    pub stale_hours: u64,
    pub close_to_tray: bool,
    pub verify_checksums: bool,
    pub auto_backup_on_pull: bool,
    pub versioned_filenames: bool,
    pub encrypt_backups: bool,
    pub smart_schedule: bool,
    pub min_battery_percent: u8,
    pub watch_folder: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            backup_dir: String::new(),
            auto_backup_enabled: false,
            auto_backup_interval_minutes: 1440,
            compress_backups: false,
            compare_image_ids: true,
            confirm_load: true,
            keep_last_backups: 0,
            stale_hours: 24,
            close_to_tray: true,
            verify_checksums: true,
            auto_backup_on_pull: false,
            versioned_filenames: false,
            encrypt_backups: false,
            smart_schedule: true,
            min_battery_percent: 20,
            watch_folder: false,
        }
    }
}

// ==================== STATE ====================
struct AutoBackupState {
    last_run: Mutex<Option<SystemTime>>,
}

struct TrayHintState {
    shown: Mutex<bool>,
}

struct CancelFlag {
    flag: AtomicBool,
}

impl CancelFlag {
    fn new() -> Self { Self { flag: AtomicBool::new(false) } }
    fn request_cancel(&self) { self.flag.store(true, Ordering::SeqCst); }
    fn reset(&self) { self.flag.store(false, Ordering::SeqCst); }
    fn is_cancelled(&self) -> bool { self.flag.load(Ordering::SeqCst) }
}

struct FileWatcherState {
    watcher: Mutex<Option<RecommendedWatcher>>,
}

struct SessionPassword {
    password: Mutex<Option<String>>,
}

// ==================== HELPERS ====================
fn friendly_docker_error(stderr: &str) -> String {
    let l = stderr.to_lowercase();
    if l.contains("dockerdesktoplinuxengine")
        || l.contains("is the daemon running")
        || l.contains("connect to the docker api")
        || l.contains("error during connect")
        || l.contains("cannot find the file specified")
    {
        return "Docker is not running.\n\nPlease start Docker Desktop, wait until it is fully loaded (the whale icon stops animating), then try again.".to_string();
    }
    if l.contains("permission denied") || l.contains("access is denied") {
        return "Permission denied.\n\nTry running Docker Desktop as Administrator, or check your user's docker group membership.".to_string();
    }
    stderr.trim().to_string()
}

fn run_docker(args: &[&str]) -> Result<String, String> {
    let mut cmd = Command::new("docker");
    cmd.args(args);
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);
    let output = cmd.output().map_err(|e| {
        if e.kind() == std::io::ErrorKind::NotFound {
            "Docker CLI not found.\n\nPlease install Docker and make sure 'docker' is in your PATH.".to_string()
        } else {
            format!("Failed to run docker: {}", e)
        }
    })?;
    if !output.status.success() {
        let err = String::from_utf8_lossy(&output.stderr).to_string();
        return Err(friendly_docker_error(&err));
    }
    Ok(String::from_utf8_lossy(&output.stdout).to_string())
}

fn settings_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_config_dir().map_err(|e| format!("{}", e))?;
    std::fs::create_dir_all(&dir).map_err(|e| format!("{}", e))?;
    Ok(dir.join("settings.json"))
}

fn load_settings(app: &AppHandle) -> Settings {
    settings_path(app)
        .ok()
        .filter(|p| p.exists())
        .and_then(|p| std::fs::read_to_string(p).ok())
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

fn save_settings(app: &AppHandle, settings: &Settings) -> Result<(), String> {
    let path = settings_path(app)?;
    let json = serde_json::to_string_pretty(settings).map_err(|e| e.to_string())?;
    std::fs::write(&path, json).map_err(|e| e.to_string())
}

fn profiles_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_config_dir().map_err(|e| format!("{}", e))?;
    std::fs::create_dir_all(&dir).map_err(|e| format!("{}", e))?;
    Ok(dir.join("profiles.json"))
}

fn load_profiles(app: &AppHandle) -> Vec<Profile> {
    profiles_path(app)
        .ok()
        .filter(|p| p.exists())
        .and_then(|p| std::fs::read_to_string(p).ok())
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

fn save_profiles_disk(app: &AppHandle, profiles: &[Profile]) -> Result<(), String> {
    let path = profiles_path(app)?;
    let json = serde_json::to_string_pretty(profiles).map_err(|e| e.to_string())?;
    std::fs::write(&path, json).map_err(|e| e.to_string())
}

fn backup_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let settings = load_settings(app);
    let dir = if settings.backup_dir.is_empty() {
        app.path().home_dir().map_err(|e| format!("{}", e))?.join("DockerBackupManager")
    } else {
        PathBuf::from(&settings.backup_dir)
    };
    std::fs::create_dir_all(&dir).map_err(|e| format!("{}", e))?;
    Ok(dir)
}

fn snapshots_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = backup_dir(app)?.join("snapshots");
    std::fs::create_dir_all(&dir).map_err(|e| format!("{}", e))?;
    Ok(dir)
}

fn sanitize_filename(name: &str) -> String {
    name.chars()
        .map(|c| match c {
            '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|' => '_',
            _ => c,
        })
        .collect()
}

fn check_image_exists(tag: &str) -> bool {
    run_docker(&["image", "inspect", tag]).is_ok()
}

fn get_image_id(image: &str) -> Option<String> {
    run_docker(&["inspect", "--format", "{{.Id}}", image])
        .ok()
        .map(|s| s.trim().to_string())
}

fn get_tar_tags(path: &str) -> Vec<String> {
    let mut cmd = Command::new("tar");
    cmd.args(["-x", "-O", "-f", path, "manifest.json"]);
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);
    match cmd.output() {
        Ok(out) if out.status.success() => {
            let s = String::from_utf8_lossy(&out.stdout);
            parse_tags(&s)
        }
        _ => vec![],
    }
}

fn get_tar_image_ids(path: &str) -> Vec<String> {
    let mut cmd = Command::new("tar");
    cmd.args(["-x", "-O", "-f", path, "manifest.json"]);
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);
    match cmd.output() {
        Ok(out) if out.status.success() => {
            let s = String::from_utf8_lossy(&out.stdout);
            if let Ok(arr) = serde_json::from_str::<Vec<serde_json::Value>>(&s) {
                arr.iter()
                    .filter_map(|v| v.get("Config").and_then(|c| c.as_str()).map(String::from))
                    .collect()
            } else {
                vec![]
            }
        }
        _ => vec![],
    }
}

fn parse_tags(json_str: &str) -> Vec<String> {
    match serde_json::from_str::<Vec<serde_json::Value>>(json_str) {
        Ok(arr) => {
            let mut tags = Vec::new();
            for item in arr {
                if let Some(repo_tags) = item.get("RepoTags").and_then(|v| v.as_array()) {
                    for t in repo_tags {
                        if let Some(s) = t.as_str() {
                            if s != "<none>:<none>" {
                                tags.push(s.to_string());
                            }
                        }
                    }
                }
            }
            tags
        }
        Err(_) => vec![],
    }
}

fn send_notification(app: &AppHandle, title: &str, body: &str) {
    let _ = app.notification().builder().title(title).body(body).show();
}

fn chrono_now_iso() -> String {
    Local::now().format("%Y-%m-%d %H:%M:%S").to_string()
}

fn compute_sha256(path: &Path) -> Result<String, String> {
    let mut file = std::fs::File::open(path).map_err(|e| e.to_string())?;
    let mut hasher = Sha256::new();
    let mut buf = [0u8; 65536];
    loop {
        let n = file.read(&mut buf).map_err(|e| e.to_string())?;
        if n == 0 { break; }
        hasher.update(&buf[..n]);
    }
    Ok(format!("{:x}", hasher.finalize()))
}

fn check_file_status(path: &str, force: bool, compare_ids: bool) -> (bool, Option<String>) {
    if force { return (true, None); }
    let tags = get_tar_tags(path);
    if tags.is_empty() { return (true, None); }
    let all_exist = tags.iter().all(|t| check_image_exists(t));
    if !all_exist { return (true, None); }
    if compare_ids {
        let tar_ids = get_tar_image_ids(path);
        if tar_ids.is_empty() { return (true, None); }
        let all_match = tar_ids.iter().all(|id| check_image_exists(id));
        if all_match {
            return (false, Some("images already loaded".into()));
        }
        return (true, Some("image ID differs from local".into()));
    }
    (false, Some("image tag already exists".into()))
}

// ==================== ENCRYPTION ====================
fn derive_key(password: &str) -> [u8; 32] {
    let mut hasher = Sha256::new();
    hasher.update(password.as_bytes());
    let result = hasher.finalize();
    let mut key = [0u8; 32];
    key.copy_from_slice(&result);
    key
}

fn encrypt_bytes(data: &[u8], password: &str) -> Result<Vec<u8>, String> {
    let key = derive_key(password);
    let cipher = Aes256Gcm::new(Key::<Aes256Gcm>::from_slice(&key));
    let mut nonce_bytes = [0u8; ENC_NONCE_LEN];
    getrandom::getrandom(&mut nonce_bytes).map_err(|e| format!("random: {}", e))?;
    let nonce = Nonce::from_slice(&nonce_bytes);
    let ciphertext = cipher.encrypt(nonce, data).map_err(|e| format!("encrypt: {}", e))?;
    let mut out = Vec::with_capacity(4 + ENC_NONCE_LEN + ciphertext.len());
    out.extend_from_slice(ENC_MAGIC);
    out.extend_from_slice(&nonce_bytes);
    out.extend_from_slice(&ciphertext);
    Ok(out)
}

fn decrypt_bytes(data: &[u8], password: &str) -> Result<Vec<u8>, String> {
    if data.len() < 4 + ENC_NONCE_LEN + ENC_TAG_LEN {
        return Err("File too small to be encrypted".into());
    }
    if &data[..4] != ENC_MAGIC {
        return Err("Not an encrypted DBM file".into());
    }
    let nonce = Nonce::from_slice(&data[4..4 + ENC_NONCE_LEN]);
    let ciphertext = &data[4 + ENC_NONCE_LEN..];
    let key = derive_key(password);
    let cipher = Aes256Gcm::new(Key::<Aes256Gcm>::from_slice(&key));
    cipher.decrypt(nonce, ciphertext).map_err(|_| "Wrong password or corrupted file".to_string())
}

fn is_encrypted_file(path: &Path) -> bool {
    if let Ok(mut f) = std::fs::File::open(path) {
        let mut magic = [0u8; 4];
        if f.read_exact(&mut magic).is_ok() {
            return &magic == ENC_MAGIC;
        }
    }
    false
}

fn encrypt_file_inplace(path: &Path, password: &str) -> Result<(), String> {
    let data = std::fs::read(path).map_err(|e| format!("read: {}", e))?;
    let encrypted = encrypt_bytes(&data, password)?;
    let enc_path = PathBuf::from(format!("{}.enc", path.to_string_lossy()));
    let tmp_enc = PathBuf::from(format!("{}.enc.tmp", path.to_string_lossy()));
    std::fs::write(&tmp_enc, &encrypted).map_err(|e| format!("write tmp: {}", e))?;
    std::fs::rename(&tmp_enc, &enc_path).map_err(|e| format!("rename: {}", e))?;
    std::fs::remove_file(path).map_err(|e| format!("remove original: {}", e))?;
    Ok(())
}

fn decrypt_file_to_temp(path: &Path, password: &str) -> Result<PathBuf, String> {
    let data = std::fs::read(path).map_err(|e| format!("read: {}", e))?;
    let decrypted = decrypt_bytes(&data, password)?;
    let mut rand_bytes = [0u8; 8];
    let _ = getrandom::getrandom(&mut rand_bytes);
    let suffix: u64 = u64::from_le_bytes(rand_bytes);
    let tmp = std::env::temp_dir().join(format!("dbm_dec_{:016x}.tar", suffix));
    std::fs::write(&tmp, &decrypted).map_err(|e| format!("write temp: {}", e))?;
    Ok(tmp)
}

// ==================== BATTERY (FIXED - PowerShell on Windows) ====================
fn check_battery() -> BatteryInfo {
    #[cfg(windows)]
    {
        // Use PowerShell CIM (wmic is removed in Windows 11 22H2+)
        let out = Command::new("powershell")
            .args([
                "-NoProfile", "-NonInteractive", "-Command",
                "$b = Get-CimInstance Win32_Battery | Select-Object -First 1; \
                 if ($b) { \"$($b.EstimatedChargeRemaining),$($b.BatteryStatus)\" }",
            ])
            .output();
        if let Ok(o) = out {
            let text = String::from_utf8_lossy(&o.stdout).trim().to_string();
            if let Some((p, s)) = text.split_once(',') {
                let percent: u8 = p.trim().parse().unwrap_or(0);
                let status: u8 = s.trim().parse().unwrap_or(0);
                let charging = matches!(status, 2 | 6 | 7 | 8 | 9);
                if percent > 0 && percent <= 100 {
                    return BatteryInfo { has_battery: true, percent, charging };
                }
            }
        }
        BatteryInfo { has_battery: false, percent: 0, charging: true }
    }
    #[cfg(target_os = "macos")]
    {
        let out = Command::new("pmset").args(["-g", "batt"]).output();
        if let Ok(o) = out {
            let text = String::from_utf8_lossy(&o.stdout);
            for line in text.lines() {
                if line.contains('%') {
                    let percent = line.split('%').next()
                        .and_then(|s| s.split_whitespace().last())
                        .and_then(|s| s.parse::<u8>().ok())
                        .unwrap_or(0);
                    let charging = line.contains("AC Power") || line.contains("charging");
                    return BatteryInfo { has_battery: true, percent, charging };
                }
            }
        }
        BatteryInfo { has_battery: false, percent: 0, charging: true }
    }
    #[cfg(target_os = "linux")]
    {
        for base in ["/sys/class/power_supply/BAT0", "/sys/class/power_supply/BAT1"] {
            if let Ok(cap) = std::fs::read_to_string(format!("{}/capacity", base)) {
                if let Ok(percent) = cap.trim().parse::<u8>() {
                    let status = std::fs::read_to_string(format!("{}/status", base)).unwrap_or_default();
                    let charging = status.trim() == "Charging" || status.trim() == "Full";
                    return BatteryInfo { has_battery: true, percent, charging };
                }
            }
        }
        BatteryInfo { has_battery: false, percent: 0, charging: true }
    }
}

// ==================== VOLUME HELPERS ====================
fn find_containers_using_volume(volume: &str) -> Vec<String> {
    let mut containers = Vec::new();
    let filter = format!("volume={}", volume);
    if let Ok(text) = run_docker(&["ps", "-a", "--filter", &filter, "--format", "{{.Names}}"]) {
        for line in text.lines() {
            let name = line.trim();
            if !name.is_empty() {
                containers.push(name.to_string());
            }
        }
    }
    containers
}

/// Find any local Docker image to use as a "helper" for creating temp containers.
/// We use this instead of pulling `alpine` — fixes 403 Forbidden on restricted networks.
fn find_local_image() -> Result<String, String> {
    let out = run_docker(&["images", "--format", "{{.Repository}}:{{.Tag}}"])?;
    for line in out.lines() {
        let img = line.trim();
        if img.is_empty() {
            continue;
        }
        if img.starts_with("<none>") || img.contains(":<none>") {
            continue;
        }
        return Ok(img.to_string());
    }
    Err("No local Docker image available. Please pull any image first (e.g. `docker pull alpine`).".to_string())
}

fn create_tar_archive(source_dir: &Path, target_file: &Path, compress: bool) -> Result<(), String> {
    let mut cmd = Command::new("tar");
    if compress {
        cmd.args(["-czf", &target_file.to_string_lossy(), "-C", &source_dir.to_string_lossy(), "."]);
    } else {
        cmd.args(["-cf", &target_file.to_string_lossy(), "-C", &source_dir.to_string_lossy(), "."]);
    }
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);
    let out = cmd.output().map_err(|e| format!("tar: {}", e))?;
    if !out.status.success() {
        return Err(String::from_utf8_lossy(&out.stderr).to_string());
    }
    Ok(())
}

fn extract_tar_archive(source_file: &Path, target_dir: &Path) -> Result<(), String> {
    let s = source_file.to_string_lossy();
    let is_gz = s.ends_with(".tar.gz");
    let mut cmd = Command::new("tar");
    if is_gz {
        cmd.args(["-xzf", &s, "-C", &target_dir.to_string_lossy()]);
    } else {
        cmd.args(["-xf", &s, "-C", &target_dir.to_string_lossy()]);
    }
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);
    let out = cmd.output().map_err(|e| format!("tar: {}", e))?;
    if !out.status.success() {
        return Err(String::from_utf8_lossy(&out.stderr).to_string());
    }
    Ok(())
}

// ==================== FILE WATCHER ====================
fn start_watching(app: &AppHandle) -> Result<(), String> {
    let state = app.state::<FileWatcherState>();
    let mut lock = state.watcher.lock().map_err(|e| format!("{}", e))?;
    if lock.is_some() { return Ok(()); }
    let dir = backup_dir(app)?;
    let app_handle = app.clone();
    let mut watcher = notify::recommended_watcher(move |res: Result<notify::Event, _>| {
        if let Ok(event) = res {
            if matches!(event.kind, notify::EventKind::Create(_) | notify::EventKind::Modify(_)) {
                for path in event.paths {
                    let name = path.file_name()
                        .map(|n| n.to_string_lossy().to_string())
                        .unwrap_or_default();
                    if !name.starts_with('.')
                        && (name.ends_with(".tar") || name.ends_with(".tar.gz") || name.ends_with(".tar.enc") || name.ends_with(".tar.gz.enc"))
                    {
                        let _ = app_handle.emit("file-watcher-detected", name);
                    }
                }
            }
        }
    }).map_err(|e| format!("Failed to create watcher: {}", e))?;
    watcher.watch(&dir, RecursiveMode::NonRecursive)
        .map_err(|e| format!("Failed to watch dir: {}", e))?;
    *lock = Some(watcher);
    Ok(())
}

fn stop_watching(app: &AppHandle) -> Result<(), String> {
    let state = app.state::<FileWatcherState>();
    let mut lock = state.watcher.lock().map_err(|e| format!("{}", e))?;
    *lock = None;
    Ok(())
}

// ==================== MANIFEST / LOG / ROTATION ====================
fn manifest_path(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(backup_dir(app)?.join(".manifest.json"))
}

fn load_manifest(app: &AppHandle) -> BackupManifest {
    manifest_path(app)
        .ok()
        .filter(|p| p.exists())
        .and_then(|p| std::fs::read_to_string(p).ok())
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

fn save_manifest_disk(app: &AppHandle, m: &BackupManifest) -> Result<(), String> {
    let path = manifest_path(app)?;
    let json = serde_json::to_string_pretty(m).map_err(|e| e.to_string())?;
    std::fs::write(&path, json).map_err(|e| e.to_string())
}

fn log_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_config_dir().map_err(|e| format!("{}", e))?.join("logs");
    std::fs::create_dir_all(&dir).map_err(|e| format!("{}", e))?;
    Ok(dir)
}

fn append_log_file(app: &AppHandle, kind: &str, message: &str) {
    let path = match log_dir(app) {
        Ok(d) => d.join(format!("{}.log", Local::now().format("%Y-%m-%d"))),
        Err(_) => return,
    };
    let line = format!("[{}] [{}] {}\n", chrono_now_iso(), kind, message);
    let _ = std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(&path)
        .and_then(|mut f| f.write_all(line.as_bytes()));
}

fn parse_log_line(line: &str) -> Option<LogLine> {
    let rest = line.strip_prefix('[')?;
    let (ts, rest) = rest.split_once(']')?;
    let rest = rest.trim_start().strip_prefix('[')?;
    let (kind, rest) = rest.split_once(']')?;
    Some(LogLine {
        time: ts.to_string(),
        kind: kind.to_string(),
        message: rest.trim_start().to_string(),
    })
}

fn rotate_backups(app: &AppHandle, keep: u64) -> Result<usize, String> {
    if keep == 0 { return Ok(0); }
    let dir = backup_dir(app)?;
    let mut manifest = load_manifest(app);
    let mut groups: HashMap<String, Vec<(String, String)>> = HashMap::new();
    for (fname, entry) in &manifest.entries {
        groups.entry(entry.image_name.clone()).or_default()
            .push((fname.clone(), entry.created_at.clone()));
    }
    let mut deleted = 0;
    for (_, mut files) in groups {
        files.sort_by(|a, b| b.1.cmp(&a.1));
        for (fname, _) in files.into_iter().skip(keep as usize) {
            let path = dir.join(&fname);
            if std::fs::remove_file(&path).is_ok() {
                manifest.entries.remove(&fname);
                deleted += 1;
            }
        }
    }
    if deleted > 0 {
        save_manifest_disk(app, &manifest)?;
    }
    Ok(deleted)
}

// ==================== AUTO BACKUP THREAD ====================
fn spawn_auto_backup(app: AppHandle) {
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_secs(60));
        let settings = load_settings(&app);
        if !settings.auto_backup_enabled { continue; }

        if settings.smart_schedule {
            let bat = check_battery();
            if bat.has_battery && !bat.charging && bat.percent < settings.min_battery_percent {
                continue;
            }
        }

        let state = app.state::<AutoBackupState>();
        let should_run = {
            let mut last = state.last_run.lock().unwrap();
            let now = SystemTime::now();
            let run = match *last {
                None => true,
                Some(t) => now.duration_since(t)
                    .map(|d| d.as_secs() >= settings.auto_backup_interval_minutes * 60)
                    .unwrap_or(true),
            };
            if run { *last = Some(now); }
            run
        };
        if should_run {
            let _ = app.emit("auto-backup-started", ());
            let result = tauri::async_runtime::block_on(save_images_impl(&app, None));
            if let Ok(r) = result {
                send_notification(&app, "Auto Backup Complete",
                    &format!("Saved {}, skipped {}, failed {}", r.saved, r.skipped, r.failed));
                let _ = app.emit("auto-backup-finished", &r);
            }
        }
    });
}

// ==================== DOCKER SAVE/LOAD PIPES ====================
fn run_docker_pipe(path: &str, image: &str) -> Result<(), String> {
    let mut save = Command::new("docker");
    save.args(["save", image]);
    #[cfg(windows)]
    save.creation_flags(CREATE_NO_WINDOW);
    let mut child = save
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped())
        .spawn()
        .map_err(|e| format!("Failed to start docker save: {}", e))?;
    let file = std::fs::File::create(path).map_err(|e| format!("Cannot create file: {}", e))?;
    let mut encoder = GzEncoder::new(file, GzCompression::default());
    let mut stdout = child.stdout.take().unwrap();
    std::io::copy(&mut stdout, &mut encoder).map_err(|e| format!("Copy failed: {}", e))?;
    encoder.finish().map_err(|e| format!("Gzip finish failed: {}", e))?;
    let status = child.wait().map_err(|e| e.to_string())?;
    if !status.success() {
        let mut err = String::new();
        if let Some(mut stderr) = child.stderr.take() {
            let _ = stderr.read_to_string(&mut err);
        }
        return Err(format!("docker save failed: {}", err));
    }
    Ok(())
}

fn load_gzip_tar(path: &str) -> Result<(), String> {
    let file = std::fs::File::open(path).map_err(|e| format!("Cannot open file: {}", e))?;
    let mut decoder = GzDecoder::new(file);
    let mut docker = Command::new("docker");
    docker.args(["load"]);
    #[cfg(windows)]
    docker.creation_flags(CREATE_NO_WINDOW);
    docker.stdin(std::process::Stdio::piped());
    docker.stdout(std::process::Stdio::null());
    docker.stderr(std::process::Stdio::piped());
    let mut child = docker.spawn().map_err(|e| format!("Failed to start docker load: {}", e))?;
    let mut stdin = child.stdin.take().unwrap();
    std::io::copy(&mut decoder, &mut stdin).map_err(|e| format!("Copy failed: {}", e))?;
    drop(stdin);
    let output = child.wait_with_output().map_err(|e| e.to_string())?;
    if !output.status.success() {
        return Err(String::from_utf8_lossy(&output.stderr).to_string());
    }
    Ok(())
}

// ==================== COMMANDS: images ====================
#[tauri::command]
async fn list_images() -> Result<Vec<ImageInfo>, String> {
    let stdout = run_docker(&["images", "--format", "{{.Repository}}\t{{.Tag}}\t{{.ID}}\t{{.Size}}"])?;
    let mut images = Vec::new();
    for line in stdout.lines() {
        let line = line.trim();
        if line.is_empty() { continue; }
        let p: Vec<&str> = line.split('\t').collect();
        if p.len() >= 4 {
            images.push(ImageInfo {
                repository: p[0].to_string(),
                tag: p[1].to_string(),
                id: p[2].to_string(),
                size: p[3].to_string(),
            });
        }
    }
    Ok(images)
}

#[tauri::command]
async fn get_backup_dir(app: AppHandle) -> Result<String, String> {
    Ok(backup_dir(&app)?.to_string_lossy().to_string())
}

#[tauri::command]
async fn set_backup_dir(app: AppHandle, dir: String) -> Result<(), String> {
    let mut settings = load_settings(&app);
    settings.backup_dir = dir;
    save_settings(&app, &settings)
}

#[tauri::command]
async fn get_settings(app: AppHandle) -> Result<Settings, String> {
    let mut s = load_settings(&app);
    if s.backup_dir.is_empty() {
        s.backup_dir = backup_dir(&app)?.to_string_lossy().to_string();
    }
    Ok(s)
}

#[tauri::command]
async fn update_settings(app: AppHandle, settings: Settings) -> Result<(), String> {
    save_settings(&app, &settings)
}

#[tauri::command]
async fn get_backup_manifest(app: AppHandle) -> Result<BackupManifest, String> {
    Ok(load_manifest(&app))
}

// ==================== SAVE IMPL (with CANCEL fix) ====================
async fn save_images_impl(app: &AppHandle, selected: Option<Vec<String>>) -> Result<SaveResult, String> {
    let dir = backup_dir(app)?;
    let dir_str = dir.to_string_lossy().to_string();
    let all = list_images().await?;
    let settings = load_settings(app);
    let compress = settings.compress_backups;
    let encrypt = settings.encrypt_backups;
    let versioned = settings.versioned_filenames;
    let today = Local::now().format("%Y-%m-%d").to_string();
    let password = if encrypt {
        let state = app.state::<SessionPassword>();
        let lock = state.password.lock().unwrap();
        match lock.as_ref() {
            Some(p) => p.clone(),
            None => return Err("Password required for encrypted backups. Set password in Settings first.".to_string()),
        }
    } else { String::new() };
    let to_save: Vec<ImageInfo> = match selected {
        Some(sel) => all.into_iter().filter(|i| sel.contains(&format!("{}:{}", i.repository, i.tag))).collect(),
        None => all.into_iter().filter(|i| i.repository != "<none>" && i.tag != "<none>").collect(),
    };
    let total = to_save.len();
    let mut saved = 0;
    let mut skipped = 0;
    let mut failed = 0;
    let mut manifest = load_manifest(app);
    let cancel_state = app.state::<CancelFlag>();
    cancel_state.reset();
    let mut was_cancelled = false;

    for (i, img) in to_save.iter().enumerate() {
        if cancel_state.is_cancelled() {
            was_cancelled = true;
            let _ = app.emit("save-progress", SaveProgress {
                current: i, total, image: "(cancelled)".into(), status: "cancelled".into(),
            });
            break;
        }
        let full = format!("{}:{}", img.repository, img.tag);
        let ext = if compress { ".tar.gz" } else { ".tar" };
        let base = sanitize_filename(&full);
        let fname = if versioned { format!("{}_{}{}", base, today, ext) } else { format!("{}{}", base, ext) };
        let fpath = dir.join(&fname);
        let fpath_str = fpath.to_string_lossy().to_string();
        let _ = app.emit("save-progress", SaveProgress { current: i + 1, total, image: full.clone(), status: "checking".into() });
        let final_name = if encrypt { format!("{}.enc", fname) } else { fname.clone() };
        let final_path = dir.join(&final_name);
        if final_path.exists() {
            skipped += 1;
            let _ = app.emit("save-progress", SaveProgress { current: i + 1, total, image: full.clone(), status: "skipped".into() });
            continue;
        }
        let _ = app.emit("save-progress", SaveProgress { current: i + 1, total, image: full.clone(), status: "saving".into() });
        let result = if compress {
            run_docker_pipe(&fpath_str, &full)
        } else {
            run_docker(&["save", "-o", fpath_str.as_str(), full.as_str()]).map(|_| ())
        };
        match result {
            Ok(_) => {
                if encrypt {
                    if let Err(e) = encrypt_file_inplace(&fpath, &password) {
                        failed += 1;
                        let _ = app.emit("save-progress", SaveProgress { current: i + 1, total, image: full.clone(), status: format!("failed|encrypt: {}", e) });
                        continue;
                    }
                }
                saved += 1;
                if let Ok(meta) = std::fs::metadata(&final_path) {
                    let image_id = get_image_id(&full).unwrap_or_default();
                    let sha = compute_sha256(&final_path).unwrap_or_default();
                    manifest.entries.insert(final_name.clone(), ManifestEntry {
                        image_name: full.clone(),
                        image_id,
                        size_mb: (meta.len() as f64) / 1024.0 / 1024.0,
                        created_at: chrono_now_iso(),
                        sha256: sha,
                        encrypted: encrypt,
                    });
                }
                let _ = app.emit("save-progress", SaveProgress { current: i + 1, total, image: full.clone(), status: "saved".into() });
            }
            Err(e) => {
                failed += 1;
                let _ = app.emit("save-progress", SaveProgress { current: i + 1, total, image: full.clone(), status: format!("failed|{}", e) });
            }
        }
    }
    let _ = save_manifest_disk(app, &manifest);
    let rotated = rotate_backups(app, settings.keep_last_backups).unwrap_or(0);

    // FIX: Emit cancelled event even if the loop finished naturally (e.g. single image)
    if !was_cancelled && cancel_state.is_cancelled() {
        let _ = app.emit("save-progress", SaveProgress {
            current: total, total, image: "(cancelled)".into(), status: "cancelled".into(),
        });
        send_notification(app, "Cancelled", "Save operation was cancelled");
    }

    if total > 0 && !was_cancelled {
        send_notification(app, "Save Complete", &format!("Saved {}, skipped {}, failed {}", saved, skipped, failed));
    }
    Ok(SaveResult { saved, skipped, failed, dir: dir_str, rotated })
}

// ==================== LOAD IMPL (with CANCEL fix) ====================
async fn load_files_impl(app: &AppHandle, files: Option<Vec<String>>, force: bool) -> Result<LoadResult, String> {
    let dir = backup_dir(app)?;
    let settings = load_settings(app);
    let compare_ids = settings.compare_image_ids;
    let verify = settings.verify_checksums;
    let manifest = load_manifest(app);
    let to_load: Vec<PathBuf> = match files {
        Some(list) => list.into_iter().map(PathBuf::from).collect(),
        None => {
            let mut v: Vec<PathBuf> = std::fs::read_dir(&dir)
                .map_err(|e| format!("{}", e))?
                .flatten()
                .filter_map(|e| {
                    let p = e.path();
                    let name = p.file_name()?.to_string_lossy().to_string();
                    if name.starts_with('.') { return None; }
                    if name.ends_with(".tar") || name.ends_with(".tar.gz")
                        || name.ends_with(".tar.enc") || name.ends_with(".tar.gz.enc") {
                        Some(p)
                    } else { None }
                })
                .collect();
            v.sort();
            v
        }
    };
    let total = to_load.len();
    let mut loaded = 0;
    let mut skipped = 0;
    let mut failed = 0;
    let cancel_state = app.state::<CancelFlag>();
    cancel_state.reset();
    let mut was_cancelled = false;

    for (i, file) in to_load.iter().enumerate() {
        if cancel_state.is_cancelled() {
            was_cancelled = true;
            let _ = app.emit("load-progress", LoadProgress { current: i, total, file: "(cancelled)".into(), status: "cancelled".into() });
            break;
        }
        let name = file.file_name().unwrap_or_default().to_string_lossy().to_string();
        let file_str = file.to_string_lossy().to_string();
        let _ = app.emit("load-progress", LoadProgress { current: i + 1, total, file: name.clone(), status: "checking".into() });
        let is_enc = is_encrypted_file(file) || name.ends_with(".enc");
        let (actual_path, temp_to_clean): (String, Option<PathBuf>) = if is_enc {
            let state = app.state::<SessionPassword>();
            let lock = state.password.lock().unwrap();
            match lock.as_ref() {
                Some(pw) => match decrypt_file_to_temp(file, pw) {
                    Ok(tmp) => (tmp.to_string_lossy().to_string(), Some(tmp)),
                    Err(e) => {
                        failed += 1;
                        let _ = app.emit("load-progress", LoadProgress { current: i + 1, total, file: name.clone(), status: format!("failed|decrypt: {}", e) });
                        continue;
                    }
                },
                None => {
                    failed += 1;
                    let _ = app.emit("load-progress", LoadProgress { current: i + 1, total, file: name.clone(), status: "failed|password required".into() });
                    continue;
                }
            }
        } else { (file_str.clone(), None) };

        if verify {
            if let Some(entry) = manifest.entries.get(&name) {
                if !entry.sha256.is_empty() {
                    if let Ok(current) = compute_sha256(file) {
                        if current != entry.sha256 {
                            if let Some(t) = &temp_to_clean { let _ = std::fs::remove_file(t); }
                            failed += 1;
                            let _ = app.emit("load-progress", LoadProgress { current: i + 1, total, file: name.clone(), status: "failed|checksum mismatch".into() });
                            continue;
                        }
                    }
                }
            }
        }
        let (would_load, _reason) = check_file_status(&actual_path, force, compare_ids);
        if !would_load {
            if let Some(t) = &temp_to_clean { let _ = std::fs::remove_file(t); }
            skipped += 1;
            let _ = app.emit("load-progress", LoadProgress { current: i + 1, total, file: name.clone(), status: "skipped".into() });
            continue;
        }
        let _ = app.emit("load-progress", LoadProgress { current: i + 1, total, file: name.clone(), status: "loading".into() });
        let result = if actual_path.ends_with(".tar.gz") {
            load_gzip_tar(&actual_path)
        } else {
            run_docker(&["load", "-i", actual_path.as_str()]).map(|_| ())
        };
        if let Some(t) = &temp_to_clean { let _ = std::fs::remove_file(t); }
        match result {
            Ok(_) => {
                loaded += 1;
                let _ = app.emit("load-progress", LoadProgress { current: i + 1, total, file: name.clone(), status: "loaded".into() });
            }
            Err(e) => {
                failed += 1;
                let _ = app.emit("load-progress", LoadProgress { current: i + 1, total, file: name.clone(), status: format!("failed|{}", e) });
            }
        }
    }

    // FIX: Emit cancelled event even if the loop finished naturally
    if !was_cancelled && cancel_state.is_cancelled() {
        let _ = app.emit("load-progress", LoadProgress {
            current: total, total, file: "(cancelled)".into(), status: "cancelled".into(),
        });
        send_notification(app, "Cancelled", "Load operation was cancelled");
    }

    if total > 0 && !was_cancelled {
        send_notification(app, "Load Complete", &format!("Loaded {}, skipped {}, failed {}", loaded, skipped, failed));
    }
    Ok(LoadResult { loaded, skipped, failed })
}

// ==================== COMMANDS: save / load ====================
#[tauri::command]
async fn save_all_images(app: AppHandle) -> Result<SaveResult, String> {
    save_images_impl(&app, None).await
}

#[tauri::command]
async fn save_selected_images(app: AppHandle, images: Vec<String>) -> Result<SaveResult, String> {
    save_images_impl(&app, Some(images)).await
}

#[tauri::command]
async fn load_all_files(app: AppHandle, force: Option<bool>) -> Result<LoadResult, String> {
    load_files_impl(&app, None, force.unwrap_or(false)).await
}

#[tauri::command]
async fn load_selected_files(app: AppHandle, files: Vec<String>, force: Option<bool>) -> Result<LoadResult, String> {
    load_files_impl(&app, Some(files), force.unwrap_or(false)).await
}

#[tauri::command]
async fn load_single_file(app: AppHandle, path: String, force: Option<bool>) -> Result<LoadResult, String> {
    load_files_impl(&app, Some(vec![path]), force.unwrap_or(false)).await
}

// ==================== COMMANDS: previews ====================
#[tauri::command]
async fn preview_save(app: AppHandle, images: Option<Vec<String>>) -> Result<Vec<PreviewItem>, String> {
    let dir = backup_dir(&app)?;
    let settings = load_settings(&app);
    let compress = settings.compress_backups;
    let encrypt = settings.encrypt_backups;
    let versioned = settings.versioned_filenames;
    let today = Local::now().format("%Y-%m-%d").to_string();
    let all = list_images().await?;
    let to_check: Vec<ImageInfo> = match images {
        Some(sel) => all.into_iter().filter(|i| sel.contains(&format!("{}:{}", i.repository, i.tag))).collect(),
        None => all.into_iter().filter(|i| i.repository != "<none>" && i.tag != "<none>").collect(),
    };
    let mut items = Vec::new();
    for img in to_check {
        let full = format!("{}:{}", img.repository, img.tag);
        let ext = if compress { ".tar.gz" } else { ".tar" };
        let base = sanitize_filename(&full);
        let fname = if versioned { format!("{}_{}{}", base, today, ext) } else { format!("{}{}", base, ext) };
        let final_name = if encrypt { format!("{}.enc", fname) } else { fname };
        let exists = dir.join(&final_name).exists();
        items.push(PreviewItem {
            name: full,
            action: if exists { "skip".into() } else { "save".into() },
            reason: if exists { Some("file already exists".into()) } else { None },
        });
    }
    Ok(items)
}

#[tauri::command]
async fn preview_load(app: AppHandle, files: Option<Vec<String>>, force: bool) -> Result<Vec<PreviewItem>, String> {
    let dir = backup_dir(&app)?;
    let compare_ids = load_settings(&app).compare_image_ids;
    let manifest = load_manifest(&app);
    let to_check: Vec<PathBuf> = match files {
        Some(list) => list.into_iter().map(PathBuf::from).collect(),
        None => {
            let mut v: Vec<PathBuf> = std::fs::read_dir(&dir)
                .map_err(|e| format!("{}", e))?
                .flatten()
                .filter_map(|e| {
                    let p = e.path();
                    let name = p.file_name()?.to_string_lossy().to_string();
                    if name.starts_with('.') { return None; }
                    if name.ends_with(".tar") || name.ends_with(".tar.gz")
                        || name.ends_with(".tar.enc") || name.ends_with(".tar.gz.enc") {
                        Some(p)
                    } else { None }
                })
                .collect();
            v.sort();
            v
        }
    };
    let mut items = Vec::new();
    for file in to_check {
        let name = file.file_name().unwrap_or_default().to_string_lossy().to_string();
        let file_str = file.to_string_lossy().to_string();
        if is_encrypted_file(&file) || name.ends_with(".enc") {
            let would_load = if force { true } else {
                if let Some(entry) = manifest.entries.get(&name) {
                    !entry.image_id.is_empty() && !check_image_exists(&entry.image_name)
                } else { true }
            };
            items.push(PreviewItem {
                name,
                action: if would_load { "load".into() } else { "skip".into() },
                reason: if would_load { Some("encrypted".into()) } else { Some("already loaded".into()) },
            });
            continue;
        }
        let (would_load, reason) = check_file_status(&file_str, force, compare_ids);
        items.push(PreviewItem {
            name,
            action: if would_load { "load".into() } else { "skip".into() },
            reason,
        });
    }
    Ok(items)
}

// ==================== COMMANDS: backup files ====================
#[tauri::command]
async fn list_backup_files(app: AppHandle) -> Result<Vec<BackupFile>, String> {
    let dir = backup_dir(&app)?;
    let manifest = load_manifest(&app);
    let mut files = Vec::new();
    let entries = std::fs::read_dir(&dir).map_err(|e| format!("{}", e))?;
    for entry in entries.flatten() {
        let path = entry.path();
        let name = path.file_name().unwrap_or_default().to_string_lossy().to_string();
        if name.starts_with('.') { continue; }
        let is_backup = name.ends_with(".tar") || name.ends_with(".tar.gz")
            || name.ends_with(".tar.enc") || name.ends_with(".tar.gz.enc");
        if !is_backup { continue; }
        let meta = match std::fs::metadata(&path) { Ok(m) => m, Err(_) => continue };
        let size_mb = meta.len() as f64 / 1024.0 / 1024.0;
        let modified = meta.modified().ok()
            .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
            .map(|d| d.as_secs() as i64).unwrap_or(0);
        let entry = manifest.entries.get(&name);
        files.push(BackupFile {
            name: name.clone(),
            path: path.to_string_lossy().to_string(),
            size_mb,
            modified,
            image_name: entry.map(|e| e.image_name.clone()),
            image_id: entry.map(|e| e.image_id.clone()),
            sha256: entry.map(|e| if e.sha256.is_empty() { String::new() } else { e.sha256.clone() }),
            encrypted: entry.map(|e| e.encrypted).unwrap_or(name.ends_with(".enc")),
        });
    }
    files.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(files)
}

#[tauri::command]
async fn delete_backup_file(app: AppHandle, path: String) -> Result<(), String> {
    let name = Path::new(&path).file_name().map(|s| s.to_string_lossy().to_string()).unwrap_or_default();
    std::fs::remove_file(&path).map_err(|e| format!("Cannot delete: {}", e))?;
    let mut manifest = load_manifest(&app);
    manifest.entries.remove(&name);
    let _ = save_manifest_disk(&app, &manifest);
    Ok(())
}

#[tauri::command]
async fn delete_backup_files(app: AppHandle, paths: Vec<String>) -> Result<usize, String> {
    let mut count = 0;
    let mut manifest = load_manifest(&app);
    for p in paths {
        if std::fs::remove_file(Path::new(&p)).is_ok() {
            count += 1;
            if let Some(name) = Path::new(&p).file_name() {
                manifest.entries.remove(&name.to_string_lossy().to_string());
            }
        }
    }
    let _ = save_manifest_disk(&app, &manifest);
    let _ = app.emit("files-deleted", count);
    Ok(count)
}

#[tauri::command]
async fn open_backup_folder(app: AppHandle) -> Result<(), String> {
    let dir = backup_dir(&app)?;
    let path = dir.to_string_lossy().to_string();
    #[cfg(target_os = "windows")]
    let r = Command::new("explorer").arg(&path).spawn();
    #[cfg(target_os = "macos")]
    let r = Command::new("open").arg(&path).spawn();
    #[cfg(target_os = "linux")]
    let r = Command::new("xdg-open").arg(&path).spawn();
    r.map(|_| ()).map_err(|e| format!("{}", e))
}

#[tauri::command]
async fn open_file_location(path: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    let r = Command::new("explorer").arg(format!("/select,{}", path)).spawn();
    #[cfg(target_os = "macos")]
    let r = Command::new("open").args(["-R", &path]).spawn();
    #[cfg(target_os = "linux")]
    let r = Command::new("xdg-open").arg(Path::new(&path).parent().unwrap_or(Path::new("/"))).spawn();
    r.map(|_| ()).map_err(|e| format!("{}", e))
}

// ==================== COMMANDS: settings export/import ====================
#[tauri::command]
async fn export_settings(app: AppHandle, path: String) -> Result<(), String> {
    let settings = load_settings(&app);
    let json = serde_json::to_string_pretty(&settings).map_err(|e| e.to_string())?;
    std::fs::write(&path, json).map_err(|e| e.to_string())
}

#[tauri::command]
async fn import_settings(app: AppHandle, path: String) -> Result<Settings, String> {
    let content = std::fs::read_to_string(&path).map_err(|e| e.to_string())?;
    let settings: Settings = serde_json::from_str(&content).map_err(|e| e.to_string())?;
    save_settings(&app, &settings)?;
    Ok(settings)
}

// ==================== COMMANDS: registry / compare ====================
#[tauri::command]
async fn pull_from_registry(app: AppHandle, image: String) -> Result<(), String> {
    run_docker(&["pull", &image]).map(|_| ())?;
    let settings = load_settings(&app);
    if settings.auto_backup_on_pull {
        let _ = save_images_impl(&app, Some(vec![image])).await;
    }
    Ok(())
}

#[tauri::command]
async fn compare_with_manifest(_app: AppHandle, manifest_path: String) -> Result<CompareResult, String> {
    let content = std::fs::read_to_string(&manifest_path).map_err(|e| e.to_string())?;
    let remote: serde_json::Value = serde_json::from_str(&content).map_err(|e| e.to_string())?;
    let mut remote_images: Vec<String> = Vec::new();
    if let Some(entries) = remote.get("entries").and_then(|e| e.as_object()) {
        for (_fname, entry) in entries {
            if let Some(name) = entry.get("image_name").and_then(|n| n.as_str()) {
                remote_images.push(name.to_string());
            }
        }
    } else if let Some(obj) = remote.as_object() {
        for key in obj.keys() { remote_images.push(key.clone()); }
    }
    let local = list_images().await?;
    let local_keys: Vec<String> = local.iter()
        .filter(|i| i.repository != "<none>" && i.tag != "<none>")
        .map(|i| format!("{}:{}", i.repository, i.tag)).collect();
    let mut missing_local = Vec::new();
    let mut in_both = Vec::new();
    for r in &remote_images {
        if local_keys.contains(r) { in_both.push(r.clone()); } else { missing_local.push(r.clone()); }
    }
    let mut extra_local = Vec::new();
    for l in &local_keys {
        if !remote_images.contains(l) { extra_local.push(l.clone()); }
    }
    Ok(CompareResult { missing_local, extra_local, in_both })
}

// ==================== COMMANDS: volumes (using docker cp + local image — NO alpine) ====================
#[tauri::command]
async fn list_volumes() -> Result<Vec<String>, String> {
    let out = run_docker(&["volume", "ls", "--format", "{{.Name}}"])?;
    Ok(out.lines().map(|s| s.trim().to_string()).filter(|s| !s.is_empty()).collect())
}

fn get_volume_sizes() -> HashMap<String, String> {
    let mut sizes = HashMap::new();
    if let Ok(out) = run_docker(&["system", "df", "-v"]) {
        let mut in_volumes = false;
        for line in out.lines() {
            let trimmed = line.trim();
            if trimmed.starts_with("Local Volumes space usage") { in_volumes = true; continue; }
            if in_volumes {
                if trimmed.is_empty() { continue; }
                if trimmed.contains("space usage") { break; }
                if trimmed.starts_with("VOLUME NAME") { continue; }
                let parts: Vec<&str> = trimmed.split_whitespace().collect();
                if parts.len() >= 3 {
                    sizes.insert(parts[0].to_string(), parts[2..].join(" "));
                }
            }
        }
    }
    sizes
}

#[tauri::command]
async fn list_volumes_details() -> Result<Vec<VolumeInfo>, String> {
    let out = run_docker(&["volume", "ls", "--format", "{{.Name}}\t{{.Driver}}"])?;
    let mut volumes = Vec::new();
    for line in out.lines() {
        let parts: Vec<&str> = line.split('\t').collect();
        if parts.len() >= 2 {
            volumes.push(VolumeInfo {
                name: parts[0].to_string(),
                driver: parts[1].to_string(),
                mountpoint: String::new(),
                size: String::new(),
            });
        }
    }
    if !volumes.is_empty() {
        let mut args = vec!["volume", "inspect", "--format", "{{json .}}"];
        for v in &volumes { args.push(&v.name); }
        if let Ok(inspect_out) = run_docker(&args) {
            for line in inspect_out.lines() {
                if let Ok(v) = serde_json::from_str::<serde_json::Value>(line) {
                    let name = v.get("Name").and_then(|n| n.as_str()).unwrap_or("");
                    let mp = v.get("Mountpoint").and_then(|n| n.as_str()).unwrap_or("");
                    if let Some(vol) = volumes.iter_mut().find(|x| x.name == name) {
                        vol.mountpoint = mp.to_string();
                    }
                }
            }
        }
    }
    let sizes = get_volume_sizes();
    for vol in &mut volumes {
        if let Some(size) = sizes.get(&vol.name) { vol.size = size.clone(); }
    }
    Ok(volumes)
}

#[tauri::command]
async fn create_volume(name: String, driver: Option<String>) -> Result<(), String> {
    let driver = driver.unwrap_or_else(|| "local".to_string());
    run_docker(&["volume", "create", "--driver", &driver, &name]).map(|_| ())
}

#[tauri::command]
async fn delete_volume(name: String) -> Result<(), String> {
    run_docker(&["volume", "rm", &name]).map(|_| ())
}

#[tauri::command]
async fn backup_volume(app: AppHandle, volume: String, compress: Option<bool>) -> Result<SaveResult, String> {
    let compress = compress.unwrap_or(true);
    let ext = if compress { ".tar.gz" } else { ".tar" };

    // 1) Verify volume exists
    if run_docker(&["volume", "inspect", &volume]).is_err() {
        return Ok(SaveResult {
            saved: 0, skipped: 0, failed: 1,
            dir: format!("Volume '{}' does not exist", volume),
            rotated: 0,
        });
    }

    let dir = backup_dir(&app)?;
    let fname = format!("volume_{}{}", sanitize_filename(&volume), ext);
    let fpath = dir.join(&fname);
    if fpath.exists() {
        return Ok(SaveResult { saved: 0, skipped: 1, failed: 0, dir: dir.to_string_lossy().to_string(), rotated: 0 });
    }

    // 2) Find any local image (NO alpine pull needed)
    let helper_image = match find_local_image() {
        Ok(img) => img,
        Err(e) => return Ok(SaveResult {
            saved: 0, skipped: 0, failed: 1, dir: e, rotated: 0,
        }),
    };

    // 3) Create temporary container (not started)
    let container_name = format!("dbm_backup_{}", std::process::id());
    let _ = run_docker(&["rm", "-f", &container_name]);

    let create_result = run_docker(&[
        "create", "--name", &container_name,
        "-v", &format!("{}:/volume", volume),
        &helper_image,
    ]);
    if let Err(e) = create_result {
        let _ = run_docker(&["rm", "-f", &container_name]);
        return Ok(SaveResult {
            saved: 0, skipped: 0, failed: 1,
            dir: format!("Cannot create container: {}", e), rotated: 0,
        });
    }

    // 4) Copy volume contents to temp dir via `docker cp`
    let temp_dir = std::env::temp_dir().join(format!("dbm_vol_{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&temp_dir);
    let _ = std::fs::create_dir_all(&temp_dir);
    let temp_str = temp_dir.to_string_lossy().to_string();

    let cp_result = run_docker(&[
        "cp", &format!("{}:/volume/.", container_name), &temp_str
    ]);

    // 5) Clean up container
    let _ = run_docker(&["rm", "-f", &container_name]);

    if let Err(e) = cp_result {
        let _ = std::fs::remove_dir_all(&temp_dir);
        return Ok(SaveResult {
            saved: 0, skipped: 0, failed: 1,
            dir: format!("docker cp failed: {}", e), rotated: 0,
        });
    }

    // 6) Create tar archive on host (using system tar)
    let tar_result = create_tar_archive(&temp_dir, &fpath, compress);
    let _ = std::fs::remove_dir_all(&temp_dir);

    match tar_result {
        Ok(_) => {
            send_notification(&app, "Volume Backup", &format!("Volume {} backed up", volume));
            Ok(SaveResult { saved: 1, skipped: 0, failed: 0, dir: dir.to_string_lossy().to_string(), rotated: 0 })
        }
        Err(e) => Ok(SaveResult {
            saved: 0, skipped: 0, failed: 1,
            dir: format!("tar failed: {}", e), rotated: 0,
        }),
    }
}

#[tauri::command]
async fn restore_volume(volume: String, path: String, stop_containers: Option<bool>) -> Result<(), String> {
    let stop = stop_containers.unwrap_or(false);

    // 1) Verify volume exists
    if run_docker(&["volume", "inspect", &volume]).is_err() {
        return Err(format!("Volume '{}' does not exist. Create it first.", volume));
    }

    // 2) Verify file exists
    if !Path::new(&path).exists() {
        return Err(format!("Backup file not found: {}", path));
    }

    // 3) Find local image
    let helper_image = find_local_image()?;

    // 4) Extract tar to temp dir
    let temp_dir = std::env::temp_dir().join(format!("dbm_vol_restore_{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&temp_dir);
    std::fs::create_dir_all(&temp_dir).map_err(|e| e.to_string())?;

    if let Err(e) = extract_tar_archive(Path::new(&path), &temp_dir) {
        let _ = std::fs::remove_dir_all(&temp_dir);
        return Err(format!("Extract failed: {}", e));
    }

    // 5) Stop containers if requested
    let containers = if stop { find_containers_using_volume(&volume) } else { vec![] };
    let mut stopped: Vec<String> = Vec::new();
    for c in &containers {
        if run_docker(&["stop", c]).is_ok() { stopped.push(c.clone()); }
    }

    // 6) Create temporary container
    let container_name = format!("dbm_restore_{}", std::process::id());
    let _ = run_docker(&["rm", "-f", &container_name]);

    let create_result = run_docker(&[
        "create", "--name", &container_name,
        "-v", &format!("{}:/volume", volume),
        &helper_image,
    ]);

    if let Err(e) = create_result {
        let _ = std::fs::remove_dir_all(&temp_dir);
        for c in &stopped { let _ = run_docker(&["start", c]); }
        return Err(format!("Cannot create container: {}", e));
    }

    // 7) Copy files into container's volume
    let cp_result = run_docker(&[
        "cp", &format!("{}/.", temp_dir.to_string_lossy()),
        &format!("{}:/volume", container_name),
    ]);

    // 8) Clean up
    let _ = run_docker(&["rm", "-f", &container_name]);
    let _ = std::fs::remove_dir_all(&temp_dir);

    // 9) Restart stopped containers
    for c in &stopped {
        let _ = run_docker(&["start", c]);
    }

    match cp_result {
        Ok(_) => Ok(()),
        Err(e) => Err(format!("docker cp failed: {}", e)),
    }
}

#[tauri::command]
async fn find_volume_containers(volume: String) -> Result<Vec<String>, String> {
    Ok(find_containers_using_volume(&volume))
}

// ==================== COMMANDS: log ====================
#[tauri::command]
async fn append_user_log(app: AppHandle, kind: String, message: String) -> Result<(), String> {
    append_log_file(&app, &kind, &message);
    Ok(())
}

#[tauri::command]
async fn read_recent_logs(app: AppHandle, limit: usize) -> Result<Vec<LogLine>, String> {
    let dir = match log_dir(&app) { Ok(d) => d, Err(_) => return Ok(vec![]) };
    let mut files: Vec<PathBuf> = std::fs::read_dir(&dir)
        .map_err(|e| format!("{}", e))?
        .flatten()
        .map(|e| e.path())
        .filter(|p| p.extension().and_then(|e| e.to_str()) == Some("log"))
        .collect();
    files.sort();
    let mut all_lines: Vec<LogLine> = Vec::new();
    for file in files.iter().rev() {
        if all_lines.len() >= limit { break; }
        if let Ok(content) = std::fs::read_to_string(file) {
            let mut lines: Vec<LogLine> = content.lines().filter_map(parse_log_line).collect();
            let take = limit.saturating_sub(all_lines.len());
            lines.reverse();
            all_lines.extend(lines.into_iter().take(take));
        }
    }
    all_lines.reverse();
    Ok(all_lines)
}

#[tauri::command]
async fn get_last_backup_info(app: AppHandle) -> Result<Option<i64>, String> {
    let manifest = load_manifest(&app);
    let mut max_ts: i64 = 0;
    let dir = backup_dir(&app)?;
    for fname in manifest.entries.keys() {
        if let Ok(meta) = std::fs::metadata(dir.join(fname)) {
            if let Ok(m) = meta.modified() {
                if let Ok(d) = m.duration_since(std::time::UNIX_EPOCH) {
                    let ts = d.as_secs() as i64;
                    if ts > max_ts { max_ts = ts; }
                }
            }
        }
    }
    Ok(if max_ts > 0 { Some(max_ts) } else { None })
}

// ==================== COMMANDS: disk / prune ====================
#[tauri::command]
async fn get_disk_usage() -> Result<Vec<DiskUsageRow>, String> {
    let out = run_docker(&["system", "df", "--format", "{{json .}}"])?;
    let mut rows = Vec::new();
    for line in out.lines() {
        let line = line.trim();
        if line.is_empty() { continue; }
        let v: serde_json::Value = match serde_json::from_str(line) { Ok(v) => v, Err(_) => continue };
        rows.push(DiskUsageRow {
            kind: v.get("Type").and_then(|x| x.as_str()).unwrap_or("").to_string(),
            total_count: v.get("TotalCount").and_then(|x| x.as_str()).and_then(|s| s.parse().ok()).unwrap_or(0),
            active: v.get("Active").and_then(|x| x.as_str()).and_then(|s| s.parse().ok()).unwrap_or(0),
            size: v.get("Size").and_then(|x| x.as_str()).unwrap_or("").to_string(),
            reclaimable: v.get("Reclaimable").and_then(|x| x.as_str()).unwrap_or("").to_string(),
        });
    }
    Ok(rows)
}

#[tauri::command]
async fn prune_dangling() -> Result<PruneResult, String> {
    let out = run_docker(&["image", "prune", "-f"])?;
    let reclaimed = out.lines()
        .find(|l| l.to_lowercase().contains("total reclaimed space"))
        .and_then(|l| l.split(':').nth(1))
        .map(|s| s.trim().to_string())
        .unwrap_or_else(|| "0B".to_string());
    Ok(PruneResult { reclaimed, output: out })
}

// ==================== COMMANDS: compose ====================
#[tauri::command]
async fn parse_compose_file(path: String) -> Result<Vec<String>, String> {
    let content = std::fs::read_to_string(&path).map_err(|e| e.to_string())?;
    let doc: serde_yaml::Value = serde_yaml::from_str(&content).map_err(|e| e.to_string())?;
    let mut images = Vec::new();
    if let Some(services) = doc.get("services").and_then(|s| s.as_mapping()) {
        for (_name, svc) in services {
            if let Some(img) = svc.get("image").and_then(|i| i.as_str()) {
                let s = img.trim().to_string();
                if !s.is_empty() && !images.contains(&s) { images.push(s); }
            }
        }
    }
    Ok(images)
}

// ==================== COMMANDS: profiles ====================
#[tauri::command]
async fn list_profiles(app: AppHandle) -> Result<Vec<Profile>, String> {
    Ok(load_profiles(&app))
}

#[tauri::command]
async fn save_profile(app: AppHandle, name: String, images: Vec<String>) -> Result<(), String> {
    let mut profiles = load_profiles(&app);
    profiles.retain(|p| p.name != name);
    profiles.push(Profile { name, images, created_at: chrono_now_iso() });
    save_profiles_disk(&app, &profiles)
}

#[tauri::command]
async fn delete_profile(app: AppHandle, name: String) -> Result<(), String> {
    let mut profiles = load_profiles(&app);
    profiles.retain(|p| p.name != name);
    save_profiles_disk(&app, &profiles)
}

// ==================== COMMANDS: manifest export/import ====================
#[tauri::command]
async fn export_backup_manifest(app: AppHandle, path: String) -> Result<(), String> {
    let manifest = load_manifest(&app);
    let json = serde_json::to_string_pretty(&manifest).map_err(|e| e.to_string())?;
    std::fs::write(&path, json).map_err(|e| e.to_string())
}

#[tauri::command]
async fn import_backup_manifest(app: AppHandle, path: String) -> Result<usize, String> {
    let content = std::fs::read_to_string(&path).map_err(|e| e.to_string())?;
    let imported: BackupManifest = serde_json::from_str(&content).map_err(|e| e.to_string())?;
    let mut local = load_manifest(&app);
    let mut added = 0;
    for (fname, entry) in imported.entries {
        if !local.entries.contains_key(&fname) {
            local.entries.insert(fname, entry);
            added += 1;
        }
    }
    save_manifest_disk(&app, &local)?;
    Ok(added)
}

// ==================== COMMANDS: docker context ====================
#[tauri::command]
async fn get_docker_context() -> Result<String, String> {
    let out = run_docker(&["context", "show"])?;
    Ok(out.trim().to_string())
}

// ==================== COMMANDS: cancel / validate ====================
#[tauri::command]
async fn cancel_operation(app: AppHandle) -> Result<(), String> {
    let state = app.state::<CancelFlag>();
    state.request_cancel();
    Ok(())
}

#[tauri::command]
async fn validate_backup_file(app: AppHandle, path: String) -> Result<ValidationResult, String> {
    let p = Path::new(&path);
    if !p.exists() {
        return Ok(ValidationResult { valid: false, message: "File not found".into(), image_count: 0, blob_count_expected: 0, blob_count_found: 0 });
    }
    let is_enc = is_encrypted_file(p) || path.ends_with(".enc");
    let (actual_path, temp_to_clean): (String, Option<PathBuf>) = if is_enc {
        let state = app.state::<SessionPassword>();
        let lock = state.password.lock().unwrap();
        match lock.as_ref() {
            Some(pw) => match decrypt_file_to_temp(p, pw) {
                Ok(tmp) => (tmp.to_string_lossy().to_string(), Some(tmp)),
                Err(e) => return Ok(ValidationResult { valid: false, message: format!("Decryption failed: {}", e), image_count: 0, blob_count_expected: 0, blob_count_found: 0 }),
            },
            None => return Ok(ValidationResult { valid: false, message: "Password required to validate encrypted file".into(), image_count: 0, blob_count_expected: 0, blob_count_found: 0 }),
        }
    } else { (path.clone(), None) };
    let manifest_json = {
        let mut cmd = Command::new("tar");
        cmd.args(["-x", "-O", "-f", &actual_path, "manifest.json"]);
        #[cfg(windows)]
        cmd.creation_flags(CREATE_NO_WINDOW);
        match cmd.output() {
            Ok(out) if out.status.success() => String::from_utf8_lossy(&out.stdout).to_string(),
            Ok(out) => {
                if let Some(t) = &temp_to_clean { let _ = std::fs::remove_file(t); }
                let err = String::from_utf8_lossy(&out.stderr);
                return Ok(ValidationResult { valid: false, message: format!("Cannot read manifest: {}", err.trim()), image_count: 0, blob_count_expected: 0, blob_count_found: 0 });
            }
            Err(e) => {
                if let Some(t) = &temp_to_clean { let _ = std::fs::remove_file(t); }
                return Err(format!("Failed to run tar: {}", e));
            }
        }
    };
    let manifest: Vec<serde_json::Value> = match serde_json::from_str(&manifest_json) {
        Ok(m) => m,
        Err(e) => {
            if let Some(t) = &temp_to_clean { let _ = std::fs::remove_file(t); }
            return Ok(ValidationResult { valid: false, message: format!("Invalid manifest JSON: {}", e), image_count: 0, blob_count_expected: 0, blob_count_found: 0 });
        }
    };
    let mut expected_blobs: Vec<String> = Vec::new();
    for item in &manifest {
        if let Some(layers) = item.get("Layers").and_then(|v| v.as_array()) {
            for l in layers {
                if let Some(s) = l.as_str() { expected_blobs.push(s.to_string()); }
            }
        }
        if let Some(cfg) = item.get("Config").and_then(|v| v.as_str()) {
            expected_blobs.push(cfg.to_string());
        }
    }
    let mut cmd = Command::new("tar");
    cmd.args(["-tf", &actual_path]);
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);
    let list_out = cmd.output().map_err(|e| format!("tar -tf failed: {}", e))?;
    if let Some(t) = &temp_to_clean { let _ = std::fs::remove_file(t); }
    if !list_out.status.success() {
        return Ok(ValidationResult { valid: false, message: "Cannot list tar contents".into(), image_count: 0, blob_count_expected: 0, blob_count_found: 0 });
    }
    let actual_files: Vec<String> = String::from_utf8_lossy(&list_out.stdout).lines()
        .map(|l| l.trim().trim_start_matches("./").to_string()).collect();
    let mut missing: Vec<String> = Vec::new();
    for b in &expected_blobs {
        let target = b.trim_start_matches("./");
        if !actual_files.iter().any(|a| a == target || a.ends_with(target)) {
            missing.push(b.clone());
        }
    }
    if !missing.is_empty() {
        return Ok(ValidationResult {
            valid: false,
            message: format!("{} of {} layer files are missing from tar", missing.len(), expected_blobs.len()),
            image_count: manifest.len(),
            blob_count_expected: expected_blobs.len(),
            blob_count_found: expected_blobs.len() - missing.len(),
        });
    }
    Ok(ValidationResult {
        valid: true,
        message: format!("All {} blobs verified for {} image(s)", expected_blobs.len(), manifest.len()),
        image_count: manifest.len(),
        blob_count_expected: expected_blobs.len(),
        blob_count_found: expected_blobs.len(),
    })
}

// ==================== COMMANDS: battery / file watcher ====================
#[tauri::command]
async fn get_battery_info() -> Result<BatteryInfo, String> {
    Ok(check_battery())
}

#[tauri::command]
async fn start_file_watcher(app: AppHandle) -> Result<(), String> {
    start_watching(&app)
}

#[tauri::command]
async fn stop_file_watcher(app: AppHandle) -> Result<(), String> {
    stop_watching(&app)
}

// ==================== COMMANDS: encryption session ====================
#[tauri::command]
async fn set_session_password(app: AppHandle, password: String) -> Result<(), String> {
    let state = app.state::<SessionPassword>();
    let mut lock = state.password.lock().map_err(|e| format!("{}", e))?;
    *lock = Some(password);
    Ok(())
}

#[tauri::command]
async fn clear_session_password(app: AppHandle) -> Result<(), String> {
    let state = app.state::<SessionPassword>();
    let mut lock = state.password.lock().map_err(|e| format!("{}", e))?;
    *lock = None;
    Ok(())
}

#[tauri::command]
async fn has_session_password(app: AppHandle) -> Result<bool, String> {
    let state = app.state::<SessionPassword>();
    let lock = state.password.lock().map_err(|e| format!("{}", e))?;
    Ok(lock.is_some())
}

// ==================== COMMANDS: snapshots ====================
#[tauri::command]
async fn create_snapshot(app: AppHandle, name: String) -> Result<SnapshotInfo, String> {
    let dir = backup_dir(&app)?;
    let manifest = load_manifest(&app);
    let timestamp = Local::now().format("%Y-%m-%d_%H-%M-%S").to_string();
    let snap_name = if name.is_empty() { timestamp.clone() } else { format!("{}_{}", timestamp, sanitize_filename(&name)) };
    let snap_path = snapshots_dir(&app)?.join(&snap_name);
    std::fs::create_dir_all(&snap_path).map_err(|e| format!("{}", e))?;
    let mut image_count = 0;
    let mut total_bytes = 0u64;
    let mut snap_manifest = BackupManifest::default();
    for (fname, entry) in &manifest.entries {
        let src = dir.join(fname);
        if !src.exists() { continue; }
        let dst = snap_path.join(fname);
        if std::fs::copy(&src, &dst).is_ok() {
            if let Ok(meta) = std::fs::metadata(&dst) { total_bytes += meta.len(); }
            snap_manifest.entries.insert(fname.clone(), entry.clone());
            image_count += 1;
        }
    }
    let snap_manifest_path = snap_path.join(".snapshot-manifest.json");
    let json = serde_json::to_string_pretty(&snap_manifest).map_err(|e| e.to_string())?;
    std::fs::write(&snap_manifest_path, json).map_err(|e| e.to_string())?;
    Ok(SnapshotInfo {
        name: snap_name,
        path: snap_path.to_string_lossy().to_string(),
        created_at: chrono_now_iso(),
        image_count,
        size_mb: (total_bytes as f64) / 1024.0 / 1024.0,
    })
}

#[tauri::command]
async fn list_snapshots(app: AppHandle) -> Result<Vec<SnapshotInfo>, String> {
    let dir = snapshots_dir(&app)?;
    let mut snapshots = Vec::new();
    if let Ok(entries) = std::fs::read_dir(&dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if !path.is_dir() { continue; }
            let name = path.file_name().unwrap_or_default().to_string_lossy().to_string();
            if name.starts_with('.') { continue; }
            let manifest_path = path.join(".snapshot-manifest.json");
            let image_count = std::fs::read_to_string(&manifest_path)
                .ok()
                .and_then(|s| serde_json::from_str::<BackupManifest>(&s).ok())
                .map(|m| m.entries.len())
                .unwrap_or(0);
            let mut total_bytes = 0u64;
            if let Ok(files) = std::fs::read_dir(&path) {
                for f in files.flatten() {
                    if let Ok(m) = f.metadata() { total_bytes += m.len(); }
                }
            }
            let created = std::fs::metadata(&path).ok()
                .and_then(|m| m.created().ok())
                .map(|t| {
                    let dur = t.duration_since(SystemTime::UNIX_EPOCH).unwrap_or_default();
                    Local.timestamp_opt(dur.as_secs() as i64, 0).single()
                        .map(|dt| dt.format("%Y-%m-%d %H:%M:%S").to_string())
                        .unwrap_or_else(|| chrono_now_iso())
                })
                .unwrap_or_else(|| chrono_now_iso());
            snapshots.push(SnapshotInfo {
                name,
                path: path.to_string_lossy().to_string(),
                created_at: created,
                image_count,
                size_mb: (total_bytes as f64) / 1024.0 / 1024.0,
            });
        }
    }
    snapshots.sort_by(|a, b| b.created_at.cmp(&a.created_at));
    Ok(snapshots)
}

#[tauri::command]
async fn restore_snapshot(app: AppHandle, name: String) -> Result<LoadResult, String> {
    let snap_path = snapshots_dir(&app)?.join(&name);
    if !snap_path.exists() { return Err("Snapshot not found".into()); }
    let mut files: Vec<String> = Vec::new();
    if let Ok(entries) = std::fs::read_dir(&snap_path) {
        for entry in entries.flatten() {
            let p = entry.path();
            let fname = p.file_name().unwrap_or_default().to_string_lossy().to_string();
            if fname.starts_with('.') { continue; }
            if fname.ends_with(".tar") || fname.ends_with(".tar.gz")
                || fname.ends_with(".tar.enc") || fname.ends_with(".tar.gz.enc") {
                files.push(p.to_string_lossy().to_string());
            }
        }
    }
    files.sort();
    load_files_impl(&app, Some(files), false).await
}

#[tauri::command]
async fn delete_snapshot(app: AppHandle, name: String) -> Result<(), String> {
    let snap_path = snapshots_dir(&app)?.join(&name);
    if !snap_path.exists() { return Err("Snapshot not found".into()); }
    std::fs::remove_dir_all(&snap_path).map_err(|e| format!("{}", e))?;
    Ok(())
}

// ==================== COMMANDS: portable backup ====================
#[tauri::command]
async fn export_portable_backup(app: AppHandle, target_dir: String) -> Result<usize, String> {
    let dir = backup_dir(&app)?;
    let manifest = load_manifest(&app);
    let settings = load_settings(&app);
    let target = PathBuf::from(&target_dir);
    std::fs::create_dir_all(&target).map_err(|e| format!("{}", e))?;
    let mut copied = 0;
    for (fname, _entry) in &manifest.entries {
        let src = dir.join(fname);
        if src.exists() {
            let dst = target.join(fname);
            if std::fs::copy(&src, &dst).is_ok() { copied += 1; }
        }
    }
    let manifest_json = serde_json::to_string_pretty(&manifest).map_err(|e| e.to_string())?;
    std::fs::write(target.join(".manifest.json"), manifest_json).map_err(|e| e.to_string())?;
    let settings_json = serde_json::to_string_pretty(&settings).map_err(|e| e.to_string())?;
    std::fs::write(target.join("settings.json"), settings_json).map_err(|e| e.to_string())?;
    let readme = "Docker Backup Manager - Portable Backup\n\nThis folder contains a full backup:\n- .tar / .tar.gz / .enc files\n- .manifest.json (image metadata + checksums)\n- settings.json (app settings)\n\nTo restore on another machine:\n1. Install Docker Backup Manager\n2. Copy this folder to the machine\n3. Open the app -> Backups tab -> Open Folder -> point to this folder\n4. Click Load All\n\nOr manually:\n- Run: docker load -i <file.tar> for each tar file\n";
    std::fs::write(target.join("README.txt"), readme).map_err(|e| e.to_string())?;
    Ok(copied)
}

#[tauri::command]
async fn import_portable_backup(app: AppHandle, source_dir: String) -> Result<usize, String> {
    let source = PathBuf::from(&source_dir);
    if !source.exists() { return Err("Source folder not found".into()); }
    let target_dir = backup_dir(&app)?;
    let mut copied = 0;
    if let Ok(entries) = std::fs::read_dir(&source) {
        for entry in entries.flatten() {
            let p = entry.path();
            let fname = p.file_name().unwrap_or_default().to_string_lossy().to_string();
            if fname.starts_with('.') || fname == "settings.json" || fname == "README.txt" { continue; }
            if fname.ends_with(".tar") || fname.ends_with(".tar.gz")
                || fname.ends_with(".tar.enc") || fname.ends_with(".tar.gz.enc") {
                let dst = target_dir.join(&fname);
                if std::fs::copy(&p, &dst).is_ok() { copied += 1; }
            }
        }
    }
    let src_manifest = source.join(".manifest.json");
    if src_manifest.exists() {
        if let Ok(content) = std::fs::read_to_string(&src_manifest) {
            if let Ok(imported) = serde_json::from_str::<BackupManifest>(&content) {
                let mut local = load_manifest(&app);
                for (fname, entry) in imported.entries {
                    local.entries.entry(fname).or_insert(entry);
                }
                let _ = save_manifest_disk(&app, &local);
            }
        }
    }
    Ok(copied)
}

// ==================== COMMANDS: timeline / cleanup / report ====================
#[tauri::command]
async fn get_timeline_data(app: AppHandle) -> Result<Vec<TimelineGroup>, String> {
    let files = list_backup_files(app.clone()).await?;
    let mut groups: HashMap<String, Vec<BackupFile>> = HashMap::new();
    for f in files {
        let date = Local.timestamp_opt(f.modified, 0).single()
            .map(|dt| dt.format("%Y-%m-%d").to_string())
            .unwrap_or_else(|| "unknown".to_string());
        groups.entry(date).or_default().push(f);
    }
    let mut result: Vec<TimelineGroup> = groups.into_iter()
        .map(|(date, entries)| TimelineGroup { date, entries })
        .collect();
    result.sort_by(|a, b| b.date.cmp(&a.date));
    Ok(result)
}

#[tauri::command]
async fn get_cleanup_suggestions(app: AppHandle) -> Result<Vec<CleanupSuggestion>, String> {
    let mut suggestions = Vec::new();
    let manifest = load_manifest(&app);
    let dir = backup_dir(&app)?;
    let images = list_images().await?;
    let dangling: Vec<String> = images.iter()
        .filter(|i| i.repository == "<none>" || i.tag == "<none>")
        .map(|i| i.id.clone())
        .collect();
    if !dangling.is_empty() {
        suggestions.push(CleanupSuggestion {
            kind: "prune".into(),
            message: format!("{} dangling image(s) can be removed to free disk space", dangling.len()),
            images: dangling,
        });
    }
    let backed_up: std::collections::HashSet<String> = manifest.entries.values()
        .map(|e| e.image_name.clone()).collect();
    let not_backed_up: Vec<String> = images.iter()
        .filter(|i| i.repository != "<none>" && i.tag != "<none>")
        .map(|i| format!("{}:{}", i.repository, i.tag))
        .filter(|k| !backed_up.contains(k))
        .collect();
    if !not_backed_up.is_empty() {
        suggestions.push(CleanupSuggestion {
            kind: "backup".into(),
            message: format!("{} image(s) have no backup yet", not_backed_up.len()),
            images: not_backed_up,
        });
    }
    let mut by_image: HashMap<String, Vec<String>> = HashMap::new();
    for (fname, entry) in &manifest.entries {
        by_image.entry(entry.image_name.clone()).or_default().push(fname.clone());
    }
    let mut extra_old: Vec<String> = Vec::new();
    for (_img, mut files) in by_image {
        if files.len() > 3 {
            files.sort();
            files.reverse();
            for f in files.into_iter().skip(3) {
                let p = dir.join(&f);
                if p.exists() { extra_old.push(f); }
            }
        }
    }
    if !extra_old.is_empty() {
        suggestions.push(CleanupSuggestion {
            kind: "delete_old".into(),
            message: format!("{} old backup file(s) (keeping last 3 per image)", extra_old.len()),
            images: extra_old,
        });
    }
    Ok(suggestions)
}

#[tauri::command]
async fn generate_report(app: AppHandle, path: String, format: String) -> Result<(), String> {
    let manifest = load_manifest(&app);
    let dir = backup_dir(&app)?;
    let images = list_images().await.unwrap_or_default();
    let backups = list_backup_files(app.clone()).await.unwrap_or_default();
    let disk = get_disk_usage().await.unwrap_or_default();
    let mut total_image_bytes = 0u64;
    for img in &images {
        if let Some(b) = parse_docker_size(&img.size) { total_image_bytes += b; }
    }
    let total_backup_mb: f64 = backups.iter().map(|b| b.size_mb).sum();
    let now = Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
    if format.to_lowercase() == "html" {
        let mut html = String::from("<!DOCTYPE html>\n<html><head><meta charset=\"utf-8\"><title>Docker Backup Manager Report</title>\n<style>body{font-family:system-ui,sans-serif;max-width:900px;margin:2rem auto;padding:1rem;}table{border-collapse:collapse;width:100%;margin:1rem 0;}th,td{border:1px solid #ccc;padding:0.5rem;text-align:left;}th{background:#f0f0f0;}h1,h2{color:#1a1a1a;}</style></head><body>\n");
        html.push_str(&format!("<h1>Docker Backup Manager — Report</h1>\n<p><strong>Generated:</strong> {}</p>\n", now));
        html.push_str(&format!("<h2>Summary</h2>\n<ul>\n<li>Total images: {}</li>\n<li>Total backups: {}</li>\n<li>Total backup size: {:.1} MB</li>\n<li>Total image size: {:.1} MB</li>\n</ul>\n", images.len(), backups.len(), total_backup_mb, total_image_bytes as f64 / 1024.0 / 1024.0));
        html.push_str("<h2>Images</h2>\n<table><tr><th>Repository</th><th>Tag</th><th>Size</th><th>ID</th></tr>\n");
        for img in &images {
            html.push_str(&format!("<tr><td>{}</td><td>{}</td><td>{}</td><td>{}</td></tr>\n", img.repository, img.tag, img.size, img.id));
        }
        html.push_str("</table>\n<h2>Backups</h2>\n<table><tr><th>File</th><th>Image</th><th>Size (MB)</th><th>Encrypted</th></tr>\n");
        for b in &backups {
            html.push_str(&format!("<tr><td>{}</td><td>{}</td><td>{:.1}</td><td>{}</td></tr>\n", b.name, b.image_name.clone().unwrap_or_else(|| "—".into()), b.size_mb, if b.encrypted { "yes" } else { "no" }));
        }
        html.push_str("</table>\n<h2>Disk Usage</h2>\n<table><tr><th>Type</th><th>Total</th><th>Active</th><th>Size</th><th>Reclaimable</th></tr>\n");
        for d in &disk {
            html.push_str(&format!("<tr><td>{}</td><td>{}</td><td>{}</td><td>{}</td><td>{}</td></tr>\n", d.kind, d.total_count, d.active, d.size, d.reclaimable));
        }
        html.push_str("</table>\n</body></html>");
        std::fs::write(&path, html).map_err(|e| e.to_string())?;
    } else {
        let mut md = String::new();
        md.push_str("# Docker Backup Manager — Report\n\n");
        md.push_str(&format!("**Generated:** {}\n\n", now));
        md.push_str("## Summary\n\n");
        md.push_str(&format!("- Total images: {}\n", images.len()));
        md.push_str(&format!("- Total backups: {}\n", backups.len()));
        md.push_str(&format!("- Total backup size: {:.1} MB\n", total_backup_mb));
        md.push_str(&format!("- Total image size: {:.1} MB\n\n", total_image_bytes as f64 / 1024.0 / 1024.0));
        md.push_str("## Images\n\n| Repository | Tag | Size | ID |\n|-----------|-----|------|----|\n");
        for img in &images {
            md.push_str(&format!("| {} | {} | {} | {} |\n", img.repository, img.tag, img.size, img.id));
        }
        md.push_str("\n## Backups\n\n| File | Image | Size (MB) | Encrypted |\n|------|-------|-----------|-----------|\n");
        for b in &backups {
            md.push_str(&format!("| {} | {} | {:.1} | {} |\n", b.name, b.image_name.clone().unwrap_or_else(|| "—".into()), b.size_mb, if b.encrypted { "yes" } else { "no" }));
        }
        md.push_str("\n## Disk Usage\n\n| Type | Total | Active | Size | Reclaimable |\n|------|-------|--------|------|-------------|\n");
        for d in &disk {
            md.push_str(&format!("| {} | {} | {} | {} | {} |\n", d.kind, d.total_count, d.active, d.size, d.reclaimable));
        }
        std::fs::write(&path, md).map_err(|e| e.to_string())?;
    }
    let _ = dir;
    let _ = manifest;
    Ok(())
}

fn parse_docker_size(s: &str) -> Option<u64> {
    let s = s.trim();
    let mut num = String::new();
    let mut unit = String::new();
    for c in s.chars() {
        if c.is_numeric() || c == '.' { num.push(c); } else { unit.push(c); }
    }
    let v: f64 = num.parse().ok()?;
    let mult: f64 = match unit.trim().to_uppercase().as_str() {
        "B" => 1.0,
        "KB" | "K" => 1024.0,
        "MB" | "M" => 1024.0 * 1024.0,
        "GB" | "G" => 1024.0 * 1024.0 * 1024.0,
        "TB" | "T" => 1024.0 * 1024.0 * 1024.0 * 1024.0,
        _ => return None,
    };
    Some((v * mult) as u64)
}

// ==================== TRAY ====================
fn create_tray(app: &AppHandle) -> Result<(), Box<dyn std::error::Error>> {
    let show = MenuItem::with_id(app, "show", "Show Window", true, None::<&str>)?;
    let sep1 = PredefinedMenuItem::separator(app)?;
    let save_all = MenuItem::with_id(app, "save_all", "Save All Images", true, None::<&str>)?;
    let save_selected = MenuItem::with_id(app, "save_selected", "Save Selected (from window)", true, None::<&str>)?;
    let load_latest = MenuItem::with_id(app, "load_latest", "Load Latest Backup", true, None::<&str>)?;
    let sep2 = PredefinedMenuItem::separator(app)?;
    let dashboard = MenuItem::with_id(app, "dashboard", "Open Dashboard", true, None::<&str>)?;
    let settings = MenuItem::with_id(app, "settings", "Open Settings", true, None::<&str>)?;
    let sep3 = PredefinedMenuItem::separator(app)?;
    let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[
        &show, &sep1, &save_all, &save_selected, &load_latest,
        &sep2, &dashboard, &settings, &sep3, &quit,
    ])?;

    let _tray = TrayIconBuilder::new()
        .icon(app.default_window_icon().unwrap().clone())
        .tooltip("Docker Backup Manager")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "show" => {
                if let Some(w) = app.get_webview_window("main") {
                    let _ = w.show();
                    let _ = w.set_focus();
                }
            }
            "save_all" => {
                let app = app.clone();
                tauri::async_runtime::spawn(async move {
                    let _ = save_images_impl(&app, None).await;
                });
            }
            "save_selected" => {
                if let Some(w) = app.get_webview_window("main") {
                    let _ = w.show();
                    let _ = w.set_focus();
                }
                let _ = app.emit("tray-save-selected", ());
            }
            "load_latest" => {
                let app = app.clone();
                tauri::async_runtime::spawn(async move {
                    if let Ok(dir) = backup_dir(&app) {
                        let mut files: Vec<PathBuf> = std::fs::read_dir(&dir)
                            .ok()
                            .map(|it| it.flatten().map(|e| e.path()).collect::<Vec<_>>())
                            .unwrap_or_default()
                            .into_iter()
                            .filter(|p| {
                                let name = p.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
                                !name.starts_with('.') && (name.ends_with(".tar") || name.ends_with(".tar.gz")
                                    || name.ends_with(".tar.enc") || name.ends_with(".tar.gz.enc"))
                            })
                            .collect();
                        files.sort_by_key(|p| std::fs::metadata(p).and_then(|m| m.modified()).ok());
                        if let Some(latest) = files.last() {
                            let path = latest.to_string_lossy().to_string();
                            let _ = load_files_impl(&app, Some(vec![path]), false).await;
                        }
                    }
                });
            }
            "dashboard" => {
                if let Some(w) = app.get_webview_window("main") {
                    let _ = w.show();
                    let _ = w.set_focus();
                    let _ = w.emit("open-dashboard", ());
                }
            }
            "settings" => {
                if let Some(w) = app.get_webview_window("main") {
                    let _ = w.show();
                    let _ = w.set_focus();
                    let _ = w.emit("open-settings", ());
                }
            }
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let app = tray.app_handle();
                if let Some(w) = app.get_webview_window("main") {
                    let _ = w.show();
                    let _ = w.set_focus();
                }
            }
        })
        .build(app)?;
    Ok(())
}

// ==================== RUN ====================
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_autostart::init(MacosLauncher::LaunchAgent, Some(vec!["--autostart"])))
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .manage(AutoBackupState { last_run: Mutex::new(None) })
        .manage(TrayHintState { shown: Mutex::new(false) })
        .manage(CancelFlag::new())
        .manage(FileWatcherState { watcher: Mutex::new(None) })
        .manage(SessionPassword { password: Mutex::new(None) })
        .setup(|app| {
            create_tray(&app.handle())?;
            spawn_auto_backup(app.handle().clone());
            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                let app = window.app_handle();
                let settings = load_settings(app);
                if settings.close_to_tray {
                    api.prevent_close();
                    let _ = window.hide();
                    let state = app.state::<TrayHintState>();
                    let should_notify = {
                        let mut shown = state.shown.lock().unwrap();
                        if !*shown { *shown = true; true } else { false }
                    };
                    if should_notify {
                        send_notification(app, "Docker Backup Manager",
                            "App minimized to system tray. Right-click the tray icon to quit.");
                    }
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            list_images,
            get_backup_dir,
            set_backup_dir,
            get_settings,
            update_settings,
            get_backup_manifest,
            preview_save,
            preview_load,
            save_all_images,
            save_selected_images,
            list_backup_files,
            load_all_files,
            load_selected_files,
            load_single_file,
            delete_backup_file,
            delete_backup_files,
            open_backup_folder,
            open_file_location,
            export_settings,
            import_settings,
            pull_from_registry,
            compare_with_manifest,
            list_volumes,
            list_volumes_details,
            create_volume,
            delete_volume,
            backup_volume,
            restore_volume,
            find_volume_containers,
            append_user_log,
            read_recent_logs,
            get_last_backup_info,
            get_disk_usage,
            prune_dangling,
            parse_compose_file,
            list_profiles,
            save_profile,
            delete_profile,
            export_backup_manifest,
            import_backup_manifest,
            get_docker_context,
            cancel_operation,
            validate_backup_file,
            get_battery_info,
            start_file_watcher,
            stop_file_watcher,
            set_session_password,
            clear_session_password,
            has_session_password,
            create_snapshot,
            list_snapshots,
            restore_snapshot,
            delete_snapshot,
            export_portable_backup,
            import_portable_backup,
            get_timeline_data,
            get_cleanup_suggestions,
            generate_report,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}