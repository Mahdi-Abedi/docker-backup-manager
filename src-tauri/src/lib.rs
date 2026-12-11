use flate2::read::GzDecoder;
use flate2::write::GzEncoder;
use flate2::Compression as GzCompression;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Command, Output};
use std::sync::Mutex;
use std::time::{Duration, SystemTime};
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
}

#[derive(Serialize, Clone)]
struct LoadResult {
    loaded: usize,
    skipped: usize,
    failed: usize,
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
}

#[derive(Serialize, Deserialize, Clone)]
pub struct Settings {
    pub backup_dir: String,
    pub auto_backup_enabled: bool,
    pub auto_backup_interval_minutes: u64,
    pub compress_backups: bool,
    pub compare_image_ids: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            backup_dir: String::new(),
            auto_backup_enabled: false,
            auto_backup_interval_minutes: 1440,
            compress_backups: false,
            compare_image_ids: true,
        }
    }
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

// ==================== AUTO BACKUP ====================
struct AutoBackupState {
    last_run: Mutex<Option<SystemTime>>,
}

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

// ==================== COMMANDS ====================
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
    if total == 0 {
        return Ok(SaveResult { saved, skipped, failed, dir: dir_str });
    }
    let compress = load_settings(app).compress_backups;
    let mut manifest = load_manifest(app);

    for (i, img) in to_save.iter().enumerate() {
        let full = format!("{}:{}", img.repository, img.tag);
        let ext = if compress { ".tar.gz" } else { ".tar" };
        let fname = format!("{}{}", sanitize_filename(&full), ext);
        let fpath = dir.join(&fname);
        let fpath_str = fpath.to_string_lossy().to_string();

        let _ = app.emit("save-progress", SaveProgress {
            current: i + 1, total, image: full.clone(), status: "checking".into(),
        });
        if fpath.exists() {
            skipped += 1;
            let _ = app.emit("save-progress", SaveProgress {
                current: i + 1, total, image: full.clone(), status: "skipped".into(),
            });
            continue;
        }
        let _ = app.emit("save-progress", SaveProgress {
            current: i + 1, total, image: full.clone(), status: "saving".into(),
        });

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
                    manifest.entries.insert(
                        fname.clone(),
                        ManifestEntry {
                            image_name: full.clone(),
                            image_id,
                            size_mb: (meta.len() as f64) / 1024.0 / 1024.0,
                            created_at: chrono_now(),
                        },
                    );
                }
                let _ = app.emit("save-progress", SaveProgress {
                    current: i + 1, total, image: full.clone(), status: "saved".into(),
                });
            }
            Err(e) => {
                failed += 1;
                let _ = app.emit("save-progress", SaveProgress {
                    current: i + 1, total, image: full.clone(), status: format!("failed|{}", e),
                });
            }
        }
    }
    let _ = save_manifest_disk(app, &manifest);
    if total > 0 {
        send_notification(
            app,
            "Save Complete",
            &format!("Saved {} images, skipped {}, failed {}", saved, skipped, failed),
        );
    }
    Ok(SaveResult { saved, skipped, failed, dir: dir_str })
}

