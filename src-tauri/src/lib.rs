// =========================================================================
// Docker Backup Manager — Rust backend (v1.6.0)
// =========================================================================

use chrono::{Local, TimeZone, Utc, NaiveDateTime};
use cron::Schedule;
use std::str::FromStr;
use flate2::read::GzDecoder;
use flate2::write::GzEncoder;
use flate2::Compression as GzCompression;
use notify::{RecommendedWatcher, RecursiveMode, Watcher};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use hmac::{Hmac, Mac};
use argon2::{Argon2, Algorithm, Params, Version};
use std::collections::HashMap;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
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
const ENC_MAGIC_V2: &[u8; 4] = b"DBM2";
const DBM2_SALT_LEN: usize = 16;
const DBM2_NONCE_BASE_LEN: usize = 8;
const CHUNK_SIZE: usize = 4 * 1024 * 1024; // 4 MB
const REGISTRY_CONTAINER: &str = "dbm-local-registry";
const REGISTRY_PORT: u16 = 5000;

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
    pub notes: String,
    pub tags: Vec<String>,
    pub favorite: bool,
    pub compression: String,
    pub is_split: bool,
    pub parts: Vec<String>,
    pub kind: String, // "image" | "volume"
    pub backend: String, // "tar" | "registry"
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
    smart_skipped: usize,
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

// ==================== NEW 1.3.0 TYPES ====================
#[derive(Serialize, Clone)]
struct BackupComparison {
    file1_name: String,
    file2_name: String,
    same_image_id: bool,
    same_tags: bool,
    size_diff_mb: f64,
    image_count_1: usize,
    image_count_2: usize,
    tags_only_in_1: Vec<String>,
    tags_only_in_2: Vec<String>,
    tags_in_both: Vec<String>,
    id1: String,
    id2: String,
    notes1: String,
    notes2: String,
}

#[derive(Serialize, Clone)]
struct HealthCheckRow {
    file: String,
    status: String, // "healthy" | "corrupted" | "unvalidated" | "no_manifest" | "encrypted"
    message: String,
}

#[derive(Serialize, Clone)]
struct HealthReport {
    total_backups: usize,
    healthy: usize,
    corrupted: usize,
    unvalidated: usize,
    without_manifest: usize,
    encrypted_count: usize,
    volume_count: usize,
    total_size_mb: f64,
    oldest_backup_days: i64,
    no_backup_images: Vec<String>,
    stale_backups: Vec<String>,
    health_rows: Vec<HealthCheckRow>,
}

#[derive(Serialize, Clone)]
struct SizeHistoryPoint {
    date: String,
    total_size_mb: f64,
    backup_count: usize,
}

#[derive(Serialize, Clone)]
struct SearchHit {
    file_name: String,
    file_path: String,
    matched_images: Vec<String>,
    match_in_notes: bool,
    match_in_tags: bool,
    match_in_filename: bool,
}

#[derive(Serialize, Clone)]
struct ImportResult {
    imported: usize,
    skipped: usize,
    failed: usize,
    files: Vec<String>,
}

#[derive(Serialize, Clone)]
struct CleanupAgeResult {
    deleted: usize,
    freed_mb: f64,
    kept: usize,
    files: Vec<String>,
}

// ==================== NEW v1.4.0 TYPES ====================
#[derive(Serialize, Clone)]
struct ContainerSnapshotInfo {
    name: String,
    path: String,
    created_at: String,
    container_count: usize,
    size_mb: f64,
}

#[derive(Serialize, Clone)]
struct LayerDiffItem {
    layer_id: String,
    exists_in: String, // "file1" | "file2" | "both"
}

#[derive(Serialize, Clone)]
struct LayerDiffResult {
    file1_name: String,
    file2_name: String,
    layers_only_in_1: Vec<String>,
    layers_only_in_2: Vec<String>,
    layers_in_both: Vec<String>,
}


// ==================== MANIFEST ====================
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
    #[serde(default)]
    pub notes: String,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default)]
    pub favorite: bool,
    #[serde(default)]
    pub compression: String,
    #[serde(default)]
    pub is_split: bool,
    #[serde(default)]
    pub parts: Vec<String>,
    #[serde(default)]
    pub format: String,
    #[serde(default = "default_kind")]
    pub kind: String,
    #[serde(default)]
    pub layer_ids: Vec<String>, // NEW: for layer search
    #[serde(default)]
    pub prev_hash: String, // NEW: for integrity chain
    #[serde(default = "default_backend")]
    pub backend: String, // "tar" | "registry"
    #[serde(default)]
    pub registry_ref: String,
}

fn default_kind() -> String { "image".to_string() }

fn default_backend() -> String { "tar".to_string() }

// ==================== SETTINGS ====================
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
    // New in 1.3.0
    pub compression_algorithm: String, // "gzip" | "zstd"
    pub compression_level: u8,         // 1-9 for gzip, 1-19 for zstd
    pub split_size_mb: u64,            // 0 = no split
    pub secondary_backup_dir: String,  // "" = disabled
    pub pre_save_hook: String,         // "" = no hook
    pub post_save_hook: String,        // "" = no hook
    pub smart_backup_only_changed: bool,
    pub cleanup_max_age_days: u64,     // 0 = no age cleanup
    pub export_format: String,         // "docker" | "oci"
    // v1.4.0
    pub parallel_save_count: u8,
    pub auto_validate_interval_days: u64,
    pub gfs_keep_daily: u64,
    pub gfs_keep_weekly: u64,
    pub gfs_keep_monthly: u64,
    pub disk_warning_threshold_mb: u64,
    pub cron_enabled: bool,
    pub integrity_chain_enabled: bool,
    pub resume_enabled: bool,
    pub migration_include_settings: bool,
    pub incremental_backup_enabled: bool,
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
            compression_algorithm: "gzip".to_string(),
            compression_level: 6,
            split_size_mb: 0,
            secondary_backup_dir: String::new(),
            pre_save_hook: String::new(),
            post_save_hook: String::new(),
            smart_backup_only_changed: false,
            cleanup_max_age_days: 0,
            export_format: "docker".to_string(),
            parallel_save_count: 3,
            auto_validate_interval_days: 0,
            gfs_keep_daily: 7,
            gfs_keep_weekly: 4,
            gfs_keep_monthly: 12,
            disk_warning_threshold_mb: 5000,
            cron_enabled: false,
            integrity_chain_enabled: true,
            resume_enabled: true,
            migration_include_settings: true,
            incremental_backup_enabled: false,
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

// ==================== NEW v1.4.0 TYPES ====================
#[derive(Serialize, Deserialize, Clone)]
pub struct ScheduleProfile {
    pub name: String,
    pub enabled: bool,
    pub cron_expression: String,
    pub images: Vec<String>, // empty = all images
    pub compress: bool,
    pub encrypt: bool,
    pub versioned_filenames: bool,
    pub notes: String,
    pub tags: Vec<String>,
    pub created_at: String,
}

#[derive(Serialize, Clone)]
struct CronNextRun {
    iso: String,
    unix: i64,
}

#[derive(Serialize, Clone)]
struct IntegrityCheckResult {
    total_entries: usize,
    chain_valid: bool,
    first_broken: Option<String>,
    message: String,
}

#[derive(Serialize, Clone)]
struct MigrationPackageResult {
    files_copied: usize,
    total_size_mb: f64,
    manifest_included: bool,
    settings_included: bool,
    script_generated: bool,
    target_dir: String,
}

struct SchedulerState {
    last_check: Mutex<Option<SystemTime>>,
    last_validate: Mutex<Option<SystemTime>>,
}

// ==================== HELPERS: docker ====================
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

fn find_docker_binary() -> Option<PathBuf> {
    let mut cmd = Command::new("docker");
    cmd.arg("--version");
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);
    if cmd
        .output()
        .map(|o| o.status.success())
        .unwrap_or(false)
    {
        return Some(PathBuf::from("docker"));
    }

    let candidates: Vec<&str> = if cfg!(windows) {
        vec![
            r"C:\Program Files\Docker\Docker\resources\bin\docker.exe",
            r"C:\Program Files\Docker\Docker\resources\com.docker.backend.exe",
            r"C:\ProgramData\DockerDesktop\version-bin\docker.exe",
        ]
    } else if cfg!(target_os = "macos") {
        vec![
            "/usr/local/bin/docker",
            "/opt/homebrew/bin/docker",
            "/Applications/Docker.app/Contents/Resources/bin/docker",
        ]
    } else {
        vec![
            "/usr/bin/docker",
            "/usr/local/bin/docker",
            "/snap/bin/docker",
        ]
    };

    for c in candidates {
        if std::path::Path::new(c).exists() {
            return Some(PathBuf::from(c));
        }
    }
    None
}

fn run_docker(args: &[&str]) -> Result<String, String> {
    let bin = find_docker_binary().ok_or_else(|| {
        "Docker CLI not found.\n\nPlease install Docker Desktop or Docker Engine.".to_string()
    })?;
    let mut cmd = Command::new(&bin);
    cmd.args(args);
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);
    let output = cmd.output().map_err(|e| format!("Failed to run docker: {}", e))?;
    if !output.status.success() {
        let err = String::from_utf8_lossy(&output.stderr).to_string();
        return Err(friendly_docker_error(&err));
    }
    Ok(String::from_utf8_lossy(&output.stdout).to_string())
}

// ==================== HELPERS: paths & settings ====================
fn settings_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_config_dir().map_err(|e| format!("{}", e))?;
    std::fs::create_dir_all(&dir).map_err(|e| format!("{}", e))?;
    Ok(dir.join("settings.json"))
}

fn load_settings(app: &AppHandle) -> Settings {
    let path = match settings_path(app) {
        Ok(p) => p,
        Err(e) => {
            append_log_file(app, "warn", &format!("Settings path error: {}", e));
            return Settings::default();
        }
    };
    if !path.exists() {
        return Settings::default();
    }
    let content = match std::fs::read_to_string(&path) {
        Ok(c) => c,
        Err(e) => {
            append_log_file(app, "warn", &format!("Cannot read settings: {}", e));
            return Settings::default();
        }
    };
    match serde_json::from_str(&content) {
        Ok(s) => s,
        Err(e) => {
            append_log_file(app, "error", &format!("Cannot parse settings (using defaults): {}", e));
            Settings::default()
        }
    }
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
    let path = match profiles_path(app) {
        Ok(p) => p,
        Err(e) => {
            append_log_file(app, "warn", &format!("Profiles path error: {}", e));
            return Vec::new();
        }
    };
    if !path.exists() {
        return Vec::new();
    }
    let content = match std::fs::read_to_string(&path) {
        Ok(c) => c,
        Err(e) => {
            append_log_file(app, "warn", &format!("Cannot read profiles: {}", e));
            return Vec::new();
        }
    };
    match serde_json::from_str(&content) {
        Ok(p) => p,
        Err(e) => {
            append_log_file(app, "error", &format!("Cannot parse profiles (starting empty): {}", e));
            Vec::new()
        }
    }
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

// ==================== HELPERS: docker inspect ====================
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

// ==================== HELPERS: encryption ====================
// Legacy key derivation for DBM1 (SHA-256) — kept for backward compat
fn derive_key_legacy(password: &str) -> [u8; 32] {
    let mut hasher = Sha256::new();
    hasher.update(password.as_bytes());
    let result = hasher.finalize();
    let mut key = [0u8; 32];
    key.copy_from_slice(&result);
    key
}

// New key derivation for DBM2 (Argon2id)
fn derive_key_argon2(password: &str, salt: &[u8; DBM2_SALT_LEN]) -> Result<[u8; 32], String> {
    let argon2 = Argon2::new(Algorithm::Argon2id, Version::V0x13, Params::default());
    let mut out = [0u8; 32];
    argon2
        .hash_password_into(password.as_bytes(), salt, &mut out)
        .map_err(|e| format!("argon2: {}", e))?;
    Ok(out)
}

fn is_encrypted_file(path: &Path) -> bool {
    if let Ok(mut f) = std::fs::File::open(path) {
        let mut magic = [0u8; 4];
        if f.read_exact(&mut magic).is_ok() {
            return &magic == ENC_MAGIC || &magic == ENC_MAGIC_V2;
        }
    }
    false
}

// Chunked streaming encryption (DBM2 format)
fn write_dbm2_encrypted(source: &Path, target: &Path, password: &str) -> Result<(), String> {
    use std::io::{BufReader, BufWriter, Read, Seek, SeekFrom, Write};

    let salt: [u8; DBM2_SALT_LEN] = {
        let mut s = [0u8; DBM2_SALT_LEN];
        getrandom::getrandom(&mut s).map_err(|e| format!("rand: {}", e))?;
        s
    };
    let base_nonce: [u8; DBM2_NONCE_BASE_LEN] = {
        let mut n = [0u8; DBM2_NONCE_BASE_LEN];
        getrandom::getrandom(&mut n).map_err(|e| format!("rand: {}", e))?;
        n
    };
    let key = derive_key_argon2(password, &salt)?;
    let cipher = Aes256Gcm::new(Key::<Aes256Gcm>::from_slice(&key));

    let mut input = BufReader::new(
        std::fs::File::open(source).map_err(|e| format!("open src: {}", e))?,
    );
    let mut output = BufWriter::new(
        std::fs::File::create(target).map_err(|e| format!("create dst: {}", e))?,
    );

    output.write_all(ENC_MAGIC_V2).map_err(|e| e.to_string())?;
    output.write_all(&salt).map_err(|e| e.to_string())?;
    output.write_all(&base_nonce).map_err(|e| e.to_string())?;
    output.write_all(&0u32.to_be_bytes()).map_err(|e| e.to_string())?;

    let mut buf = vec![0u8; CHUNK_SIZE];
    let mut chunk_index: u32 = 0;

    loop {
        let mut read_total = 0usize;
        while read_total < CHUNK_SIZE {
            let n = input
                .read(&mut buf[read_total..])
                .map_err(|e| format!("read: {}", e))?;
            if n == 0 { break; }
            read_total += n;
        }
        if read_total == 0 { break; }

        let mut nonce_bytes = [0u8; 12];
        nonce_bytes[0..8].copy_from_slice(&base_nonce);
        nonce_bytes[8..12].copy_from_slice(&chunk_index.to_be_bytes());
        let nonce = Nonce::from_slice(&nonce_bytes);

        let ct = cipher
            .encrypt(nonce, &buf[..read_total])
            .map_err(|e| format!("encrypt: {}", e))?;

        let len = ct.len() as u32;
        output.write_all(&len.to_be_bytes()).map_err(|e| e.to_string())?;
        output.write_all(&ct).map_err(|e| e.to_string())?;

        chunk_index += 1;
    }

    output.flush().map_err(|e| e.to_string())?;
    drop(output);

    // Patch chunk count
    let mut f = std::fs::OpenOptions::new()
        .write(true)
        .open(target)
        .map_err(|e| format!("reopen: {}", e))?;
    f.seek(SeekFrom::Start(
        (4 + DBM2_SALT_LEN + DBM2_NONCE_BASE_LEN) as u64,
    ))
    .map_err(|e| e.to_string())?;
    f.write_all(&chunk_index.to_be_bytes())
        .map_err(|e| e.to_string())?;
    f.sync_all().map_err(|e| e.to_string())?;
    Ok(())
}

// Chunked streaming decryption (DBM2 format)
fn read_dbm2_decrypted(source: &Path, target: &Path, password: &str) -> Result<(), String> {
    use std::io::{BufReader, BufWriter, Read, Write};

    let mut input = BufReader::new(
        std::fs::File::open(source).map_err(|e| format!("open: {}", e))?,
    );

    let mut magic = [0u8; 4];
    input.read_exact(&mut magic).map_err(|e| e.to_string())?;
    if &magic != ENC_MAGIC_V2 {
        return Err("Not DBM2 format".to_string());
    }

    let mut salt = [0u8; DBM2_SALT_LEN];
    input.read_exact(&mut salt).map_err(|e| e.to_string())?;

    let mut base_nonce = [0u8; DBM2_NONCE_BASE_LEN];
    input.read_exact(&mut base_nonce).map_err(|e| e.to_string())?;

    let mut count_bytes = [0u8; 4];
    input.read_exact(&mut count_bytes).map_err(|e| e.to_string())?;
    let chunk_count = u32::from_be_bytes(count_bytes);

    let key = derive_key_argon2(password, &salt)?;
    let cipher = Aes256Gcm::new(Key::<Aes256Gcm>::from_slice(&key));

    let mut output = BufWriter::new(
        std::fs::File::create(target).map_err(|e| format!("create: {}", e))?,
    );

    for chunk_index in 0..chunk_count {
        let mut len_bytes = [0u8; 4];
        input.read_exact(&mut len_bytes).map_err(|e| e.to_string())?;
        let len = u32::from_be_bytes(len_bytes) as usize;
        if len < 16 || len > CHUNK_SIZE + 16 {
            return Err(format!("Invalid chunk length: {}", len));
        }

        let mut ct = vec![0u8; len];
        input.read_exact(&mut ct).map_err(|e| e.to_string())?;

        let mut nonce_bytes = [0u8; 12];
        nonce_bytes[0..8].copy_from_slice(&base_nonce);
        nonce_bytes[8..12].copy_from_slice(&chunk_index.to_be_bytes());
        let nonce = Nonce::from_slice(&nonce_bytes);

        let pt = cipher
            .decrypt(nonce, ct.as_ref())
            .map_err(|_| "Wrong password or corrupted file".to_string())?;

        output.write_all(&pt).map_err(|e| e.to_string())?;
    }

    output.flush().map_err(|e| e.to_string())?;
    Ok(())
}

// Legacy DBM1 decryption (single chunk, SHA-256)
fn read_dbm1_decrypted_bytes(data: &[u8], password: &str) -> Result<Vec<u8>, String> {
    if data.len() < 4 + ENC_NONCE_LEN + ENC_TAG_LEN {
        return Err("File too small".to_string());
    }
    if &data[..4] != ENC_MAGIC {
        return Err("Not DBM1".to_string());
    }
    let nonce = Nonce::from_slice(&data[4..4 + ENC_NONCE_LEN]);
    let ciphertext = &data[4 + ENC_NONCE_LEN..];
    let key = derive_key_legacy(password);
    let cipher = Aes256Gcm::new(Key::<Aes256Gcm>::from_slice(&key));
    cipher
        .decrypt(nonce, ciphertext)
        .map_err(|_| "Wrong password or corrupted file".to_string())
}

// Atomic in-place encryption (R-04)
fn encrypt_file_inplace(path: &Path, password: &str) -> Result<(), String> {
    let parent = path.parent().ok_or("no parent dir")?;
    let enc_path = PathBuf::from(format!("{}.enc", path.to_string_lossy()));

    let temp = tempfile::Builder::new()
        .prefix(".dbm_enc_")
        .suffix(".tmp")
        .tempfile_in(parent)
        .map_err(|e| format!("temp file: {}", e))?;
    let temp_path = temp.path().to_path_buf();

    write_dbm2_encrypted(path, &temp_path, password)?;

    temp.as_file()
        .sync_all()
        .map_err(|e| format!("fsync temp: {}", e))?;

    if enc_path.exists() {
        let _ = std::fs::remove_file(&enc_path);
    }

    temp.persist(&enc_path)
        .map_err(|e| format!("persist: {}", e))?;

    #[cfg(unix)]
    {
        if let Ok(d) = std::fs::File::open(parent) {
            let _ = d.sync_all();
        }
    }

    std::fs::remove_file(path).map_err(|e| format!("remove original: {}", e))?;
    Ok(())
}

// Decrypt to a temp file that auto-deletes on drop (R-02, R-03, R-16)
fn decrypt_file_to_temp(source: &Path, password: &str) -> Result<tempfile::TempPath, String> {
    use std::io::Read;

    let mut magic = [0u8; 4];
    {
        let mut f = std::fs::File::open(source).map_err(|e| format!("open: {}", e))?;
        f.read_exact(&mut magic).map_err(|e| format!("read magic: {}", e))?;
    }

    let temp = tempfile::Builder::new()
        .prefix("dbm_dec_")
        .suffix(".tar")
        .tempfile()
        .map_err(|e| format!("temp: {}", e))?;
    let temp_path = temp.path().to_path_buf();

    if &magic == ENC_MAGIC {
        let data = std::fs::read(source).map_err(|e| format!("read: {}", e))?;
        let pt = read_dbm1_decrypted_bytes(&data, password)?;
        std::fs::write(&temp_path, &pt).map_err(|e| format!("write: {}", e))?;
    } else if &magic == ENC_MAGIC_V2 {
        read_dbm2_decrypted(source, &temp_path, password)?;
    } else {
        return Err("Unknown encryption format".to_string());
    }

    Ok(temp.into_temp_path())
}

// ==================== HELPERS: compression (gzip + zstd) ====================
fn compress_file_to_gzip(source: &Path, target: &Path, level: u8) -> Result<(), String> {
    use std::io::BufReader;

    let input = std::fs::File::open(source).map_err(|e| format!("read: {}", e))?;
    let mut reader = BufReader::new(input);
    let out_file = std::fs::File::create(target).map_err(|e| format!("create: {}", e))?;
    let mut encoder = GzEncoder::new(out_file, GzCompression::new(level as u32));
    std::io::copy(&mut reader, &mut encoder).map_err(|e| format!("copy: {}", e))?;
    encoder.finish().map_err(|e| format!("finish: {}", e))?;
    Ok(())
}

fn compress_file_to_zstd(source: &Path, target: &Path, level: i32) -> Result<(), String> {
    use std::io::BufReader;

    let input = std::fs::File::open(source).map_err(|e| format!("read: {}", e))?;
    let mut reader = BufReader::new(input);
    let out_file = std::fs::File::create(target).map_err(|e| format!("create: {}", e))?;
    let mut encoder = zstd::stream::Encoder::new(out_file, level)
        .map_err(|e| format!("zstd: {}", e))?;
    std::io::copy(&mut reader, &mut encoder).map_err(|e| format!("copy: {}", e))?;
    encoder.finish().map_err(|e| format!("finish: {}", e))?;
    Ok(())
}

fn decompress_file_from_gzip(source: &Path, target: &Path) -> Result<(), String> {
    use std::io::BufReader;

    let input = std::fs::File::open(source).map_err(|e| format!("open: {}", e))?;
    let mut decoder = GzDecoder::new(BufReader::new(input));
    let mut out = std::fs::File::create(target).map_err(|e| format!("create: {}", e))?;
    std::io::copy(&mut decoder, &mut out).map_err(|e| format!("copy: {}", e))?;
    Ok(())
}

fn decompress_file_from_zstd(source: &Path, target: &Path) -> Result<(), String> {
    use std::io::BufReader;

    let input = std::fs::File::open(source).map_err(|e| format!("open: {}", e))?;
    let mut decoder = zstd::stream::Decoder::new(BufReader::new(input))
        .map_err(|e| format!("zstd: {}", e))?;
    let mut out = std::fs::File::create(target).map_err(|e| format!("create: {}", e))?;
    std::io::copy(&mut decoder, &mut out).map_err(|e| format!("copy: {}", e))?;
    Ok(())
}
/// Detect compression type from filename
fn detect_compression(path: &str) -> &str {
    if path.ends_with(".tar.gz") || path.ends_with(".tar.gz.enc") {
        "gzip"
    } else if path.ends_with(".tar.zst") || path.ends_with(".tar.zst.enc") {
        "zstd"
    } else {
        "none"
    }
}

// ==================== HELPERS: split / join large backups ====================
fn split_file_into_parts(source: &Path, max_size_bytes: u64) -> Result<Vec<PathBuf>, String> {
    use std::io::{BufReader, BufWriter, Read, Write};

    let size = std::fs::metadata(source).map_err(|e| e.to_string())?.len();
    if max_size_bytes == 0 || size <= max_size_bytes {
        return Ok(vec![source.to_path_buf()]);
    }

    let mut input = BufReader::new(std::fs::File::open(source).map_err(|e| e.to_string())?);
    let mut parts = Vec::new();
    let mut idx = 1u32;
    let mut remaining = size;
    let mut buf = vec![0u8; 65536];

    while remaining > 0 {
        let part_size = remaining.min(max_size_bytes);
        let part_path = PathBuf::from(format!("{}.part{:03}", source.to_string_lossy(), idx));
        let mut out = BufWriter::new(std::fs::File::create(&part_path).map_err(|e| e.to_string())?);
        let mut written = 0u64;
        while written < part_size {
            let to_read = (part_size - written).min(buf.len() as u64) as usize;
            let n = input.read(&mut buf[..to_read]).map_err(|e| e.to_string())?;
            if n == 0 { break; }
            out.write_all(&buf[..n]).map_err(|e| e.to_string())?;
            written += n as u64;
        }
        out.flush().map_err(|e| e.to_string())?;
        drop(out);
        parts.push(part_path);
        remaining -= written;
        idx += 1;
    }

    std::fs::remove_file(source).map_err(|e| e.to_string())?;
    Ok(parts)
}

fn find_split_parts(base_path: &Path) -> Vec<PathBuf> {
    let base = base_path.to_string_lossy().to_string();
    let mut parts = Vec::new();
    if let Some(parent) = base_path.parent() {
        if let Ok(entries) = std::fs::read_dir(parent) {
            for entry in entries.flatten() {
                let name = entry.file_name().to_string_lossy().to_string();
                if name.starts_with(&format!("{}.part", base)) {
                    parts.push(entry.path());
                }
            }
        }
    }
    parts.sort();
    parts
}

fn join_split_parts(parts: &[PathBuf], output: &Path) -> Result<(), String> {
    use std::io::{BufReader, BufWriter, Write};

    let mut out = BufWriter::new(std::fs::File::create(output).map_err(|e| e.to_string())?);
    for p in parts {
        let mut input = BufReader::new(std::fs::File::open(p).map_err(|e| e.to_string())?);
        std::io::copy(&mut input, &mut out).map_err(|e| e.to_string())?;
    }
    out.flush().map_err(|e| e.to_string())?;
    Ok(())
}

// ==================== HELPERS: dual location ====================
fn copy_to_secondary(source: &Path, secondary_dir: &str) -> Result<(), String> {
    if secondary_dir.is_empty() {
        return Ok(());
    }
    let sec = PathBuf::from(secondary_dir);
    std::fs::create_dir_all(&sec).map_err(|e| format!("secondary mkdir: {}", e))?;
    let fname = source.file_name().ok_or("no filename")?;
    let dst = sec.join(fname);
    std::fs::copy(source, &dst).map_err(|e| format!("copy: {}", e))?;
    Ok(())
}

// ==================== HELPERS: hooks ====================
fn run_hook(script: &str, context: &str) -> Result<(), String> {
    if script.trim().is_empty() {
        return Ok(());
    }
    #[cfg(windows)]
    let output = {
        let mut cmd = Command::new("powershell");
        cmd.args(["-NoProfile", "-NonInteractive", "-Command", script])
            .env("DBM_CONTEXT", context);
        cmd.creation_flags(CREATE_NO_WINDOW);
        cmd.output()
    };


    #[cfg(not(windows))]
    let output = Command::new("sh")
        .args(["-c", script])
        .env("DBM_CONTEXT", context)
        .output();

    match output {
        Ok(o) if o.status.success() => Ok(()),
        Ok(o) => {
            let err = String::from_utf8_lossy(&o.stderr).to_string();
            Err(format!("Hook exited with error: {}", err.trim()))
        }
        Err(e) => Err(format!("Hook error: {}", e)),
    }
}

// ==================== HELPERS: battery ====================
fn check_battery() -> BatteryInfo {
    #[cfg(windows)]
    {
            let mut cmd = Command::new("powershell");
            cmd.args([
                "-NoProfile", "-NonInteractive", "-Command",
                "$b = Get-CimInstance Win32_Battery | Select-Object -First 1; if ($b) { \"$($b.EstimatedChargeRemaining),$($b.BatteryStatus)\" }",
            ]);
            cmd.creation_flags(CREATE_NO_WINDOW);
            let out = cmd.output();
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

// ==================== HELPERS: volume ====================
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

fn find_local_image() -> Result<String, String> {
    let out = run_docker(&["images", "--format", "{{.Repository}}:{{.Tag}}"])?;
    for line in out.lines() {
        let img = line.trim();
        if img.is_empty() { continue; }
        if img.starts_with("<none>") || img.contains(":<none>") { continue; }
        return Ok(img.to_string());
    }
    Err("No local Docker image available. Please pull any image first.".to_string())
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

// ==================== HELPERS: file watcher ====================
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
                    let name = path.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
                    if !name.starts_with('.')
                        && (name.ends_with(".tar") || name.ends_with(".tar.gz")
                            || name.ends_with(".tar.zst") || name.ends_with(".tar.enc")
                            || name.ends_with(".tar.gz.enc") || name.ends_with(".tar.zst.enc"))
                    {
                        let _ = app_handle.emit("file-watcher-detected", name);
                    }
                }
            }
        }
    }).map_err(|e| format!("watcher: {}", e))?;
    watcher.watch(&dir, RecursiveMode::NonRecursive)
        .map_err(|e| format!("watch: {}", e))?;
    *lock = Some(watcher);
    Ok(())
}

