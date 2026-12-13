use chrono::Local;
use flate2::read::GzDecoder;
use flate2::write::GzEncoder;
use flate2::Compression as GzCompression;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::Mutex;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager,
};
use tauri_plugin_autostart::MacosLauncher;
use tauri_plugin_notification::NotificationExt;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x08000000;

// ==================== TYPES ====================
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
        app.path()
            .home_dir()
            .map_err(|e| format!("{}", e))?
            .join("DockerBackupManager")
    } else {
        PathBuf::from(&settings.backup_dir)
    };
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
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    Ok(format!("{:x}", hasher.finalize()))
}

fn check_file_status(path: &str, force: bool, compare_ids: bool) -> (bool, Option<String>) {
    if force {
        return (true, None);
    }
    let tags = get_tar_tags(path);
    if tags.is_empty() {
        return (true, None);
    }
    let all_exist = tags.iter().all(|t| check_image_exists(t));
    if !all_exist {
        return (true, None);
    }
    if compare_ids {
        let tar_ids = get_tar_image_ids(path);
        if tar_ids.is_empty() {
            return (true, None);
        }
        let all_match = tar_ids.iter().all(|id| check_image_exists(id));
        if all_match {
            return (false, Some("images already loaded".into()));
        }
        return (true, Some("image ID differs from local".into()));
    }
    (false, Some("image tag already exists".into()))
}

// ==================== MANIFEST ====================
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

// ==================== LOG FILE ====================
fn log_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|e| format!("{}", e))?
        .join("logs");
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

// ==================== AUTO BACKUP ====================
fn spawn_auto_backup(app: AppHandle) {
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_secs(60));
        let settings = load_settings(&app);
        if !settings.auto_backup_enabled {
            continue;
        }
        let state = app.state::<AutoBackupState>();
        let should_run = {
            let mut last = state.last_run.lock().unwrap();
            let now = SystemTime::now();
            let run = match *last {
                None => true,
                Some(t) => now
                    .duration_since(t)
                    .map(|d| d.as_secs() >= settings.auto_backup_interval_minutes * 60)
                    .unwrap_or(true),
            };
            if run {
                *last = Some(now);
            }
            run
        };
        if should_run {
            let _ = app.emit("auto-backup-started", ());
            let result = tauri::async_runtime::block_on(save_images_impl(&app, None));
            if let Ok(r) = result {
                send_notification(
                    &app,
                    "Auto Backup Complete",
                    &format!("Saved {}, skipped {}, failed {}", r.saved, r.skipped, r.failed),
                );
                let _ = app.emit("auto-backup-finished", &r);
            }
        }
    });
}