fn chrono_now() -> String {
    let now = SystemTime::now().duration_since(SystemTime::UNIX_EPOCH).unwrap_or_default();
    format!("{}", now.as_secs())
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

#[tauri::command]
async fn list_backup_files(app: AppHandle) -> Result<Vec<BackupFile>, String> {
    let dir = backup_dir(&app)?;
    let manifest = load_manifest(&app);
    let mut files = Vec::new();
    let entries = std::fs::read_dir(&dir).map_err(|e| format!("Cannot read backup dir: {}", e))?;
    for entry in entries.flatten() {
        let path = entry.path();
        let name = path.file_name().unwrap_or_default().to_string_lossy().to_string();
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
    let compare_ids = load_settings(app).compare_image_ids;

    for (i, file) in to_load.iter().enumerate() {
        let name = file.file_name().unwrap_or_default().to_string_lossy().to_string();
        let file_str = file.to_string_lossy().to_string();
        let _ = app.emit("load-progress", LoadProgress {
            current: i + 1, total, file: name.clone(), status: "checking".into(),
        });
        if !force {
            let tags = get_tar_tags(&file_str);
            let all_exist = !tags.is_empty() && tags.iter().all(|t| check_image_exists(t));
            if all_exist {
                if compare_ids {
                    let tar_ids = get_tar_image_ids(&file_str);
                    let all_ids_match = !tar_ids.is_empty()
                        && tar_ids.iter().all(|id| check_image_exists(id));
                    if all_ids_match {
                        skipped += 1;
                        let _ = app.emit("load-progress", LoadProgress {
                            current: i + 1, total, file: name.clone(), status: "skipped".into(),
                        });
                        continue;
                    }
                } else {
                    skipped += 1;
                    let _ = app.emit("load-progress", LoadProgress {
                        current: i + 1, total, file: name.clone(), status: "skipped".into(),
                    });
                    continue;
                }
            }
        }
        let _ = app.emit("load-progress", LoadProgress {
            current: i + 1, total, file: name.clone(), status: "loading".into(),
        });
        let result = if file_str.ends_with(".tar.gz") {
            load_gzip_tar(&file_str)
        } else {
            run_docker(&["load", "-i", file_str.as_str()]).map(|_| ())
        };
        match result {
            Ok(_) => {
                loaded += 1;
                let _ = app.emit("load-progress", LoadProgress {
                    current: i + 1, total, file: name.clone(), status: "loaded".into(),
                });
            }
            Err(e) => {
                failed += 1;
                let _ = app.emit("load-progress", LoadProgress {
                    current: i + 1, total, file: name.clone(), status: format!("failed|{}", e),
                });
            }
        }
    }
    if total > 0 {
        send_notification(
            app,
            "Load Complete",
            &format!("Loaded {}, skipped {}, failed {}", loaded, skipped, failed),
        );
    }
    Ok(LoadResult { loaded, skipped, failed })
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
    let r = Command::new("xdg-open")
        .arg(Path::new(&path).parent().unwrap_or(Path::new("/")))
        .spawn();
    r.map(|_| ()).map_err(|e| format!("{}", e))
}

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

#[tauri::command]
async fn pull_from_registry(image: String) -> Result<(), String> {
    run_docker(&["pull", &image]).map(|_| ())
}

#[tauri::command]
async fn compare_with_manifest(_app: AppHandle, manifest_path: String) -> Result<Vec<String>, String> {
    let content = std::fs::read_to_string(&manifest_path).map_err(|e| e.to_string())?;
    let remote: serde_json::Value = serde_json::from_str(&content).map_err(|e| e.to_string())?;
    let local = list_images().await?;
    let local_keys: Vec<String> = local
        .iter()
        .map(|i| format!("{}:{}", i.repository, i.tag))
        .collect();
    let mut diff = Vec::new();
    if let Some(obj) = remote.as_object() {
        for (k, _) in obj {
            if !local_keys.contains(k) {
                diff.push(k.clone());
            }
        }
    }
    Ok(diff)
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

#[tauri::command]
async fn backup_volume(app: AppHandle, volume: String) -> Result<SaveResult, String> {
    let dir = backup_dir(&app)?;
    let fname = format!("volume_{}.tar.gz", sanitize_filename(&volume));
    let fpath = dir.join(&fname);
    if fpath.exists() {
        return Ok(SaveResult { saved: 0, skipped: 1, failed: 0, dir: dir.to_string_lossy().to_string() });
    }
    let dir_mount = format!("{}:/backup", dir.to_string_lossy());
    let vol_mount = format!("{}:/volume", volume);
    let target = format!("/backup/{}", fname);
    let out = run_docker(&[
        "run", "--rm",
        "-v", &vol_mount,
        "-v", &dir_mount,
        "alpine", "tar", "czf", &target, "-C", "/volume", ".",
    ]);
    match out {
        Ok(_) => {
            send_notification(&app, "Volume Backup", &format!("Volume {} backed up", volume));
            Ok(SaveResult { saved: 1, skipped: 0, failed: 0, dir: dir.to_string_lossy().to_string() })
        }
        Err(e) => Ok(SaveResult { saved: 0, skipped: 0, failed: 1, dir: e }),
    }
}

#[tauri::command]
async fn restore_volume(volume: String, path: String) -> Result<(), String> {
    let dir = Path::new(&path).parent().unwrap().to_string_lossy().to_string();
    let fname = Path::new(&path).file_name().unwrap().to_string_lossy().to_string();
    run_docker(&[
        "run", "--rm",
        "-v", &format!("{}:/volume", volume),
        "-v", &format!("{}:/backup", dir),
        "alpine", "tar", "xzf", &format!("/backup/{}", fname), "-C", "/volume",
    ])?;
    Ok(())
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
        .manage(AutoBackupState { last_run: Mutex::new(None) })
        .setup(|app| {
            create_tray(&app.handle())?;
            spawn_auto_backup(app.handle().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            list_images,
            get_backup_dir,
            set_backup_dir,
            get_settings,
            update_settings,
            get_backup_manifest,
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
            backup_volume,
            restore_volume,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}