fn stop_watching(app: &AppHandle) -> Result<(), String> {
    let state = app.state::<FileWatcherState>();
    let mut lock = state.watcher.lock().map_err(|e| format!("{}", e))?;
    *lock = None;
    Ok(())
}

// ==================== HELPERS: manifest / log / rotation ====================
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

fn save_manifest_with_alert(app: &AppHandle, m: &BackupManifest) {
    if let Err(e) = save_manifest_disk(app, m) {
        append_log_file(app, "error", &format!("Manifest save failed: {}", e));
        let _ = app.emit("manifest-save-error", &e);
    }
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
        .create(true).append(true).open(&path)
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
    let mut groups: HashMap<String, Vec<(String, String, bool)>> = HashMap::new();
    for (fname, entry) in &manifest.entries {
        groups.entry(entry.image_name.clone()).or_default()
            .push((fname.clone(), entry.created_at.clone(), entry.favorite));
    }
    let mut deleted = 0;
    for (_, mut files) in groups {
        // Never delete favorites; only delete non-favorites
        files.retain(|(_, _, fav)| !fav);
        files.sort_by(|a, b| b.1.cmp(&a.1));
        for (fname, _, _) in files.into_iter().skip(keep as usize) {
            let path = dir.join(&fname);
            if std::fs::remove_file(&path).is_ok() {
                // Also remove any split parts
                for p in find_split_parts(&path) {
                    let _ = std::fs::remove_file(&p);
                }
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

// ==================== HELPERS: auto backup thread ====================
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
            let result = tauri::async_runtime::block_on(save_images_impl(&app, None, None));
            if let Ok(r) = result {
                send_notification(&app, "Auto Backup Complete",
                    &format!("Saved {}, skipped {}, failed {}", r.saved, r.skipped, r.failed));
                let _ = app.emit("auto-backup-finished", &r);
            }
        }
    });
}

// ==================== HELPERS: docker save/load pipes ====================
fn run_docker_pipe(path: &str, image: &str) -> Result<(), String> {
    let mut save = Command::new("docker");
    save.args(["save", image]);
    #[cfg(windows)]
    save.creation_flags(CREATE_NO_WINDOW);
    let mut child = save
        .stdout(Stdio::piped()).stderr(Stdio::piped())
        .spawn().map_err(|e| format!("docker save spawn: {}", e))?;
    let file = std::fs::File::create(path).map_err(|e| format!("create: {}", e))?;
    let mut encoder = GzEncoder::new(file, GzCompression::default());
    let mut stdout = child.stdout.take().unwrap();
    std::io::copy(&mut stdout, &mut encoder).map_err(|e| format!("copy: {}", e))?;
    encoder.finish().map_err(|e| format!("finish: {}", e))?;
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
    let file = std::fs::File::open(path).map_err(|e| format!("open: {}", e))?;
    let mut decoder = GzDecoder::new(file);
    let mut docker = Command::new("docker");
    docker.args(["load"]);
    #[cfg(windows)]
    docker.creation_flags(CREATE_NO_WINDOW);
    docker.stdin(Stdio::piped()).stdout(Stdio::null()).stderr(Stdio::piped());
    let mut child = docker.spawn().map_err(|e| format!("docker load spawn: {}", e))?;
    let mut stdin = child.stdin.take().unwrap();
    std::io::copy(&mut decoder, &mut stdin).map_err(|e| format!("copy: {}", e))?;
    drop(stdin);
    let output = child.wait_with_output().map_err(|e| e.to_string())?;
    if !output.status.success() {
        return Err(String::from_utf8_lossy(&output.stderr).to_string());
    }
    Ok(())
}

fn load_zstd_tar(path: &str) -> Result<(), String> {
    let file = std::fs::File::open(path).map_err(|e| format!("open: {}", e))?;
    let mut decoder = zstd::stream::Decoder::new(file).map_err(|e| format!("zstd: {}", e))?;
    let mut docker = Command::new("docker");
    docker.args(["load"]);
    #[cfg(windows)]
    docker.creation_flags(CREATE_NO_WINDOW);
    docker.stdin(Stdio::piped()).stdout(Stdio::null()).stderr(Stdio::piped());
    let mut child = docker.spawn().map_err(|e| format!("docker load spawn: {}", e))?;
    let mut stdin = child.stdin.take().unwrap();
    std::io::copy(&mut decoder, &mut stdin).map_err(|e| format!("copy: {}", e))?;
    drop(stdin);
    let output = child.wait_with_output().map_err(|e| e.to_string())?;
    if !output.status.success() {
        return Err(String::from_utf8_lossy(&output.stderr).to_string());
    }
    Ok(())
}

fn save_image_zstd(path: &str, image: &str, level: i32) -> Result<(), String> {
    let mut save = Command::new("docker");
    save.args(["save", image]);
    #[cfg(windows)]
    save.creation_flags(CREATE_NO_WINDOW);
    let mut child = save
        .stdout(Stdio::piped()).stderr(Stdio::piped())
        .spawn().map_err(|e| format!("docker save spawn: {}", e))?;
    let file = std::fs::File::create(path).map_err(|e| format!("create: {}", e))?;
    let mut encoder = zstd::stream::Encoder::new(file, level).map_err(|e| format!("zstd: {}", e))?;
    let mut stdout = child.stdout.take().unwrap();
    std::io::copy(&mut stdout, &mut encoder).map_err(|e| format!("copy: {}", e))?;
    encoder.finish().map_err(|e| format!("finish: {}", e))?;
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

// ==================== HELPERS: magic bytes detection ====================
fn is_gzip_file(path: &Path) -> bool {
    if let Ok(mut f) = std::fs::File::open(path) {
        let mut magic = [0u8; 2];
        if f.read_exact(&mut magic).is_ok() {
            return magic == [0x1f, 0x8b];
        }
    }
    false
}

fn is_zstd_file(path: &Path) -> bool {
    if let Ok(mut f) = std::fs::File::open(path) {
        let mut magic = [0u8; 4];
        if f.read_exact(&mut magic).is_ok() {
            return magic == [0x28, 0xb5, 0x2f, 0xfd];
        }
    }
    false
}

fn temp_path(suffix: &str) -> PathBuf {
    let mut rand_bytes = [0u8; 8];
    let id = match getrandom::getrandom(&mut rand_bytes) {
        Ok(_) => u64::from_le_bytes(rand_bytes),
        Err(_) => std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_nanos() as u64)
            .unwrap_or(0),
    };
    std::env::temp_dir().join(format!("dbm_{}_{:016x}", suffix, id))
}

// ==================== SAVE METADATA ====================
#[derive(Serialize, Deserialize, Clone, Default)]
struct SaveMetadata {
    pub notes: String,
    pub tags: Vec<String>,
    pub favorite: bool,
}

