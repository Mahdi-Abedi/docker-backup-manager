import type {ReactNode} from "react";
import {useCallback, useEffect, useMemo, useRef, useState} from "react";
import {invoke} from "@tauri-apps/api/core";
import {listen, UnlistenFn} from "@tauri-apps/api/event";
import {useTranslation} from "react-i18next";
import {getLangMeta, isRTL, LANGS} from "./i18n";
import {open, save} from "@tauri-apps/plugin-dialog";
import {getCurrentWebview} from "@tauri-apps/api/webview";
import {
    AlertTriangle,
    ChevronDown,
    ChevronUp,
    CloudDownload,
    Download,
    Eraser,
    Eye,
    FileText,
    FolderOpen,
    GitCompare,
    Globe,
    HardDrive,
    Layers,
    LayoutDashboard,
    Moon,
    MoreVertical,
    Package,
    RefreshCw,
    Save,
    Search,
    SearchX,
    Settings as SettingsIcon,
    Sun,
    Terminal,
    Trash2,
    X,
} from "lucide-react";
import "./App.css";

// ==================== INTERFACES ====================
interface ImageInfo {
    repository: string;
    tag: string;
    id: string;
    size: string;
}

interface BackupFile {
    name: string;
    path: string;
    size_mb: number;
    modified: number;
    image_name: string | null;
    image_id: string | null;
    sha256: string | null;
}

interface VolumeInfo {
    name: string;
    driver: string;
    mountpoint: string;
    size: string;
}

interface Settings {
    backup_dir: string;
    auto_backup_enabled: boolean;
    auto_backup_interval_minutes: number;
    compress_backups: boolean;
    compare_image_ids: boolean;
    confirm_load: boolean;
    keep_last_backups: number;
    stale_hours: number;
    close_to_tray: boolean;
    verify_checksums: boolean;
    auto_backup_on_pull: boolean;
}

interface SaveProgress {
    current: number;
    total: number;
    image: string;
    status: string;
}

interface LoadProgress {
    current: number;
    total: number;
    file: string;
    status: string;
}

interface SaveResult {
    saved: number;
    skipped: number;
    failed: number;
    dir: string;
    rotated: number;
}

interface LoadResult {
    loaded: number;
    skipped: number;
    failed: number;
}

interface PreviewItem {
    name: string;
    action: string;
    reason: string | null;
}

interface LogLine {
    time: string;
    kind: string;
    message: string;
}

interface DiskUsageRow {
    kind: string;
    total_count: number;
    active: number;
    size: string;
    reclaimable: string;
}

interface Profile {
    name: string;
    images: string[];
    created_at: string;
}

interface PruneResult {
    reclaimed: string;
    output: string;
}

interface CompareResult {
    missing_local: string[];
    extra_local: string[];
    in_both: string[];
}

interface ComposeItem {
    name: string;
    dockerMatch: string | null;
}

type LogKind = "info" | "success" | "warn" | "error";

interface LogEntry {
    time: string;
    kind: LogKind;
    text: string;
}

type Tab = "images" | "backups" | "volumes" | "settings";
type BusyOp = "save" | "load" | "volume" | "pull" | "compare" | "prune" | null;

interface Toast {
    id: number;
    kind: "success" | "error" | "warn" | "info";
    message: string;
}

interface ConfirmState {
    title: string;
    message: string;
    onConfirm: () => void;
}

interface PreviewState {
    title: string;
    items: PreviewItem[];
    onConfirm: () => void;
}

interface ContextMenuState {
    x: number;
    y: number;
    items: { label: string; onClick: () => void; danger?: boolean }[];
}

type ImageSortField = "repository" | "tag" | "id" | "size";
type BackupSortField = "image_name" | "name" | "size_mb" | "modified";
type SortState<F> = { field: F; dir: "asc" | "desc"; };

interface CmdItem {
    id: string;
    label: string;
    icon: React.ComponentType<{ size?: number; className?: string }>;
    action: () => void;
    keywords: string;
    disabled?: boolean;
}

// ==================== HELPERS ====================
function matchToLocal(name: string, dockerImages: ImageInfo[]): string | null {
    if (!name) return null;
    if (dockerImages.some((d) => `${d.repository}:${d.tag}` === name)) return name;
    if (!name.includes(":")) {
        const withLatest = `${name}:latest`;
        if (dockerImages.some((d) => `${d.repository}:${d.tag}` === withLatest)) return withLatest;
        const any = dockerImages.find((d) => d.repository === name);
        if (any) return `${any.repository}:${any.tag}`;
    }
    return null;
}

function EmptyState({iconNode, title, hint, actionLabel, onAction}: {
    iconNode: ReactNode;
    title: string;
    hint?: string;
    actionLabel?: string;
    onAction?: () => void;
}) {
    return (
        <div className="empty-state">
            <div className="empty-icon">{iconNode}</div>
            <div className="empty-title">{title}</div>
            {hint && <div className="empty-hint">{hint}</div>}
            {actionLabel && onAction && (
                <button className="btn btn-primary" onClick={onAction} style={{marginTop: 8}}>
                    {actionLabel}
                </button>
            )}
        </div>
    );
}

function Toggle({value, onChange}: { value: boolean; onChange: (v: boolean) => void }) {
    return (
        <button
            type="button"
            className={`toggle ${value ? "on" : ""}`}
            onClick={() => onChange(!value)}
            role="switch"
            aria-checked={value}
        />
    );
}

function SkeletonRows({cols, count = 6}: { cols: number; count?: number }) {
    const widths = ["w-60", "w-40", "w-20", "w-20", "w-20", "w-40"];
    return (
        <>
            {Array.from({length: count}).map((_, i) => (
                <tr key={i} className="skeleton-row">
                    {Array.from({length: cols}).map((__, j) => (
                        <td key={j}>
                            <div className={`skeleton-cell ${widths[j] || "w-40"}`}/>
                        </td>
                    ))}
                </tr>
            ))}
        </>
    );
}