// ==================== ROTATION ====================
fn rotate_backups(app: &AppHandle, keep: u64) -> Result<usize, String> {
    if keep == 0 {
        return Ok(0);
    }
    let dir = backup_dir(app)?;
    let mut manifest = load_manifest(app);

    let mut groups: HashMap<String, Vec<(String, String)>> = HashMap::new();
    for (fname, entry) in &manifest.entries {
        groups
            .entry(entry.image_name.clone())
            .or_default()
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

// ==================== COMMANDS: images ====================
#[tauri::command]
async fn list_images() -> Result<Vec<ImageInfo>, String> {
    let stdout = run_docker(&[
        "images",
        "--format",
        "{{.Repository}}\t{{.Tag}}\t{{.ID}}\t{{.Size}}",
    ])?;
    let mut images = Vec::new();
    for line in stdout.lines() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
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

// ==================== COMMANDS: preview ====================
#[tauri::command]
async fn preview_save(
    app: AppHandle,
    images: Option<Vec<String>>,
) -> Result<Vec<PreviewItem>, String> {
    let dir = backup_dir(&app)?;
    let compress = load_settings(&app).compress_backups;
    let all = list_images().await?;
    let to_check: Vec<ImageInfo> = match images {
        Some(sel) => all
            .into_iter()
            .filter(|i| sel.contains(&format!("{}:{}", i.repository, i.tag)))
            .collect(),
        None => all
            .into_iter()
            .filter(|i| i.repository != "<none>" && i.tag != "<none>")
            .collect(),
    };
    let mut items = Vec::new();
    for img in to_check {
        let full = format!("{}:{}", img.repository, img.tag);
        let ext = if compress { ".tar.gz" } else { ".tar" };
        let fname = format!("{}{}", sanitize_filename(&full), ext);
        let exists = dir.join(&fname).exists();
        items.push(PreviewItem {
            name: full,
            action: if exists { "skip".into() } else { "save".into() },
            reason: if exists {
                Some("file already exists".into())
            } else {
                None
            },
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
    let to_check: Vec<PathBuf> = match files {
        Some(list) => list.into_iter().map(PathBuf::from).collect(),
        None => {
            let mut v: Vec<PathBuf> = std::fs::read_dir(&dir)
                .map_err(|e| format!("{}", e))?
                .flatten()
                .filter_map(|e| {
                    let p = e.path();
                    let name = p.file_name()?.to_string_lossy().to_string();
                    if name.starts_with('.') {
                        return None;
                    }
                    let ext = p.extension().and_then(|e| e.to_str()).unwrap_or("");
                    if ext == "tar" || (ext == "gz" && name.ends_with(".tar.gz")) {
                        Some(p)
                    } else {
                        None
                    }
                })
                .collect();
            v.sort();
            v
        }
    };
    let mut items = Vec::new();
    for file in to_check {
        let name = file
            .file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .to_string();
        let file_str = file.to_string_lossy().to_string();
        let (would_load, reason) = check_file_status(&file_str, force, compare_ids);
        items.push(PreviewItem {
            name,
            action: if would_load { "load".into() } else { "skip".into() },
            reason,
        });
    }
    Ok(items)
}

// ==================== COMMANDS: save ====================
#[tauri::command]
async fn save_all_images(app: AppHandle) -> Result<SaveResult, String> {
    save_images_impl(&app, None).await
}

#[tauri::command]
async fn save_selected_images(app: AppHandle, images: Vec<String>) -> Result<SaveResult, String> {
    save_images_impl(&app, Some(images)).await
}

async fn save_images_impl(
    app: &AppHandle,
    selected: Option<Vec<String>>,
) -> Result<SaveResult, String> {
    let dir = backup_dir(app)?;
    let dir_str = dir.to_string_lossy().to_string();
    let all = list_images().await?;
    let to_save: Vec<ImageInfo> = match selected {
        Some(sel) => all
            .into_iter()
            .filter(|i| sel.contains(&format!("{}:{}", i.repository, i.tag)))
            .collect(),
        None => all
            .into_iter()
            .filter(|i| i.repository != "<none>" && i.tag != "<none>")
            .collect(),
    };
    let total = to_save.len();
    let mut saved = 0;
    let mut skipped = 0;
    let mut failed = 0;
    let settings = load_settings(app);
    let compress = settings.compress_backups;
    let mut manifest = load_manifest(app);

    for (i, img) in to_save.iter().enumerate() {
        let full = format!("{}:{}", img.repository, img.tag);
        let ext = if compress { ".tar.gz" } else { ".tar" };
        let fname = format!("{}{}", sanitize_filename(&full), ext);
        let fpath = dir.join(&fname);
        let fpath_str = fpath.to_string_lossy().to_string();

        let _ = app.emit(
            "save-progress",
            SaveProgress {
                current: i + 1,
                total,
                image: full.clone(),
                status: "checking".into(),
            },
        );
        if fpath.exists() {
            skipped += 1;
            let _ = app.emit(
                "save-progress",
                SaveProgress {
                    current: i + 1,
                    total,
                    image: full.clone(),
                    status: "skipped".into(),
                },
            );
            continue;
        }
        let _ = app.emit(
            "save-progress",
            SaveProgress {
                current: i + 1,
                total,
                image: full.clone(),
                status: "saving".into(),
            },
        );

        let result = if compress {
            run_docker_pipe(&fpath_str, &full)
        } else {
            run_docker(&["save", "-o", fpath_str.as_str(), full.as_str()]).map(|_| ())
        };

        match result {
            Ok(_) => {
                saved += 1;
                if let Ok(meta) = std::fs::metadata(&fpath) {
                    let image_id = get_image_id(&full).unwrap_or_default();
                    let sha = compute_sha256(&fpath).unwrap_or_default();
                    manifest.entries.insert(
                        fname.clone(),
                        ManifestEntry {
                            image_name: full.clone(),
                            image_id,
                            size_mb: (meta.len() as f64) / 1024.0 / 1024.0,
                            created_at: chrono_now_iso(),
                            sha256: sha,
                        },
                    );
                }
                let _ = app.emit(
                    "save-progress",
                    SaveProgress {
                        current: i + 1,
                        total,
                        image: full.clone(),
                        status: "saved".into(),
                    },
                );
            }
            Err(e) => {
                failed += 1;
                let _ = app.emit(
                    "save-progress",
                    SaveProgress {
                        current: i + 1,
                        total,
                        image: full.clone(),
                        status: format!("failed|{}", e),
                    },
                );
            }
        }
    }
    let _ = save_manifest_disk(app, &manifest);

    let rotated = rotate_backups(app, settings.keep_last_backups).unwrap_or(0);

    if total > 0 {
        send_notification(
            app,
            "Save Complete",
            &format!("Saved {}, skipped {}, failed {}", saved, skipped, failed),
        );
    }
    Ok(SaveResult {
        saved,
        skipped,
        failed,
        dir: dir_str,
        rotated,
    })
}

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
    encoder
        .finish()
        .map_err(|e| format!("Gzip finish failed: {}", e))?;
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
    let mut child = docker
        .spawn()
        .map_err(|e| format!("Failed to start docker load: {}", e))?;
    let mut stdin = child.stdin.take().unwrap();
    std::io::copy(&mut decoder, &mut stdin).map_err(|e| format!("Copy failed: {}", e))?;
    drop(stdin);
    let output = child.wait_with_output().map_err(|e| e.to_string())?;
    if !output.status.success() {
        return Err(String::from_utf8_lossy(&output.stderr).to_string());
    }
    Ok(())
}

// ==================== COMMANDS: backup files ====================
#[tauri::command]
async fn list_backup_files(app: AppHandle) -> Result<Vec<BackupFile>, String> {
    let dir = backup_dir(&app)?;
    let manifest = load_manifest(&app);
    let mut files = Vec::new();
    let entries = std::fs::read_dir(&dir).map_err(|e| format!("Cannot read backup dir: {}", e))?;
    for entry in entries.flatten() {
        let path = entry.path();
        let name = path
            .file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .to_string();
        if name.starts_with('.') {
            continue;
        }
        let ext = path.extension().and_then(|e| e.to_str()).unwrap_or("");
        if ext == "gz" {
            if !name.ends_with(".tar.gz") {
                continue;
            }
        } else if ext != "tar" {
            continue;
        }
        let meta = match std::fs::metadata(&path) {
            Ok(m) => m,
            Err(_) => continue,
        };
        let size_mb = meta.len() as f64 / 1024.0 / 1024.0;
        let modified = meta
            .modified()
            .ok()
            .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
            .map(|d| d.as_secs() as i64)
            .unwrap_or(0);
        let entry = manifest.entries.get(&name);
        files.push(BackupFile {
            name: name.clone(),
            path: path.to_string_lossy().to_string(),
            size_mb,
            modified,
            image_name: entry.map(|e| e.image_name.clone()),
            image_id: entry.map(|e| e.image_id.clone()),
            sha256: entry.map(|e| {
                if e.sha256.is_empty() {
                    String::new()
                } else {
                    e.sha256.clone()
                }
            }),
        });
    }
    files.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(files)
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

async fn load_files_impl(
    app: &AppHandle,
    files: Option<Vec<String>>,
    force: bool,
) -> Result<LoadResult, String> {
    let dir = backup_dir(app)?;
    let to_load: Vec<PathBuf> = match files {
        Some(list) => list.into_iter().map(PathBuf::from).collect(),
        None => {
            let mut v: Vec<PathBuf> = std::fs::read_dir(&dir)
                .map_err(|e| format!("{}", e))?
                .flatten()
                .filter_map(|e| {
                    let p = e.path();
                    let name = p.file_name()?.to_string_lossy().to_string();
                    if name.starts_with('.') {
                        return None;
                    }
                    let ext = p.extension().and_then(|e| e.to_str()).unwrap_or("");
                    if ext == "tar" || (ext == "gz" && name.ends_with(".tar.gz")) {
                        Some(p)
                    } else {
                        None
                    }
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
    let settings = load_settings(app);
    let compare_ids = settings.compare_image_ids;
    let verify = settings.verify_checksums;
    let mut manifest = load_manifest(app);
    let mut manifest_dirty = false;

    for (i, file) in to_load.iter().enumerate() {
        let name = file
            .file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .to_string();
        let file_str = file.to_string_lossy().to_string();
        let _ = app.emit(
            "load-progress",
            LoadProgress {
                current: i + 1,
                total,
                file: name.clone(),
                status: "checking".into(),
            },
        );

        // Checksum verification / backfill
        if verify {
            if let Some(entry) = manifest.entries.get(&name) {
                if !entry.sha256.is_empty() {
                    if let Ok(current) = compute_sha256(file) {
                        if current != entry.sha256 {
                            failed += 1;
                            let msg = format!("checksum mismatch (expected {}, got {})",
                                &entry.sha256[..entry.sha256.len().min(12)],
                                &current[..current.len().min(12)]);
                            let _ = app.emit(
                                "load-progress",
                                LoadProgress {
                                    current: i + 1,
                                    total,
                                    file: name.clone(),
                                    status: format!("failed|{}", msg),
                                },
                            );
                            continue;
                        }
                    }
                } else {
                    if let Ok(current) = compute_sha256(file) {
                        if let Some(e) = manifest.entries.get_mut(&name) {
                            e.sha256 = current;
                            manifest_dirty = true;
                        }
                    }
                }
            }
        }

        let (would_load, _reason) = check_file_status(&file_str, force, compare_ids);
        if !would_load {
            skipped += 1;
            let _ = app.emit(
                "load-progress",
                LoadProgress {
                    current: i + 1,
                    total,
                    file: name.clone(),
                    status: "skipped".into(),
                },
            );
            continue;
        }
        let _ = app.emit(
            "load-progress",
            LoadProgress {
                current: i + 1,
                total,
                file: name.clone(),
                status: "loading".into(),
            },
        );
        let result = if file_str.ends_with(".tar.gz") {
            load_gzip_tar(&file_str)
        } else {
            run_docker(&["load", "-i", file_str.as_str()]).map(|_| ())
        };
        match result {
            Ok(_) => {
                loaded += 1;
                let _ = app.emit(
                    "load-progress",
                    LoadProgress {
                        current: i + 1,
                        total,
                        file: name.clone(),
                        status: "loaded".into(),
                    },
                );
            }
            Err(e) => {
                failed += 1;
                let _ = app.emit(
                    "load-progress",
                    LoadProgress {
                        current: i + 1,
                        total,
                        file: name.clone(),
                        status: format!("failed|{}", e),
                    },
                );
            }
        }
    }
    if manifest_dirty {
        let _ = save_manifest_disk(app, &manifest);
    }
    if total > 0 {
        send_notification(
            app,
            "Load Complete",
            &format!("Loaded {}, skipped {}, failed {}", loaded, skipped, failed),
        );
    }
    Ok(LoadResult {
        loaded,
        skipped,
        failed,
    })
}

#[tauri::command]
async fn delete_backup_file(app: AppHandle, path: String) -> Result<(), String> {
    let name = Path::new(&path)
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_default();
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
                manifest
                    .entries
                    .remove(&name.to_string_lossy().to_string());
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
    let r = Command::new("explorer")
        .arg(format!("/select,{}", path))
        .spawn();
    #[cfg(target_os = "macos")]
    let r = Command::new("open").args(["-R", &path]).spawn();
    #[cfg(target_os = "linux")]
    let r = Command::new("xdg-open")
        .arg(Path::new(&path).parent().unwrap_or(Path::new("/")))
        .spawn();
    r.map(|_| ()).map_err(|e| format!("{}", e))
}

// ==================== COMMANDS: settings ====================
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

// ==================== COMMANDS: registry / compare / volumes ====================
#[tauri::command]
async fn pull_from_registry(app: AppHandle, image: String) -> Result<(), String> {
    run_docker(&["pull", &image]).map(|_| ())?;
    let settings = load_settings(&app);
    if settings.auto_backup_on_pull {
        let _ = save_images_impl(&app, Some(vec![image])).await;
    }
    Ok(())
}

#[derive(Serialize, Clone)]
struct CompareResult {
    missing_local: Vec<String>,
    extra_local: Vec<String>,
    in_both: Vec<String>,
}

#[tauri::command]
async fn compare_with_manifest(
    _app: AppHandle,
    manifest_path: String,
) -> Result<CompareResult, String> {
    let content = std::fs::read_to_string(&manifest_path).map_err(|e| e.to_string())?;
    let remote: serde_json::Value = serde_json::from_str(&content).map_err(|e| e.to_string())?;

    // Parse manifest format: { "entries": { "file.tar": { "image_name": "nginx:latest" } } }
    // or flat format: { "nginx:latest": {...} }
    let mut remote_images: Vec<String> = Vec::new();
    if let Some(entries) = remote.get("entries").and_then(|e| e.as_object()) {
        for (_fname, entry) in entries {
            if let Some(name) = entry.get("image_name").and_then(|n| n.as_str()) {
                remote_images.push(name.to_string());
            }
        }
    } else if let Some(obj) = remote.as_object() {
        for key in obj.keys() {
            remote_images.push(key.clone());
        }
    }

    let local = list_images().await?;
    let local_keys: Vec<String> = local
        .iter()
        .filter(|i| i.repository != "<none>" && i.tag != "<none>")
        .map(|i| format!("{}:{}", i.repository, i.tag))
        .collect();

    let mut missing_local = Vec::new();
    let mut in_both = Vec::new();
    for r in &remote_images {
        if local_keys.contains(r) {
            in_both.push(r.clone());
        } else {
            missing_local.push(r.clone());
        }
    }

    let mut extra_local = Vec::new();
    for l in &local_keys {
        if !remote_images.contains(l) {
            extra_local.push(l.clone());
        }
    }

    Ok(CompareResult {
        missing_local,
        extra_local,
        in_both,
    })
}
#[tauri::command]
async fn list_volumes() -> Result<Vec<String>, String> {
    let out = run_docker(&["volume", "ls", "--format", "{{.Name}}"])?;
    Ok(out
        .lines()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect())
}

#[derive(Serialize, Clone)]
pub struct VolumeInfo {
    pub name: String,
    pub driver: String,
    pub mountpoint: String,
    pub size: String,
}

// ==================== COMMANDS: extended volumes ====================
fn get_volume_sizes() -> HashMap<String, String> {
    let mut sizes = HashMap::new();
    if let Ok(out) = run_docker(&["system", "df", "-v"]) {
        let mut in_volumes = false;
        for line in out.lines() {
            let trimmed = line.trim();
            if trimmed.starts_with("Local Volumes space usage") {
                in_volumes = true;
                continue;
            }
            if in_volumes {
                if trimmed.is_empty() {
                    continue;
                }
                if trimmed.contains("space usage") {
                    break;
                }
                if trimmed.starts_with("VOLUME NAME") {
                    continue;
                }
                let parts: Vec<&str> = trimmed.split_whitespace().collect();
                if parts.len() >= 3 {
                    let name = parts[0].to_string();
                    let size = parts[2..].join(" ");
                    sizes.insert(name, size);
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
        for v in &volumes {
            args.push(&v.name);
        }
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
        if let Some(size) = sizes.get(&vol.name) {
            vol.size = size.clone();
        }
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

// ==================== VOLUME BACKUP HELPERS ====================

struct TempDockerContainer {
    name: String,
}

impl Drop for TempDockerContainer {
    fn drop(&mut self) {
        let _ = run_docker(&["rm", "-f", &self.name]);
    }
}

struct TempBackupDir {
    path: PathBuf,
}

impl Drop for TempBackupDir {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.path);
    }
}

// Find an image that is already available locally.
// No image will be downloaded.
fn get_local_helper_image() -> Result<String, String> {
    let output = run_docker(&["image", "ls", "-q"])?;

    output
        .lines()
        .map(str::trim)
        .find(|id| !id.is_empty())
        .map(String::from)
        .ok_or_else(|| {
            "No local Docker image found. At least one local image is required \
             to create a temporary container.".to_string()
        })
}

// Create a unique temporary directory on the host.
fn create_temp_backup_dir(prefix: &str) -> Result<TempBackupDir, String> {
    let timestamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|e| e.to_string())?
        .as_nanos();

    let path = std::env::temp_dir()
        .join(format!("{}-{}", prefix, timestamp));

    std::fs::create_dir_all(&path)
        .map_err(|e| format!("Cannot create temporary directory: {}", e))?;

    Ok(TempBackupDir { path })
}

// Create a temporary container with the requested volume mounted.
// The container is NOT started.
fn create_volume_container(
    volume: &str,
    read_only: bool,
) -> Result<TempDockerContainer, String> {

    let image = get_local_helper_image()?;

    let timestamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|e| e.to_string())?
        .as_nanos();

    let container_name = format!("tauri-volume-backup-{}", timestamp);

    let mount = if read_only {
        format!(
            "type=volume,source={},target=/volume,readonly",
            volume
        )
    } else {
        format!(
            "type=volume,source={},target=/volume",
            volume
        )
    };

    run_docker(&[
        "create",
        "--name",
        &container_name,
        "--mount",
        &mount,
        &image,
    ])?;

    Ok(TempDockerContainer {
        name: container_name,
    })
}

// Execute the host tar command.
fn run_tar_command(args: &[String]) -> Result<(), String> {
    let mut cmd = Command::new("tar");

    cmd.args(args);

    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);

    let output = cmd.output().map_err(|e| {
        format!("Failed to execute tar command: {}", e)
    })?;

    if !output.status.success() {
        return Err(format!(
            "Tar command failed: {}",
            String::from_utf8_lossy(&output.stderr)
        ));
    }

    Ok(())
}


// ==================== COMMANDS: volume backup ====================

#[tauri::command]
async fn backup_volume(
    app: AppHandle,
    volume: String,
    compress: Option<bool>,
) -> Result<SaveResult, String> {

    let compress = compress.unwrap_or(true);

    let ext = if compress {
        ".tar.gz"
    } else {
        ".tar"
    };

    // 1. Check volume
    if run_docker(&["volume", "inspect", &volume]).is_err() {
        return Ok(SaveResult {
            saved: 0,
            skipped: 0,
            failed: 1,
            dir: format!("Volume '{}' does not exist", volume),
            rotated: 0,
        });
    }

    // 2. Get backup destination
    let dir = backup_dir(&app)?;

    let fname = format!(
        "volume_{}{}",
        sanitize_filename(&volume),
        ext
    );

    let fpath = dir.join(&fname);

    // 3. Skip if backup already exists
    if fpath.exists() {
        return Ok(SaveResult {
            saved: 0,
            skipped: 1,
            failed: 0,
            dir: dir.to_string_lossy().to_string(),
            rotated: 0,
        });
    }

    // 4. Perform backup
    let backup_result = (|| -> Result<(), String> {

        // Create temporary host directory
        let temp_dir = create_temp_backup_dir("tauri-volume-backup")?;

        // Create temporary container with readonly volume
        let container = create_volume_container(&volume, true)?;

        // Copy volume contents to host
        let source = format!("{}:/volume/.", container.name);

        let staging_path =
            temp_dir.path.to_string_lossy().to_string();

        run_docker(&[
            "cp",
            &source,
            &staging_path,
        ])?;

        // Create tar archive on host
        let archive_path =
            fpath.to_string_lossy().to_string();

        let tar_args = if compress {
            vec![
                "-czf".to_string(),
                archive_path,
                "-C".to_string(),
                staging_path,
                ".".to_string(),
            ]
        } else {
            vec![
                "-cf".to_string(),
                archive_path,
                "-C".to_string(),
                staging_path,
                ".".to_string(),
            ]
        };

        if let Err(e) = run_tar_command(&tar_args) {
            let _ = std::fs::remove_file(&fpath);
            return Err(e);
        }

        // Temporary container and directory
        // are automatically removed here.

        Ok(())
    })();

    // 5. Handle result
    match backup_result {
        Ok(_) => {
            send_notification(
                &app,
                "Volume Backup",
                &format!("Volume {} backed up successfully", volume),
            );

            Ok(SaveResult {
                saved: 1,
                skipped: 0,
                failed: 0,
                dir: dir.to_string_lossy().to_string(),
                rotated: 0,
            })
        }

        Err(e) => {
            let _ = std::fs::remove_file(&fpath);

            Ok(SaveResult {
                saved: 0,
                skipped: 0,
                failed: 1,
                dir: e,
                rotated: 0,
            })
        }
    }
}


// ==================== COMMANDS: volume restore ====================

#[tauri::command]
async fn restore_volume(
    volume: String,
    path: String,
) -> Result<(), String> {

    // 1. Check volume
    if run_docker(&["volume", "inspect", &volume]).is_err() {
        return Err(format!(
            "Volume '{}' does not exist. Create it first.",
            volume
        ));
    }

    // 2. Check backup file
    let backup_path = Path::new(&path);

    if !backup_path.exists() {
        return Err(format!(
            "Backup file not found: {}",
            path
        ));
    }

    let fname = backup_path
        .file_name()
        .ok_or("Invalid backup file path")?
        .to_string_lossy()
        .to_string();

    let compressed = fname.ends_with(".tar.gz");

    if !compressed && !fname.ends_with(".tar") {
        return Err("Unsupported backup format".to_string());
    }

    // 3. Restore
    let restore_result = (|| -> Result<(), String> {

        // Create temporary directory
        let temp_dir = create_temp_backup_dir("tauri-volume-restore")?;

        let staging_path =
            temp_dir.path.to_string_lossy().to_string();

        // Extract archive on host
        let archive_path =
            backup_path.to_string_lossy().to_string();

        let tar_args = if compressed {
            vec![
                "-xzf".to_string(),
                archive_path,
                "-C".to_string(),
                staging_path.clone(),
            ]
        } else {
            vec![
                "-xf".to_string(),
                archive_path,
                "-C".to_string(),
                staging_path.clone(),
            ]
        };

        run_tar_command(&tar_args)?;

        // Create temporary container with writable volume
        let container = create_volume_container(&volume, false)?;

        // Copy extracted files into Docker volume
        let source = format!(
            "{}{}.",
            staging_path,
            std::path::MAIN_SEPARATOR
        );

        let destination = format!(
            "{}:/volume",
            container.name
        );

        run_docker(&[
            "cp",
            &source,
            &destination,
        ])?;

        Ok(())
    })();

    restore_result
}




// ==================== COMMANDS: log ====================
#[tauri::command]
async fn append_user_log(app: AppHandle, kind: String, message: String) -> Result<(), String> {
    append_log_file(&app, &kind, &message);
    Ok(())
}

#[tauri::command]
async fn read_recent_logs(app: AppHandle, limit: usize) -> Result<Vec<LogLine>, String> {
    let dir = match log_dir(&app) {
        Ok(d) => d,
        Err(_) => return Ok(vec![]),
    };
    let mut files: Vec<PathBuf> = std::fs::read_dir(&dir)
        .map_err(|e| format!("{}", e))?
        .flatten()
        .map(|e| e.path())
        .filter(|p| p.extension().and_then(|e| e.to_str()) == Some("log"))
        .collect();
    files.sort();
    let mut all_lines: Vec<LogLine> = Vec::new();
    for file in files.iter().rev() {
        if all_lines.len() >= limit {
            break;
        }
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
                    if ts > max_ts {
                        max_ts = ts;
                    }
                }
            }
        }
    }
    Ok(if max_ts > 0 { Some(max_ts) } else { None })
}

// ==================== COMMANDS: disk usage ====================
#[tauri::command]
async fn get_disk_usage() -> Result<Vec<DiskUsageRow>, String> {
    let out = run_docker(&["system", "df", "--format", "{{json .}}"])?;
    let mut rows = Vec::new();
    for line in out.lines() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let v: serde_json::Value = match serde_json::from_str(line) {
            Ok(v) => v,
            Err(_) => continue,
        };
        rows.push(DiskUsageRow {
            kind: v.get("Type").and_then(|x| x.as_str()).unwrap_or("").to_string(),
            total_count: v
                .get("TotalCount")
                .and_then(|x| x.as_str())
                .and_then(|s| s.parse().ok())
                .unwrap_or(0),
            active: v
                .get("Active")
                .and_then(|x| x.as_str())
                .and_then(|s| s.parse().ok())
                .unwrap_or(0),
            size: v.get("Size").and_then(|x| x.as_str()).unwrap_or("").to_string(),
            reclaimable: v
                .get("Reclaimable")
                .and_then(|x| x.as_str())
                .unwrap_or("")
                .to_string(),
        });
    }
    Ok(rows)
}

// ==================== COMMANDS: prune ====================
#[tauri::command]
async fn prune_dangling() -> Result<PruneResult, String> {
    let out = run_docker(&["image", "prune", "-f"])?;
    let reclaimed = out
        .lines()
        .find(|l| l.to_lowercase().contains("total reclaimed space"))
        .and_then(|l| l.split(':').nth(1))
        .map(|s| s.trim().to_string())
        .unwrap_or_else(|| "0B".to_string());
    Ok(PruneResult {
        reclaimed,
        output: out,
    })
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
                if !s.is_empty() && !images.contains(&s) {
                    images.push(s);
                }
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
    profiles.push(Profile {
        name,
        images,
        created_at: chrono_now_iso(),
    });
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

// ==================== TRAY ====================
fn create_tray(app: &AppHandle) -> Result<(), Box<dyn std::error::Error>> {
    let show = MenuItem::with_id(app, "show", "Show Window", true, None::<&str>)?;
    let save = MenuItem::with_id(app, "save", "Save All Now", true, None::<&str>)?;
    let sep = PredefinedMenuItem::separator(app)?;
    let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show, &save, &sep, &quit])?;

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
            "save" => {
                let app = app.clone();
                tauri::async_runtime::spawn(async move {
                    let _ = save_images_impl(&app, None).await;
                });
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
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec!["--autostart"]),
        ))
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .manage(AutoBackupState {
            last_run: Mutex::new(None),
        })
        .manage(TrayHintState {
            shown: Mutex::new(false),
        })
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
                        if !*shown {
                            *shown = true;
                            true
                        } else {
                            false
                        }
                    };
                    if should_notify {
                        send_notification(
                            app,
                            "Docker Backup Manager",
                            "App minimized to system tray. Right-click the tray icon to quit.",
                        );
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
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}