// ==================== SAVE IMPL (v1.3.0 — 19 features) ====================
async fn save_images_impl(
    app: &AppHandle,
    selected: Option<Vec<String>>,
    metadata: Option<SaveMetadata>,
) -> Result<SaveResult, String> {
    let dir = backup_dir(app)?;
    let dir_str = dir.to_string_lossy().to_string();
    let all = list_images().await?;
        // Resume: cleanup any leftover .partial files from interrupted saves
        if load_settings(app).resume_enabled {
            let cleaned = cleanup_partial_files(&dir);
            if cleaned > 0 {
                let _ = app.emit("resume-cleaned", cleaned);
            }
        }
    let settings = load_settings(app);
    let meta = metadata.unwrap_or_default();

    let use_compression = settings.compress_backups;
    let compression_algo = if use_compression {
        settings.compression_algorithm.to_lowercase()
    } else {
        "none".to_string()
    };
    let compression_level = settings.compression_level;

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

    if to_save.is_empty() {
        return Ok(SaveResult { saved: 0, skipped: 0, failed: 0, dir: dir_str, rotated: 0, smart_skipped: 0 });
    }

    // Pre-save hook
    if !settings.pre_save_hook.is_empty() {
        if let Err(e) = run_hook(&settings.pre_save_hook, "pre_save") {
            return Err(format!("Pre-save hook failed: {}", e));
        }
    }

    let total = to_save.len();
    let mut saved = 0;
    let mut skipped = 0;
    let mut failed = 0;
    let mut smart_skipped = 0;
    let mut manifest = load_manifest(app);
    let cancel_state = app.state::<CancelFlag>();
    cancel_state.reset();
    let mut was_cancelled = false;
    let split_bytes = settings.split_size_mb * 1024 * 1024;

    for (i, img) in to_save.iter().enumerate() {
        if cancel_state.is_cancelled() {
            was_cancelled = true;
            let _ = app.emit("save-progress", SaveProgress {
                current: i, total, image: "(cancelled)".into(), status: "cancelled".into(),
            });
            break;
        }

        // Mid-operation Docker health check
        if run_docker(&["ps", "-q"]).is_err() {
            let _ = app.emit("save-progress", SaveProgress {
                current: i, total,
                image: "(docker stopped)".into(),
                status: "docker-stopped".into(),
            });
            send_notification(app, "Docker Stopped", "Docker stopped during backup. Operation paused.");
            break;
        }

        let full = format!("{}:{}", img.repository, img.tag);
        let image_id = get_image_id(&full).unwrap_or_default();

        // Smart backup: skip if image ID unchanged since last backup
        if settings.smart_backup_only_changed && !image_id.is_empty() {
            let existing = manifest.entries.values()
                .filter(|e| e.image_name == full && !e.image_id.is_empty())
                .max_by(|a, b| a.created_at.cmp(&b.created_at));
            if let Some(prev) = existing {
                if prev.image_id == image_id {
                    smart_skipped += 1;
                    let _ = app.emit("save-progress", SaveProgress {
                        current: i + 1, total, image: full.clone(), status: "skipped".into(),
                    });
                    continue;
                }
            }
        }

            // Incremental path via local registry
            if settings.incremental_backup_enabled {
                let _ = app.emit("save-progress", SaveProgress {
                    current: i + 1, total, image: full.clone(), status: "saving".into(),
                });

                if let Err(e) = ensure_registry_running(app) {
                    failed += 1;
                    let _ = app.emit("save-progress", SaveProgress {
                        current: i + 1, total, image: full.clone(),
                        status: format!("failed|registry: {}", e),
                    });
                    continue;
                }

                let registry_ref = registry_image_ref(&full);
                let push_res: Result<(), String> = (|| -> Result<(), String> {
                    run_docker(&["tag", &full, &registry_ref])?;
                    run_docker(&["push", &registry_ref])?;
                    Ok(())
                })();

                match push_res {
                    Ok(_) => {
                        let new_size_mb = get_image_size_mb(&full).unwrap_or(0.0);

                        // Size anomaly check (registry backend)
                        if let Some(prev) = manifest.entries.values()
                            .filter(|e| e.image_name == full && e.kind == "image" && e.backend == "registry")
                            .max_by(|a, b| a.created_at.cmp(&b.created_at))
                        {
                            emit_size_anomaly(app, &full, new_size_mb, prev.size_mb);
                        }

                        let manifest_key = format!("registry_{}", sanitize_filename(&full.replace(":", "_")));
                        manifest.entries.insert(manifest_key, ManifestEntry {
                            image_name: full.clone(),
                            image_id: image_id.clone(),
                            size_mb: new_size_mb,
                            created_at: chrono_now_iso(),
                            sha256: String::new(),
                            encrypted: false,
                            notes: meta.notes.clone(),
                            tags: meta.tags.clone(),
                            favorite: meta.favorite,
                            compression: "registry".to_string(),
                            is_split: false,
                            parts: Vec::new(),
                            format: "registry".to_string(),
                            kind: "image".to_string(),
                            layer_ids: Vec::new(),
                            prev_hash: String::new(),
                            backend: "registry".to_string(),
                            registry_ref,
                        });

                        saved += 1;
                        let _ = app.emit("save-progress", SaveProgress {
                            current: i + 1, total, image: full.clone(), status: "saved".into(),
                        });
                    }
                    Err(e) => {
                        failed += 1;
                        let _ = app.emit("save-progress", SaveProgress {
                            current: i + 1, total, image: full.clone(),
                            status: format!("failed|{}", e),
                        });
                    }
                }
                continue;
            }

        // Build filename based on compression
        let base_ext = match compression_algo.as_str() {
            "gzip" => ".tar.gz",
            "zstd" => ".tar.zst",
            _ => ".tar",
        };
        let base = sanitize_filename(&full);
        let base_name = if versioned {
            format!("{}_{}{}", base, today, base_ext)
        } else {
            format!("{}{}", base, base_ext)
        };
        let final_name = if encrypt { format!("{}.enc", base_name) } else { base_name.clone() };
        let final_path = dir.join(&final_name);

        let _ = app.emit("save-progress", SaveProgress {
            current: i + 1, total, image: full.clone(), status: "checking".into(),
        });

        // Skip if file already exists
        if final_path.exists() {
            skipped += 1;
            let _ = app.emit("save-progress", SaveProgress {
                current: i + 1, total, image: full.clone(), status: "skipped".into(),
            });
            continue;
        }

        let _ = app.emit("save-progress", SaveProgress {
            current: i + 1, total, image: full.clone(), status: "saving".into(),
        });

        // Step 1: Save (with compression)
        let tmp_compressed = temp_path("saving");
        let save_result = match compression_algo.as_str() {
            "gzip" => {
                let p = tmp_compressed.with_extension("tar.gz");
                run_docker_pipe(&p.to_string_lossy(), &full).map(|_| p)
            }
            "zstd" => {
                let p = tmp_compressed.with_extension("tar.zst");
                let lvl = (compression_level as i32).clamp(1, 19);
                save_image_zstd(&p.to_string_lossy(), &full, lvl).map(|_| p)
            }
            _ => {
                let p = tmp_compressed.with_extension("tar");
                run_docker(&["save", "-o", &p.to_string_lossy(), &full]).map(|_| p)
            }
        };

        let mut current_file = match save_result {
            Ok(p) => p,
            Err(e) => {
                failed += 1;
                let _ = app.emit("save-progress", SaveProgress {
                    current: i + 1, total, image: full.clone(), status: format!("failed|{}", e),
                });
                continue;
            }
        };

        // Step 2: Encrypt if needed
        if encrypt {
            if let Err(e) = encrypt_file_inplace(&current_file, &password) {
                let _ = std::fs::remove_file(&current_file);
                failed += 1;
                let _ = app.emit("save-progress", SaveProgress {
                    current: i + 1, total, image: full.clone(),
                    status: format!("failed|encrypt: {}", e),
                });
                continue;
            }
            let enc_name = format!("{}.enc", current_file.file_name().unwrap_or_default().to_string_lossy());
            let enc_path = current_file.parent().unwrap().join(&enc_name);
            current_file = enc_path;
        }

        // Step 3: Move to final location (or split)
        let mut is_split = false;
        let mut parts_names: Vec<String> = Vec::new();
        let mut final_size: u64 = 0;

        if split_bytes > 0 {
            if let Ok(sz) = std::fs::metadata(&current_file).map(|m| m.len()) {
                if sz > split_bytes {
                    is_split = true;
                    let base_for_parts = dir.join(&final_name);
                    // Copy to backup dir first with the base name (needed for split naming)
                    if let Err(e) = std::fs::copy(&current_file, &base_for_parts) {
                        let _ = std::fs::remove_file(&current_file);
                        failed += 1;
                        let _ = app.emit("save-progress", SaveProgress {
                            current: i + 1, total, image: full.clone(), status: format!("failed|copy: {}", e),
                        });
                        continue;
                    }
                    // Split
                    match split_file_into_parts(&base_for_parts, split_bytes) {
                        Ok(parts) => {
                            for p in &parts {
                                if let Some(n) = p.file_name() {
                                    parts_names.push(n.to_string_lossy().to_string());
                                }
                            }
                            if let Ok(m) = std::fs::metadata(&parts[0]) {
                                final_size = parts.iter()
                                    .filter_map(|p| std::fs::metadata(p).ok().map(|m| m.len()))
                                    .sum::<u64>();
                                let _ = m;
                            }
                        }
                        Err(e) => {
                            let _ = std::fs::remove_file(&base_for_parts);
                            failed += 1;
                            let _ = app.emit("save-progress", SaveProgress {
                                current: i + 1, total, image: full.clone(),
                                status: format!("failed|split: {}", e),
                            });
                            continue;
                        }
                    }
                }
            }
        }

        if !is_split {
            // Move file to final location
            let target = dir.join(&final_name);
            if let Err(e) = std::fs::copy(&current_file, &target) {
                let _ = std::fs::remove_file(&current_file);
                failed += 1;
                let _ = app.emit("save-progress", SaveProgress {
                    current: i + 1, total, image: full.clone(), status: format!("failed|copy: {}", e),
                });
                continue;
            }
            final_size = std::fs::metadata(&target).map(|m| m.len()).unwrap_or(0);
            // Secondary backup (dual location)
            if !settings.secondary_backup_dir.is_empty() {
                let _ = copy_to_secondary(&target, &settings.secondary_backup_dir);
            }
        }

        // Cleanup temp
        let _ = std::fs::remove_file(&current_file);

        // Update manifest
        let sha = if !is_split {
            compute_sha256(&dir.join(&final_name)).unwrap_or_default()
        } else {
            // Compute checksum over all parts
            let mut hasher = Sha256::new();
            for p in &parts_names {
                if let Ok(data) = std::fs::read(dir.join(p)) {
                    hasher.update(&data);
                }
            }
            format!("{:x}", hasher.finalize())
        };

                // Extract layer IDs from the saved tar (only if not split/encrypted for simplicity)
                let layer_ids = if !is_split && !encrypt {
                    get_tar_layers(&dir.join(&final_name).to_string_lossy()).unwrap_or_default()
                } else {
                    Vec::new()
                };

                // Size anomaly check (tar backend)
                if let Some(prev) = manifest.entries.values()
                    .filter(|e| e.image_name == full && e.kind == "image" && e.backend != "registry")
                    .max_by(|a, b| a.created_at.cmp(&b.created_at))
                {
                    emit_size_anomaly(app, &full, (final_size as f64) / 1024.0 / 1024.0, prev.size_mb);
                }

                manifest.entries.insert(final_name.clone(), ManifestEntry {
                    image_name: full.clone(),
                    image_id: image_id.clone(),
                    size_mb: (final_size as f64) / 1024.0 / 1024.0,
                    created_at: chrono_now_iso(),
                    sha256: sha,
                    encrypted: encrypt,
                    notes: meta.notes.clone(),
                    tags: meta.tags.clone(),
                    favorite: meta.favorite,
                    compression: compression_algo.clone(),
                    is_split,
                    parts: parts_names,
                    format: "docker".to_string(),
                    kind: "image".to_string(),
                    layer_ids,
                    prev_hash: String::new(),
                    backend: "tar".to_string(),
                    registry_ref: String::new(),
                });

        saved += 1;
        let _ = app.emit("save-progress", SaveProgress {
            current: i + 1, total, image: full.clone(), status: "saved".into(),
        });
    }

    // Compute integrity chain for all entries
    if settings.integrity_chain_enabled {
        if let Err(e) = compute_integrity_chain(app, &mut manifest) {
            append_log_file(app, "warn", &format!("Integrity chain failed: {}", e));
        }
    }

    save_manifest_with_alert(app, &manifest);
    let rotated = rotate_backups(app, settings.keep_last_backups).unwrap_or(0);

    // Post-save hook (error logged, backup still valid)
    if !settings.post_save_hook.is_empty() {
        if let Err(e) = run_hook(&settings.post_save_hook, "post_save") {
            append_log_file(app, "warn", &format!("Post-save hook failed: {}", e));
            let _ = app.emit("post-save-hook-error", &e);
        }
    }

    if !was_cancelled && cancel_state.is_cancelled() {
        let _ = app.emit("save-progress", SaveProgress {
            current: total, total, image: "(cancelled)".into(), status: "cancelled".into(),
        });
        send_notification(app, "Cancelled", "Save operation was cancelled");
    }

    if total > 0 && !was_cancelled {
        send_notification(app, "Save Complete",
            &format!("Saved {}, skipped {}, failed {}", saved, skipped, failed));
    }

    Ok(SaveResult { saved, skipped, failed, dir: dir_str, rotated, smart_skipped })
}

fn pull_registry_entry(entry: &ManifestEntry) -> Result<(), String> {
    run_docker(&["pull", &entry.registry_ref])?;
    if entry.registry_ref != entry.image_name {
        run_docker(&["tag", &entry.registry_ref, &entry.image_name])?;
        let _ = run_docker(&["rmi", &entry.registry_ref]);
    }
    Ok(())
}

// ==================== LOAD IMPL (v1.3.0 — 19 features) ====================
async fn load_files_impl(
    app: &AppHandle,
    files: Option<Vec<String>>,
    force: bool,
) -> Result<LoadResult, String> {
    let dir = backup_dir(app)?;
    let settings = load_settings(app);
    let compare_ids = settings.compare_image_ids;
    let verify = settings.verify_checksums;
    let manifest = load_manifest(app);

    let mut tar_files: Vec<PathBuf> = Vec::new();
    let mut reg_entries: Vec<(String, ManifestEntry)> = Vec::new();

    match files {
        Some(list) => {
            for f in list {
                // Registry entry passed with "registry://" prefix
                if f.starts_with("registry://") {
                    let key = f.trim_start_matches("registry://").to_string();
                    if let Some(entry) = manifest.entries.get(&key) {
                        if entry.backend == "registry" {
                            reg_entries.push((key, entry.clone()));
                            continue;
                        }
                    }
                }
                // Try as file path
                let p = Path::new(&f);
                let name = p.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
                if let Some(entry) = manifest.entries.get(&name) {
                    if entry.backend == "registry" {
                        reg_entries.push((name, entry.clone()));
                        continue;
                    }
                }
                tar_files.push(PathBuf::from(&f));
            }
        }
        None => {
            // Registry entries from manifest
            for (fname, entry) in &manifest.entries {
                if entry.backend == "registry" {
                    reg_entries.push((fname.clone(), entry.clone()));
                }
            }
            // Tar files from directory
            let mut v: Vec<PathBuf> = std::fs::read_dir(&dir)
                .map_err(|e| format!("{}", e))?
                .flatten()
                .filter_map(|e| {
                    let p = e.path();
                    let name = p.file_name()?.to_string_lossy().to_string();
                    if name.starts_with('.') { return None; }
                    if name.contains(".part") { return None; }
                    if name.ends_with(".tar") || name.ends_with(".tar.gz")
                        || name.ends_with(".tar.zst") || name.ends_with(".tar.enc")
                        || name.ends_with(".tar.gz.enc") || name.ends_with(".tar.zst.enc")
                    {
                        Some(p)
                    } else { None }
                })
                .collect();
            v.sort();
            tar_files = v;
        }
    }

    let total = tar_files.len() + reg_entries.len();
    let mut loaded = 0;
    let mut skipped = 0;
    let mut failed = 0;
    let cancel_state = app.state::<CancelFlag>();
    cancel_state.reset();
    let mut was_cancelled = false;
    let mut idx = 0usize;

    // ===== REGISTRY ENTRIES =====
    for (name, entry) in &reg_entries {
        if cancel_state.is_cancelled() {
            was_cancelled = true;
            let _ = app.emit("load-progress", LoadProgress {
                current: idx, total, file: "(cancelled)".into(), status: "cancelled".into(),
            });
            break;
        }
        idx += 1;

        // Mid-operation Docker health check
        if run_docker(&["ps", "-q"]).is_err() {
            let _ = app.emit("load-progress", LoadProgress {
                current: idx, total,
                file: "(docker stopped)".into(),
                status: "docker-stopped".into(),
            });
            send_notification(app, "Docker Stopped", "Docker stopped during load. Operation paused.");
            was_cancelled = true;
            break;
        }

        if !force && check_image_exists(&entry.image_name) {
            skipped += 1;
            let _ = app.emit("load-progress", LoadProgress {
                current: idx, total, file: name.clone(), status: "skipped".into(),
            });
            continue;
        }

        let _ = app.emit("load-progress", LoadProgress {
            current: idx, total, file: name.clone(), status: "loading".into(),
        });

        let result = pull_registry_entry(entry);

        match result {
            Ok(_) => {
                loaded += 1;
                let _ = app.emit("load-progress", LoadProgress {
                    current: idx, total, file: name.clone(), status: "loaded".into(),
                });
            }
            Err(e) => {
                failed += 1;
                let _ = app.emit("load-progress", LoadProgress {
                    current: idx, total, file: name.clone(), status: format!("failed|{}", e),
                });
            }
        }
    }

    // ===== TAR FILES =====
    for file in &tar_files {
        if cancel_state.is_cancelled() {
            was_cancelled = true;
            let _ = app.emit("load-progress", LoadProgress {
                current: idx, total, file: "(cancelled)".into(), status: "cancelled".into(),
            });
            break;
        }
        idx += 1;

        // Mid-operation Docker health check
        if run_docker(&["ps", "-q"]).is_err() {
            let _ = app.emit("load-progress", LoadProgress {
                current: idx, total,
                file: "(docker stopped)".into(),
                status: "docker-stopped".into(),
            });
            send_notification(app, "Docker Stopped", "Docker stopped during load. Operation paused.");
            was_cancelled = true;
            break;
        }

        let name = file.file_name().unwrap_or_default().to_string_lossy().to_string();
        let _ = app.emit("load-progress", LoadProgress {
            current: idx, total, file: name.clone(), status: "checking".into(),
        });

        let mut temps: Vec<PathBuf> = Vec::new();
        let mut current_file = file.clone();
        let mut decrypted_guard: Option<tempfile::TempPath> = None;

        // Step 1: Check if split (via manifest)
        let manifest_entry = manifest.entries.get(&name).cloned();
        if let Some(ref entry) = manifest_entry {
            if entry.is_split && !entry.parts.is_empty() {
                let parts: Vec<PathBuf> = entry.parts.iter()
                    .map(|p| dir.join(p))
                    .filter(|p| p.exists())
                    .collect();
                if parts.len() != entry.parts.len() {
                    failed += 1;
                    let _ = app.emit("load-progress", LoadProgress {
                        current: idx, total, file: name.clone(),
                        status: format!("failed|split parts missing ({}/{})", parts.len(), entry.parts.len()),
                    });
                    continue;
                }
                let joined = temp_path("joined");
                if let Err(e) = join_split_parts(&parts, &joined) {
                    failed += 1;
                    let _ = app.emit("load-progress", LoadProgress {
                        current: idx, total, file: name.clone(),
                        status: format!("failed|join: {}", e),
                    });
                    continue;
                }
                temps.push(joined.clone());
                current_file = joined;
            }
        }

        // Step 2: Check if encrypted
        let is_enc = is_encrypted_file(&current_file) || name.ends_with(".enc");
        if is_enc {
            let state = app.state::<SessionPassword>();
            let lock = state.password.lock().unwrap();
            match lock.as_ref() {
                Some(pw) => match decrypt_file_to_temp(&current_file, pw) {
                    Ok(tmp) => {
                        current_file = tmp.to_path_buf();
                        decrypted_guard = Some(tmp);
                    }
                    Err(e) => {
                        for t in &temps { let _ = std::fs::remove_file(t); }
                        failed += 1;
                        let _ = app.emit("load-progress", LoadProgress {
                            current: idx, total, file: name.clone(),
                            status: format!("failed|decrypt: {}", e),
                        });
                        continue;
                    }
                },
                None => {
                    for t in &temps { let _ = std::fs::remove_file(t); }
                    failed += 1;
                    let _ = app.emit("load-progress", LoadProgress {
                        current: idx, total, file: name.clone(),
                        status: "failed|password required".into(),
                    });
                    continue;
                }
            }
        }

        // Step 3: Verify checksum
        if verify && !is_enc {
            if let Some(entry) = &manifest_entry {
                if !entry.sha256.is_empty() && !entry.is_split {
                    if let Ok(current) = compute_sha256(file) {
                        if current != entry.sha256 {
                            for t in &temps { let _ = std::fs::remove_file(t); }
                            failed += 1;
                            let _ = app.emit("load-progress", LoadProgress {
                                current: idx, total, file: name.clone(),
                                status: "failed|checksum mismatch".into(),
                            });
                            continue;
                        }
                    }
                }
            }
        }

        // Step 4: Check status
        let current_str = current_file.to_string_lossy().to_string();
        let (would_load, _reason) = if is_enc || current_file.extension().map(|e| e == "tar").unwrap_or(false) {
            if force { (true, None) } else {
                if let Some(entry) = &manifest_entry {
                    let exists = !entry.image_id.is_empty() && check_image_exists(&entry.image_name);
                    if exists {
                        (false, Some("already loaded".into()))
                    } else { (true, None) }
                } else { (true, None) }
            }
        } else {
            check_file_status(&current_str, force, compare_ids)
        };

        if !would_load {
            for t in &temps { let _ = std::fs::remove_file(t); }
            skipped += 1;
            let _ = app.emit("load-progress", LoadProgress {
                current: idx, total, file: name.clone(), status: "skipped".into(),
            });
            continue;
        }

        // Step 5: Load into docker
        let _ = app.emit("load-progress", LoadProgress {
            current: idx, total, file: name.clone(), status: "loading".into(),
        });

        let load_result = if is_gzip_file(&current_file) {
            load_gzip_tar(&current_str)
        } else if is_zstd_file(&current_file) {
            load_zstd_tar(&current_str)
        } else {
            run_docker(&["load", "-i", &current_str]).map(|_| ())
        };

        for t in &temps { let _ = std::fs::remove_file(t); }

        match load_result {
            Ok(_) => {
                loaded += 1;
                let _ = app.emit("load-progress", LoadProgress {
                    current: idx, total, file: name.clone(), status: "loaded".into(),
                });
            }
            Err(e) => {
                failed += 1;
                let _ = app.emit("load-progress", LoadProgress {
                    current: idx, total, file: name.clone(), status: format!("failed|{}", e),
                });
            }
        }
    }

    if !was_cancelled && cancel_state.is_cancelled() {
        let _ = app.emit("load-progress", LoadProgress {
            current: total, total, file: "(cancelled)".into(), status: "cancelled".into(),
        });
        send_notification(app, "Cancelled", "Load operation was cancelled");
    }

    if total > 0 && !was_cancelled {
        send_notification(app, "Load Complete",
            &format!("Loaded {}, skipped {}, failed {}", loaded, skipped, failed));
    }

    Ok(LoadResult { loaded, skipped, failed })
}