function App() {
    const {t, i18n} = useTranslation();

    // Core
    const [tab, setTab] = useState<Tab>("images");
    const [images, setImages] = useState<ImageInfo[]>([]);
    const [backups, setBackups] = useState<BackupFile[]>([]);
    const [volumes, setVolumes] = useState<VolumeInfo[]>([]);
    const [selectedImages, setSelectedImages] = useState<Set<string>>(new Set());
    const [selectedBackups, setSelectedBackups] = useState<Set<string>>(new Set());
    const [loading, setLoading] = useState(false);
    const [busyOp, setBusyOp] = useState<BusyOp>(null);
    const [error, setError] = useState<string | null>(null);
    const [progress, setProgress] = useState({current: 0, total: 0});
    const [logs, setLogs] = useState<LogEntry[]>([]);
    const [searchQuery, setSearchQuery] = useState("");
    const [darkMode, setDarkMode] = useState<boolean>(() => localStorage.getItem("dbm-theme") === "dark");
    const [settings, setSettings] = useState<Settings | null>(null);
    const [settingsDraft, setSettingsDraft] = useState<Settings | null>(null);
    const [toasts, setToasts] = useState<Toast[]>([]);
    const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
    const [previewState, setPreviewState] = useState<PreviewState | null>(null);
    const [ctxMenu, setCtxMenu] = useState<ContextMenuState | null>(null);
    const [lastBackupTs, setLastBackupTs] = useState<number>(0);
    const [imageSort, setImageSort] = useState<SortState<ImageSortField>>({field: "repository", dir: "asc"});
    const [backupSort, setBackupSort] = useState<SortState<BackupSortField>>({field: "name", dir: "asc"});

    // Phase C
    const [showDiskUsage, setShowDiskUsage] = useState(false);
    const [diskUsage, setDiskUsage] = useState<DiskUsageRow[]>([]);
    const [showCompose, setShowCompose] = useState(false);
    const [composeImages, setComposeImages] = useState<ComposeItem[]>([]);
    const [composeSelected, setComposeSelected] = useState<Set<string>>(new Set());
    const [showProfiles, setShowProfiles] = useState(false);
    const [profiles, setProfiles] = useState<Profile[]>([]);
    const [newProfileName, setNewProfileName] = useState("");
    const [compareResult, setCompareResult] = useState<CompareResult | null>(null);

    // Phase D
    const [showDashboard, setShowDashboard] = useState(false);
    const [dockerContext, setDockerContext] = useState<string>("");
    const [contextBannerDismissed, setContextBannerDismissed] = useState(false);

    // Menus
    const [showMainMenu, setShowMainMenu] = useState(false);
    const [showActionsMenu, setShowActionsMenu] = useState(false);
    const [showLangMenu, setShowLangMenu] = useState(false);

    // Session 2: Activity drawer
    const [logDrawerOpen, setLogDrawerOpen] = useState(false);
    const [newLogCount, setNewLogCount] = useState(0);
    const logDrawerOpenRef = useRef(false);
    useEffect(() => {
        logDrawerOpenRef.current = logDrawerOpen;
    }, [logDrawerOpen]);

    // Session 2: Command palette
    const [showCommandPalette, setShowCommandPalette] = useState(false);
    const [commandQuery, setCommandQuery] = useState("");
    const [commandIndex, setCommandIndex] = useState(0);

    const toastIdRef = useRef(0);
    const searchRef = useRef<HTMLInputElement>(null);

    // ==================== TOAST ====================
    const showToast = useCallback((kind: Toast["kind"], message: string, duration = 3500) => {
        const id = ++toastIdRef.current;
        setToasts((prev) => [...prev, {id, kind, message}]);
        setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), duration);
    }, []);

    // ==================== i18n / theme ====================
    useEffect(() => {
        const dir = isRTL(i18n.language) ? "rtl" : "ltr";
        document.documentElement.setAttribute("dir", dir);
        document.documentElement.setAttribute("lang", i18n.language);
    }, [i18n.language]);

    useEffect(() => {
        document.documentElement.setAttribute("data-theme", darkMode ? "dark" : "light");
        localStorage.setItem("dbm-theme", darkMode ? "dark" : "light");
    }, [darkMode]);

    // ==================== LOG ====================
    const addLog = useCallback((kind: LogKind, text: string) => {
        const time = new Date().toLocaleTimeString("en-GB", {hour12: false});
        setLogs((prev) => [...prev, {time, kind, text}].slice(-500));
        const fileKind = kind === "success" ? "info" : kind;
        invoke("append_user_log", {kind: fileKind, message: text}).catch(() => {
        });
        if (!logDrawerOpenRef.current) {
            setNewLogCount((c) => c + 1);
        }
    }, []);

    const translateError = useCallback((msg: string): string => {
        if (msg.includes("Docker is not running")) return t("errors.dockerNotRunning");
        if (msg.includes("Docker CLI not found")) return t("errors.dockerNotFound");
        if (msg.includes("Permission denied") || msg.includes("access is denied")) return t("errors.permissionDenied");
        return msg;
    }, [t]);

    // ==================== LOADERS ====================
    const loadImages = async () => {
        setLoading(true);
        setError(null);
        try {
            const imgs = await invoke<ImageInfo[]>("list_images");
            setImages(imgs);
            const validKeys = new Set(imgs.map((i) => `${i.repository}:${i.tag}`));
            setSelectedImages((prev) => {
                const n = new Set<string>();
                prev.forEach((k) => {
                    if (validKeys.has(k)) n.add(k);
                });
                return n;
            });
        } catch (e) {
            const msg = translateError(String(e));
            setError(msg);
            addLog("error", msg.split("\n")[0]);
        } finally {
            setLoading(false);
        }
    };

    const loadBackups = async () => {
        try {
            const b = await invoke<BackupFile[]>("list_backup_files");
            setBackups(b);
            try {
                setLastBackupTs((await invoke<number | null>("get_last_backup_info")) ?? 0);
            } catch {
            }
        } catch (e) {
            console.error(e);
        }
    };

    const loadVolumes = async () => {
        try {
            setVolumes(await invoke<VolumeInfo[]>("list_volumes_details"));
        } catch (e) {
            console.error(e);
        }
    };

    const loadSettingsFn = async () => {
        try {
            const s = await invoke<Settings>("get_settings");
            setSettings(s);
            setSettingsDraft(s);
        } catch (e) {
            console.error(e);
        }
    };

    const loadRecentLogs = async () => {
        try {
            const lines = await invoke<LogLine[]>("read_recent_logs", {limit: 200});
            const entries: LogEntry[] = lines.map((l) => ({
                time: l.time.split(" ")[1] || l.time,
                kind: (["info", "warn", "error"].includes(l.kind) ? l.kind : "info") as LogKind,
                text: l.message,
            }));
            if (entries.length > 0) setLogs(entries);
        } catch (e) {
            console.error(e);
        }
    };

    const loadDockerContext = async () => {
        try {
            setDockerContext(await invoke<string>("get_docker_context"));
        } catch {
        }
    };

    const refreshAll = async () => {
        await Promise.all([loadImages(), loadBackups(), loadVolumes()]);
        loadDockerContext();
    };

    useEffect(() => {
        refreshAll();
        loadSettingsFn();
        loadRecentLogs();
        loadDockerContext();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        const id = setInterval(async () => {
            try {
                setLastBackupTs((await invoke<number | null>("get_last_backup_info")) ?? 0);
            } catch {
            }
        }, 60000);
        return () => clearInterval(id);
    }, []);

    // ==================== LISTENERS ====================
    useEffect(() => {
        let un: UnlistenFn | undefined;
        let cancelled = false;
        (async () => {
            un = await listen<SaveProgress>("save-progress", (evt) => {
                const p = evt.payload;
                setProgress({current: p.current, total: p.total});
                if (p.status === "saving") addLog("info", t("log.saving", {image: p.image}));
                else if (p.status === "saved") addLog("success", t("log.saved", {image: p.image}));
                else if (p.status === "skipped") addLog("warn", t("log.skippedExists", {image: p.image}));
                else if (p.status.startsWith("failed|"))
                    addLog("error", t("log.saveFailed", {
                        image: p.image,
                        error: translateError(p.status.slice(7)).split("\n")[0]
                    }));
            });
            if (cancelled) {
                un();
                un = undefined;
            }
        })();
        return () => {
            cancelled = true;
            un?.();
        };
    }, [addLog, t, translateError]);

    useEffect(() => {
        let un: UnlistenFn | undefined;
        let cancelled = false;
        (async () => {
            un = await listen<LoadProgress>("load-progress", (evt) => {
                const p = evt.payload;
                setProgress({current: p.current, total: p.total});
                if (p.status === "loading") addLog("info", t("log.loading", {file: p.file}));
                else if (p.status === "loaded") addLog("success", t("log.loaded", {file: p.file}));
                else if (p.status === "skipped") addLog("warn", t("log.skippedLoaded", {file: p.file}));
                else if (p.status.startsWith("failed|"))
                    addLog("error", t("log.loadFailed", {
                        file: p.file,
                        error: translateError(p.status.slice(7)).split("\n")[0]
                    }));
            });
            if (cancelled) {
                un();
                un = undefined;
            }
        })();
        return () => {
            cancelled = true;
            un?.();
        };
    }, [addLog, t, translateError]);

    useEffect(() => {
        let un: UnlistenFn | undefined;
        let cancelled = false;
        (async () => {
            un = await listen("auto-backup-finished", () => {
                addLog("success", "Auto backup finished");
                showToast("success", "Auto backup finished");
                refreshAll();
            });
            if (cancelled) {
                un();
                un = undefined;
            }
        })();
        return () => {
            cancelled = true;
            un?.();
        };
    }, [addLog, showToast]);

    useEffect(() => {
        let unlisten: UnlistenFn | undefined;
        let cancelled = false;
        (async () => {
            const webview = getCurrentWebview();
            unlisten = await webview.onDragDropEvent((event) => {
                if (event.payload.type === "drop") {
                    const paths = event.payload.paths.filter((p) => p.endsWith(".tar") || p.endsWith(".tar.gz"));
                    if (paths.length === 0) return;
                    addLog("info", `Dropped ${paths.length} file(s)`);
                    (async () => {
                        let ok = 0;
                        for (const p of paths) {
                            try {
                                await invoke("load_single_file", {path: p});
                                ok++;
                            } catch (e) {
                                addLog("error", String(e).split("\n")[0]);
                            }
                        }
                        if (ok > 0) showToast("success", `Loaded ${ok} file(s)`);
                        await loadImages();
                    })();
                }
            });
            if (cancelled) {
                unlisten();
                unlisten = undefined;
            }
        })();
        return () => {
            cancelled = true;
            unlisten?.();
        };
    }, [addLog, showToast]);

    // Close dropdowns on outside click
    useEffect(() => {
        if (!showMainMenu && !showActionsMenu && !showLangMenu) return;
        const close = () => {
            setShowMainMenu(false);
            setShowActionsMenu(false);
            setShowLangMenu(false);
        };
        window.addEventListener("click", close);
        return () => window.removeEventListener("click", close);
    }, [showMainMenu, showActionsMenu, showLangMenu]);

    // ==================== SAVE / LOAD ====================
    const runSaveAll = async (imagesList: string[] | null) => {
        setBusyOp("save");
        setProgress({current: 0, total: imagesList?.length ?? images.length});
        addLog("info", imagesList ? t("log.saveSelectedStart", {count: imagesList.length}) : t("log.saveAllStart"));
        try {
            const r = imagesList
                ? await invoke<SaveResult>("save_selected_images", {images: imagesList})
                : await invoke<SaveResult>("save_all_images");
            addLog("info", t("log.saveAllDone", {saved: r.saved, skipped: r.skipped, failed: r.failed}));
            if (r.saved > 0) showToast("success", `Saved ${r.saved} images (skipped ${r.skipped}, failed ${r.failed})`);
            else if (r.skipped > 0) showToast("warn", `All ${r.skipped} images already saved`);
            if (r.rotated > 0) {
                showToast("info", `Rotated: ${r.rotated} old backup(s) removed`);
                addLog("info", `Rotated: ${r.rotated} old backup(s) removed`);
            }
        } catch (e) {
            const msg = translateError(String(e)).split("\n")[0];
            addLog("error", msg);
            showToast("error", msg);
        } finally {
            setBusyOp(null);
            setProgress({current: 0, total: 0});
            await loadBackups();
        }
    };

    const saveAll = useCallback(() => runSaveAll(null), [images, busyOp]);

    const saveSelected = () => {
        if (busyOp || selectedImages.size === 0) return;
        runSaveAll(Array.from(selectedImages));
    };

    const previewSave = async (imagesList: string[] | null) => {
        try {
            const items = await invoke<PreviewItem[]>("preview_save", {images: imagesList});
            setPreviewState({
                title: t("preview.saveTitle"),
                items,
                onConfirm: async () => {
                    setPreviewState(null);
                    await runSaveAll(imagesList);
                },
            });
        } catch (e) {
            showToast("error", String(e).split("\n")[0]);
        }
    };

    const runLoadAll = async (force: boolean, filesList: string[] | null) => {
        setBusyOp("load");
        setProgress({current: 0, total: filesList?.length ?? backups.length});
        addLog("info", force ? t("log.forceLoadAllStart") : (filesList ? t("log.loadSelectedStart", {count: filesList.length}) : t("log.loadAllStart")));
        try {
            const r = filesList
                ? await invoke<LoadResult>("load_selected_files", {files: filesList, force})
                : await invoke<LoadResult>("load_all_files", {force});
            addLog("info", t("log.loadAllDone", {loaded: r.loaded, skipped: r.skipped, failed: r.failed}));
            if (r.loaded > 0) showToast("success", `Loaded ${r.loaded} files`);
            else if (r.skipped > 0) showToast("warn", `All ${r.skipped} files already loaded`);
        } catch (e) {
            const msg = translateError(String(e)).split("\n")[0];
            addLog("error", msg);
            showToast("error", msg);
        } finally {
            setBusyOp(null);
            setProgress({current: 0, total: 0});
            await loadImages();
        }
    };

    const loadAll = async (force: boolean, filesList: string[] | null) => {
        if (busyOp) return;
        if (!force && settings?.confirm_load) {
            try {
                const items = await invoke<PreviewItem[]>("preview_load", {files: filesList, force: false});
                const wouldSkip = items.filter((i) => i.action === "skip").length;
                if (wouldSkip > 0) {
                    setPreviewState({
                        title: t("preview.loadTitle"),
                        items,
                        onConfirm: async () => {
                            setPreviewState(null);
                            await runLoadAll(false, filesList);
                        },
                    });
                    return;
                }
            } catch (e) {
                console.error(e);
            }
        }
        await runLoadAll(force, filesList);
    };

    const loadSelected = () => {
        if (busyOp || selectedBackups.size === 0) return;
        loadAll(false, Array.from(selectedBackups));
    };

    const loadSingleFile = async (path: string, name: string) => {
        setBusyOp("load");
        try {
            const r = await invoke<LoadResult>("load_single_file", {path});
            if (r.loaded > 0) showToast("success", `Loaded ${name}`);
            else if (r.skipped > 0) showToast("warn", `${name} already loaded`);
            await loadImages();
        } catch (e) {
            const msg = String(e).split("\n")[0];
            addLog("error", msg);
            showToast("error", msg);
        } finally {
            setBusyOp(null);
        }
    };

    const deleteSingleBackup = (path: string, name: string) => {
        setConfirmState({
            title: "Delete Backup File",
            message: `Are you sure you want to delete this file?\n\n${name}`,
            onConfirm: async () => {
                try {
                    await invoke("delete_backup_file", {path});
                    addLog("warn", `Deleted ${name}`);
                    showToast("success", `Deleted ${name}`);
                    await loadBackups();
                } catch (e) {
                    const msg = String(e).split("\n")[0];
                    addLog("error", msg);
                    showToast("error", msg);
                }
            },
        });
    };

    const deleteSelectedBackups = useCallback(() => {
        if (selectedBackups.size === 0) return;
        setConfirmState({
            title: "Delete Backup Files",
            message: `Are you sure you want to delete ${selectedBackups.size} file(s)?`,
            onConfirm: async () => {
                try {
                    const n = await invoke<number>("delete_backup_files", {paths: Array.from(selectedBackups)});
                    addLog("warn", `Deleted ${n} file(s)`);
                    showToast("success", `Deleted ${n} file(s)`);
                    setSelectedBackups(new Set());
                    await loadBackups();
                } catch (e) {
                    const msg = String(e).split("\n")[0];
                    addLog("error", msg);
                    showToast("error", msg);
                }
            },
        });
    }, [selectedBackups, addLog, showToast]);

    const openFolder = async () => {
        try {
            await invoke("open_backup_folder");
        } catch (e) {
            addLog("error", String(e).split("\n")[0]);
        }
    };

    // ==================== SETTINGS ====================
    const settingsDirty = useMemo(() => {
        if (!settings || !settingsDraft) return false;
        return JSON.stringify(settings) !== JSON.stringify(settingsDraft);
    }, [settings, settingsDraft]);

    const saveSettingsFn = async () => {
        if (!settingsDraft) return;
        try {
            await invoke("update_settings", {settings: settingsDraft});
            setSettings(settingsDraft);
            addLog("success", t("settings.saved"));
            showToast("success", t("settings.saved"));
        } catch (e) {
            const msg = String(e).split("\n")[0];
            addLog("error", msg);
            showToast("error", msg);
        }
    };

    const discardSettings = () => {
        if (settings) setSettingsDraft(settings);
    };

    const pickBackupDir = async () => {
        const selected = await open({directory: true});
        if (selected && typeof selected === "string") {
            setSettingsDraft((d) => (d ? {...d, backup_dir: selected} : d));
        }
    };

    const exportSettingsFn = useCallback(async () => {
        const path = await save({defaultPath: "dbm-settings.json", filters: [{name: "JSON", extensions: ["json"]}]});
        if (path && typeof path === "string") {
            try {
                await invoke("export_settings", {path});
                addLog("success", "Settings exported");
                showToast("success", "Settings exported");
            } catch (e) {
                const msg = String(e).split("\n")[0];
                addLog("error", msg);
                showToast("error", msg);
            }
        }
    }, [addLog, showToast]);

    const importSettingsFn = async () => {
        const path = await open({multiple: false, filters: [{name: "JSON", extensions: ["json"]}]});
        if (path && typeof path === "string") {
            try {
                const s = await invoke<Settings>("import_settings", {path});
                setSettings(s);
                setSettingsDraft(s);
                addLog("success", "Settings imported");
                showToast("success", "Settings imported");
            } catch (e) {
                const msg = String(e).split("\n")[0];
                addLog("error", msg);
                showToast("error", msg);
            }
        }
    };

    // ==================== REGISTRY / COMPARE / VOLUME ====================
    const pullImage = async () => {
        if (busyOp) return;
        const name = window.prompt(t("registry.prompt"));
        if (!name) return;
        setBusyOp("pull");
        addLog("info", `Pulling ${name}...`);
        try {
            await invoke("pull_from_registry", {image: name});
            addLog("success", `Pulled ${name}`);
            showToast("success", `Pulled ${name}.`, 4000);
            await loadImages();
            if (settings?.auto_backup_on_pull) await loadBackups();
        } catch (e) {
            const msg = String(e).split("\n")[0];
            addLog("error", msg);
            showToast("error", msg);
        } finally {
            setBusyOp(null);
        }
    };

    const compareSystem = async () => {
        const path = await open({multiple: false, filters: [{name: "JSON", extensions: ["json"]}]});
        if (!path || typeof path !== "string") return;
        setBusyOp("compare");
        try {
            const result = await invoke<CompareResult>("compare_with_manifest", {manifestPath: path});
            setCompareResult(result);
        } catch (e) {
            const msg = String(e).split("\n")[0];
            addLog("error", msg);
            showToast("error", msg);
        } finally {
            setBusyOp(null);
        }
    };

    // const backupVolume = (vol: string) => backupVolumeWithCompression(vol, true);

    const createVolume = () => {
        const name = window.prompt(t("volumes.createPrompt"));
        if (!name || !name.trim()) return;
        (async () => {
            try {
                await invoke("create_volume", {name: name.trim(), driver: "local"});
                addLog("success", t("volumes.createSuccess", {name: name.trim()}));
                showToast("success", t("volumes.createSuccess", {name: name.trim()}));
                await loadVolumes();
            } catch (e) {
                const msg = String(e).split("\n")[0];
                addLog("error", msg);
                showToast("error", msg);
            }
        })();
    };

    const deleteVolume = (name: string) => {
        setConfirmState({
            title: t("volumes.deleteTitle"),
            message: t("volumes.deleteConfirm", {name}),
            onConfirm: async () => {
                try {
                    await invoke("delete_volume", {name});
                    addLog("warn", t("volumes.deleteSuccess", {name}));
                    showToast("success", t("volumes.deleteSuccess", {name}));
                    await loadVolumes();
                } catch (e) {
                    const msg = String(e).split("\n")[0];
                    const friendly = msg.toLowerCase().includes("in use") ? t("volumes.inUseError") : msg;
                    addLog("error", friendly);
                    showToast("error", friendly);
                }
            },
        });
    };

    const backupVolumeWithCompression = async (vol: string, compress: boolean) => {
        if (busyOp) return;
        setBusyOp("volume");
        addLog("info", `Backing up volume ${vol}...`);
        try {
            const r = await invoke<SaveResult>("backup_volume", {volume: vol, compress});
            if (r.saved > 0) {
                addLog("success", `Volume ${vol} backed up`);
                showToast("success", `Volume ${vol} backed up`);
            } else if (r.skipped > 0) {
                addLog("warn", `Volume ${vol} already backed up`);
                showToast("warn", `Volume ${vol} already backed up`);
            } else {
                addLog("error", `Volume ${vol} failed`);
                showToast("error", `Volume ${vol} failed`);
            }
            await loadBackups();
        } catch (e) {
            const msg = String(e).split("\n")[0];
            addLog("error", msg);
            showToast("error", msg);
        } finally {
            setBusyOp(null);
        }
    };

    const restoreVolume = (volume: string, path: string) => {
        setConfirmState({
            title: t("volumes.restoreTitle"),
            message: t("volumes.restoreConfirm", {volume}),
            onConfirm: async () => {
                setBusyOp("volume");
                addLog("info", `Restoring volume ${volume}...`);
                try {
                    await invoke("restore_volume", {volume, path});
                    addLog("success", `Volume ${volume} restored`);
                    showToast("success", `Volume ${volume} restored`);
                } catch (e) {
                    const msg = String(e).split("\n")[0];
                    addLog("error", msg);
                    showToast("error", msg);
                } finally {
                    setBusyOp(null);
                }
            },
        });
    };

    const openFileLocation = async (path: string) => {
        try {
            await invoke("open_file_location", {path});
        } catch (e) {
            addLog("error", String(e).split("\n")[0]);
        }
    };

    // ==================== PHASE C ====================
    const openDiskUsage = async () => {
        try {
            const rows = await invoke<DiskUsageRow[]>("get_disk_usage");
            setDiskUsage(rows);
            setShowDiskUsage(true);
        } catch (e) {
            showToast("error", String(e).split("\n")[0]);
        }
    };

    const refreshDiskUsage = async () => {
        try {
            setDiskUsage(await invoke<DiskUsageRow[]>("get_disk_usage"));
        } catch (e) {
            showToast("error", String(e).split("\n")[0]);
        }
    };

    const runPrune = () => {
        if (busyOp) return;
        setConfirmState({
            title: t("prune.button"),
            message: t("prune.confirm"),
            onConfirm: async () => {
                setBusyOp("prune");
                try {
                    const r = await invoke<PruneResult>("prune_dangling");
                    addLog("success", t("prune.done", {size: r.reclaimed}));
                    showToast("success", t("prune.done", {size: r.reclaimed}));
                    await loadImages();
                } catch (e) {
                    const msg = String(e).split("\n")[0];
                    addLog("error", t("prune.failed", {error: msg}));
                    showToast("error", t("prune.failed", {error: msg}));
                } finally {
                    setBusyOp(null);
                }
            },
        });
    };

    const openCompose = async () => {
        const path = await open({multiple: false, filters: [{name: "Compose", extensions: ["yml", "yaml"]}]});
        if (!path || typeof path !== "string") return;
        try {
            const names = await invoke<string[]>("parse_compose_file", {path});
            const items: ComposeItem[] = names.map((n) => ({name: n, dockerMatch: matchToLocal(n, images)}));
            setComposeImages(items);
            setComposeSelected(new Set(items.map((i) => i.name)));
            setShowCompose(true);
            if (items.length === 0) showToast("warn", t("compose.empty"));
        } catch (e) {
            showToast("error", String(e).split("\n")[0]);
        }
    };

    const composeAddSelection = () => {
        const valid = composeImages.filter((i) => composeSelected.has(i.name) && i.dockerMatch).map((i) => i.dockerMatch!);
        if (valid.length === 0) {
            showToast("warn", "None of the selected images are available locally");
            return;
        }
        setSelectedImages((prev) => {
            const n = new Set(prev);
            valid.forEach((k) => n.add(k));
            return n;
        });
        setShowCompose(false);
        showToast("success", `Added ${valid.length} to selection`);
    };

    const composeSaveThese = async () => {
        const valid = composeImages.filter((i) => composeSelected.has(i.name) && i.dockerMatch).map((i) => i.dockerMatch!);
        if (valid.length === 0) {
            showToast("warn", "None of the selected images are available locally");
            return;
        }
        setShowCompose(false);
        await runSaveAll(valid);
    };

    const openProfiles = async () => {
        try {
            setProfiles(await invoke<Profile[]>("list_profiles"));
            setNewProfileName("");
            setShowProfiles(true);
        } catch (e) {
            showToast("error", String(e).split("\n")[0]);
        }
    };

    const applyProfile = (profile: Profile) => {
        const validKeys = new Set(images.map((i) => `${i.repository}:${i.tag}`));
        const clean = profile.images.filter((k) => validKeys.has(k));
        setSelectedImages(new Set(clean));
        setShowProfiles(false);
        showToast("success", t("profiles.applied", {name: profile.name, count: clean.length}));
    };

    const deleteProfileFn = async (name: string) => {
        try {
            await invoke("delete_profile", {name});
            setProfiles((p) => p.filter((x) => x.name !== name));
            addLog("warn", t("profiles.deleted", {name}));
            showToast("success", t("profiles.deleted", {name}));
        } catch (e) {
            showToast("error", String(e).split("\n")[0]);
        }
    };

    const saveCurrentAsProfile = async () => {
        if (!newProfileName.trim()) return;
        if (selectedImages.size === 0) {
            showToast("warn", t("profiles.noSelection"));
            return;
        }
        try {
            await invoke("save_profile", {name: newProfileName.trim(), images: Array.from(selectedImages)});
            setProfiles(await invoke<Profile[]>("list_profiles"));
            showToast("success", t("profiles.saved", {name: newProfileName.trim()}));
            setNewProfileName("");
        } catch (e) {
            showToast("error", String(e).split("\n")[0]);
        }
    };

    // ==================== PHASE D ====================
    const exportManifestFn = async () => {
        const path = await save({defaultPath: "dbm-manifest.json", filters: [{name: "JSON", extensions: ["json"]}]});
        if (path && typeof path === "string") {
            try {
                await invoke("export_backup_manifest", {path});
                addLog("success", t("manifest.exported"));
                showToast("success", t("manifest.exported"));
            } catch (e) {
                const msg = String(e).split("\n")[0];
                addLog("error", msg);
                showToast("error", msg);
            }
        }
    };

    const importManifestFn = async () => {
        const path = await open({multiple: false, filters: [{name: "JSON", extensions: ["json"]}]});
        if (path && typeof path === "string") {
            try {
                const count = await invoke<number>("import_backup_manifest", {path});
                addLog("success", t("manifest.imported", {count}));
                showToast("success", t("manifest.imported", {count}));
                await loadBackups();
            } catch (e) {
                const msg = String(e).split("\n")[0];
                addLog("error", msg);
                showToast("error", msg);
            }
        }
    };

    const openDashboard = async () => {
        try {
            setDiskUsage(await invoke<DiskUsageRow[]>("get_disk_usage"));
        } catch {
        }
        loadDockerContext();
        setShowDashboard(true);
    };

    // ==================== COMMAND PALETTE ====================
    const commandList: CmdItem[] = [
        {
            id: "refresh",
            label: t("app.refresh"),
            icon: RefreshCw,
            action: () => refreshAll(),
            keywords: "refresh reload update"
        },
        {
            id: "saveAll",
            label: t("toolbar.saveAll"),
            icon: Save,
            action: () => saveAll(),
            keywords: "save backup all",
            disabled: images.length === 0
        },
        {
            id: "saveSelected",
            label: t("toolbar.saveSelected"),
            icon: Save,
            action: () => saveSelected(),
            keywords: "save selected backup",
            disabled: selectedImages.size === 0
        },
        {
            id: "loadAll",
            label: t("toolbar.loadAll"),
            icon: Download,
            action: () => loadAll(false, null),
            keywords: "load restore all",
            disabled: backups.length === 0
        },
        {
            id: "dashboard",
            label: t("dashboard.open"),
            icon: LayoutDashboard,
            action: () => openDashboard(),
            keywords: "dashboard stats overview"
        },
        {
            id: "disk",
            label: t("diskUsage.open"),
            icon: HardDrive,
            action: () => openDiskUsage(),
            keywords: "disk usage space"
        },
        {
            id: "settings",
            label: t("settings.title"),
            icon: SettingsIcon,
            action: () => setTab("settings"),
            keywords: "settings preferences config"
        },
        {
            id: "compose",
            label: t("compose.button"),
            icon: FileText,
            action: () => openCompose(),
            keywords: "docker compose yml parse"
        },
        {
            id: "profiles",
            label: t("profiles.button"),
            icon: Layers,
            action: () => openProfiles(),
            keywords: "profiles presets groups"
        },
        {
            id: "pull",
            label: t("registry.pull"),
            icon: CloudDownload,
            action: () => pullImage(),
            keywords: "pull download registry dockerhub"
        },
        {
            id: "prune",
            label: t("prune.button"),
            icon: Eraser,
            action: () => runPrune(),
            keywords: "prune clean dangling untagged"
        },
        {
            id: "compare",
            label: t("compare.title"),
            icon: GitCompare,
            action: () => compareSystem(),
            keywords: "compare diff another system"
        },
        {
            id: "theme",
            label: darkMode ? t("theme.light") : t("theme.dark"),
            icon: darkMode ? Sun : Moon,
            action: () => setDarkMode(d => !d),
            keywords: "theme dark light mode"
        },
        {
            id: "lang",
            label: t("lang.switchTo", {
                next: (() => {
                    const idx = LANGS.findIndex((l) => i18n.language.startsWith(l.code));
                    const next = LANGS[(idx + 1) % LANGS.length];
                    return next.nativeName;
                })(),
            }),
            icon: Globe,
            action: () => {
                const idx = LANGS.findIndex((l) => i18n.language.startsWith(l.code));
                const next = LANGS[(idx + 1) % LANGS.length];
                i18n.changeLanguage(next.code);
            },
            keywords: "language lang english farsi persian chinese mandarin zh 语言 中文 波斯语 فارسی زبان",
        },
    ];

    const filteredCommands = useMemo(() => {
        const q = commandQuery.trim().toLowerCase();
        if (!q) return commandList;
        return commandList.filter(c =>
            c.label.toLowerCase().includes(q) || c.keywords.toLowerCase().includes(q)
        );
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [commandQuery, darkMode, images.length, selectedImages.size, backups.length, i18n.language, t]);

    const runCommand = (cmd: CmdItem) => {
        if (cmd.disabled) return;
        setShowCommandPalette(false);
        setCommandQuery("");
        setCommandIndex(0);
        setTimeout(() => cmd.action(), 50);
    };

    const openCommandPalette = () => {
        setShowCommandPalette(true);
        setCommandQuery("");
        setCommandIndex(0);
    };

    // ==================== KEYBOARD ====================
    useEffect(() => {
        const handler = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement;
            const inInput = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
            const mod = e.ctrlKey || e.metaKey;

            // Ctrl+K works even in inputs
            if (mod && e.key.toLowerCase() === "k") {
                e.preventDefault();
                openCommandPalette();
                return;
            }

            if (e.key === "Escape") {
                if (inInput) target.blur();
                setConfirmState(null);
                setPreviewState(null);
                setCtxMenu(null);
                setShowDiskUsage(false);
                setShowCompose(false);
                setShowProfiles(false);
                setCompareResult(null);
                setShowDashboard(false);
                setShowMainMenu(false);
                setShowActionsMenu(false);
                setShowLangMenu(false);
                setShowCommandPalette(false);
                return;
            }
            if (inInput) return;
            if (mod && e.key.toLowerCase() === "s") {
                e.preventDefault();
                saveAll();
                return;
            }
            if (mod && e.key.toLowerCase() === "r") {
                e.preventDefault();
                refreshAll();
                return;
            }
            if (mod && e.key.toLowerCase() === "f") {
                e.preventDefault();
                searchRef.current?.focus();
                return;
            }
            if (mod && e.key.toLowerCase() === "e") {
                e.preventDefault();
                exportSettingsFn();
                return;
            }
            if (e.key === "Delete" && tab === "backups" && selectedBackups.size > 0) {
                e.preventDefault();
                deleteSelectedBackups();
            }
        };
        window.addEventListener("keydown", handler);
        return () => window.removeEventListener("keydown", handler);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [tab, selectedBackups, saveAll, exportSettingsFn, deleteSelectedBackups]);

    useEffect(() => {
        if (!ctxMenu) return;
        const close = () => setCtxMenu(null);
        window.addEventListener("click", close);
        window.addEventListener("scroll", close, true);
        return () => {
            window.removeEventListener("click", close);
            window.removeEventListener("scroll", close, true);
        };
    }, [ctxMenu]);

    // ==================== SORT / FILTER ====================
    const sortToggle = <F, >(current: SortState<F>, field: F): SortState<F> =>
        current.field === field ? {field, dir: current.dir === "asc" ? "desc" : "asc"} : {field, dir: "asc"};

    const parseSize = (s: string): number => {
        const m = s.match(/([\d.]+)\s*(B|KB|MB|GB|TB|kB)/i);
        if (!m) return 0;
        const v = parseFloat(m[1]);
        const unit = m[2].toUpperCase();
        const mult: Record<string, number> = {B: 1, KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3, TB: 1024 ** 4};
        return v * (mult[unit] || 1);
    };

    const q = searchQuery.trim().toLowerCase();
    const filteredImages = useMemo(() => {
        const f = !q ? images : images.filter((i) =>
            i.repository.toLowerCase().includes(q) || i.tag.toLowerCase().includes(q) || i.id.toLowerCase().includes(q));
        return [...f].sort((a, b) => {
            const cmp = imageSort.field === "size"
                ? parseSize(a.size) - parseSize(b.size)
                : String(a[imageSort.field]).localeCompare(String(b[imageSort.field]));
            return imageSort.dir === "asc" ? cmp : -cmp;
        });
    }, [images, q, imageSort]);

    const filteredBackups = useMemo(() => {
        const f = !q ? backups : backups.filter((b) => b.name.toLowerCase().includes(q));
        return [...f].sort((a, b) => {
            let cmp = 0;
            if (backupSort.field === "size_mb") cmp = a.size_mb - b.size_mb;
            else if (backupSort.field === "modified") cmp = a.modified - b.modified;
            else cmp = String(a[backupSort.field] || "").localeCompare(String(b[backupSort.field] || ""));
            return backupSort.dir === "asc" ? cmp : -cmp;
        });
    }, [backups, q, backupSort]);

    const totalBackupMB = useMemo(() => backups.reduce((s, b) => s + b.size_mb, 0), [backups]);

    const toggleImage = (key: string) => setSelectedImages((p) => {
        const n = new Set(p);
        n.has(key) ? n.delete(key) : n.add(key);
        return n;
    });
    const toggleBackup = (path: string) => setSelectedBackups((p) => {
        const n = new Set(p);
        n.has(path) ? n.delete(path) : n.add(path);
        return n;
    });
    const toggleCompose = (name: string) => setComposeSelected((p) => {
        const n = new Set(p);
        n.has(name) ? n.delete(name) : n.add(name);
        return n;
    });

    const pct = progress.total > 0 ? (progress.current / progress.total) * 100 : 0;
    const isBusy = busyOp !== null;

    const copyToClipboard = async (text: string, label: string) => {
        try {
            await navigator.clipboard.writeText(text);
            showToast("success", `${label} copied`);
        } catch {
            showToast("error", "Copy failed");
        }
    };

    const sortIndicator = (active: boolean, dir: "asc" | "desc") => active ? (dir === "asc" ? " ▲" : " ▼") : "";

    const formatRelative = (ts: number): string => {
        if (ts === 0) return t("status.neverBackedUp");
        const diff = Math.floor(Date.now() / 1000) - ts;
        if (diff < 60) return "just now";
        if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
        if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
        return `${Math.floor(diff / 86400)}d ago`;
    };

    const isStale = settings && lastBackupTs > 0 &&
        (Date.now() / 1000 - lastBackupTs) > (settings.stale_hours * 3600);

    const renderContextMenu = () => {
        if (!ctxMenu) return null;
        return (
            <div className="context-menu" style={{left: ctxMenu.x, top: ctxMenu.y}}
                 onClick={(e) => e.stopPropagation()}
                 onContextMenu={(e) => e.stopPropagation()}>
                {ctxMenu.items.map((item, i) => (
                    <button key={i} className={`context-menu-item ${item.danger ? "danger" : ""}`}
                            onClick={() => {
                                item.onClick();
                                setCtxMenu(null);
                            }}>{item.label}</button>
                ))}
            </div>
        );
    };

    const composeAvailable = composeImages.filter((i) => i.dockerMatch).length;
    const composeSelectedValid = composeImages.filter((i) => composeSelected.has(i.name) && i.dockerMatch).length;
    const composeSelectedTotal = composeSelected.size;

    const toggleActivityDrawer = () => {
        if (logDrawerOpen) {
            setLogDrawerOpen(false);
        } else {
            setLogDrawerOpen(true);
            setNewLogCount(0);
        }
    };

    // ==================== RENDER ====================
    return (
        <div className="app">
            {/* HEADER */}
            <header className="app-header">
                <div className="app-brand">
                    <span className="brand-icon">🐳</span>
                    <h1>{t("app.title")}</h1>
                </div>
                <div className="header-actions">
                    <div className="menu-wrap">
                        <button
                            className="icon-btn lang-btn"
                            onClick={(e) => {
                                e.stopPropagation();
                                setShowLangMenu((v) => !v);
                            }}
                            title={t("lang.label")}
                            aria-label={t("lang.label")}
                        >
                            <Globe size={16}/>
                            <span>{getLangMeta(i18n.language)?.code.toUpperCase() || "EN"}</span>
                        </button>
                        {showLangMenu && (
                            <div className="dropdown-menu lang-menu" onClick={(e) => e.stopPropagation()}>
                                {LANGS.map((lang) => {
                                    const isActive = i18n.language.startsWith(lang.code);
                                    return (
                                        <button
                                            key={lang.code}
                                            className={`dropdown-item ${isActive ? "active" : ""}`}
                                            onClick={() => {
                                                i18n.changeLanguage(lang.code);
                                                setShowLangMenu(false);
                                            }}
                                        >
                                            {lang.flag && <span className="lang-flag">{lang.flag}</span>}
                                            <span className="lang-native">{lang.nativeName}</span>
                                            {isActive && <span className="lang-check">✓</span>}
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                    <button className="icon-btn" onClick={refreshAll} disabled={loading || isBusy}
                            title={t("app.refresh")} aria-label={t("app.refresh")}>
                        <RefreshCw size={16} className={loading ? "spin" : ""}/>
                    </button>
                    <button className="icon-btn" onClick={() => setDarkMode((d) => !d)}
                            title={darkMode ? t("theme.light") : t("theme.dark")}
                            aria-label={darkMode ? t("theme.light") : t("theme.dark")}>
                        {darkMode ? <Sun size={16}/> : <Moon size={16}/>}
                    </button>
                    <div className="menu-wrap">
                        <button className="icon-btn" onClick={(e) => {
                            e.stopPropagation();
                            setShowMainMenu((v) => !v);
                        }}
                                title={t("common.more")} aria-label={t("common.moreOptions")}>
                            <MoreVertical size={16}/>
                        </button>
                        {showMainMenu && (
                            <div className="dropdown-menu" onClick={(e) => e.stopPropagation()}>
                                <button className="dropdown-item" onClick={() => {
                                    setShowMainMenu(false);
                                    openDashboard();
                                }}>
                                    <LayoutDashboard size={14}/> <span>{t("dashboard.open")}</span>
                                </button>
                                <button className="dropdown-item" onClick={() => {
                                    setShowMainMenu(false);
                                    openDiskUsage();
                                }}>
                                    <HardDrive size={14}/> <span>{t("diskUsage.open")}</span>
                                </button>
                                <div className="dropdown-sep"/>
                                <button className="dropdown-item" onClick={() => {
                                    setShowMainMenu(false);
                                    openCommandPalette();
                                }}>
                                    <Terminal size={14}/> <span>Command Palette</span>
                                    <kbd className="kbd-hint">Ctrl+K</kbd>
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            </header>

            {dockerContext && dockerContext !== "default" && dockerContext !== "desktop-linux" && !contextBannerDismissed && (
                <div className="context-banner">
                    <span>{t("context.warning", {name: dockerContext})}</span>
                    <button className="context-dismiss" onClick={() => setContextBannerDismissed(true)}>✕</button>
                </div>
            )}

            {/* TABS */}
            <div className="tabs">
                <button className={tab === "images" ? "tab active" : "tab"} onClick={() => {
                    setTab("images");
                    setSearchQuery("");
                }}>
                    🐳 {t("tabs.images")} <span className="tab-count">{images.length}</span>
                </button>
                <button className={tab === "backups" ? "tab active" : "tab"} onClick={() => {
                    setTab("backups");
                    setSearchQuery("");
                }}>
                    📁 {t("tabs.backups")} <span className="tab-count">{backups.length}</span>
                </button>
                <button className={tab === "volumes" ? "tab active" : "tab"} onClick={() => {
                    setTab("volumes");
                    setSearchQuery("");
                }}>
                    💾 {t("volumes.title")} <span className="tab-count">{volumes.length}</span>
                </button>
                <button className={tab === "settings" ? "tab active" : "tab"} onClick={() => {
                    setTab("settings");
                    setSearchQuery("");
                }}>
                    <SettingsIcon size={14}/> {t("settings.title")}
                    {settingsDirty && <span className="tab-dirty-dot" title={t("settings.unsavedChanges")}/>}
                </button>
                <div className="backup-dir" dir="ltr" title={settings?.backup_dir}>
                    📂 <span className="dir-text">{settings?.backup_dir || "..."}</span>
                </div>
            </div>

            {/* TOOLBAR - hidden on settings tab */}
            {tab !== "settings" && (
                <div className="toolbar">
                    {tab === "images" && (
                        <>
                            <button className="btn btn-primary" onClick={saveAll}
                                    disabled={isBusy || images.length === 0}>
                                <Save size={14}/>
                                <span>{busyOp === "save" ? t("toolbar.saving") : t("toolbar.saveAll")}</span>
                            </button>
                            <button className="btn btn-secondary"
                                    onClick={() => previewSave(selectedImages.size > 0 ? Array.from(selectedImages) : null)}
                                    disabled={isBusy || images.length === 0}>
                                <Eye size={14}/>
                                <span>{t("toolbar.previewSave")}</span>
                            </button>
                            <button className="btn btn-secondary" onClick={saveSelected}
                                    disabled={isBusy || selectedImages.size === 0}>
                                <Save size={14}/>
                                <span>{t("toolbar.saveSelected")} ({selectedImages.size})</span>
                            </button>
                            <div className="menu-wrap">
                                <button className="btn btn-secondary" onClick={(e) => {
                                    e.stopPropagation();
                                    setShowActionsMenu((v) => !v);
                                }} disabled={isBusy}>
                                    <span>Actions</span>
                                    <ChevronDown size={12}/>
                                </button>
                                {showActionsMenu && (
                                    <div className="dropdown-menu" onClick={(e) => e.stopPropagation()}>
                                        <button className="dropdown-item" onClick={() => {
                                            setShowActionsMenu(false);
                                            openCompose();
                                        }}>
                                            <FileText size={14}/> <span>{t("compose.button")}</span>
                                        </button>
                                        <button className="dropdown-item" onClick={() => {
                                            setShowActionsMenu(false);
                                            openProfiles();
                                        }}>
                                            <Layers size={14}/> <span>{t("profiles.button")}</span>
                                        </button>
                                        <button className="dropdown-item" onClick={() => {
                                            setShowActionsMenu(false);
                                            pullImage();
                                        }}>
                                            <CloudDownload size={14}/> <span>{t("registry.pull")}</span>
                                        </button>
                                        <button className="dropdown-item" onClick={() => {
                                            setShowActionsMenu(false);
                                            runPrune();
                                        }}>
                                            <Eraser size={14}/> <span>{t("prune.button")}</span>
                                        </button>
                                        <div className="dropdown-sep"/>
                                        <button className="dropdown-item" onClick={() => {
                                            setShowActionsMenu(false);
                                            compareSystem();
                                        }}>
                                            <GitCompare size={14}/> <span>{t("compare.title")}</span>
                                        </button>
                                    </div>
                                )}
                            </div>
                        </>
                    )}
                    {tab === "backups" && (
                        <>
                            <button className="btn btn-primary" onClick={() => loadAll(false, null)}
                                    disabled={isBusy || backups.length === 0}>
                                <Download size={14}/>
                                <span>{busyOp === "load" ? t("toolbar.loading") : t("toolbar.loadAll")}</span>
                            </button>
                            <button className="btn btn-secondary" onClick={() => loadAll(true, null)}
                                    disabled={isBusy || backups.length === 0}>
                                <AlertTriangle size={14}/>
                                <span>{t("toolbar.forceLoadAll")}</span>
                            </button>
                            <button className="btn btn-secondary" onClick={loadSelected}
                                    disabled={isBusy || selectedBackups.size === 0}>
                                <Download size={14}/>
                                <span>{t("toolbar.loadSelected")} ({selectedBackups.size})</span>
                            </button>
                            <button className="btn btn-danger-outline" onClick={deleteSelectedBackups}
                                    disabled={isBusy || selectedBackups.size === 0}>
                                <Trash2 size={14}/>
                                <span>Delete ({selectedBackups.size})</span>
                            </button>
                            <button className="btn btn-secondary" onClick={openFolder}>
                                <FolderOpen size={14}/>
                                <span>{t("toolbar.openFolder")}</span>
                            </button>
                        </>
                    )}
                    {tab === "volumes" && (
                        <>
                            <button className="btn btn-primary" onClick={createVolume} disabled={isBusy}>
                                <Package size={14}/>
                                <span>{t("volumes.create")}</span>
                            </button>
                            <button className="btn btn-secondary" onClick={loadVolumes} disabled={isBusy}>
                                <RefreshCw size={14}/>
                                <span>Refresh</span>
                            </button>
                        </>
                    )}
                    {(tab === "images" || tab === "backups") && (
                        <div className="search-wrap">
                            <Search size={14} className="search-icon"/>
                            <input ref={searchRef} className="search-input" type="text" value={searchQuery}
                                   onChange={(e) => setSearchQuery(e.target.value)} placeholder={t("search.images")}/>
                            {searchQuery && (
                                <button className="search-clear" onClick={() => setSearchQuery("")}>
                                    <X size={12}/>
                                </button>
                            )}
                        </div>
                    )}
                </div>
            )}

            {isBusy && progress.total > 0 && (
                <div className="progress-wrap">
                    <div className="progress-bar">
                        <div className="progress-fill" style={{width: `${pct}%`}}/>
                    </div>
                    <div className="progress-text">{progress.current} / {progress.total} ({Math.round(pct)}%)</div>
                </div>
            )}

            {error && <div className="error">❌ {error}</div>}

            {/* CONTENT */}
            <div className="content">
                {tab !== "settings" && (
                    <div className="table-container">
                        <div className="tab-content" key={tab}>
                            {tab === "images" && (
                                <table className="images-table">
                                    <thead>
                                    <tr>
                                        <th className="checkbox-col">
                                            <input type="checkbox"
                                                   checked={filteredImages.length > 0 && filteredImages.every((i) => selectedImages.has(`${i.repository}:${i.tag}`))}
                                                   onChange={() => {
                                                       const keys = filteredImages.map((i) => `${i.repository}:${i.tag}`);
                                                       const all = keys.every((k) => selectedImages.has(k));
                                                       setSelectedImages((p) => {
                                                           const n = new Set(p);
                                                           keys.forEach((k) => (all ? n.delete(k) : n.add(k)));
                                                           return n;
                                                       });
                                                   }}/>
                                        </th>
                                        <th className="sortable"
                                            onClick={() => setImageSort((s) => sortToggle(s, "repository"))}>
                                            {t("table.repository")}{sortIndicator(imageSort.field === "repository", imageSort.dir)}
                                        </th>
                                        <th className="sortable"
                                            onClick={() => setImageSort((s) => sortToggle(s, "tag"))}>
                                            {t("table.tag")}{sortIndicator(imageSort.field === "tag", imageSort.dir)}
                                        </th>
                                        <th className="sortable"
                                            onClick={() => setImageSort((s) => sortToggle(s, "id"))}>
                                            {t("table.id")}{sortIndicator(imageSort.field === "id", imageSort.dir)}
                                        </th>
                                        <th className="sortable"
                                            onClick={() => setImageSort((s) => sortToggle(s, "size"))}>
                                            {t("table.size")}{sortIndicator(imageSort.field === "size", imageSort.dir)}
                                        </th>
                                    </tr>
                                    </thead>
                                    <tbody>
                                    {filteredImages.length === 0 ? (
                                        loading ? (
                                            <SkeletonRows cols={5} count={6}/>
                                        ) : (
                                            <tr>
                                                <td colSpan={5}>
                                                    {q ? (
                                                        <EmptyState iconNode={<SearchX size={36}/>}
                                                                    title={t("empty.noSearchResults")}
                                                                    hint={t("empty.noSearchHint")}/>
                                                    ) : (
                                                        <EmptyState
                                                            iconNode={<Package size={36}/>}
                                                            title={t("empty.noImages")}
                                                            hint={t("empty.noImagesHint")}
                                                            actionLabel={t("empty.pullImage")}
                                                            onAction={pullImage}
                                                        />
                                                    )}
                                                </td>
                                            </tr>
                                        )
                                    ) : (
                                        filteredImages.map((img) => {
                                            const key = `${img.repository}:${img.tag}`;
                                            return (
                                                <tr key={img.id}
                                                    className={selectedImages.has(key) ? "row-selected" : ""}
                                                    onContextMenu={(e) => {
                                                        e.preventDefault();
                                                        e.stopPropagation();
                                                        setCtxMenu({
                                                            x: e.clientX, y: e.clientY,
                                                            items: [
                                                                {
                                                                    label: `📋 ${t("common.copyId")}`,
                                                                    onClick: () => copyToClipboard(img.id, "ID")
                                                                },
                                                                {
                                                                    label: `📋 ${t("common.copyName")}`,
                                                                    onClick: () => copyToClipboard(key, "Name")
                                                                },
                                                                {
                                                                    label: `👁 ${t("common.previewSave")}`,
                                                                    onClick: () => previewSave([key])
                                                                },
                                                                {
                                                                    label: `💾 ${t("common.saveThisImage")}`,
                                                                    onClick: () => runSaveAll([key])
                                                                },
                                                            ],
                                                        });
                                                    }}>
                                                    <td className="checkbox-col"><input type="checkbox"
                                                                                        checked={selectedImages.has(key)}
                                                                                        onChange={() => toggleImage(key)}/>
                                                    </td>
                                                    <td className="ltr-cell">{img.repository}</td>
                                                    <td><span
                                                        className={`tag ${img.tag === "<none>" ? "tag-none" : ""}`}>{img.tag}</span>
                                                    </td>
                                                    <td className="ltr-cell"><code>{img.id}</code></td>
                                                    <td className="ltr-cell">{img.size}</td>
                                                </tr>
                                            );
                                        })
                                    )}
                                    </tbody>
                                </table>
                            )}
                            {tab === "backups" && (
                                <table className="images-table">
                                    <thead>
                                    <tr>
                                        <th className="checkbox-col">
                                            <input type="checkbox"
                                                   checked={filteredBackups.length > 0 && filteredBackups.every((b) => selectedBackups.has(b.path))}
                                                   onChange={() => {
                                                       const paths = filteredBackups.map((b) => b.path);
                                                       const all = paths.every((p) => selectedBackups.has(p));
                                                       setSelectedBackups((p) => {
                                                           const n = new Set(p);
                                                           paths.forEach((path) => (all ? n.delete(path) : n.add(path)));
                                                           return n;
                                                       });
                                                   }}/>
                                        </th>
                                        <th className="sortable"
                                            onClick={() => setBackupSort((s) => sortToggle(s, "image_name"))}>
                                            {t("table.image")}{sortIndicator(backupSort.field === "image_name", backupSort.dir)}
                                        </th>
                                        <th className="sortable"
                                            onClick={() => setBackupSort((s) => sortToggle(s, "name"))}>
                                            {t("table.file")}{sortIndicator(backupSort.field === "name", backupSort.dir)}
                                        </th>
                                        <th className="sortable"
                                            onClick={() => setBackupSort((s) => sortToggle(s, "size_mb"))}>
                                            {t("table.sizeMB")}{sortIndicator(backupSort.field === "size_mb", backupSort.dir)}
                                        </th>
                                        <th className="sortable"
                                            onClick={() => setBackupSort((s) => sortToggle(s, "modified"))}>
                                            {t("table.modified")}{sortIndicator(backupSort.field === "modified", backupSort.dir)}
                                        </th>
                                        <th className="actions-col">{t("table.actions")}</th>
                                    </tr>
                                    </thead>
                                    <tbody>
                                    {filteredBackups.length === 0 ? (
                                        <tr>
                                            <td colSpan={6}>
                                                {q ? (
                                                    <EmptyState iconNode={<SearchX size={36}/>}
                                                                title={t("empty.noSearchResults")}
                                                                hint={t("empty.noSearchHint")}/>
                                                ) : (
                                                    <EmptyState
                                                        iconNode={<FolderOpen size={36}/>}
                                                        title={t("empty.noBackups")}
                                                        hint={t("empty.noBackupsHint")}
                                                        actionLabel={t("empty.saveAll")}
                                                        onAction={saveAll}
                                                    />
                                                )}
                                            </td>
                                        </tr>
                                    ) : (
                                        filteredBackups.map((b) => (
                                            <tr key={b.path}
                                                className={selectedBackups.has(b.path) ? "row-selected" : ""}
                                                onContextMenu={(e) => {
                                                    e.preventDefault();
                                                    e.stopPropagation();
                                                    setCtxMenu({
                                                        x: e.clientX, y: e.clientY,
                                                        items: [
                                                            {
                                                                label: `📥 ${t("common.load")}`,
                                                                onClick: () => loadSingleFile(b.path, b.name)
                                                            },
                                                            {
                                                                label: `📂 ${t("common.showInFolder")}`,
                                                                onClick: () => openFileLocation(b.path)
                                                            },
                                                            {
                                                                label: `📋 ${t("common.copyPath")}`,
                                                                onClick: () => copyToClipboard(b.path, "Path")
                                                            },
                                                            {
                                                                label: `🗑 ${t("common.delete")}`,
                                                                onClick: () => deleteSingleBackup(b.path, b.name),
                                                                danger: true
                                                            },
                                                        ],
                                                    });
                                                }}>
                                                <td className="checkbox-col"><input type="checkbox"
                                                                                    checked={selectedBackups.has(b.path)}
                                                                                    onChange={() => toggleBackup(b.path)}/>
                                                </td>
                                                <td className="ltr-cell">
                                                    {b.image_name ? <code>{b.image_name}</code> :
                                                        <span className="muted">—</span>}
                                                    {b.sha256 &&
                                                        <span className="checksum-badge" title={b.sha256}> 🔒</span>}
                                                </td>
                                                <td className="ltr-cell">{b.name}</td>
                                                <td className="ltr-cell">{b.size_mb.toFixed(1)}</td>
                                                <td className="ltr-cell">{new Date(b.modified * 1000).toLocaleString(i18n.language)}</td>
                                                <td className="actions-col">
                                                    <button className="mini-btn"
                                                            onClick={() => loadSingleFile(b.path, b.name)}
                                                            disabled={isBusy} title={t("common.load")}>📥
                                                    </button>
                                                    <button className="mini-btn danger"
                                                            onClick={() => deleteSingleBackup(b.path, b.name)}
                                                            disabled={isBusy} title={t("common.delete")}>🗑
                                                    </button>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                    </tbody>
                                </table>
                            )}
                            {tab === "volumes" && (
                                <table className="images-table">
                                    <thead>
                                    <tr>
                                        <th>{t("volumes.title")}</th>
                                        <th>{t("volumes.driver")}</th>
                                        <th>{t("volumes.size")}</th>
                                        <th>{t("volumes.lastBackup")}</th>
                                        <th className="actions-col">{t("table.actions")}</th>
                                    </tr>
                                    </thead>
                                    <tbody>
                                    {volumes.length === 0 ? (
                                        <tr>
                                            <td colSpan={5}>
                                                <EmptyState
                                                    iconNode={<HardDrive size={36}/>}
                                                    title={t("volumes.noVolumes")}
                                                    hint={t("empty.noVolumesHint")}
                                                    actionLabel={t("volumes.create")}
                                                    onAction={createVolume}
                                                />
                                            </td>
                                        </tr>
                                    ) : volumes.map((v) => {
                                        const safeName = v.name.replace(/[^a-zA-Z0-9_-]/g, "_");
                                        const backupFile = backups.find(
                                            (b) => b.name === `volume_${safeName}.tar.gz` || b.name === `volume_${safeName}.tar`
                                        );
                                        return (
                                            <tr key={v.name}
                                                onContextMenu={(e) => {
                                                    e.preventDefault();
                                                    const items: {
                                                        label: string;
                                                        onClick: () => void;
                                                        danger?: boolean
                                                    }[] = [
                                                        {
                                                            label: "📋 Copy name",
                                                            onClick: () => copyToClipboard(v.name, "Name")
                                                        },
                                                    ];
                                                    if (v.mountpoint) {
                                                        items.push({
                                                            label: `📋 ${t("common.copyMountpoint")}`,
                                                            onClick: () => copyToClipboard(v.mountpoint, "Mountpoint")
                                                        });
                                                    }
                                                    items.push({
                                                        label: `💾 ${t("volumes.backupCompressed")}`,
                                                        onClick: () => backupVolumeWithCompression(v.name, true)
                                                    });
                                                    items.push({
                                                        label: `💾 ${t("volumes.backupUncompressed")}`,
                                                        onClick: () => backupVolumeWithCompression(v.name, false)
                                                    });
                                                    if (backupFile) {
                                                        items.push({
                                                            label: `📥 ${t("volumes.restore")}`,
                                                            onClick: () => restoreVolume(v.name, backupFile.path)
                                                        });
                                                        items.push({
                                                            label: `📂 ${t("common.showBackupInFolder")}`,
                                                            onClick: () => openFileLocation(backupFile.path)
                                                        });
                                                    }
                                                    items.push({
                                                        label: `🗑 ${t("common.delete")}`,
                                                        onClick: () => deleteVolume(v.name),
                                                        danger: true
                                                    });
                                                    setCtxMenu({x: e.clientX, y: e.clientY, items});
                                                }}>
                                                <td className="ltr-cell">{v.name}</td>
                                                <td className="ltr-cell"><span
                                                    className="muted">{v.driver || "—"}</span></td>
                                                <td className="ltr-cell">
                                                    {v.size ? <span className="volume-size">{v.size}</span> :
                                                        <span className="muted">—</span>}
                                                </td>
                                                <td className="ltr-cell">
                                                    {backupFile ? (
                                                        <span className="volume-backup-info">
                  {new Date(backupFile.modified * 1000).toLocaleDateString(i18n.language)}
                                                            {" · "}{backupFile.size_mb.toFixed(1)} MB
                </span>
                                                    ) : (
                                                        <span className="muted">{t("volumes.noBackup")}</span>
                                                    )}
                                                </td>
                                                <td className="actions-col">
                                                    <button className="mini-btn"
                                                            onClick={() => backupVolumeWithCompression(v.name, true)}
                                                            disabled={isBusy} title={t("volumes.backup")}>
                                                        💾
                                                    </button>
                                                    {backupFile && (
                                                        <button className="mini-btn"
                                                                onClick={() => restoreVolume(v.name, backupFile.path)}
                                                                disabled={isBusy} title={t("volumes.restore")}>
                                                            📥
                                                        </button>
                                                    )}
                                                    <button className="mini-btn danger"
                                                            onClick={() => deleteVolume(v.name)}
                                                            disabled={isBusy} title={t("volumes.delete")}>
                                                        🗑
                                                    </button>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                    </tbody>
                                </table>
                            )}
                        </div>
                    </div>
                )}

                {/* SETTINGS TAB */}
                {tab === "settings" && settingsDraft && (
                    <div className="settings-page">
                        <div className="settings-inner">
                            <h2 className="settings-header">
                                <SettingsIcon size={20}/>
                                <span>{t("settings.title")}</span>
                            </h2>

                            {/* General */}
                            <section className="settings-section">
                                <h3>{t("settings.sections.general")}</h3>
                                <div className="settings-row">
                                    <div className="settings-label">
                                        <div className="settings-label-title">{t("settings.backupDir")}</div>
                                        <div className="settings-label-desc">{t("settings.backupDirDesc")}</div>
                                    </div>
                                    <div className="settings-control">
                                        <input className="text-input" value={settingsDraft.backup_dir} readOnly
                                               style={{width: 300}} dir="ltr"/>
                                        <button className="btn btn-secondary" onClick={pickBackupDir}>
                                            <FolderOpen size={14}/>
                                            <span>{t("settings.changeDir")}</span>
                                        </button>
                                    </div>
                                </div>
                            </section>

                            {/* Automation */}
                            <section className="settings-section">
                                <h3>{t("settings.sections.automation")}</h3>
                                <div className="settings-row">
                                    <div className="settings-label">
                                        <div className="settings-label-title">{t("settings.autoBackupEnabled")}</div>
                                        <div className="settings-label-desc">{t("settings.autoBackupDesc")}</div>
                                    </div>
                                    <Toggle value={settingsDraft.auto_backup_enabled}
                                            onChange={(v) => setSettingsDraft({
                                                ...settingsDraft,
                                                auto_backup_enabled: v
                                            })}/>
                                </div>
                                {settingsDraft.auto_backup_enabled && (
                                    <div className="settings-row settings-subrow">
                                        <div className="settings-label">
                                            <div className="settings-label-title">{t("settings.interval")}</div>
                                        </div>
                                        <input className="text-input" type="number" min={1} style={{width: 120}}
                                               dir="ltr"
                                               value={settingsDraft.auto_backup_interval_minutes}
                                               onChange={(e) => setSettingsDraft({
                                                   ...settingsDraft,
                                                   auto_backup_interval_minutes: Math.max(1, Number(e.target.value))
                                               })}/>
                                    </div>
                                )}
                                <div className="settings-row">
                                    <div className="settings-label">
                                        <div className="settings-label-title">{t("settings.autoBackupOnPull")}</div>
                                        <div className="settings-label-desc">{t("settings.autoBackupOnPullDesc")}</div>
                                    </div>
                                    <Toggle value={settingsDraft.auto_backup_on_pull}
                                            onChange={(v) => setSettingsDraft({
                                                ...settingsDraft,
                                                auto_backup_on_pull: v
                                            })}/>
                                </div>
                            </section>

                            {/* Backup options */}
                            <section className="settings-section">
                                <h3>{t("settings.sections.backupOptions")}</h3>
                                <div className="settings-row">
                                    <div className="settings-label">
                                        <div className="settings-label-title">{t("settings.compress")}</div>
                                        <div className="settings-label-desc">{t("settings.compressDesc")}</div>
                                    </div>
                                    <Toggle value={settingsDraft.compress_backups} onChange={(v) => setSettingsDraft({
                                        ...settingsDraft,
                                        compress_backups: v
                                    })}/>
                                </div>
                                <div className="settings-row">
                                    <div className="settings-label">
                                        <div className="settings-label-title">{t("settings.compareIds")}</div>
                                        <div className="settings-label-desc">{t("settings.compareIdsDesc")}</div>
                                    </div>
                                    <Toggle value={settingsDraft.compare_image_ids} onChange={(v) => setSettingsDraft({
                                        ...settingsDraft,
                                        compare_image_ids: v
                                    })}/>
                                </div>
                                <div className="settings-row">
                                    <div className="settings-label">
                                        <div className="settings-label-title">{t("settings.verifyChecksums")}</div>
                                        <div className="settings-label-desc">{t("settings.verifyChecksumsDesc")}</div>
                                    </div>
                                    <Toggle value={settingsDraft.verify_checksums} onChange={(v) => setSettingsDraft({
                                        ...settingsDraft,
                                        verify_checksums: v
                                    })}/>
                                </div>
                                <div className="settings-row">
                                    <div className="settings-label">
                                        <div className="settings-label-title">{t("settings.confirmLoad")}</div>
                                        <div className="settings-label-desc">{t("settings.confirmLoadDesc")}</div>
                                    </div>
                                    <Toggle value={settingsDraft.confirm_load}
                                            onChange={(v) => setSettingsDraft({...settingsDraft, confirm_load: v})}/>
                                </div>
                            </section>

                            {/* System */}
                            <section className="settings-section">
                                <h3>{t("settings.sections.system")}</h3>
                                <div className="settings-row">
                                    <div className="settings-label">
                                        <div className="settings-label-title">{t("settings.closeToTray")}</div>
                                        <div className="settings-label-desc">{t("settings.closeToTrayDesc")}</div>
                                    </div>
                                    <Toggle value={settingsDraft.close_to_tray}
                                            onChange={(v) => setSettingsDraft({...settingsDraft, close_to_tray: v})}/>
                                </div>
                                <div className="settings-row">
                                    <div className="settings-label">
                                        <div className="settings-label-title">{t("settings.keepLast")}</div>
                                        <div className="settings-label-desc">{t("settings.keepLastDesc")}</div>
                                    </div>
                                    <input className="text-input" type="number" min={0} style={{width: 120}} dir="ltr"
                                           value={settingsDraft.keep_last_backups}
                                           onChange={(e) => setSettingsDraft({
                                               ...settingsDraft,
                                               keep_last_backups: Math.max(0, Number(e.target.value))
                                           })}/>
                                </div>
                                <div className="settings-row">
                                    <div className="settings-label">
                                        <div className="settings-label-title">{t("settings.staleHours")}</div>
                                        <div className="settings-label-desc">{t("settings.staleHoursDesc")}</div>
                                    </div>
                                    <input className="text-input" type="number" min={1} style={{width: 120}} dir="ltr"
                                           value={settingsDraft.stale_hours}
                                           onChange={(e) => setSettingsDraft({
                                               ...settingsDraft,
                                               stale_hours: Math.max(1, Number(e.target.value))
                                           })}/>
                                </div>
                            </section>

                            {/* Actions */}
                            <div className="settings-actions">
                                <button className="btn btn-secondary" onClick={exportSettingsFn}>
                                    <Download size={14}/> <span>{t("settings.export")}</span>
                                </button>
                                <button className="btn btn-secondary" onClick={importSettingsFn}>
                                    <Download size={14}/> <span>{t("settings.import")}</span>
                                </button>
                                <div style={{flex: 1}}/>
                                {settingsDirty && <span className="unsaved-badge">{t("settings.unsavedChanges")}</span>}
                                <button className="btn btn-secondary" onClick={discardSettings}
                                        disabled={!settingsDirty}>
                                    {t("settings.discard")}
                                </button>
                                <button className="btn btn-primary" onClick={saveSettingsFn} disabled={!settingsDirty}>
                                    <Save size={14}/> <span>{t("settings.saveChanges")}</span>
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* ACTIVITY DRAWER */}
            {tab !== "settings" && (logs.length > 0 || newLogCount > 0 || logDrawerOpen) && (
                <div className={`activity-drawer ${logDrawerOpen ? "open" : ""}`}>
                    <button className="activity-header" onClick={toggleActivityDrawer}>
                        {logDrawerOpen ? <ChevronDown size={14}/> : <ChevronUp size={14}/>}
                        <span className="activity-title">{t("activity.title")}</span>
                        {!logDrawerOpen && newLogCount > 0 && (
                            <span className="activity-badge">{newLogCount}</span>
                        )}
                        {logDrawerOpen && <span className="activity-count">({logs.length})</span>}
                        <span style={{flex: 1}}/>
                        {logDrawerOpen && logs.length > 0 && (
                            <span
                                className="activity-clear"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setLogs([]);
                                }}
                                role="button"
                            >
                {t("activity.clear")}
              </span>
                        )}
                    </button>
                    {logDrawerOpen && (
                        <div className="activity-body">
                            {logs.length === 0 ? (
                                <div className="log-empty">{t("empty.noActivity")}</div>
                            ) : logs.map((l, i) => (
                                <div key={i} className={`log-entry log-${l.kind}`}>
                                    <span className="log-time">[{l.time}]</span> {l.text}
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* STATUS BAR */}
            <footer className="status-bar">
                <span>{t("status.images", {count: images.length})}</span>
                <span className="sep">·</span>
                <span>{t("status.files", {count: backups.length, size: totalBackupMB.toFixed(1)})}</span>
                <span className="sep">·</span>
                <span className={isStale ? "stale-warning" : ""}>
          {lastBackupTs > 0
              ? (isStale ? t("status.stale", {when: formatRelative(lastBackupTs)}) : t("status.lastBackup", {when: formatRelative(lastBackupTs)}))
              : t("status.neverBackedUp")}
        </span>
                <span className="spacer"/>
                {tab === "images" && selectedImages.size > 0 &&
                    <span className="sel-info">{t("status.selected", {count: selectedImages.size})}</span>}
                {tab === "backups" && selectedBackups.size > 0 &&
                    <span className="sel-info">{t("status.selected", {count: selectedBackups.size})}</span>}
            </footer>

            {/* COMMAND PALETTE */}
            {showCommandPalette && (
                <div className="cmd-overlay" onClick={() => setShowCommandPalette(false)}>
                    <div className="cmd-modal" onClick={(e) => e.stopPropagation()}>
                        <div className="cmd-search">
                            <Search size={16} className="cmd-search-icon"/>
                            <input
                                className="cmd-input"
                                value={commandQuery}
                                onChange={(e) => {
                                    setCommandQuery(e.target.value);
                                    setCommandIndex(0);
                                }}
                                placeholder={t("cmdPalette.placeholder")}
                                autoFocus
                                onKeyDown={(e) => {
                                    if (e.key === "ArrowDown") {
                                        e.preventDefault();
                                        setCommandIndex(i => Math.min(i + 1, filteredCommands.length - 1));
                                    } else if (e.key === "ArrowUp") {
                                        e.preventDefault();
                                        setCommandIndex(i => Math.max(i - 1, 0));
                                    } else if (e.key === "Enter") {
                                        e.preventDefault();
                                        if (filteredCommands[commandIndex]) runCommand(filteredCommands[commandIndex]);
                                    }
                                }}
                            />
                        </div>
                        <div className="cmd-list">
                            {filteredCommands.length === 0 ? (
                                <div className="cmd-empty">{t("cmdPalette.noResults")}</div>
                            ) : filteredCommands.map((cmd, i) => (
                                <button
                                    key={cmd.id}
                                    className={`cmd-item ${i === commandIndex ? "selected" : ""} ${cmd.disabled ? "disabled" : ""}`}
                                    onClick={() => runCommand(cmd)}
                                    onMouseEnter={() => setCommandIndex(i)}
                                    disabled={cmd.disabled}
                                >
                                    <cmd.icon size={14} className="cmd-item-icon"/>
                                    <span>{cmd.label}</span>
                                </button>
                            ))}
                        </div>
                        <div className="cmd-hint">{t("cmdPalette.hint")}</div>
                    </div>
                </div>
            )}

            {/* MODALS (Preview, Confirm, Disk, Compose, Profiles, Compare, Dashboard) */}
            {confirmState && (
                <div className="modal-overlay" onClick={() => setConfirmState(null)}>
                    <div className="modal modal-confirm" onClick={(e) => e.stopPropagation()}>
                        <h2>⚠ {confirmState.title}</h2>
                        <p className="confirm-message">{confirmState.message}</p>
                        <div className="modal-actions">
                            <span style={{flex: 1}}/>
                            <button onClick={() => setConfirmState(null)}>{t("preview.cancel")}</button>
                            <button className="btn-danger" onClick={() => {
                                confirmState.onConfirm();
                                setConfirmState(null);
                            }}>OK
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {previewState && (
                <div className="modal-overlay" onClick={() => setPreviewState(null)}>
                    <div className="modal modal-preview" onClick={(e) => e.stopPropagation()}>
                        <h2>👁 {previewState.title}</h2>
                        <div className="preview-summary">
                            {previewState.items.filter((i) => i.action !== "skip").length} to do,{" "}
                            {previewState.items.filter((i) => i.action === "skip").length} to skip
                        </div>
                        <div className="preview-list">
                            {previewState.items.length === 0 ? (
                                <div className="preview-empty">{t("preview.nothing")}</div>
                            ) : previewState.items.map((item, i) => (
                                <div key={i} className={`preview-item preview-${item.action}`}>
                  <span className="preview-badge">
                    {item.action === "save" && "💾"}
                      {item.action === "load" && "📥"}
                      {item.action === "skip" && "⊘"}
                  </span>
                                    <span className="preview-name">{item.name}</span>
                                    <span className="preview-reason">
                    {item.action === "save" && t("preview.wouldSave")}
                                        {item.action === "load" && t("preview.wouldLoad")}
                                        {item.action === "skip" && (item.reason || t("preview.wouldSkip"))}
                  </span>
                                </div>
                            ))}
                        </div>
                        <div className="modal-actions">
                            <span style={{flex: 1}}/>
                            <button onClick={() => setPreviewState(null)}>{t("preview.cancel")}</button>
                            <button className="btn-primary" onClick={previewState.onConfirm}
                                    disabled={previewState.items.filter((i) => i.action !== "skip").length === 0}>
                                {t("preview.proceed")}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {showDiskUsage && (
                <div className="modal-overlay" onClick={() => setShowDiskUsage(false)}>
                    <div className="modal modal-disk" onClick={(e) => e.stopPropagation()}>
                        <h2>📊 {t("diskUsage.title")}</h2>
                        <table className="images-table" style={{marginTop: 8}}>
                            <thead>
                            <tr>
                                <th>{t("diskUsage.kind")}</th>
                                <th>{t("diskUsage.total")}</th>
                                <th>{t("diskUsage.active")}</th>
                                <th>{t("diskUsage.size")}</th>
                                <th>{t("diskUsage.reclaimable")}</th>
                            </tr>
                            </thead>
                            <tbody>
                            {diskUsage.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="empty-cell">—</td>
                                </tr>
                            ) : diskUsage.map((row, i) => (
                                <tr key={i}>
                                    <td className="ltr-cell">{row.kind}</td>
                                    <td className="ltr-cell">{row.total_count}</td>
                                    <td className="ltr-cell">{row.active}</td>
                                    <td className="ltr-cell">{row.size}</td>
                                    <td className="ltr-cell">{row.reclaimable}</td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                        <div className="modal-actions">
                            <button onClick={refreshDiskUsage}>🔄 {t("diskUsage.refresh")}</button>
                            <span style={{flex: 1}}/>
                            <button onClick={() => setShowDiskUsage(false)}>{t("diskUsage.close")}</button>
                        </div>
                    </div>
                </div>
            )}

            {showCompose && (
                <div className="modal-overlay" onClick={() => setShowCompose(false)}>
                    <div className="modal modal-compose" onClick={(e) => e.stopPropagation()}>
                        <h2>📄 {t("compose.title")}</h2>
                        {composeImages.length === 0 ? (
                            <div className="preview-empty">{t("compose.empty")}</div>
                        ) : (
                            <>
                                <div className="compose-stats">
                                    {composeImages.length} image(s) in file
                                    — <strong>{composeAvailable}</strong> available locally
                                </div>
                                <div className="preview-list">
                                    {composeImages.map((item) => (
                                        <label key={item.name}
                                               className={`preview-item ${item.dockerMatch ? "compose-item-ok" : "compose-item-missing"}`}
                                               style={{cursor: "pointer"}}>
                                            <input type="checkbox" checked={composeSelected.has(item.name)}
                                                   onChange={() => toggleCompose(item.name)}/>
                                            <span className="preview-name">{item.name}</span>
                                            <span
                                                className="compose-status">{item.dockerMatch ? "✓ local" : "✗ not pulled"}</span>
                                        </label>
                                    ))}
                                </div>
                            </>
                        )}
                        <div className="compose-footer">
                            <div className="compose-btn-group">
                                <button
                                    onClick={() => setComposeSelected(new Set(composeImages.map((i) => i.name)))}>{t("compose.selectAll")}</button>
                                <button onClick={() => setComposeSelected(new Set())}>{t("compose.selectNone")}</button>
                            </div>
                            <div className="spacer"/>
                            <div className="compose-btn-group">
                                <button onClick={() => setShowCompose(false)}>{t("compose.close")}</button>
                                <button onClick={composeAddSelection} disabled={composeSelectedValid === 0}
                                        title={`${composeSelectedValid} of ${composeSelectedTotal} selected images are available`}>
                                    ➕ {t("compose.addSelection")} ({composeSelectedValid})
                                </button>
                                <button className="btn-primary" onClick={composeSaveThese}
                                        disabled={composeSelectedValid === 0}>
                                    💾 {t("compose.saveThese")} ({composeSelectedValid})
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {showProfiles && (
                <div className="modal-overlay" onClick={() => setShowProfiles(false)}>
                    <div className="modal modal-profiles" onClick={(e) => e.stopPropagation()}>
                        <h2>📁 {t("profiles.title")}</h2>
                        {profiles.length === 0 ? (
                            <div className="preview-empty">{t("profiles.empty")}</div>
                        ) : (
                            <div className="profile-list">
                                {profiles.map((p) => (
                                    <div key={p.name} className="profile-row">
                                        <span className="profile-name">{p.name}</span>
                                        <span className="profile-count">({p.images.length})</span>
                                        <span className="spacer"/>
                                        <button className="mini-btn"
                                                onClick={() => applyProfile(p)}>{t("profiles.apply")}</button>
                                        <button className="mini-btn danger"
                                                onClick={() => deleteProfileFn(p.name)}>{t("profiles.delete")}</button>
                                    </div>
                                ))}
                            </div>
                        )}
                        <div className="profile-new">
                            <input className="text-input" placeholder={t("profiles.newProfilePlaceholder")}
                                   value={newProfileName} onChange={(e) => setNewProfileName(e.target.value)}
                                   style={{flex: 1}}/>
                            <button className="btn-primary" onClick={saveCurrentAsProfile}
                                    disabled={!newProfileName.trim()}>
                                {t("profiles.saveCurrent")}
                            </button>
                        </div>
                        <div className="modal-actions">
                            <span style={{flex: 1}}/>
                            <button onClick={() => setShowProfiles(false)}>{t("profiles.close")}</button>
                        </div>
                    </div>
                </div>
            )}

            {compareResult && (
                <div className="modal-overlay" onClick={() => setCompareResult(null)}>
                    <div className="modal modal-compare" onClick={(e) => e.stopPropagation()}>
                        <h2>🔍 Compare Result</h2>
                        <div className="compare-section">
                            <h3 className="compare-missing-title">✗ Missing locally
                                ({compareResult.missing_local.length})</h3>
                            {compareResult.missing_local.length === 0 ? (
                                <div className="compare-empty">None — you have all remote images</div>
                            ) : (
                                <div className="compare-list">
                                    {compareResult.missing_local.map((m) => (
                                        <div key={m} className="compare-item missing"><span>✗</span> <code>{m}</code>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                        <div className="compare-section">
                            <h3 className="compare-extra-title">➕ Extra locally
                                ({compareResult.extra_local.length})</h3>
                            {compareResult.extra_local.length === 0 ? (
                                <div className="compare-empty">None — local matches remote</div>
                            ) : (
                                <div className="compare-list">
                                    {compareResult.extra_local.slice(0, 100).map((e) => (
                                        <div key={e} className="compare-item extra"><span>➕</span> <code>{e}</code>
                                        </div>
                                    ))}
                                    {compareResult.extra_local.length > 100 && (
                                        <div className="compare-empty">...
                                            and {compareResult.extra_local.length - 100} more</div>
                                    )}
                                </div>
                            )}
                        </div>
                        <div className="compare-section">
                            <h3 className="compare-common-title">✓ In both ({compareResult.in_both.length})</h3>
                        </div>
                        <div className="modal-actions">
                            <span style={{flex: 1}}/>
                            <button onClick={() => setCompareResult(null)}>Close</button>
                        </div>
                    </div>
                </div>
            )}

            {showDashboard && (() => {
                const totalImageBytes = images.reduce((s, img) => s + parseSize(img.size), 0);
                const totalImageMB = totalImageBytes / (1024 * 1024);
                const reclaimableSum = diskUsage.reduce((s, r) => {
                    const m = r.reclaimable.match(/([\d.]+)\s*([A-Z]+)/i);
                    if (!m) return s;
                    const v = parseFloat(m[1]);
                    const u = m[2].toUpperCase();
                    const mult: Record<string, number> = {B: 1, KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3, TB: 1024 ** 4};
                    return s + v * (mult[u] || 0);
                }, 0);
                const reclaimableMB = reclaimableSum / (1024 * 1024);
                const fmt = (mb: number) => mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${mb.toFixed(1)} MB`;
                const isCustomContext = dockerContext && dockerContext !== "default" && dockerContext !== "desktop-linux";
                return (
                    <div className="modal-overlay" onClick={() => setShowDashboard(false)}>
                        <div className="modal modal-dashboard" onClick={(e) => e.stopPropagation()}>
                            <h2>🏠 {t("dashboard.title")}</h2>
                            <div className="dash-grid">
                                <div className="dash-card">
                                    <div className="dash-label">🐳 {t("dashboard.imagesCount")}</div>
                                    <div className="dash-value">{images.length}</div>
                                    <div className="dash-sub">{t("dashboard.imagesSize")}: {fmt(totalImageMB)}</div>
                                </div>
                                <div className="dash-card">
                                    <div className="dash-label">📁 {t("dashboard.backupsCount")}</div>
                                    <div className="dash-value">{backups.length}</div>
                                    <div className="dash-sub">{t("dashboard.backupsSize")}: {fmt(totalBackupMB)}</div>
                                </div>
                                <div className="dash-card">
                                    <div className="dash-label">🕒 {t("dashboard.lastBackup")}</div>
                                    <div
                                        className="dash-value">{lastBackupTs > 0 ? formatRelative(lastBackupTs) : t("dashboard.never")}</div>
                                    <div className={isStale ? "dash-sub stale-warning" : "dash-sub"}>
                                        {settings?.stale_hours ? `stale > ${settings.stale_hours}h` : ""}
                                    </div>
                                </div>
                                <div className="dash-card">
                                    <div className="dash-label">⏰ {t("dashboard.autoBackup")}</div>
                                    <div className="dash-value">
                                        {settings?.auto_backup_enabled ? t("dashboard.enabled") : t("dashboard.disabled")}
                                    </div>
                                    <div className="dash-sub">
                                        {settings?.auto_backup_enabled
                                            ? t("dashboard.intervalMin", {n: settings.auto_backup_interval_minutes})
                                            : "—"}
                                    </div>
                                </div>
                                <div className="dash-card">
                                    <div className="dash-label">🔌 {t("dashboard.context")}</div>
                                    <div className="dash-value ltr-cell"
                                         style={{fontSize: 16}}>{dockerContext || "—"}</div>
                                    <div className={isCustomContext ? "dash-sub stale-warning" : "dash-sub"}>
                                        {isCustomContext ? "⚠ custom" : "✓ local"}
                                    </div>
                                </div>
                                <div className="dash-card">
                                    <div className="dash-label">💾 {t("dashboard.diskFree")}</div>
                                    <div className="dash-value">{fmt(reclaimableMB)}</div>
                                    <div className="dash-sub">docker system df</div>
                                </div>
                            </div>
                            <div className="modal-actions">
                                <button onClick={async () => {
                                    try {
                                        setDiskUsage(await invoke<DiskUsageRow[]>("get_disk_usage"));
                                    } catch {
                                    }
                                    loadDockerContext();
                                }}>🔄 {t("dashboard.refresh")}</button>
                                <button onClick={exportManifestFn}>📤 {t("manifest.export")}</button>
                                <button onClick={importManifestFn}>📥 {t("manifest.import")}</button>
                                <span style={{flex: 1}}/>
                                <button onClick={() => setShowDashboard(false)}>{t("dashboard.close")}</button>
                            </div>
                        </div>
                    </div>
                );
            })()}

            {renderContextMenu()}

            <div className="toast-container" aria-live="polite" aria-atomic="true">
                {toasts.map((tt) => (
                    <div key={tt.id} className={`toast toast-${tt.kind}`} role="status">
                        <span className="toast-icon">
              {tt.kind === "success" && "✓"}
                            {tt.kind === "error" && "✗"}
                            {tt.kind === "warn" && "⚠"}
                            {tt.kind === "info" && "ℹ"}
            </span>
                        <span className="toast-message">{tt.message}</span>
                    </div>
                ))}
            </div>
        </div>
    );
}

export default App;