// ==================== NEW v1.4.0: CONTAINER SNAPSHOT ====================
#[tauri::command]
async fn create_container_snapshot(app: AppHandle, name: String) -> Result<ContainerSnapshotInfo, String> {
    let dir = backup_dir(&app)?;
    let timestamp = Local::now().format("%Y-%m-%d_%H-%M-%S").to_string();
    let snap_name = if name.is_empty() { format!("containers_{}", timestamp) } else { format!("{}_{}", timestamp, sanitize_filename(&name)) };
    let snap_path = dir.join("container_snapshots").join(&snap_name);
    std::fs::create_dir_all(&snap_path).map_err(|e| format!("{}", e))?;

    // Get all containers (running + stopped)
    let out = run_docker(&["ps", "-a", "--format", "{{.Names}}"])?;
    let containers: Vec<&str> = out.lines().map(|s| s.trim()).filter(|s| !s.is_empty()).collect();
    let mut total_bytes = 0u64;

    for container in &containers {
        // Save inspect output (config, env, ports, volumes)
        let inspect = run_docker(&["inspect", container])?;
        let safe_container = sanitize_filename(container);
        let inspect_path = snap_path.join(format!("{}.inspect.json", safe_container));
        std::fs::write(&inspect_path, &inspect).map_err(|e| format!("{}", e))?;
        total_bytes += inspect.len() as u64;

        // Save container logs (optional, small)
        let logs = run_docker(&["logs", container]).unwrap_or_default();
        let logs_path = snap_path.join(format!("{}.logs.txt", safe_container));
        std::fs::write(&logs_path, &logs).map_err(|e| format!("{}", e))?;
        total_bytes += logs.len() as u64;
    }

    // Save a manifest of images used
    let images_out = run_docker(&["ps", "-a", "--format", "{{.Image}}"])?;
    let images_path = snap_path.join("images.txt");
    std::fs::write(&images_path, &images_out).map_err(|e| format!("{}", e))?;
    total_bytes += images_out.len() as u64;

    Ok(ContainerSnapshotInfo {
        name: snap_name,
        path: snap_path.to_string_lossy().to_string(),
        created_at: chrono_now_iso(),
        container_count: containers.len(),
        size_mb: (total_bytes as f64) / 1024.0 / 1024.0,
    })
}

// ==================== NEW v1.4.0: LAYER DIFF ====================
#[tauri::command]
async fn compare_backup_layers(file1: String, file2: String) -> Result<LayerDiffResult, String> {
    let layers1 = get_tar_layers(&file1)?;
    let layers2 = get_tar_layers(&file2)?;

    let set1: std::collections::HashSet<_> = layers1.iter().collect();
    let set2: std::collections::HashSet<_> = layers2.iter().collect();

    let only_in_1: Vec<String> = set1.difference(&set2).map(|s| s.to_string()).collect();
    let only_in_2: Vec<String> = set2.difference(&set1).map(|s| s.to_string()).collect();
    let in_both: Vec<String> = set1.intersection(&set2).map(|s| s.to_string()).collect();

    Ok(LayerDiffResult {
        file1_name: Path::new(&file1).file_name().unwrap_or_default().to_string_lossy().to_string(),
        file2_name: Path::new(&file2).file_name().unwrap_or_default().to_string_lossy().to_string(),
        layers_only_in_1: only_in_1,
        layers_only_in_2: only_in_2,
        layers_in_both: in_both,
    })
}

fn get_tar_layers(path: &str) -> Result<Vec<String>, String> {
    let mut cmd = Command::new("tar");
    cmd.args(["-x", "-O", "-f", path, "manifest.json"]);
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);
    let output = cmd.output().map_err(|e| format!("tar: {}", e))?;
    if !output.status.success() {
        return Err("Cannot read manifest from tar".to_string());
    }
    let manifest: Vec<serde_json::Value> = serde_json::from_slice(&output.stdout).map_err(|e| e.to_string())?;
    let mut layers = Vec::new();
    for item in &manifest {
        if let Some(arr) = item.get("Layers").and_then(|v| v.as_array()) {
            for l in arr {
                if let Some(s) = l.as_str() {
                    layers.push(s.to_string());
                }
            }
        }
    }
    Ok(layers)
}

// ==================== NEW v1.4.0: SEARCH BY LAYER ====================
#[tauri::command]
async fn search_backups_by_layer(app: AppHandle, layer_id: String) -> Result<Vec<SearchHit>, String> {
    let dir = backup_dir(&app)?;
    let manifest = load_manifest(&app);
    let mut hits = Vec::new();

    if let Ok(entries) = std::fs::read_dir(&dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            let name = path.file_name().unwrap_or_default().to_string_lossy().to_string();
            if name.starts_with('.') || name.contains(".part") { continue; }

            let mut hit = SearchHit {
                file_name: name.clone(),
                file_path: path.to_string_lossy().to_string(),
                matched_images: Vec::new(),
                match_in_notes: false,
                match_in_tags: false,
                match_in_filename: false,
            };

            // Check manifest layer_ids
            if let Some(entry) = manifest.entries.get(&name) {
                if entry.layer_ids.iter().any(|id| id.contains(&layer_id)) {
                    hit.matched_images.push(entry.image_name.clone());
                }
            }

            // Also check tar contents (for files without manifest)
            if hit.matched_images.is_empty() && !name.ends_with(".enc") {
                if let Ok(layers) = get_tar_layers(&path.to_string_lossy()) {
                    for l in layers {
                        if l.contains(&layer_id) {
                            hit.matched_images.push(l.clone());
                        }
                    }
                }
            }

            if !hit.matched_images.is_empty() {
                hits.push(hit);
            }
        }
    }
    Ok(hits)
}

fn get_free_disk_space_mb(path: &Path) -> Option<f64> {
    #[cfg(windows)]
    {
        let path_str = path.to_string_lossy().replace('\'', "''");
        let script = format!(
            "$d = Get-Item '{}'; $r = $d.PSDrive; if (-not $r) {{ $r = Get-PSDrive -Name $d.PSDrive.Name }}; $r.Free",
            path_str
        );
        let mut cmd = Command::new("powershell");
        cmd.args(["-NoProfile", "-NonInteractive", "-Command", &script]);
        cmd.creation_flags(CREATE_NO_WINDOW);
        let out = cmd.output().ok()?;
        let s = String::from_utf8_lossy(&out.stdout).trim().to_string();
        s.parse::<u64>().ok().map(|b| b as f64 / 1024.0 / 1024.0)
    }
    #[cfg(any(target_os = "macos", target_os = "linux"))]
    {
        let out = Command::new("df")
            .args(["-k", &path.to_string_lossy()])
            .output().ok()?;
        let text = String::from_utf8_lossy(&out.stdout);
        let line = text.lines().nth(1)?;
        let parts: Vec<&str> = line.split_whitespace().collect();
        let avail_kb: u64 = parts.get(3)?.parse().ok()?;
        Some(avail_kb as f64 / 1024.0)
    }
}

// ==================== NEW v1.4.0: DISK FORECAST ====================
#[tauri::command]
async fn get_disk_forecast(app: AppHandle) -> Result<serde_json::Value, String> {
    let history = get_size_history(app.clone()).await?;
    if history.len() < 2 {
        return Ok(serde_json::json!({
            "enough_data": false,
            "message": "Need at least 2 days of history"
        }));
    }

    let recent: Vec<&SizeHistoryPoint> = history.iter().rev().take(7).collect();
    let n = recent.len() as f64;
    let sum_x: f64 = (0..recent.len()).map(|i| i as f64).sum();
    let sum_y: f64 = recent.iter().map(|p| p.total_size_mb).sum();
    let sum_xy: f64 = recent.iter().enumerate().map(|(i, p)| i as f64 * p.total_size_mb).sum();
    let sum_x2: f64 = (0..recent.len()).map(|i| (i as f64).powi(2)).sum();

    let denom = n * sum_x2 - sum_x.powi(2);
    if denom.abs() < 0.0001 {
        return Ok(serde_json::json!({
            "enough_data": false,
            "message": "Not enough variation to forecast"
        }));
    }

    let slope = (n * sum_xy - sum_x * sum_y) / denom;
    let intercept = (sum_y - slope * sum_x) / n;
    let current_mb = intercept + slope * (n - 1.0);

    // Use REAL free disk space (R-19)
    let dir = backup_dir(&app)?;
    let free_mb = get_free_disk_space_mb(&dir).unwrap_or(0.0);

    let days_until_full = if slope > 0.01 && free_mb > 0.0 {
        Some((free_mb / slope).max(0.0))
    } else {
        None
    };

    Ok(serde_json::json!({
        "enough_data": true,
        "current_size_mb": current_mb,
        "free_space_mb": free_mb,
        "daily_growth_mb": slope,
        "days_until_full": days_until_full,
        "message": if let Some(d) = days_until_full {
            format!("~{:.0} days until disk is full ({} MB free)", d, free_mb as u64)
        } else if free_mb > 0.0 {
            format!("Growth is stable ({} MB free)", free_mb as u64)
        } else {
            "Cannot determine free space".to_string()
        }
    }))
}

// ==================== NEW v1.4.0: SIZE ANOMALY ====================
#[tauri::command]
async fn check_size_anomaly(_app: AppHandle, new_size_mb: f64, previous_size_mb: f64) -> Result<bool, String> {
    if previous_size_mb <= 0.0 {
        return Ok(false);
    }
    let ratio = new_size_mb / previous_size_mb;
    Ok(ratio > 1.5 || ratio < 0.5)
}

// ==================== NEW v1.4.0: IMPORT FROM DOCKER HUB ====================
#[tauri::command]
async fn import_from_dockerhub(app: AppHandle, username: String) -> Result<ImportResult, String> {
    let client = reqwest::Client::new();
    let mut images: Vec<String> = Vec::new();
    let mut next_url: Option<String> = Some(format!(
        "https://hub.docker.com/v2/repositories/{}/?page_size=100",
        username
    ));
    let mut page_count = 0u32;

    while let Some(url) = next_url {
        page_count += 1;
        let resp = client
            .get(&url)
            .send()
            .await
            .map_err(|e| format!("HTTP: {}", e))?;
        if !resp.status().is_success() {
            return Err(format!("Docker Hub returned HTTP {}", resp.status()));
        }
        let json: serde_json::Value = resp
            .json()
            .await
            .map_err(|e| format!("JSON: {}", e))?;

        if let Some(results) = json.get("results").and_then(|r| r.as_array()) {
            for repo in results {
                if let Some(name) = repo.get("name").and_then(|n| n.as_str()) {
                    images.push(format!("{}/{}:latest", username, name));
                }
            }
        }

        next_url = json
            .get("next")
            .and_then(|n| n.as_str())
            .filter(|s| !s.is_empty())
            .map(|s| s.to_string());

        if page_count >= 50 {
            append_log_file(&app, "warn", "Docker Hub import: stopped at 50 pages (safety cap)");
            break;
        }
    }

    let _ = app.emit("dockerhub-import-progress", serde_json::json!({
        "phase": "discovered",
        "total": images.len()
    }));

    let mut imported = 0usize;
    let mut failed = 0usize;
    let total = images.len();
    for (i, img) in images.iter().enumerate() {
        if run_docker(&["pull", img]).is_ok() {
            imported += 1;
        } else {
            failed += 1;
        }
        let _ = app.emit("dockerhub-import-progress", serde_json::json!({
            "phase": "pulling",
            "current": i + 1,
            "total": total
        }));
    }

    Ok(ImportResult { imported, skipped: 0, failed, files: images })
}

// ==================== NEW v1.4.0: EXPORT TO SCRIPT ====================
#[tauri::command]
async fn export_backup_as_script(app: AppHandle, backup_path: String, output_path: String) -> Result<(), String> {
    let manifest = load_manifest(&app);
    let name = Path::new(&backup_path).file_name().unwrap_or_default().to_string_lossy().to_string();
    let entry = manifest.entries.get(&name).ok_or("Backup not found in manifest")?;
    let image_name = &entry.image_name;

    let script = if cfg!(windows) {
        format!(
            r#"# Docker Backup Manager - Auto-generated script
# Backup: {}
# Image: {}

Write-Host "Loading image from backup..."
docker load -i "{}"

if ($LASTEXITCODE -eq 0) {{
    Write-Host "Tagging image as {}"
    docker tag {} {}
    Write-Host "Done."
}} else {{
    Write-Error "Failed to load image"
}}
"#,
            name, image_name, backup_path, image_name, image_name, image_name
        )
    } else {
        format!(
            r#"#!/bin/bash
# Docker Backup Manager - Auto-generated script
# Backup: {}
# Image: {}

echo "Loading image from backup..."
docker load -i "{}"

if [ $? -eq 0 ]; then
    echo "Tagging image as {}"
    docker tag {} {}
    echo "Done."
else
    echo "Failed to load image" >&2
    exit 1
fi
"#,
            name, image_name, backup_path, image_name, image_name, image_name
        )
    };

    std::fs::write(&output_path, script).map_err(|e| format!("{}", e))?;
    Ok(())
}

// ==================== NEW v1.4.0: LOCAL REGISTRY ====================
#[tauri::command]
async fn push_to_local_registry(app: AppHandle, image: String) -> Result<(), String> {
    ensure_registry_running(&app)?;
    let registry_ref = registry_image_ref(&image);
    run_docker(&["tag", &image, &registry_ref])?;
    run_docker(&["push", &registry_ref])?;
    Ok(())
}

fn is_encrypted_file_path(path: &Path) -> bool {
    if let Ok(mut f) = std::fs::File::open(path) {
        let mut magic = [0u8; 4];
        if f.read_exact(&mut magic).is_ok() {
            return &magic == ENC_MAGIC || &magic == ENC_MAGIC_V2;
        }
    }
    false
}

// ==================== NEW v1.4.0: SELECTIVE RESTORE ====================
#[tauri::command]
async fn selective_restore(
    app: AppHandle,
    backup_path: String,
    patterns: Vec<String>,
    output_dir: String,
) -> Result<usize, String> {
    let src = Path::new(&backup_path);
    if !src.exists() {
        return Err("Backup file not found".to_string());
    }
    if patterns.is_empty() {
        return Err("No patterns specified".to_string());
    }

    // R-22: reject patterns that could escape the output folder
    for p in &patterns {
        if p.contains("..") || p.starts_with('/') || p.starts_with('\\') {
            return Err(format!("Invalid pattern (path traversal blocked): {}", p));
        }
    }

    let out = Path::new(&output_dir);
    std::fs::create_dir_all(out).map_err(|e| format!("output dir: {}", e))?;

    // If encrypted, decrypt to temp first
    let is_enc = is_encrypted_file_path(src) || backup_path.ends_with(".enc");
    let (source_path, _temp_guard): (PathBuf, Option<tempfile::TempPath>) = if is_enc {
        let state = app.state::<SessionPassword>();
        let lock = state.password.lock().unwrap();
        match lock.as_ref() {
            Some(pw) => {
                let tmp = decrypt_file_to_temp(src, pw)?;
                let p = tmp.to_path_buf();
                (p, Some(tmp))
            }
            None => return Err("Password required for encrypted backup".to_string()),
        }
    } else {
        (PathBuf::from(&backup_path), None)
    };

    let source_str = source_path.to_string_lossy().to_string();
    let is_gz = source_str.ends_with(".tar.gz");
    let is_zst = source_str.ends_with(".tar.zst");

    let mut cmd = Command::new("tar");
    if is_gz {
        cmd.arg("-xzf");
    } else if is_zst {
        cmd.args(["--zstd", "-xf"]);
    } else {
        cmd.arg("-xf");
    }
    cmd.arg(&source_str);
    cmd.arg("-C");
    cmd.arg(out);
    for p in &patterns {
        cmd.arg(p);
    }
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);

    let output = cmd.output().map_err(|e| format!("tar: {}", e))?;
    if !output.status.success() {
        let err = String::from_utf8_lossy(&output.stderr);
        return Err(format!("tar failed: {}", err.trim()));
    }

    // Count extracted files (recursive)
    fn count_files(dir: &Path) -> usize {
        let mut n = 0;
        if let Ok(rd) = std::fs::read_dir(dir) {
            for e in rd.flatten() {
                let p = e.path();
                if p.is_dir() {
                    n += count_files(&p);
                } else {
                    n += 1;
                }
            }
        }
        n
    }
    let count = count_files(out);
    Ok(count)
}

// ==================== NEW v1.4.0: PREDICTIVE CLEANUP ====================
#[tauri::command]
async fn get_predictive_cleanup(app: AppHandle) -> Result<serde_json::Value, String> {
    let forecast = get_disk_forecast(app.clone()).await?;
    let cleanup = get_cleanup_suggestions(app.clone()).await?;

    let days = forecast.get("days_until_full").and_then(|d| d.as_f64());
    let suggestions: Vec<String> = cleanup.iter().map(|c| c.message.clone()).collect();

    Ok(serde_json::json!({
        "days_until_full": days,
        "suggestions": suggestions,
        "urgent": days.map(|d| d < 7.0).unwrap_or(false),
        "message": if let Some(d) = days {
            if d < 7.0 {
                format!("⚠ Only ~{:.0} days left. Cleanup is urgent!", d)
            } else {
                format!("~{:.0} days left. Consider cleanup.", d)
            }
        } else {
            "No urgent cleanup needed.".to_string()
        }
    }))
}

// ==================== NEW v1.4.0: GFS ROTATION ====================
fn rotate_gfs(app: &AppHandle, keep_daily: u64, keep_weekly: u64, keep_monthly: u64) -> Result<usize, String> {
    // Simplified GFS: keep last N daily, then weekly, then monthly
    let dir = backup_dir(app)?;
    let mut manifest = load_manifest(app);
    let mut deleted = 0;

    // Group by image name
    let mut groups: HashMap<String, Vec<(String, String)>> = HashMap::new();
    for (fname, entry) in &manifest.entries {
        groups.entry(entry.image_name.clone()).or_default()
            .push((fname.clone(), entry.created_at.clone()));
    }

    for (_, mut files) in groups {
        files.sort_by(|a, b| b.1.cmp(&a.1));

        for (i, (fname, _created)) in files.iter().enumerate() {
            let should_keep = if i < keep_daily as usize {
                true
            } else if i < (keep_daily + keep_weekly) as usize {
                // Keep weekly (simplified: every 7th)
                i % 7 == 0
            } else if i < (keep_daily + keep_weekly + keep_monthly) as usize {
                // Keep monthly (simplified: every 30th)
                i % 30 == 0
            } else {
                false
            };

            if !should_keep {
                let path = dir.join(fname);
                if std::fs::remove_file(&path).is_ok() {
                    manifest.entries.remove(fname);
                    deleted += 1;
                }
            }
        }
    }

    if deleted > 0 {
        save_manifest_disk(app, &manifest)?;
    }
    Ok(deleted)
}

// ==================== COMMANDS: save / load ====================
#[tauri::command]
async fn save_all_images(
    app: AppHandle,
    notes: Option<String>,
    tags: Option<Vec<String>>,
    favorite: Option<bool>,
) -> Result<SaveResult, String> {
    save_images_impl(&app, None, Some(SaveMetadata {
        notes: notes.unwrap_or_default(),
        tags: tags.unwrap_or_default(),
        favorite: favorite.unwrap_or(false),
    })).await
}

#[tauri::command]
async fn save_selected_images(
    app: AppHandle,
    images: Vec<String>,
    notes: Option<String>,
    tags: Option<Vec<String>>,
    favorite: Option<bool>,
) -> Result<SaveResult, String> {
    let metadata = Some(SaveMetadata {
        notes: notes.unwrap_or_default(),
        tags: tags.unwrap_or_default(),
        favorite: favorite.unwrap_or(false),
    });
    save_images_impl(&app, Some(images), metadata).await
}

#[tauri::command]
async fn load_all_files(app: AppHandle, force: Option<bool>) -> Result<LoadResult, String> {
    load_files_impl(&app, None, force.unwrap_or(false)).await
}

#[tauri::command]
async fn load_selected_files(
    app: AppHandle,
    files: Vec<String>,
    force: Option<bool>,
) -> Result<LoadResult, String> {
    load_files_impl(&app, Some(files), force.unwrap_or(false)).await
}

#[tauri::command]
async fn load_single_file(
    app: AppHandle,
    path: String,
    force: Option<bool>,
) -> Result<LoadResult, String> {
    load_files_impl(&app, Some(vec![path]), force.unwrap_or(false)).await
}

// ==================== COMMANDS: previews ====================
#[tauri::command]
async fn preview_save(app: AppHandle, images: Option<Vec<String>>) -> Result<Vec<PreviewItem>, String> {
    let dir = backup_dir(&app)?;
    let settings = load_settings(&app);
    let use_compression = settings.compress_backups;
    let compression_algo = if use_compression {
        settings.compression_algorithm.to_lowercase()
    } else { "none".to_string() };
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
        let base_ext = match compression_algo.as_str() {
            "gzip" => ".tar.gz",
            "zstd" => ".tar.zst",
            _ => ".tar",
        };
        let base = sanitize_filename(&full);
        let base_name = if versioned {
            format!("{}_{}{}", base, today, base_ext)
        } else {
            format!("{}{}", base, base_ext)
        };
        let final_name = if encrypt { format!("{}.enc", base_name) } else { base_name };

        // Check if file or parts exist
        let exists = dir.join(&final_name).exists()
            || dir.join(format!("{}.part001", final_name)).exists();

        items.push(PreviewItem {
            name: full,
            action: if exists { "skip".into() } else { "save".into() },
            reason: if exists { Some("file already exists".into()) } else { None },
        });
    }
    Ok(items)
}

#[tauri::command]
async fn preview_load(
    app: AppHandle,
    files: Option<Vec<String>>,
    force: bool,
) -> Result<Vec<PreviewItem>, String> {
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
                    if name.contains(".part") { return None; }
                    if name.ends_with(".tar") || name.ends_with(".tar.gz")
                        || name.ends_with(".tar.zst") || name.ends_with(".tar.enc")
                        || name.ends_with(".tar.gz.enc") || name.ends_with(".tar.zst.enc")
                    {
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

        // Encrypted or split
        let is_enc = is_encrypted_file(&file) || name.ends_with(".enc");
        let entry = manifest.entries.get(&name);
        let is_split = entry.map(|e| e.is_split).unwrap_or(false);

        if is_enc || is_split {
            let would_load = if force { true } else {
                if let Some(e) = entry {
                    e.image_id.is_empty() || !check_image_exists(&e.image_name)
                } else { true }
            };
            items.push(PreviewItem {
                name,
                action: if would_load { "load".into() } else { "skip".into() },
                reason: if would_load { None } else { Some("already loaded".into()) },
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

// ==================== COMMANDS: images / settings ====================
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

// ==================== COMMANDS: backup files ====================
#[tauri::command]
async fn list_backup_files(app: AppHandle) -> Result<Vec<BackupFile>, String> {
    let dir = backup_dir(&app)?;
    let manifest = load_manifest(&app);
    let mut files = Vec::new();
    let mut seen: std::collections::HashSet<String> = std::collections::HashSet::new();

    // First: manifest entries (handles split files correctly)
    for (fname, entry) in &manifest.entries {
        seen.insert(fname.clone());
        let path = dir.join(fname);
        let meta = std::fs::metadata(&path).ok();
        let modified = meta.as_ref()
            .and_then(|m| m.modified().ok())
            .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
            .map(|d| d.as_secs() as i64)
            .unwrap_or(0);

        // For split files, calculate total size
        let size_mb = if entry.is_split && !entry.parts.is_empty() {
            entry.parts.iter()
                .filter_map(|p| std::fs::metadata(dir.join(p)).ok().map(|m| m.len()))
                .sum::<u64>() as f64 / 1024.0 / 1024.0
        } else {
            meta.map(|m| m.len() as f64 / 1024.0 / 1024.0).unwrap_or(0.0)
        };

        // Skip if neither base file nor all parts exist
        let all_exist = if entry.is_split {
            entry.parts.iter().all(|p| dir.join(p).exists())
        } else {
            path.exists()
        };
        if !all_exist && !entry.is_split { continue; }
        if entry.is_split && !all_exist { continue; }

        let kind = if !entry.kind.is_empty() {
            entry.kind.clone()
        } else if fname.starts_with("volume_") {
            "volume".to_string()
        } else {
            "image".to_string()
        };

        // Registry backend: no file on disk, use manifest data
        if entry.backend == "registry" {
            files.push(BackupFile {
                name: fname.clone(),
                path: format!("registry://{}", fname),
                size_mb: entry.size_mb,
                modified: 0,
                image_name: Some(entry.image_name.clone()),
                image_id: Some(entry.image_id.clone()),
                sha256: None,
                encrypted: false,
                notes: entry.notes.clone(),
                tags: entry.tags.clone(),
                favorite: entry.favorite,
                compression: "registry".to_string(),
                is_split: false,
                parts: Vec::new(),
                kind,
                backend: "registry".to_string(),
            });
            continue;
        }

        files.push(BackupFile {
            name: fname.clone(),
            path: path.to_string_lossy().to_string(),
            size_mb,
            modified,
            image_name: Some(entry.image_name.clone()),
            image_id: Some(entry.image_id.clone()),
            sha256: if entry.sha256.is_empty() { None } else { Some(entry.sha256.clone()) },
            encrypted: entry.encrypted,
            notes: entry.notes.clone(),
            tags: entry.tags.clone(),
            favorite: entry.favorite,
            compression: entry.compression.clone(),
            is_split: entry.is_split,
            parts: entry.parts.clone(),
            kind,
            backend: "tar".to_string(),
        });
    }

    // Then: files without manifest (legacy or imported)
    let entries = std::fs::read_dir(&dir).map_err(|e| format!("{}", e))?;
    for entry in entries.flatten() {
        let path = entry.path();
        let name = path.file_name().unwrap_or_default().to_string_lossy().to_string();
        if name.starts_with('.') { continue; }
        if name.contains(".part") { continue; } // skip split parts
        if seen.contains(&name) { continue; } // already in manifest

        let is_backup = name.ends_with(".tar") || name.ends_with(".tar.gz")
            || name.ends_with(".tar.zst") || name.ends_with(".tar.enc")
            || name.ends_with(".tar.gz.enc") || name.ends_with(".tar.zst.enc");
        if !is_backup { continue; }

        let meta = match std::fs::metadata(&path) { Ok(m) => m, Err(_) => continue };
        let size_mb = meta.len() as f64 / 1024.0 / 1024.0;
        let modified = meta.modified().ok()
            .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
            .map(|d| d.as_secs() as i64).unwrap_or(0);

        files.push(BackupFile {
            name: name.clone(),
            path: path.to_string_lossy().to_string(),
            size_mb,
            modified,
            image_name: None,
            image_id: None,
            sha256: None,
            encrypted: name.ends_with(".enc"),
            notes: String::new(),
            tags: Vec::new(),
            favorite: false,
            compression: if name.contains(".tar.zst") { "zstd".to_string() }
                else if name.contains(".tar.gz") { "gzip".to_string() }
                else { "none".to_string() },
            is_split: false,
            parts: Vec::new(),
            kind: if name.starts_with("volume_") { "volume".to_string() } else { "image".to_string() },
            backend: "tar".to_string(),
        });
    }

    files.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(files)
}

#[tauri::command]
async fn delete_backup_file(app: AppHandle, path: String) -> Result<(), String> {
    let mut manifest = load_manifest(&app);
    let dir = backup_dir(&app)?;

    // Registry backend: identify by path being empty OR "registry://..."
    // Frontend passes name via path if it starts with "registry://"
    let name = if path.starts_with("registry://") {
        path.trim_start_matches("registry://").to_string()
    } else {
        Path::new(&path).file_name().map(|s| s.to_string_lossy().to_string()).unwrap_or_default()
    };

    // Check if registry backend
    if let Some(entry) = manifest.entries.get(&name).cloned() {
        if entry.backend == "registry" {
            // Remove from manifest (registry data left untouched — user can clean manually)
            manifest.entries.remove(&name);
            save_manifest_with_alert(&app, &manifest);
            return Ok(());
        }
        // Tar backend: existing logic
        if entry.is_split {
            for p in &entry.parts {
                let _ = std::fs::remove_file(dir.join(p));
            }
        }
    }

    // Tar file: delete from disk
    if !path.starts_with("registry://") {
        let _ = std::fs::remove_file(&path);
    }
    manifest.entries.remove(&name);
    save_manifest_with_alert(&app, &manifest);
    Ok(())
}

#[tauri::command]
async fn delete_backup_files(app: AppHandle, paths: Vec<String>) -> Result<usize, String> {
    let mut count = 0;
    let mut manifest = load_manifest(&app);
    let dir = backup_dir(&app)?;

    for p in paths {
        let name = if p.starts_with("registry://") {
            p.trim_start_matches("registry://").to_string()
        } else {
            Path::new(&p).file_name().map(|s| s.to_string_lossy().to_string()).unwrap_or_default()
        };

        if let Some(entry) = manifest.entries.get(&name).cloned() {
            if entry.backend == "registry" {
                manifest.entries.remove(&name);
                count += 1;
                continue;
            }
            if entry.is_split {
                for part in &entry.parts {
                    let _ = std::fs::remove_file(dir.join(part));
                }
            }
        }

        if !p.starts_with("registry://") && std::fs::remove_file(Path::new(&p)).is_ok() {
            count += 1;
            manifest.entries.remove(&name);
        }
    }

    save_manifest_with_alert(&app, &manifest);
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

// ==================== COMMANDS: metadata (notes / tags / favorite) ====================
#[tauri::command]
async fn update_backup_metadata(
    app: AppHandle,
    file_name: String,
    notes: Option<String>,
    tags: Option<Vec<String>>,
    favorite: Option<bool>,
) -> Result<(), String> {
    let mut manifest = load_manifest(&app);
    if let Some(entry) = manifest.entries.get_mut(&file_name) {
        if let Some(n) = notes { entry.notes = n; }
        if let Some(t) = tags { entry.tags = t; }
        if let Some(f) = favorite { entry.favorite = f; }
        save_manifest_disk(&app, &manifest)?;
        Ok(())
    } else {
        Err(format!("Backup '{}' not found in manifest", file_name))
    }
}

#[tauri::command]
async fn toggle_favorite(app: AppHandle, file_name: String) -> Result<bool, String> {
    let mut manifest = load_manifest(&app);
    if let Some(entry) = manifest.entries.get_mut(&file_name) {
        entry.favorite = !entry.favorite;
        let new_val = entry.favorite;
        save_manifest_disk(&app, &manifest)?;
        Ok(new_val)
    } else {
        Err(format!("Backup '{}' not found in manifest", file_name))
    }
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
    let (actual_path, temp_to_clean): (String, Option<tempfile::TempPath>) = if is_enc {
        let state = app.state::<SessionPassword>();
        let lock = state.password.lock().unwrap();
        match lock.as_ref() {
            Some(pw) => match decrypt_file_to_temp(p, pw) {
                Ok(tmp) => {
                    let path_str = tmp.to_path_buf().to_string_lossy().to_string();
                    (path_str, Some(tmp))
                }
                Err(e) => return Ok(ValidationResult { valid: false, message: format!("Decryption failed: {}", e), image_count: 0, blob_count_expected: 0, blob_count_found: 0 }),
            },
            None => return Ok(ValidationResult { valid: false, message: "Password required to validate encrypted file".into(), image_count: 0, blob_count_expected: 0, blob_count_found: 0 }),
        }
    } else { (path.clone(), None) };

    // Use `tar -xOf` which handles .tar.gz too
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

// ==================== COMMANDS: volumes (docker cp + local image) ====================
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
    if run_docker(&["volume", "inspect", &volume]).is_err() {
        return Ok(SaveResult { saved: 0, skipped: 0, failed: 1, dir: format!("Volume '{}' does not exist", volume), rotated: 0, smart_skipped: 0 });
    }
    let dir = backup_dir(&app)?;
    let fname = format!("volume_{}{}", sanitize_filename(&volume), ext);
    let fpath = dir.join(&fname);
    if fpath.exists() {
        return Ok(SaveResult { saved: 0, skipped: 1, failed: 0, dir: dir.to_string_lossy().to_string(), rotated: 0, smart_skipped: 0 });
    }
    let helper_image = match find_local_image() {
        Ok(img) => img,
        Err(e) => return Ok(SaveResult { saved: 0, skipped: 0, failed: 1, dir: e, rotated: 0, smart_skipped: 0 }),
    };
    let container_name = format!("dbm_backup_{}", std::process::id());
    let _ = run_docker(&["rm", "-f", &container_name]);
    let create_result = run_docker(&["create", "--name", &container_name, "-v", &format!("{}:/volume", volume), &helper_image]);
    if let Err(e) = create_result {
        let _ = run_docker(&["rm", "-f", &container_name]);
        return Ok(SaveResult { saved: 0, skipped: 0, failed: 1, dir: format!("Cannot create container: {}", e), rotated: 0, smart_skipped: 0 });
    }
    let temp_dir = temp_path("volbackup");
    let _ = std::fs::remove_dir_all(&temp_dir);
    let _ = std::fs::create_dir_all(&temp_dir);
    let temp_str = temp_dir.to_string_lossy().to_string();
    let cp_result = run_docker(&["cp", &format!("{}:/volume/.", container_name), &temp_str]);
    let _ = run_docker(&["rm", "-f", &container_name]);
    if let Err(e) = cp_result {
        let _ = std::fs::remove_dir_all(&temp_dir);
        return Ok(SaveResult { saved: 0, skipped: 0, failed: 1, dir: format!("docker cp failed: {}", e), rotated: 0, smart_skipped: 0 });
    }
    let tar_result = create_tar_archive(&temp_dir, &fpath, compress);
    let _ = std::fs::remove_dir_all(&temp_dir);
    match tar_result {
        Ok(_) => {
            // Register in manifest as a volume backup
            let mut manifest = load_manifest(&app);
            if let Ok(meta) = std::fs::metadata(&fpath) {
                let sha = compute_sha256(&fpath).unwrap_or_default();
                manifest.entries.insert(fname.clone(), ManifestEntry {
                    image_name: format!("volume:{}", volume),
                    image_id: String::new(),
                    size_mb: (meta.len() as f64) / 1024.0 / 1024.0,
                    created_at: chrono_now_iso(),
                    sha256: sha,
                    encrypted: false,
                    notes: String::new(),
                    tags: vec!["volume".to_string()],
                    favorite: false,
                    compression: if compress { "gzip".to_string() } else { "none".to_string() },
                    is_split: false,
                    parts: Vec::new(),
                    format: "docker".to_string(),
                    kind: "volume".to_string(),
                    layer_ids: Vec::new(),
                    prev_hash: String::new(),
                    backend: "tar".to_string(),
                    registry_ref: String::new(),
                });
                save_manifest_with_alert(&app, &manifest);
            }
            send_notification(&app, "Volume Backup", &format!("Volume {} backed up", volume));
            Ok(SaveResult { saved: 1, skipped: 0, failed: 0, dir: dir.to_string_lossy().to_string(), rotated: 0, smart_skipped: 0 })
        }
        Err(e) => Ok(SaveResult { saved: 0, skipped: 0, failed: 1, dir: format!("tar failed: {}", e), rotated: 0, smart_skipped: 0 }),
    }
}

#[tauri::command]
async fn restore_volume(volume: String, path: String, stop_containers: Option<bool>) -> Result<(), String> {
    let stop = stop_containers.unwrap_or(false);
    if run_docker(&["volume", "inspect", &volume]).is_err() {
        return Err(format!("Volume '{}' does not exist. Create it first.", volume));
    }
    if !Path::new(&path).exists() {
        return Err(format!("Backup file not found: {}", path));
    }
    let helper_image = find_local_image()?;
    let temp_dir = temp_path("volrestore");
    let _ = std::fs::remove_dir_all(&temp_dir);
    std::fs::create_dir_all(&temp_dir).map_err(|e| e.to_string())?;
    if let Err(e) = extract_tar_archive(Path::new(&path), &temp_dir) {
        let _ = std::fs::remove_dir_all(&temp_dir);
        return Err(format!("Extract failed: {}", e));
    }
    let containers = if stop { find_containers_using_volume(&volume) } else { vec![] };
    let mut stopped: Vec<String> = Vec::new();
    for c in &containers {
        if run_docker(&["stop", c]).is_ok() { stopped.push(c.clone()); }
    }
    let container_name = format!("dbm_restore_{}", std::process::id());
    let _ = run_docker(&["rm", "-f", &container_name]);
    let create_result = run_docker(&["create", "--name", &container_name, "-v", &format!("{}:/volume", volume), &helper_image]);
    if let Err(e) = create_result {
        let _ = std::fs::remove_dir_all(&temp_dir);
        for c in &stopped { let _ = run_docker(&["start", c]); }
        return Err(format!("Cannot create container: {}", e));
    }
    let cp_result = run_docker(&["cp", &format!("{}/.", temp_dir.to_string_lossy()), &format!("{}:/volume", container_name)]);
    let _ = run_docker(&["rm", "-f", &container_name]);
    let _ = std::fs::remove_dir_all(&temp_dir);
    for c in &stopped { let _ = run_docker(&["start", c]); }
    match cp_result { Ok(_) => Ok(()), Err(e) => Err(format!("docker cp failed: {}", e)) }
}

#[tauri::command]
async fn find_volume_containers(volume: String) -> Result<Vec<String>, String> {
    Ok(find_containers_using_volume(&volume))
}

// ==================== COMMANDS: registry / compare ====================
#[tauri::command]
async fn pull_from_registry(app: AppHandle, image: String) -> Result<(), String> {
    run_docker(&["pull", &image]).map(|_| ())?;
    let settings = load_settings(&app);
    if settings.auto_backup_on_pull {
        let _ = save_images_impl(&app, Some(vec![image]), None).await;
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

// ==================== COMMANDS: log / disk / prune ====================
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
        .flatten().map(|e| e.path())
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

// ==================== COMMANDS: compose / profiles ====================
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

// ==================== COMMANDS: docker context / battery / watcher ====================
#[tauri::command]
async fn get_docker_context() -> Result<String, String> {
    let out = run_docker(&["context", "show"])?;
    Ok(out.trim().to_string())
}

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
            let image_count = std::fs::read_to_string(&manifest_path).ok()
                .and_then(|s| serde_json::from_str::<BackupManifest>(&s).ok())
                .map(|m| m.entries.len()).unwrap_or(0);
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
                name, path: path.to_string_lossy().to_string(),
                created_at: created, image_count,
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
            if fname.starts_with('.') || fname.contains(".part") { continue; }
            if fname.ends_with(".tar") || fname.ends_with(".tar.gz")
                || fname.ends_with(".tar.zst") || fname.ends_with(".tar.enc")
                || fname.ends_with(".tar.gz.enc") || fname.ends_with(".tar.zst.enc") {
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
    for (fname, entry) in &manifest.entries {
        if entry.is_split {
            for p in &entry.parts {
                let src = dir.join(p);
                if src.exists() {
                    if std::fs::copy(&src, target.join(p)).is_ok() { copied += 1; }
                }
            }
        } else {
            let src = dir.join(fname);
            if src.exists() {
                if std::fs::copy(&src, target.join(fname)).is_ok() { copied += 1; }
            }
        }
    }
    let manifest_json = serde_json::to_string_pretty(&manifest).map_err(|e| e.to_string())?;
    std::fs::write(target.join(".manifest.json"), manifest_json).map_err(|e| e.to_string())?;
    let settings_json = serde_json::to_string_pretty(&settings).map_err(|e| e.to_string())?;
    std::fs::write(target.join("settings.json"), settings_json).map_err(|e| e.to_string())?;
    let readme = "Docker Backup Manager - Portable Backup\n\nThis folder contains a full backup:\n- .tar / .tar.gz / .tar.zst / .enc files\n- .manifest.json (image metadata + checksums + notes + tags)\n- settings.json (app settings)\n\nTo restore on another machine:\n1. Install Docker Backup Manager\n2. Copy this folder to the machine\n3. Open the app -> Backups tab -> Open Folder -> point to this folder\n4. Click Load All\n";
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
                || fname.ends_with(".tar.zst") || fname.ends_with(".tar.enc")
                || fname.ends_with(".tar.gz.enc") || fname.ends_with(".tar.zst.enc")
                || fname.contains(".part") {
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
                save_manifest_with_alert(&app, &local);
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
        .map(|i| i.id.clone()).collect();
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
        .filter(|k| !backed_up.contains(k)).collect();
    if !not_backed_up.is_empty() {
        suggestions.push(CleanupSuggestion {
            kind: "backup".into(),
            message: format!("{} image(s) have no backup yet", not_backed_up.len()),
            images: not_backed_up,
        });
    }
    let mut by_image: HashMap<String, Vec<(String, bool, String)>> = HashMap::new();
    for (fname, entry) in &manifest.entries {
        by_image.entry(entry.image_name.clone()).or_default()
            .push((fname.clone(), entry.favorite, entry.created_at.clone()));
    }
    let mut extra_old: Vec<String> = Vec::new();
    for (_img, files) in by_image {
        // Skip volume backups
        if files.first().map(|(fname, _, _)| {
            manifest.entries.get(fname)
                .map(|e| e.kind == "volume")
                .unwrap_or(false)
        }).unwrap_or(false) {
            continue;
        }
        let fav_count = files.iter().filter(|(_, f, _)| *f).count();
        let mut non_fav: Vec<(String, bool, String)> = files.iter().filter(|(_, f, _)| !*f).cloned().collect();
        if non_fav.len() + fav_count > 3 {
            non_fav.sort_by(|a, b| b.2.cmp(&a.2));
            let keep_non_fav = (3usize).saturating_sub(fav_count);
            for (f, _, _) in non_fav.into_iter().skip(keep_non_fav) {
                let p = dir.join(&f);
                if p.exists() { extra_old.push(f); }
            }
        }
    }

    if !extra_old.is_empty() {
        suggestions.push(CleanupSuggestion {
            kind: "delete_old".into(),
            message: format!("{} old backup file(s) (keeping last 3 per image, favorites always kept)", extra_old.len()),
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
        html.push_str("</table>\n<h2>Backups</h2>\n<table><tr><th>File</th><th>Image</th><th>Size (MB)</th><th>Encrypted</th><th>Notes</th><th>Tags</th><th>Favorite</th></tr>\n");
        for b in &backups {
            html.push_str(&format!("<tr><td>{}</td><td>{}</td><td>{:.1}</td><td>{}</td><td>{}</td><td>{}</td><td>{}</td></tr>\n",
                b.name, b.image_name.clone().unwrap_or_else(|| "—".into()), b.size_mb,
                if b.encrypted { "yes" } else { "no" }, b.notes, b.tags.join(", "), if b.favorite { "★" } else { "" }));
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
        md.push_str("\n## Backups\n\n| File | Image | Size (MB) | Encrypted | Notes | Tags | Favorite |\n|------|-------|-----------|-----------|-------|------|----------|\n");
        for b in &backups {
            md.push_str(&format!("| {} | {} | {:.1} | {} | {} | {} | {} |\n",
                b.name, b.image_name.clone().unwrap_or_else(|| "—".into()), b.size_mb,
                if b.encrypted { "yes" } else { "no" }, b.notes, b.tags.join(", "), if b.favorite { "★" } else { "" }));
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

// ==================== NEW v1.3.0: Compare two backups ====================
#[tauri::command]
async fn compare_two_backups(app: AppHandle, file1: String, file2: String) -> Result<BackupComparison, String> {
    let manifest = load_manifest(&app);
    let name1 = Path::new(&file1).file_name().map(|s| s.to_string_lossy().to_string()).unwrap_or_default();
    let name2 = Path::new(&file2).file_name().map(|s| s.to_string_lossy().to_string()).unwrap_or_default();

    if name1.starts_with("volume_") || name2.starts_with("volume_") {
        return Err("Cannot compare volume backups. Select image backups only.".into());
    }

    let entry1 = manifest.entries.get(&name1).cloned();
    let entry2 = manifest.entries.get(&name2).cloned();

    let size1 = std::fs::metadata(&file1).map(|m| m.len() as f64 / 1024.0 / 1024.0).unwrap_or(0.0);
    let size2 = std::fs::metadata(&file2).map(|m| m.len() as f64 / 1024.0 / 1024.0).unwrap_or(0.0);

    // Read tags from tars
    let tags1 = get_tar_tags(&file1);
    let tags2 = get_tar_tags(&file2);

    let id1 = entry1.as_ref().map(|e| e.image_id.clone()).unwrap_or_default();
    let id2 = entry2.as_ref().map(|e| e.image_id.clone()).unwrap_or_default();

    let notes1 = entry1.as_ref().map(|e| e.notes.clone()).unwrap_or_default();
    let notes2 = entry2.as_ref().map(|e| e.notes.clone()).unwrap_or_default();

    let tags_only_in_1: Vec<String> = tags1.iter().filter(|t| !tags2.contains(t)).cloned().collect();
    let tags_only_in_2: Vec<String> = tags2.iter().filter(|t| !tags1.contains(t)).cloned().collect();
    let tags_in_both: Vec<String> = tags1.iter().filter(|t| tags2.contains(t)).cloned().collect();

    let same_image_id = !id1.is_empty() && id1 == id2;
    let same_tags = tags1 == tags2;

    Ok(BackupComparison {
        file1_name: name1,
        file2_name: name2,
        same_image_id,
        same_tags,
        size_diff_mb: (size1 - size2).abs(),
        image_count_1: tags1.len(),
        image_count_2: tags2.len(),
        tags_only_in_1,
        tags_only_in_2,
        tags_in_both,
        id1,
        id2,
        notes1,
        notes2,
    })
}

// ==================== NEW v1.3.0: Validate all backups ====================
#[tauri::command]
async fn validate_all_backups(app: AppHandle) -> Result<Vec<HealthCheckRow>, String> {
    let dir = backup_dir(&app)?;
    let mut rows = Vec::new();
    let entries = std::fs::read_dir(&dir).map_err(|e| format!("{}", e))?;

    for entry in entries.flatten() {
        let path = entry.path();
        let name = path.file_name().unwrap_or_default().to_string_lossy().to_string();
        if name.starts_with('.') || name.contains(".part") { continue; }
        let is_backup = name.ends_with(".tar") || name.ends_with(".tar.gz")
            || name.ends_with(".tar.zst") || name.ends_with(".tar.enc")
            || name.ends_with(".tar.gz.enc") || name.ends_with(".tar.zst.enc");
        if !is_backup { continue; }

        if name.ends_with(".enc") {
            rows.push(HealthCheckRow {
                file: name.clone(),
                status: "encrypted".into(),
                message: "Cannot validate encrypted file without password".into(),
            });
            continue;
        }
            // Skip volume backups — they don't have a Docker image manifest inside
            if name.starts_with("volume_") {
                rows.push(HealthCheckRow {
                    file: name.clone(),
                    status: "volume".into(),
                    message: "Volume backup — not a Docker image".into(),
                });
                continue;
            }

        // Try validating
        match validate_backup_file(app.clone(), path.to_string_lossy().to_string()).await {
            Ok(v) if v.valid => {
                rows.push(HealthCheckRow {
                    file: name.clone(),
                    status: "healthy".into(),
                    message: v.message,
                });
            }
            Ok(v) => {
                rows.push(HealthCheckRow {
                    file: name.clone(),
                    status: "corrupted".into(),
                    message: v.message,
                });
            }
            Err(e) => {
                rows.push(HealthCheckRow {
                    file: name.clone(),
                    status: "unvalidated".into(),
                    message: format!("Validation error: {}", e),
                });
            }
        }
    }
    rows.sort_by(|a, b| a.file.cmp(&b.file));
    Ok(rows)
}

// ==================== NEW v1.3.0: Health report ====================
#[tauri::command]
async fn get_health_report(app: AppHandle) -> Result<HealthReport, String> {
    let dir = backup_dir(&app)?;
    let manifest = load_manifest(&app);
    let settings = load_settings(&app);
    let images = list_images().await?;
    let now_ts = Local::now().timestamp();

    let mut health_rows = Vec::new();
    let mut healthy = 0;
    let mut corrupted = 0;
    let mut unvalidated = 0;
    let mut without_manifest = 0;
    let mut encrypted_count = 0;
    let mut volume_count = 0usize;
    let mut total_size_mb = 0.0;
    let mut oldest_days: i64 = 0;

    if let Ok(entries) = std::fs::read_dir(&dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            let name = path.file_name().unwrap_or_default().to_string_lossy().to_string();
            if name.starts_with('.') || name.contains(".part") { continue; }
            let is_backup = name.ends_with(".tar") || name.ends_with(".tar.gz")
                || name.ends_with(".tar.zst") || name.ends_with(".tar.enc")
                || name.ends_with(".tar.gz.enc") || name.ends_with(".tar.zst.enc");
            if !is_backup { continue; }

            let meta = match std::fs::metadata(&path) { Ok(m) => m, Err(_) => continue };
            total_size_mb += meta.len() as f64 / 1024.0 / 1024.0;

            let age_days = meta.modified().ok()
                .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                .map(|d| (now_ts - d.as_secs() as i64) / 86400)
                .unwrap_or(0);
            if age_days > oldest_days { oldest_days = age_days; }

            let is_enc = name.ends_with(".enc");
            if is_enc { encrypted_count += 1; }

            let has_manifest = manifest.entries.contains_key(&name);
            if !has_manifest { without_manifest += 1; }

            // Volume backups: don't validate, just count
            if name.starts_with("volume_") {
                volume_count += 1;
                health_rows.push(HealthCheckRow {
                    file: name.clone(),
                    status: "volume".into(),
                    message: "Volume backup — not a Docker image".into(),
                });
                continue;
            }

            if is_enc {
                health_rows.push(HealthCheckRow {
                    file: name.clone(),
                    status: "encrypted".into(),
                    message: "Cannot validate encrypted file without password".into(),
                });
            } else {
                match validate_backup_file(app.clone(), path.to_string_lossy().to_string()).await {
                    Ok(v) if v.valid => {
                        healthy += 1;
                        health_rows.push(HealthCheckRow {
                            file: name.clone(), status: "healthy".into(), message: v.message,
                        });
                    }
                    Ok(v) => {
                        corrupted += 1;
                        health_rows.push(HealthCheckRow {
                            file: name.clone(), status: "corrupted".into(), message: v.message,
                        });
                    }
                    Err(e) => {
                        unvalidated += 1;
                        health_rows.push(HealthCheckRow {
                            file: name.clone(), status: "unvalidated".into(),
                            message: format!("Validation error: {}", e),
                        });
                    }
                }
            }
        }
    }

    let backed_up: std::collections::HashSet<String> = manifest.entries.values()
        .map(|e| e.image_name.clone()).collect();
    let no_backup_images: Vec<String> = images.iter()
        .filter(|i| i.repository != "<none>" && i.tag != "<none>")
        .map(|i| format!("{}:{}", i.repository, i.tag))
        .filter(|k| !backed_up.contains(k)).collect();

    let stale_threshold = settings.stale_hours as i64 * 3600;
    let stale_backups: Vec<String> = manifest.entries.iter()
        .filter(|(fname, _)| {
            dir.join(fname).metadata().ok()
                .and_then(|m| m.modified().ok())
                .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                .map(|d| (now_ts - d.as_secs() as i64) > stale_threshold)
                .unwrap_or(false)
        })
        .map(|(fname, _)| fname.clone()).collect();

    Ok(HealthReport {
        total_backups: health_rows.len(),
        healthy, corrupted, unvalidated, without_manifest, encrypted_count,
        volume_count,
        total_size_mb, oldest_backup_days: oldest_days,
        no_backup_images, stale_backups, health_rows,
    })
}

// ==================== NEW v1.3.0: Restore as new tag ====================
#[tauri::command]
async fn restore_as_new_tag(
    app: AppHandle,
    path: String,
    new_tag: String,
    preserve_original: Option<bool>,
) -> Result<LoadResult, String> {
    let preserve = preserve_original.unwrap_or(true);
    if new_tag.trim().is_empty() {
        return Err("New tag cannot be empty".to_string());
    }

    let fname = Path::new(&path).file_name().map(|s| s.to_string_lossy().to_string()).unwrap_or_default();
    if fname.starts_with("volume_") {
        return Err("Cannot restore volume backups as new tags. Use the Volumes tab for volume restore.".into());
    }

    let original_tags = get_tar_tags(&path);
    if original_tags.is_empty() {
        return Err("Cannot read image tags from backup file".to_string());
    }

    // Step 1: Preserve current images (in case they differ from backup)
    let mut preserved: Vec<(String, String)> = Vec::new();
    if preserve {
        for old_tag in &original_tags {
            if check_image_exists(old_tag) {
                let temp_tag = format!("{}_dbm_preserved_{}", old_tag, Local::now().timestamp());
                if run_docker(&["tag", old_tag, &temp_tag]).is_ok() {
                    preserved.push((old_tag.clone(), temp_tag));
                }
            }
        }
    }

    // Step 2: Load backup (force = true to ensure load happens)
    let load_result = load_files_impl(&app, Some(vec![path.clone()]), true).await?;

    // Step 3: Tag loaded images with new tag
    let mut tagged = 0;
    for old_tag in &original_tags {
        let repo = old_tag.split(':').next().unwrap_or(old_tag);
        let new_full = format!("{}:{}", repo, new_tag);
        if run_docker(&["tag", old_tag, &new_full]).is_ok() {
            tagged += 1;
        }
    }

    // Step 4: Restore original tags from preserved
    if preserve {
        for (original, preserved_tag) in &preserved {
            let _ = run_docker(&["tag", preserved_tag, original]);
            let _ = run_docker(&["rmi", preserved_tag]);
        }
    }

    if tagged == 0 {
        return Err("No images were tagged. Check the backup file and tag name.".to_string());
    }

    Ok(load_result)
}

// ==================== NEW v1.3.0: Import from anywhere ====================
#[tauri::command]
async fn import_from_anywhere(app: AppHandle, source_path: String) -> Result<ImportResult, String> {
    let src = Path::new(&source_path);
    if !src.exists() {
        return Err("Source not found".to_string());
    }

    let dir = backup_dir(&app)?;
    let mut manifest = load_manifest(&app);

    let sources: Vec<PathBuf> = if src.is_file() {
        vec![src.to_path_buf()]
    } else if src.is_dir() {
        std::fs::read_dir(src).map_err(|e| e.to_string())?
            .flatten()
            .filter_map(|e| {
                let p = e.path();
                if p.is_file() {
                    let name = p.file_name()?.to_string_lossy().to_string();
                    if name.ends_with(".tar") || name.ends_with(".tar.gz")
                        || name.ends_with(".tar.zst") || name.ends_with(".tar.enc")
                        || name.ends_with(".tar.gz.enc") || name.ends_with(".tar.zst.enc") {
                        return Some(p);
                    }
                }
                None
            })
            .collect()
    } else {
        return Err("Invalid source".to_string());
    };

    let mut imported = 0;
    let mut skipped = 0;
    let mut failed = 0;
    let mut files: Vec<String> = Vec::new();

    for s in sources {
        let name = match s.file_name() {
            Some(n) => n.to_string_lossy().to_string(),
            None => { failed += 1; continue; }
        };
        let target = dir.join(&name);
        if target.exists() {
            skipped += 1;
            continue;
        }
        match std::fs::copy(&s, &target) {
            Ok(_) => {
                imported += 1;
                files.push(name.clone());

                if !name.ends_with(".enc") {
                    let sha = compute_sha256(&target).unwrap_or_default();
                    let tags = get_tar_tags(&target.to_string_lossy());
                    let image_name = tags.first().cloned().unwrap_or_default();
                    let image_id = get_image_id(&image_name).unwrap_or_default();
                    let size_mb = std::fs::metadata(&target)
                        .map(|m| m.len() as f64 / 1024.0 / 1024.0)
                        .unwrap_or(0.0);

                    let kind = if name.starts_with("volume_") {
                        "volume".to_string()
                    } else {
                        "image".to_string()
                    };

                    let layer_ids = get_tar_layers(&target.to_string_lossy()).unwrap_or_default();
                    manifest.entries.insert(name, ManifestEntry {
                        image_name,
                        image_id,
                        size_mb,
                        created_at: chrono_now_iso(),
                        sha256: sha,
                        encrypted: false,
                        notes: String::new(),
                        tags: Vec::new(),
                        favorite: false,
                        compression: detect_compression(&s.to_string_lossy()).to_string(),
                        is_split: false,
                        parts: Vec::new(),
                        format: "docker".to_string(),
                        kind,
                        layer_ids,
                        prev_hash: String::new(),
                        backend: "tar".to_string(),
                        registry_ref: String::new(),
                    });
                }
            }
            Err(_) => failed += 1,
        }
    }

    save_manifest_with_alert(&app, &manifest);
    Ok(ImportResult { imported, skipped, failed, files })
}

// ==================== NEW v1.3.0: Size history ====================
#[tauri::command]
async fn get_size_history(app: AppHandle) -> Result<Vec<SizeHistoryPoint>, String> {
    let manifest = load_manifest(&app);
    let mut by_date: HashMap<String, (f64, usize)> = HashMap::new();

    for entry in manifest.entries.values() {
        let date = entry.created_at.split(' ').next().unwrap_or("unknown").to_string();
        let e = by_date.entry(date).or_insert((0.0, 0));
        e.0 += entry.size_mb;
        e.1 += 1;
    }

    let mut points: Vec<SizeHistoryPoint> = by_date.into_iter()
        .map(|(date, (size_mb, count))| SizeHistoryPoint {
            date, total_size_mb: size_mb, backup_count: count,
        })
        .collect();
    points.sort_by(|a, b| a.date.cmp(&b.date));
    Ok(points)
}

// ==================== NEW v1.3.0: Search in backups ====================
#[tauri::command]
async fn search_in_backups(app: AppHandle, query: String) -> Result<Vec<SearchHit>, String> {
    let q = query.trim().to_lowercase();
    if q.is_empty() {
        return Ok(vec![]);
    }

    let dir = backup_dir(&app)?;
    let manifest = load_manifest(&app);
    let mut hits: Vec<SearchHit> = Vec::new();
    let entries = std::fs::read_dir(&dir).map_err(|e| format!("{}", e))?;

    for entry in entries.flatten() {
        let path = entry.path();
        let name = path.file_name().unwrap_or_default().to_string_lossy().to_string();
        if name.starts_with('.') || name.contains(".part") { continue; }
        let is_backup = name.ends_with(".tar") || name.ends_with(".tar.gz")
            || name.ends_with(".tar.zst") || name.ends_with(".tar.enc")
            || name.ends_with(".tar.gz.enc") || name.ends_with(".tar.zst.enc");
        if !is_backup { continue; }

        let mut hit = SearchHit {
            file_name: name.clone(),
            file_path: path.to_string_lossy().to_string(),
            matched_images: Vec::new(),
            match_in_notes: false,
            match_in_tags: false,
            match_in_filename: false,
        };

        if name.to_lowercase().contains(&q) {
            hit.match_in_filename = true;
        }

        if let Some(e) = manifest.entries.get(&name) {
            if e.notes.to_lowercase().contains(&q) { hit.match_in_notes = true; }
            if e.tags.iter().any(|t| t.to_lowercase().contains(&q)) { hit.match_in_tags = true; }
            if e.image_name.to_lowercase().contains(&q) && !e.image_name.is_empty() {
                hit.matched_images.push(e.image_name.clone());
            }
        }

        if !name.ends_with(".enc") {
            let tags = get_tar_tags(&path.to_string_lossy());
            for t in tags {
                if t.to_lowercase().contains(&q) && !hit.matched_images.contains(&t) {
                    hit.matched_images.push(t);
                }
            }
        }

        if hit.match_in_filename || hit.match_in_notes || hit.match_in_tags || !hit.matched_images.is_empty() {
            hits.push(hit);
        }
    }

    hits.sort_by(|a, b| a.file_name.cmp(&b.file_name));
    Ok(hits)
}

// ==================== NEW v1.3.0: Cleanup by age ====================
#[tauri::command]
async fn get_cleanup_by_age(app: AppHandle, max_age_days: u64) -> Result<CleanupAgeResult, String> {
    if max_age_days == 0 {
        return Err("max_age_days must be greater than 0".to_string());
    }

    let dir = backup_dir(&app)?;
    let mut manifest = load_manifest(&app);
    let now_ts = Local::now().timestamp();
    let threshold = max_age_days as i64 * 86400;

    let mut deleted = 0;
    let mut freed_mb = 0.0;
    let mut kept = 0;
    let mut deleted_files: Vec<String> = Vec::new();

    let entries: Vec<String> = manifest.entries.keys().cloned().collect();
    for fname in entries {
        let entry = match manifest.entries.get(&fname) {
            Some(e) => e.clone(),
            None => continue,
        };
        if entry.favorite {
            kept += 1;
            continue;
        }
        let path = dir.join(&fname);
        let age_seconds = std::fs::metadata(&path).ok()
            .and_then(|m| m.modified().ok())
            .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
            .map(|d| now_ts - d.as_secs() as i64)
            .unwrap_or(0);

        if age_seconds > threshold {
            if entry.is_split {
                for p in &entry.parts {
                    if let Ok(meta) = std::fs::metadata(dir.join(p)) {
                        freed_mb += meta.len() as f64 / 1024.0 / 1024.0;
                    }
                    let _ = std::fs::remove_file(dir.join(p));
                }
            }
            if let Ok(meta) = std::fs::metadata(&path) {
                freed_mb += meta.len() as f64 / 1024.0 / 1024.0;
            }
            if std::fs::remove_file(&path).is_ok() {
                manifest.entries.remove(&fname);
                deleted += 1;
                deleted_files.push(fname);
            }
        } else {
            kept += 1;
        }
    }

    save_manifest_with_alert(&app, &manifest);
    Ok(CleanupAgeResult { deleted, freed_mb, kept, files: deleted_files })
}

// ==================== COMMANDS: docker status ====================
#[tauri::command]
async fn check_docker() -> Result<bool, String> {
    match run_docker(&["ps", "-q"]) {
        Ok(_) => Ok(true),
        Err(_) => Ok(false),
    }
}

// ==================== NEW v1.4.0: INTEGRITY CHAIN ====================
fn integrity_key_path(app: &AppHandle) -> Result<PathBuf, String> {
       let dir = app.path().app_config_dir().map_err(|e| format!("{}", e))?;
       std::fs::create_dir_all(&dir).map_err(|e| format!("{}", e))?;
       Ok(dir.join("integrity.key"))
   }

   fn load_or_create_integrity_key(app: &AppHandle) -> Result<Vec<u8>, String> {
       let path = integrity_key_path(app)?;
       if path.exists() {
           let key = std::fs::read(&path).map_err(|e| format!("read key: {}", e))?;
           if key.len() == 32 {
               return Ok(key);
           }
       }
       let mut key = vec![0u8; 32];
       getrandom::getrandom(&mut key).map_err(|e| format!("rand: {}", e))?;
       std::fs::write(&path, &key).map_err(|e| format!("write key: {}", e))?;
       Ok(key)
   }

fn parse_created_at(s: &str) -> i64 {
    chrono::NaiveDateTime::parse_from_str(s, "%Y-%m-%d %H:%M:%S")
        .ok()
        .and_then(|naive| naive.and_local_timezone(Local).single())
        .map(|dt| dt.timestamp())
        .unwrap_or(0)
}

fn compute_chain_link(key: &[u8], entry: &ManifestEntry) -> String {
    type HmacSha256 = Hmac<Sha256>;
    let mut mac = <HmacSha256 as Mac>::new_from_slice(key).expect("HMAC accepts any key size");
    mac.update(entry.sha256.as_bytes());
    mac.update(entry.image_name.as_bytes());
    mac.update(entry.created_at.as_bytes());
    format!("{:x}", mac.finalize().into_bytes())
}

fn compute_chain_link_legacy(entry: &ManifestEntry) -> String {
    let mut hasher = Sha256::new();
    hasher.update(entry.sha256.as_bytes());
    hasher.update(entry.image_name.as_bytes());
    hasher.update(entry.created_at.as_bytes());
    format!("{:x}", hasher.finalize())
}

fn compute_integrity_chain(app: &AppHandle, manifest: &mut BackupManifest) -> Result<(), String> {
    let key = load_or_create_integrity_key(app)?;
    let mut keys: Vec<(String, i64)> = manifest.entries.iter()
        .map(|(k, v)| (k.clone(), parse_created_at(&v.created_at)))
        .collect();
    keys.sort_by(|a, b| a.1.cmp(&b.1));

    let mut prev_hash = String::new();
    for (k, _) in keys {
        if let Some(entry) = manifest.entries.get_mut(&k) {
            entry.prev_hash = prev_hash.clone();
            prev_hash = compute_chain_link(&key, entry);
        }
    }
    Ok(())
}

#[tauri::command]
async fn verify_integrity_chain(app: AppHandle) -> Result<IntegrityCheckResult, String> {
    let manifest = load_manifest(&app);
    let total = manifest.entries.len();
    if total == 0 {
        return Ok(IntegrityCheckResult {
            total_entries: 0, chain_valid: true,
            first_broken: None,
            message: "No entries to verify".into(),
        });
    }

    let key = load_or_create_integrity_key(&app)?;

    let mut keys: Vec<(String, i64)> = manifest.entries.iter()
        .map(|(k, v)| (k.clone(), parse_created_at(&v.created_at)))
        .collect();
    keys.sort_by(|a, b| a.1.cmp(&b.1));

    let mut expected_hmac = String::new();
    let mut expected_sha = String::new();
    let mut hmac_verified = 0usize;
    let mut legacy_verified = 0usize;
    let mut empty_prev = 0usize;

    for (key_str, _) in &keys {
        let entry = match manifest.entries.get(key_str) {
            Some(e) => e,
            None => continue,
        };

        if entry.prev_hash.is_empty() {
            empty_prev += 1;
        } else if entry.prev_hash == expected_hmac {
            hmac_verified += 1;
        } else if entry.prev_hash == expected_sha {
            legacy_verified += 1;
        } else {
            return Ok(IntegrityCheckResult {
                total_entries: total,
                chain_valid: false,
                first_broken: Some(key_str.clone()),
                message: format!("Chain broken at '{}'", key_str),
            });
        }

        expected_hmac = compute_chain_link(&key, entry);
        expected_sha = compute_chain_link_legacy(entry);
    }

    let message = format!(
        "{} HMAC, {} legacy SHA, {} empty-prev (of {})",
        hmac_verified, legacy_verified, empty_prev, total
    );

    Ok(IntegrityCheckResult {
        total_entries: total,
        chain_valid: true,
        first_broken: None,
        message,
    })
}

// ==================== NEW v1.4.0: RESUME (.partial handling) ====================
fn cleanup_partial_files(dir: &Path) -> usize {
    let mut cleaned = 0;
    if let Ok(entries) = std::fs::read_dir(dir) {
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            if name.ends_with(".partial") {
                if std::fs::remove_file(entry.path()).is_ok() {
                    cleaned += 1;
                }
            }
        }
    }
    cleaned
}

// ==================== NEW v1.4.0: CRON PARSING ====================
fn parse_cron_next(expression: &str, count: usize) -> Result<Vec<CronNextRun>, String> {
    // cron crate uses 7-field format: sec min hour day-of-month month day-of-week year
    // Example: "0 0 2 * * * *" = every day at 2:00 AM
    let schedule = Schedule::from_str(expression)
        .map_err(|e| format!("Invalid cron expression: {}. Format: 'sec min hour day month dow year' e.g. '0 0 2 * * * *' = 2 AM daily", e))?;

    let mut results = Vec::new();
    for dt in schedule.upcoming(Utc).take(count) {
        let local = dt.with_timezone(&Local);
        results.push(CronNextRun {
            iso: local.format("%Y-%m-%d %H:%M:%S").to_string(),
            unix: local.timestamp(),
        });
    }
    Ok(results)
}

#[tauri::command]
async fn parse_cron_expression(expression: String, count: Option<usize>) -> Result<Vec<CronNextRun>, String> {
    parse_cron_next(&expression, count.unwrap_or(5))
}

// ==================== NEW v1.4.0: SCHEDULE PROFILES ====================
fn schedule_profiles_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_config_dir().map_err(|e| format!("{}", e))?;
    std::fs::create_dir_all(&dir).map_err(|e| format!("{}", e))?;
    Ok(dir.join("schedules.json"))
}

fn load_schedule_profiles(app: &AppHandle) -> Vec<ScheduleProfile> {
    schedule_profiles_path(app)
        .ok()
        .filter(|p| p.exists())
        .and_then(|p| std::fs::read_to_string(p).ok())
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

fn save_schedule_profiles_disk(app: &AppHandle, profiles: &[ScheduleProfile]) -> Result<(), String> {
    let path = schedule_profiles_path(app)?;
    let json = serde_json::to_string_pretty(profiles).map_err(|e| e.to_string())?;
    std::fs::write(&path, json).map_err(|e| e.to_string())
}

#[tauri::command]
async fn list_schedule_profiles(app: AppHandle) -> Result<Vec<ScheduleProfile>, String> {
    Ok(load_schedule_profiles(&app))
}

#[tauri::command]
async fn save_schedule_profile(
    app: AppHandle,
    profile: ScheduleProfile,
) -> Result<(), String> {
    // Validate cron
    let _ = parse_cron_next(&profile.cron_expression, 1)?;
    let mut profiles = load_schedule_profiles(&app);
    profiles.retain(|p| p.name != profile.name);
    profiles.push(profile);
    save_schedule_profiles_disk(&app, &profiles)
}

#[tauri::command]
async fn delete_schedule_profile(app: AppHandle, name: String) -> Result<(), String> {
    let mut profiles = load_schedule_profiles(&app);
    profiles.retain(|p| p.name != name);
    save_schedule_profiles_disk(&app, &profiles)
}

async fn run_schedule_profile_impl(app: &AppHandle, profile: &ScheduleProfile) -> Result<SaveResult, String> {
    let images_to_save: Option<Vec<String>> = if profile.images.is_empty() {
        None
    } else {
        Some(profile.images.clone())
    };

    // Temporarily override compress/encrypt via metadata (simplified)
    // Note: full implementation would need per-run option override
    let meta = Some(SaveMetadata {
        notes: profile.notes.clone(),
        tags: profile.tags.clone(),
        favorite: false,
    });

    send_notification(
        app,
        &format!("Schedule: {}", profile.name),
        "Starting scheduled backup...",
    );

    let result = save_images_impl(app, images_to_save, meta).await;

    match &result {
        Ok(r) => send_notification(
            app,
            &format!("Schedule complete: {}", profile.name),
            &format!("Saved {}, skipped {}, failed {}", r.saved, r.skipped, r.failed),
        ),
        Err(e) => send_notification(
            app,
            &format!("Schedule failed: {}", profile.name),
            &e[..e.len().min(200)],
        ),
    }

    result
}

#[tauri::command]
async fn run_schedule_profile(app: AppHandle, name: String) -> Result<SaveResult, String> {
    let profiles = load_schedule_profiles(&app);
    let profile = profiles.iter().find(|p| p.name == name)
        .ok_or_else(|| format!("Profile '{}' not found", name))?;
    run_schedule_profile_impl(&app, profile).await
}

// ==================== NEW v1.4.0: CRON SCHEDULER THREAD ====================
fn spawn_scheduler(app: AppHandle) {
    std::thread::spawn(move || {
        let mut last_runs: HashMap<String, i64> = HashMap::new();
        loop {
            std::thread::sleep(Duration::from_secs(60));

            let settings = load_settings(&app);
            if !settings.cron_enabled {
                continue;
            }

            // Check battery
            if settings.smart_schedule {
                let bat = check_battery();
                if bat.has_battery && !bat.charging && bat.percent < settings.min_battery_percent {
                    continue;
                }
            }

            let profiles = load_schedule_profiles(&app);
            let now = Utc::now().timestamp();

            for profile in profiles.iter().filter(|p| p.enabled) {
                let schedule = match Schedule::from_str(&profile.cron_expression) {
                    Ok(s) => s,
                    Err(_) => continue,
                };

                // Get last scheduled time before now
                let _last_scheduled = schedule.after(&chrono::DateTime::from_timestamp(now - 120, 0).unwrap_or_else(|| Utc::now()))
                    .next();

                // Check if we should run (last scheduled time was within last 60s and hasn't been run)
                let should_run = match schedule.upcoming(Utc).next() {
                    Some(_) => {
                        // Check if the previous scheduled time was in last minute
                        let prev = (now - 60..now).contains(&last_runs.get(&profile.name).copied().unwrap_or(0));
                        !prev
                    }
                    None => false,
                };

                if should_run {
                    last_runs.insert(profile.name.clone(), now);
                    let app_clone = app.clone();
                    let profile_clone = profile.clone();
                    tauri::async_runtime::spawn(async move {
                        let _ = run_schedule_profile_impl(&app_clone, &profile_clone).await;
                    });
                    let _ = app.emit("schedule-triggered", profile.name.clone());
                }
            }
        }
    });
}

// ==================== NEW v1.4.0: AUTO-VALIDATE THREAD ====================
fn spawn_auto_validate(app: AppHandle) {
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_secs(3600)); // Check every hour

        let settings = load_settings(&app);
        if settings.auto_validate_interval_days == 0 {
            continue;
        }

        let state = app.state::<SchedulerState>();
        let should_run = {
            let mut last = state.last_validate.lock().unwrap();
            let now = SystemTime::now();
            let interval_secs = settings.auto_validate_interval_days * 86400;
            let run = match *last {
                None => true,
                Some(t) => now.duration_since(t)
                    .map(|d| d.as_secs() >= interval_secs)
                    .unwrap_or(true),
            };
            if run { *last = Some(now); }
            run
        };

        if should_run {
            let _ = app.emit("auto-validate-started", ());
            // FIX: use block_on to run async inside sync thread
            let app_clone = app.clone();
            let result = tauri::async_runtime::block_on(validate_all_backups(app_clone));
            match result {
                Ok(rows) => {
                    let corrupted = rows.iter().filter(|r| r.status == "corrupted").count();
                    if corrupted > 0 {
                        send_notification(
                            &app,
                            "Auto-Validate: Issues Found",
                            &format!("{} backup(s) are corrupted. Check Health Report.", corrupted),
                        );
                    } else {
                        send_notification(
                            &app,
                            "Auto-Validate Complete",
                            &format!("All {} backups are healthy", rows.len()),
                        );
                    }
                    let _ = app.emit("auto-validate-finished", &rows);
                }
                Err(e) => {
                    let _ = app.emit("auto-validate-error", e);
                }
            }
        }
    });
}

// ==================== NEW v1.4.0: POINT-IN-TIME RESTORE ====================
fn parse_iso_timestamp(iso: &str) -> Option<i64> {
    NaiveDateTime::parse_from_str(iso, "%Y-%m-%d %H:%M:%S")
        .ok()
        .and_then(|naive| naive.and_local_timezone(Local).single())
        .map(|dt| dt.timestamp())
}

#[tauri::command]
async fn restore_point_in_time(app: AppHandle, timestamp: i64) -> Result<LoadResult, String> {
    let manifest = load_manifest(&app);
    let dir = backup_dir(&app)?;

    let mut to_load: Vec<(String, i64)> = Vec::new();
    for (fname, entry) in &manifest.entries {
        if entry.kind == "volume" { continue; }
        if let Some(ts) = parse_iso_timestamp(&entry.created_at) {
            if ts <= timestamp {
                to_load.push((fname.clone(), ts));
            }
        }
    }

    if to_load.is_empty() {
        return Err("No backups found before that date".to_string());
    }

    // Sort by timestamp (oldest first so newer layers win)
    to_load.sort_by(|a, b| a.1.cmp(&b.1));

    let files: Vec<String> = to_load.iter()
        .map(|(f, _)| dir.join(f).to_string_lossy().to_string())
        .filter(|p| Path::new(p).exists())
        .collect();

    load_files_impl(&app, Some(files), true).await
}

// ==================== NEW v1.4.0: MIGRATION PACKAGE ====================
#[tauri::command]
async fn create_migration_package(
    app: AppHandle,
    target_dir: String,
    image_names: Vec<String>,
) -> Result<MigrationPackageResult, String> {
    let dir = backup_dir(&app)?;
    let manifest = load_manifest(&app);
    let settings = load_settings(&app);
    let target = PathBuf::from(&target_dir);
    std::fs::create_dir_all(&target).map_err(|e| format!("{}", e))?;

    let mut files_copied = 0;
    let mut total_bytes = 0u64;

    for (fname, entry) in &manifest.entries {
        if entry.kind == "volume" { continue; }
        let matches = image_names.is_empty() || image_names.iter().any(|n| entry.image_name.contains(n));
        if !matches { continue; }
        let src = dir.join(fname);
        if src.exists() {
            let dst = target.join(fname);
            if let Ok(size) = std::fs::copy(&src, &dst) {
                files_copied += 1;
                total_bytes += size;
            }
        }
    }

    // Copy manifest
    let manifest_json = serde_json::to_string_pretty(&manifest).map_err(|e| e.to_string())?;
    std::fs::write(target.join(".manifest.json"), &manifest_json).map_err(|e| e.to_string())?;

    // Copy settings (if enabled)
    let mut settings_included = false;
    if settings.migration_include_settings {
        let settings_json = serde_json::to_string_pretty(&settings).map_err(|e| e.to_string())?;
        std::fs::write(target.join("settings.json"), &settings_json).map_err(|e| e.to_string())?;
        settings_included = true;
    }

    // Generate restore script
    let script = if cfg!(windows) {
        "@echo off\necho Restoring all Docker images from this folder...\nfor %%f in (*.tar *.tar.gz *.tar.zst) do (\n    echo Loading %%f\n    docker load -i \"%%f\"\n)\necho Done.\npause\n"
    } else {
        "#!/bin/bash\necho 'Restoring all Docker images from this folder...'\nfor f in *.tar *.tar.gz *.tar.zst; do\n    echo \"Loading $f\"\n    docker load -i \"$f\"\ndone\necho 'Done.'\n"
    };
    let script_name = if cfg!(windows) { "restore.bat" } else { "restore.sh" };
    std::fs::write(target.join(script_name), script).map_err(|e| e.to_string())?;

    let readme = format!(
        "Docker Backup Manager - Migration Package\n\nFiles: {}\nSize: {:.1} MB\n\nTo restore:\n{}\n\nOr open Docker Backup Manager -> Backups tab -> Load All\n",
        files_copied,
        (total_bytes as f64) / 1024.0 / 1024.0,
        if cfg!(windows) { "1. Open cmd in this folder\n2. Run: restore.bat" } else { "1. chmod +x restore.sh\n2. Run: ./restore.sh" }
    );
    std::fs::write(target.join("README.txt"), readme).map_err(|e| e.to_string())?;

    Ok(MigrationPackageResult {
        files_copied,
        total_size_mb: (total_bytes as f64) / 1024.0 / 1024.0,
        manifest_included: true,
        settings_included,
        script_generated: true,
        target_dir,
    })
}

// ==================== NEW v1.4.0: CONTAINER SNAPSHOTS LIST/RESTORE ====================
#[tauri::command]
async fn list_container_snapshots(app: AppHandle) -> Result<Vec<serde_json::Value>, String> {
    let dir = backup_dir(&app)?.join("container_snapshots");
    if !dir.exists() { return Ok(Vec::new()); }

    let mut results = Vec::new();
    if let Ok(entries) = std::fs::read_dir(&dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if !path.is_dir() { continue; }
            let name = path.file_name().unwrap_or_default().to_string_lossy().to_string();
            let images_file = path.join("images.txt");
            let container_count = std::fs::read_to_string(&images_file)
                .map(|s| s.lines().count())
                .unwrap_or(0);
            let mut size = 0u64;
            if let Ok(files) = std::fs::read_dir(&path) {
                for f in files.flatten() {
                    if let Ok(m) = f.metadata() { size += m.len(); }
                }
            }
            results.push(serde_json::json!({
                "name": name,
                "path": path.to_string_lossy().to_string(),
                "container_count": container_count,
                "size_mb": (size as f64) / 1024.0 / 1024.0,
            }));
        }
    }
    results.sort_by(|a, b| b["name"].as_str().cmp(&a["name"].as_str()));
    Ok(results)
}

#[tauri::command]
async fn restore_container_snapshot(app: AppHandle, name: String) -> Result<usize, String> {
    let snap_path = backup_dir(&app)?.join("container_snapshots").join(&name);
    if !snap_path.exists() { return Err("Snapshot not found".into()); }

    let mut restored = 0;
    if let Ok(entries) = std::fs::read_dir(&snap_path) {
        for entry in entries.flatten() {
            let path = entry.path();
            let fname = path.file_name().unwrap_or_default().to_string_lossy().to_string();
            if !fname.ends_with(".inspect.json") { continue; }

            let inspect = std::fs::read_to_string(&path).map_err(|e| e.to_string())?;
            let json: serde_json::Value = serde_json::from_str(&inspect).map_err(|e| e.to_string())?;

            // Real container name from JSON (preferred), fallback to sanitized filename
            let fallback_name = fname.replace(".inspect.json", "");
            let container_name = json.get(0)
                .and_then(|v| v.get("Name").and_then(|n| n.as_str()))
                .map(|s| s.trim_start_matches('/').to_string())
                .unwrap_or(fallback_name);

            if let Some(config) = json.get(0).and_then(|v| v.get("Config")) {
                if let Some(image) = config.get("Image").and_then(|v| v.as_str()) {
                    let _ = run_docker(&["run", "-d", "--name", &container_name, image]);
                    restored += 1;
                }
            }
        }
    }
    Ok(restored)
}

// ==================== NEW v1.4.0: TRAY HELPER (dynamic) ====================
fn build_tray_menu(app: &AppHandle) -> Result<Menu<tauri::Wry>, Box<dyn std::error::Error>> {
    let show = MenuItem::with_id(app, "show", "Show Window", true, None::<&str>)?;
    let sep1 = PredefinedMenuItem::separator(app)?;
    let save_all = MenuItem::with_id(app, "save_all", "Save All Images", true, None::<&str>)?;
    let save_selected = MenuItem::with_id(app, "save_selected", "Save Selected (from window)", true, None::<&str>)?;
    let load_latest = MenuItem::with_id(app, "load_latest", "Load Latest Backup", true, None::<&str>)?;

    // Dynamic profile items
    let profiles = load_schedule_profiles(app);
    let mut profile_items: Vec<MenuItem<tauri::Wry>> = Vec::new();
    for p in profiles.iter().filter(|p| p.enabled) {
        if let Ok(item) = MenuItem::with_id(app, format!("profile_{}", p.name), format!("Quick Backup: {}", p.name), true, None::<&str>) {
            profile_items.push(item);
        }
    }

    let sep2 = PredefinedMenuItem::separator(app)?;
    let dashboard = MenuItem::with_id(app, "dashboard", "Open Dashboard", true, None::<&str>)?;
    let settings = MenuItem::with_id(app, "settings", "Open Settings", true, None::<&str>)?;
    let sep3 = PredefinedMenuItem::separator(app)?;
    let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;

    let mut all_items: Vec<&dyn tauri::menu::IsMenuItem<tauri::Wry>> = vec![
        &show, &sep1, &save_all, &save_selected, &load_latest,
    ];
    for item in &profile_items {
        all_items.push(item);
    }
    all_items.extend([&sep2 as &dyn tauri::menu::IsMenuItem<tauri::Wry>, &dashboard, &settings, &sep3, &quit]);

    Ok(Menu::with_items(app, &all_items)?)
}

// ==================== HELPERS: Size Anomaly ====================
fn emit_size_anomaly(app: &AppHandle, image: &str, new_size_mb: f64, prev_size_mb: f64) {
    if prev_size_mb <= 0.0 { return; }
    let ratio = new_size_mb / prev_size_mb;
    if ratio > 1.5 || ratio < 0.5 {
        let _ = app.emit("size-anomaly-detected", SizeAnomalyInfo {
            image: image.to_string(),
            previous_size_mb: prev_size_mb,
            new_size_mb,
            ratio,
            direction: if ratio > 1.0 { "larger".into() } else { "smaller".into() },
        });
    }
}

fn get_image_size_mb(image: &str) -> Option<f64> {
    run_docker(&["inspect", "--format", "{{.Size}}", image])
        .ok()
        .and_then(|s| s.trim().parse::<u64>().ok())
        .map(|b| b as f64 / 1024.0 / 1024.0)
}

// ==================== HELPERS: Local Registry ====================
fn registry_data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let home = app.path().home_dir().map_err(|e| format!("{}", e))?;
    let dir = home.join("DockerBackupRegistryData");
    std::fs::create_dir_all(&dir).map_err(|e| format!("{}", e))?;
    Ok(dir)
}

fn ensure_registry_running(app: &AppHandle) -> Result<(), String> {
    // Check if running
    if let Ok(out) = run_docker(&["ps", "--filter", &format!("name={}", REGISTRY_CONTAINER), "--format", "{{.Names}}"]) {
        if out.trim().contains(REGISTRY_CONTAINER) { return Ok(()); }
    }
    // Check if exists (stopped)
    if let Ok(out) = run_docker(&["ps", "-a", "--filter", &format!("name={}", REGISTRY_CONTAINER), "--format", "{{.Names}}"]) {
        if out.trim().contains(REGISTRY_CONTAINER) {
            run_docker(&["start", REGISTRY_CONTAINER])?;
            std::thread::sleep(Duration::from_secs(1));
            return Ok(());
        }
    }
    // Create new with persistent volume
    let data_dir = registry_data_dir(app)?;
    let mount = format!("{}:/var/lib/registry", data_dir.to_string_lossy());
    run_docker(&[
        "run", "-d",
        "--name", REGISTRY_CONTAINER,
        "-p", &format!("{}:5000", REGISTRY_PORT),
        "-v", &mount,
        "--restart=always",
        "registry:2",
    ])?;
    std::thread::sleep(Duration::from_secs(2));
    Ok(())
}

fn registry_image_ref(image: &str) -> String {
    let sanitized = sanitize_filename(&image.replace(":", "_"));
    format!("localhost:{}/dbm/{}:latest", REGISTRY_PORT, sanitized)
}

// ==================== START DOCKER DESKTOP ====================
#[cfg(target_os = "windows")]
fn start_docker_desktop() -> Result<(), String> {
    // 1) Try Docker Desktop CLI — non-blocking spawn
    let _ = Command::new("docker")
        .args(["desktop", "start"])
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .creation_flags(CREATE_NO_WINDOW)
        .spawn();

    // 2) Also try full path — harmless if both run (single-instance app)
    let full_path = r"C:\Program Files\Docker\Docker\Docker Desktop.exe";
    if std::path::Path::new(full_path).exists() {
        let _ = Command::new(full_path)
            .creation_flags(CREATE_NO_WINDOW)
            .spawn();
    }

    Ok(())
}

#[cfg(target_os = "macos")]
fn start_docker_desktop() -> Result<(), String> {
    // 1) Docker Desktop CLI
    let _ = Command::new("docker")
        .args(["desktop", "start"])
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn();

    // 2) open -a Docker
    let _ = Command::new("open").args(["-a", "Docker"]).spawn();

    Ok(())
}

#[cfg(target_os = "linux")]
fn start_docker_desktop() -> Result<(), String> {
    // 1) Docker Desktop CLI
    let _ = Command::new("docker")
        .args(["desktop", "start"])
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn();

    // 2) systemctl --user (Docker Desktop for Linux)
    let _ = Command::new("systemctl")
        .args(["--user", "start", "docker-desktop"])
        .spawn();

    // 3) systemctl system-wide (may fail without sudo)
    if Command::new("systemctl")
        .args(["start", "docker"])
        .output()
        .map(|o| o.status.success())
        .unwrap_or(false)
    {
        return Ok(());
    }

    // Return Ok even if systemctl failed — the loop will detect if docker came up
    Ok(())
}

#[tauri::command]
async fn start_docker(app: AppHandle) -> Result<bool, String> {
    // Already running?
    if run_docker(&["ps", "-q"]).is_ok() {
        let _ = app.emit("docker-started", true);
        return Ok(true);
    }

    // Start Docker Desktop (non-blocking)
    start_docker_desktop()?;

    // Wait for daemon to be ready (up to 90 seconds)
    // Emit progress BEFORE checking so UI updates immediately
    for i in 1..=90u64 {
        let _ = app.emit("docker-start-progress", i);

        if run_docker(&["ps", "-q"]).is_ok() {
            let _ = app.emit("docker-started", true);
            return Ok(true);
        }
        tokio::time::sleep(Duration::from_secs(1)).await;
    }

    Err("Docker did not become ready within 90 seconds. Please start Docker Desktop manually.".to_string())
}

// ==================== TRAY ====================
fn create_tray(app: &AppHandle) -> Result<(), Box<dyn std::error::Error>> {
    let menu = build_tray_menu(app)?;
    let _tray = TrayIconBuilder::new()
        .icon(app.default_window_icon().unwrap().clone())
        .tooltip("Docker Backup Manager")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| {
            let id = event.id.as_ref();
            match id {
                "show" => {
                    if let Some(w) = app.get_webview_window("main") {
                        let _ = w.show();
                        let _ = w.set_focus();
                    }
                }
                "save_all" => {
                    let app = app.clone();
                    tauri::async_runtime::spawn(async move {
                        let _ = save_images_impl(&app, None, None).await;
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
                                    !name.starts_with('.') && !name.contains(".part")
                                        && (name.ends_with(".tar") || name.ends_with(".tar.gz")
                                            || name.ends_with(".tar.zst") || name.ends_with(".tar.enc")
                                            || name.ends_with(".tar.gz.enc") || name.ends_with(".tar.zst.enc"))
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
                other if other.starts_with("profile_") => {
                    let profile_name = other.strip_prefix("profile_").unwrap_or("").to_string();
                    let app = app.clone();
                    tauri::async_runtime::spawn(async move {
                        let profiles = load_schedule_profiles(&app);
                        if let Some(profile) = profiles.iter().find(|p| p.name == profile_name) {
                            let _ = run_schedule_profile_impl(&app, profile).await;
                        }
                    });
                }
                _ => {}
            }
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

// ==================== Types: Size Anomaly ====================
#[derive(Serialize, Clone)]
struct SizeAnomalyInfo {
    image: String,
    previous_size_mb: f64,
    new_size_mb: f64,
    ratio: f64,
    direction: String, // "larger" | "smaller"
}

// ==================== Types: Local Registry ====================
#[derive(Serialize, Clone)]
struct RegistryStatus {
    running: bool,
    port: u16,
    container_name: String,
}

#[derive(Serialize, Clone)]
struct RegistryImage {
    repository: String,
    tags: Vec<String>,
    size_mb: f64,
}

// ==================== COMMANDS: Size Anomaly ====================
// (فقط event است، command ندارد)

// ==================== COMMANDS: Local Registry ====================
#[tauri::command]
async fn start_local_registry(app: AppHandle) -> Result<RegistryStatus, String> {
    ensure_registry_running(&app)?;
    Ok(RegistryStatus {
        running: true,
        port: REGISTRY_PORT,
        container_name: REGISTRY_CONTAINER.to_string(),
    })
}

#[tauri::command]
async fn stop_local_registry() -> Result<(), String> {
    run_docker(&["stop", REGISTRY_CONTAINER]).map(|_| ())
}

#[tauri::command]
async fn local_registry_status() -> Result<RegistryStatus, String> {
    let running = run_docker(&[
        "ps", "--filter", &format!("name={}", REGISTRY_CONTAINER),
        "--format", "{{.Names}}"
    ])
    .ok()
    .map(|s| s.trim().contains(REGISTRY_CONTAINER))
    .unwrap_or(false);
    Ok(RegistryStatus {
        running,
        port: REGISTRY_PORT,
        container_name: REGISTRY_CONTAINER.to_string(),
    })
}

#[tauri::command]
async fn list_local_registry_images() -> Result<Vec<RegistryImage>, String> {
    let client = reqwest::Client::new();
    let resp = client
        .get(&format!("http://localhost:{}/v2/_catalog", REGISTRY_PORT))
        .send()
        .await
        .map_err(|e| format!("Registry not reachable: {}", e))?;
    let json: serde_json::Value = resp.json().await.map_err(|e| format!("JSON: {}", e))?;

    let mut images = Vec::new();
    if let Some(repos) = json.get("repositories").and_then(|r| r.as_array()) {
        for repo in repos {
            if let Some(name) = repo.as_str() {
                // Get tags
                let tags_resp = client
                    .get(&format!("http://localhost:{}/v2/{}/tags/list", REGISTRY_PORT, name))
                    .send()
                    .await;
                let tags: Vec<String> = if let Ok(r) = tags_resp {
                    if let Ok(j) = r.json::<serde_json::Value>().await {
                        j.get("tags")
                            .and_then(|t| t.as_array())
                            .map(|arr| arr.iter().filter_map(|t| t.as_str().map(String::from)).collect())
                            .unwrap_or_default()
                    } else { Vec::new() }
                } else { Vec::new() };

                // Get size from first tag
                let mut size_mb = 0.0;
                if let Some(first_tag) = tags.first() {
                    let manifest_url = format!(
                        "http://localhost:{}/v2/{}/manifests/{}",
                        REGISTRY_PORT, name, first_tag
                    );
                    if let Ok(mr) = client
                        .get(&manifest_url)
                        .header("Accept", "application/vnd.docker.distribution.manifest.v2+json")
                        .send()
                        .await
                    {
                        if let Ok(mj) = mr.json::<serde_json::Value>().await {
                            let mut total: u64 = 0;
                            if let Some(cfg) = mj.get("config") {
                                total += cfg.get("size").and_then(|s| s.as_u64()).unwrap_or(0);
                            }
                            if let Some(layers) = mj.get("layers").and_then(|l| l.as_array()) {
                                for layer in layers {
                                    total += layer.get("size").and_then(|s| s.as_u64()).unwrap_or(0);
                                }
                            }
                            size_mb = total as f64 / 1024.0 / 1024.0;
                        }
                    }
                }

                images.push(RegistryImage {
                    repository: name.to_string(),
                    tags,
                    size_mb,
                });
            }
        }
    }
    Ok(images)
}

#[tauri::command]
async fn push_image_to_local_registry(app: AppHandle, image: String) -> Result<(), String> {
    ensure_registry_running(&app)?;
    let registry_ref = registry_image_ref(&image);
    run_docker(&["tag", &image, &registry_ref])?;
    run_docker(&["push", &registry_ref])?;
    Ok(())
}

#[tauri::command]
async fn pull_image_from_local_registry(repository: String, tag: String) -> Result<(), String> {
    let ref_full = format!("localhost:{}/{}:{}", REGISTRY_PORT, repository, tag);
    run_docker(&["pull", &ref_full]).map(|_| ())
}

#[tauri::command]
async fn delete_image_from_local_registry(repository: String, tag: String) -> Result<(), String> {
    let client = reqwest::Client::new();
    let url = format!(
        "http://localhost:{}/v2/{}/manifests/{}",
        REGISTRY_PORT, repository, tag
    );

    // Get digest
    let head_resp = client
        .head(&url)
        .header("Accept", "application/vnd.docker.distribution.manifest.v2+json")
        .send()
        .await
        .map_err(|e| format!("HEAD: {}", e))?;
    let digest = head_resp
        .headers()
        .get("docker-content-digest")
        .and_then(|d| d.to_str().ok())
        .ok_or("No digest in response")?
        .to_string();

    // Delete by digest
    let del_url = format!(
        "http://localhost:{}/v2/{}/manifests/{}",
        REGISTRY_PORT, repository, digest
    );
    let del_resp = client.delete(&del_url).send().await.map_err(|e| format!("DELETE: {}", e))?;
    if !del_resp.status().is_success() {
        return Err(format!("Delete failed: {}", del_resp.status()));
    }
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
                .manage(SchedulerState {
                    last_check: Mutex::new(None),
                    last_validate: Mutex::new(None),
                })
        .setup(|app| {
            create_tray(&app.handle())?;
            spawn_auto_backup(app.handle().clone());
            spawn_scheduler(app.handle().clone());
            spawn_auto_validate(app.handle().clone());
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
            // images
            list_images,
            get_backup_dir,
            set_backup_dir,
            get_settings,
            update_settings,
            get_backup_manifest,
            // previews
            preview_save,
            preview_load,
            // save / load
            save_all_images,
            save_selected_images,
            load_all_files,
            load_selected_files,
            load_single_file,
            // backup files
            list_backup_files,
            delete_backup_file,
            delete_backup_files,
            open_backup_folder,
            open_file_location,
            // metadata
            update_backup_metadata,
            toggle_favorite,
            // settings
            export_settings,
            import_settings,
            // manifest
            export_backup_manifest,
            import_backup_manifest,
            // registry / compare
            pull_from_registry,
            compare_with_manifest,
            // volumes
            list_volumes,
            list_volumes_details,
            create_volume,
            delete_volume,
            backup_volume,
            restore_volume,
            find_volume_containers,
            // log
            append_user_log,
            read_recent_logs,
            get_last_backup_info,
            // disk / prune
            get_disk_usage,
            prune_dangling,
            // compose / profiles
            parse_compose_file,
            list_profiles,
            save_profile,
            delete_profile,
            // docker context / battery / watcher
            get_docker_context,
            get_battery_info,
            check_docker,
            start_docker,
            start_file_watcher,
            stop_file_watcher,
            // encryption
            set_session_password,
            clear_session_password,
            has_session_password,
            // cancel / validate
            cancel_operation,
            validate_backup_file,
            // snapshots
            create_snapshot,
            list_snapshots,
            restore_snapshot,
            delete_snapshot,
            // portable
            export_portable_backup,
            import_portable_backup,
            // timeline / cleanup / report
            get_timeline_data,
            get_cleanup_suggestions,
            generate_report,
            // NEW v1.3.0
            compare_two_backups,
            validate_all_backups,
            get_health_report,
            restore_as_new_tag,
            import_from_anywhere,
            get_size_history,
            search_in_backups,
            get_cleanup_by_age,
            // NEW v1.4.0 commands
            create_container_snapshot,
            compare_backup_layers,
            search_backups_by_layer,
            get_disk_forecast,
            check_size_anomaly,
            import_from_dockerhub,
            export_backup_as_script,
            push_to_local_registry,
            selective_restore,
            get_predictive_cleanup,
            verify_integrity_chain,
            parse_cron_expression,
            list_schedule_profiles,
            save_schedule_profile,
            delete_schedule_profile,
            run_schedule_profile,
            restore_point_in_time,
            create_migration_package,
            list_container_snapshots,
            restore_container_snapshot,
            // Size Anomaly — no command (event only)
            // Local Registry (v1.4.0)
            start_local_registry,
            stop_local_registry,
            local_registry_status,
            list_local_registry_images,
            push_image_to_local_registry,
            pull_image_from_local_registry,
            delete_image_from_local_registry,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}