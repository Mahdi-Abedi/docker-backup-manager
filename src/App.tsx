import {useCallback, useEffect, useMemo, useRef, useState} from "react";
import {invoke} from "@tauri-apps/api/core";
import {listen, UnlistenFn} from "@tauri-apps/api/event";
import {useTranslation} from "react-i18next";
import {isRTL} from "./i18n";
import {open, save} from "@tauri-apps/plugin-dialog";
import {getCurrentWebview} from "@tauri-apps/api/webview";
import "./App.css";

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

type LogKind = "info" | "success" | "warn" | "error";

interface LogEntry {
    time: string;
    kind: LogKind;
    text: string;
}
type Tab = "images" | "backups" | "volumes";
type BusyOp = "save" | "load" | "volume" | "pull" | "compare" | null;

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
type SortState<F> = { field: F; dir: "asc" | "desc" };

function App() {
    const {t, i18n} = useTranslation();
    const [tab, setTab] = useState<Tab>("images");
    const [images, setImages] = useState<ImageInfo[]>([]);
    const [backups, setBackups] = useState<BackupFile[]>([]);
    const [volumes, setVolumes] = useState<string[]>([]);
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
    const [showSettings, setShowSettings] = useState(false);
    const [settingsDraft, setSettingsDraft] = useState<Settings | null>(null);
    const [toasts, setToasts] = useState<Toast[]>([]);
    const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
    const [previewState, setPreviewState] = useState<PreviewState | null>(null);
    const [ctxMenu, setCtxMenu] = useState<ContextMenuState | null>(null);
    const [lastBackupTs, setLastBackupTs] = useState<number>(0);
    const [imageSort, setImageSort] = useState<SortState<ImageSortField>>({field: "repository", dir: "asc"});
    const [backupSort, setBackupSort] = useState<SortState<BackupSortField>>({field: "name", dir: "asc"});
    const toastIdRef = useRef(0);
    const searchRef = useRef<HTMLInputElement>(null);

    const showToast = useCallback((kind: Toast["kind"], message: string, duration = 3500) => {
        const id = ++toastIdRef.current;
        setToasts((prev) => [...prev, {id, kind, message}]);
        setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), duration);
    }, []);

    useEffect(() => {
        const dir = isRTL(i18n.language) ? "rtl" : "ltr";
        document.documentElement.setAttribute("dir", dir);
        document.documentElement.setAttribute("lang", i18n.language);
    }, [i18n.language]);

    useEffect(() => {
        document.documentElement.setAttribute("data-theme", darkMode ? "dark" : "light");
        localStorage.setItem("dbm-theme", darkMode ? "dark" : "light");
    }, [darkMode]);

    // addLog: فقط یک بار در فایل می‌نویسد (از طریق append_user_log)
    // بک‌اند دیگر خودش append_log_file نمی‌کند — جلوگیری از تکرار
    const addLog = useCallback((kind: LogKind, text: string) => {
        const time = new Date().toLocaleTimeString("en-GB", {hour12: false});
        setLogs((prev) => [...prev, {time, kind, text}].slice(-500));
        const fileKind = kind === "success" ? "info" : kind;
        invoke("append_user_log", {kind: fileKind, message: text}).catch(() => {
        });
    }, []);

    const translateError = useCallback((msg: string): string => {
        if (msg.includes("Docker is not running")) return t("errors.dockerNotRunning");
        if (msg.includes("Docker CLI not found")) return t("errors.dockerNotFound");
        if (msg.includes("Permission denied") || msg.includes("access is denied")) return t("errors.permissionDenied");
        return msg;
    }, [t]);

    const loadImages = async () => {
        setLoading(true);
        setError(null);
        try {
            setImages(await invoke<ImageInfo[]>("list_images"));
            setSelectedImages(new Set());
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
            setVolumes(await invoke<string[]>("list_volumes"));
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

    const refreshAll = async () => {
        await Promise.all([loadImages(), loadBackups(), loadVolumes()]);
    };

    useEffect(() => {
        refreshAll();
        loadSettingsFn();
        loadRecentLogs();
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

    // ---------- save-progress listener (StrictMode-safe) ----------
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

    // ---------- load-progress listener (StrictMode-safe) ----------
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

    // ---------- auto-backup listener (StrictMode-safe) ----------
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

    // ---------- Drag & Drop (StrictMode-safe) ----------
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

    // ---------- Actions ----------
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
            const toSave = items.filter((i) => i.action === "save").length;
            if (toSave === 0) {
                showToast("info", t("preview.nothing"));
                return;
            }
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
                    addLog("warn", `🗑 Deleted ${name}`);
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
                    addLog("warn", `🗑 Deleted ${n} file(s)`);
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

    const saveSettingsFn = async () => {
        if (!settingsDraft) return;
        try {
            await invoke("update_settings", {settings: settingsDraft});
            setSettings(settingsDraft);
            addLog("success", t("settings.saved"));
            showToast("success", t("settings.saved"));
            setShowSettings(false);
        } catch (e) {
            const msg = String(e).split("\n")[0];
            addLog("error", msg);
            showToast("error", msg);
        }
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

    const pullImage = async () => {
        if (busyOp) return;
        const name = window.prompt(t("registry.prompt"));
        if (!name) return;
        setBusyOp("pull");
        addLog("info", `Pulling ${name}...`);
        try {
            await invoke("pull_from_registry", {image: name});
            addLog("success", `✓ Pulled ${name}`);
            showToast("success", `Pulled ${name}. Refresh and save to backup if needed.`, 5000);
            await loadImages();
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
            const diff = await invoke<string[]>("compare_with_manifest", {manifestPath: path});
            if (diff.length === 0) {
                addLog("success", t("compare.none"));
                showToast("success", t("compare.none"));
            } else {
                addLog("warn", `${t("compare.missing")}: ${diff.length}`);
                diff.forEach((d) => addLog("warn", `  • ${d}`));
                showToast("warn", `${t("compare.missing")}: ${diff.length}`);
            }
        } catch (e) {
            const msg = String(e).split("\n")[0];
            addLog("error", msg);
            showToast("error", msg);
        } finally {
            setBusyOp(null);
        }
    };

    const backupVolume = async (vol: string) => {
        if (busyOp) return;
        setBusyOp("volume");
        addLog("info", `Backing up volume ${vol}...`);
        try {
            const r = await invoke<SaveResult>("backup_volume", {volume: vol});
            if (r.saved > 0) {
                addLog("success", `✓ Volume ${vol} backed up`);
                showToast("success", `Volume ${vol} backed up`);
            } else if (r.skipped > 0) {
                addLog("warn", `⊘ Volume ${vol} already backed up`);
                showToast("warn", `Volume ${vol} already backed up`);
            } else {
                addLog("error", `✗ Volume ${vol} failed`);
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

    const openFileLocation = async (path: string) => {
        try {
            await invoke("open_file_location", {path});
        } catch (e) {
            addLog("error", String(e).split("\n")[0]);
        }
    };

    // ---------- Keyboard ----------
    useEffect(() => {
        const handler = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement;
            const inInput = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
            if (e.key === "Escape") {
                if (inInput) target.blur();
                setShowSettings(false);
                setConfirmState(null);
                setPreviewState(null);
                setCtxMenu(null);
                return;
            }
            if (inInput) return;
            const mod = e.ctrlKey || e.metaKey;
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
    }, [tab, selectedBackups, saveAll, exportSettingsFn, deleteSelectedBackups]);

    useEffect(() => {
        if (!ctxMenu) return;
        const close = () => setCtxMenu(null);
        window.addEventListener("click", close);
        window.addEventListener("contextmenu", close);
        window.addEventListener("scroll", close, true);
        return () => {
            window.removeEventListener("click", close);
            window.removeEventListener("contextmenu", close);
            window.removeEventListener("scroll", close, true);
        };
    }, [ctxMenu]);

    // ---------- Sorting ----------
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

    const pct = progress.total > 0 ? (progress.current / progress.total) * 100 : 0;
    const isBusy = busyOp !== null;
    const totalInTab = tab === "images" ? images.length : tab === "backups" ? backups.length : volumes.length;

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
                 onClick={(e) => e.stopPropagation()}>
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

    return (
        <div className="app">
            <header className="app-header">
                <h1>🐳 {t("app.title")}</h1>
                <div className="header-actions">
                    <select className="lang-select" value={i18n.language.startsWith("fa") ? "fa" : "en"}
                            onChange={(e) => i18n.changeLanguage(e.target.value)}>
                        <option value="en">🌐 EN</option>
                        <option value="fa">🌐 FA</option>
                    </select>
                    <button className="theme-btn" onClick={() => setDarkMode((d) => !d)}>
                        {darkMode ? t("theme.light") : t("theme.dark")}
                    </button>
                    <button onClick={() => {
                        setShowSettings(true);
                        setSettingsDraft(settings);
                    }}>⚙ {t("settings.title")}</button>
                    <button onClick={refreshAll} disabled={loading || isBusy}>
                        {loading ? t("toolbar.loading") : `🔄 ${t("app.refresh")}`}
                    </button>
                </div>
            </header>

            <div className="tabs">
                <button className={tab === "images" ? "tab active" : "tab"} onClick={() => {
                    setTab("images");
                    setSearchQuery("");
                }}>
                    🐳 {t("tabs.images")} ({images.length})
                </button>
                <button className={tab === "backups" ? "tab active" : "tab"} onClick={() => {
                    setTab("backups");
                    setSearchQuery("");
                }}>
                    📁 {t("tabs.backups")} ({backups.length})
                </button>
                <button className={tab === "volumes" ? "tab active" : "tab"} onClick={() => {
                    setTab("volumes");
                    setSearchQuery("");
                }}>
                    💾 {t("volumes.title")} ({volumes.length})
                </button>
                <div className="backup-dir" dir="ltr" title={settings?.backup_dir}>
                    📂 <span className="dir-text">{settings?.backup_dir || "..."}</span>
                </div>
            </div>

            <div className="toolbar">
                {tab === "images" && (
                    <>
                        <button className="btn-primary" onClick={saveAll} disabled={isBusy || images.length === 0}>
                            {busyOp === "save" ? t("toolbar.saving") : `💾 ${t("toolbar.saveAll")}`}
                        </button>
                        <button onClick={() => previewSave(selectedImages.size > 0 ? Array.from(selectedImages) : null)}
                                disabled={isBusy || images.length === 0}>
                            👁 {t("toolbar.previewSave")}
                        </button>
                        <button onClick={saveSelected} disabled={isBusy || selectedImages.size === 0}>
                            💾 {t("toolbar.saveSelected")} ({selectedImages.size})
                        </button>
                        <button onClick={pullImage} disabled={isBusy}>📦 {t("registry.pull")}</button>
                        <button onClick={compareSystem} disabled={isBusy}>🔍 {t("compare.title")}</button>
                    </>
                )}
                {tab === "backups" && (
                    <>
                        <button className="btn-primary" onClick={() => loadAll(false, null)}
                                disabled={isBusy || backups.length === 0}>
                            {busyOp === "load" ? t("toolbar.loading") : `📥 ${t("toolbar.loadAll")}`}
                        </button>
                        <button onClick={() => loadAll(true, null)} disabled={isBusy || backups.length === 0}>
                            ⚠ {t("toolbar.forceLoadAll")}
                        </button>
                        <button onClick={loadSelected} disabled={isBusy || selectedBackups.size === 0}>
                            📥 {t("toolbar.loadSelected")} ({selectedBackups.size})
                        </button>
                        <button onClick={deleteSelectedBackups} disabled={isBusy || selectedBackups.size === 0}>
                            🗑 Delete ({selectedBackups.size})
                        </button>
                        <button onClick={openFolder}>📂 {t("toolbar.openFolder")}</button>
                    </>
                )}
                {tab === "volumes" && <button onClick={loadVolumes} disabled={isBusy}>🔄 Refresh Volumes</button>}
                <div className="search-wrap">
                    <span className="search-icon">🔍</span>
                    <input ref={searchRef} className="search-input" type="text" value={searchQuery}
                           onChange={(e) => setSearchQuery(e.target.value)} placeholder={t("search.images")}/>
                    {searchQuery && <button className="search-clear" onClick={() => setSearchQuery("")}>✕</button>}
                </div>
            </div>

            {isBusy && progress.total > 0 && (
                <div className="progress-wrap">
                    <div className="progress-bar">
                        <div className="progress-fill" style={{width: `${pct}%`}}/>
                    </div>
                    <div className="progress-text">{progress.current} / {progress.total} ({Math.round(pct)}%)</div>
                </div>
            )}

            {error && <div className="error">❌ {error}</div>}

            <div className="content">
                <div className="table-container">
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
                                <th className="sortable" onClick={() => setImageSort((s) => sortToggle(s, "tag"))}>
                                    {t("table.tag")}{sortIndicator(imageSort.field === "tag", imageSort.dir)}
                                </th>
                                <th className="sortable" onClick={() => setImageSort((s) => sortToggle(s, "id"))}>
                                    {t("table.id")}{sortIndicator(imageSort.field === "id", imageSort.dir)}
                                </th>
                                <th className="sortable" onClick={() => setImageSort((s) => sortToggle(s, "size"))}>
                                    {t("table.size")}{sortIndicator(imageSort.field === "size", imageSort.dir)}
                                </th>
                            </tr>
                            </thead>
                            <tbody>
                            {filteredImages.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="empty-cell">
                                        {loading ? t("empty.noImagesLoading") : q ? t("empty.noSearchResults") : t("empty.noImages")}
                                    </td>
                                </tr>
                            ) : (
                                filteredImages.map((img) => {
                                    const key = `${img.repository}:${img.tag}`;
                                    return (
                                        <tr key={img.id} className={selectedImages.has(key) ? "row-selected" : ""}
                                            onContextMenu={(e) => {
                                                e.preventDefault();
                                                setCtxMenu({
                                                    x: e.clientX, y: e.clientY,
                                                    items: [
                                                        {
                                                            label: "📋 Copy ID",
                                                            onClick: () => copyToClipboard(img.id, "ID")
                                                        },
                                                        {
                                                            label: "📋 Copy Name",
                                                            onClick: () => copyToClipboard(key, "Name")
                                                        },
                                                        {label: "👁 Preview save", onClick: () => previewSave([key])},
                                                        {label: "💾 Save this image", onClick: () => runSaveAll([key])},
                                                    ],
                                                });
                                            }}
                                        >
                                            <td className="checkbox-col"><input type="checkbox"
                                                                                checked={selectedImages.has(key)}
                                                                                onChange={() => toggleImage(key)}/></td>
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
                                <th className="sortable" onClick={() => setBackupSort((s) => sortToggle(s, "name"))}>
                                    {t("table.file")}{sortIndicator(backupSort.field === "name", backupSort.dir)}
                                </th>
                                <th className="sortable" onClick={() => setBackupSort((s) => sortToggle(s, "size_mb"))}>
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
                                    <td colSpan={6} className="empty-cell">
                                        {q ? t("empty.noSearchResults") : t("empty.noBackups")}
                                    </td>
                                </tr>
                            ) : (
                                filteredBackups.map((b) => (
                                    <tr key={b.path} className={selectedBackups.has(b.path) ? "row-selected" : ""}
                                        onContextMenu={(e) => {
                                            e.preventDefault();
                                            setCtxMenu({
                                                x: e.clientX, y: e.clientY,
                                                items: [
                                                    {label: "📥 Load", onClick: () => loadSingleFile(b.path, b.name)},
                                                    {
                                                        label: "📂 Show in folder",
                                                        onClick: () => openFileLocation(b.path)
                                                    },
                                                    {
                                                        label: "📋 Copy path",
                                                        onClick: () => copyToClipboard(b.path, "Path")
                                                    },
                                                    {
                                                        label: "🗑 Delete",
                                                        onClick: () => deleteSingleBackup(b.path, b.name),
                                                        danger: true
                                                    },
                                                ],
                                            });
                                        }}
                                    >
                                        <td className="checkbox-col"><input type="checkbox"
                                                                            checked={selectedBackups.has(b.path)}
                                                                            onChange={() => toggleBackup(b.path)}/></td>
                                        <td className="ltr-cell">{b.image_name ? <code>{b.image_name}</code> :
                                            <span className="muted">—</span>}</td>
                                        <td className="ltr-cell">{b.name}</td>
                                        <td className="ltr-cell">{b.size_mb.toFixed(1)}</td>
                                        <td className="ltr-cell">{new Date(b.modified * 1000).toLocaleString(i18n.language)}</td>
                                        <td className="actions-col">
                                            <button className="mini-btn" onClick={() => loadSingleFile(b.path, b.name)}
                                                    disabled={isBusy} title="Load">📥
                                            </button>
                                            <button className="mini-btn danger"
                                                    onClick={() => deleteSingleBackup(b.path, b.name)} disabled={isBusy}
                                                    title="Delete">🗑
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
                                <th className="actions-col">{t("table.actions")}</th>
                            </tr>
                            </thead>
                            <tbody>
                            {volumes.length === 0 ? (
                                <tr>
                                    <td colSpan={2} className="empty-cell">{t("volumes.noVolumes")}</td>
                                </tr>
                            ) : volumes.map((v) => (
                                <tr key={v}>
                                    <td className="ltr-cell">{v}</td>
                                    <td className="actions-col">
                                        <button className="mini-btn" onClick={() => backupVolume(v)}
                                                disabled={isBusy}>💾 {t("volumes.backup")}</button>
                                    </td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    )}
                </div>

                <div className="log-panel">
                    <div className="log-header">{t("log.title")}</div>
                    <div className="log-body">
                        {logs.length === 0 ? (
                            <div className="log-empty">{t("empty.noActivity")}</div>
                        ) : logs.map((l, i) => (
                            <div key={i} className={`log-entry log-${l.kind}`}>
                                <span className="log-time">[{l.time}]</span> {l.text}
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            <footer className="status-bar">
                <span>{q ? t("status.showing", {
                    current: filteredImages.length,
                    total: totalInTab
                }) : t("status.items", {count: totalInTab})}</span>
                <span className="sep">•</span>
                <span>{t("status.images", {count: images.length})}</span>
                <span className="sep">•</span>
                <span>{t("status.files", {count: backups.length, size: totalBackupMB.toFixed(1)})}</span>
                <span className="sep">•</span>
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

            {showSettings && settingsDraft && (
                <div className="modal-overlay" onClick={() => setShowSettings(false)}>
                    <div className="modal modal-settings" onClick={(e) => e.stopPropagation()}>
                        <h2>⚙ {t("settings.title")}</h2>
                        <div className="form-group">
                            <label>{t("settings.backupDir")}</label>
                            <div style={{display: "flex", gap: 8}}>
                                <input className="text-input" value={settingsDraft.backup_dir} readOnly
                                       style={{flex: 1}} dir="ltr"/>
                                <button className="mini-btn" onClick={pickBackupDir}>{t("settings.changeDir")}</button>
                            </div>
                        </div>
                        <div className="form-group">
                            <label>
                                <input type="checkbox" checked={settingsDraft.auto_backup_enabled}
                                       onChange={(e) => setSettingsDraft({
                                           ...settingsDraft,
                                           auto_backup_enabled: e.target.checked
                                       })}/>
                                {" "}{t("settings.autoBackupEnabled")}
                            </label>
                        </div>
                        {settingsDraft.auto_backup_enabled && (
                            <div className="form-group">
                                <label>{t("settings.interval")}</label>
                                <input className="text-input" type="number" min={1}
                                       value={settingsDraft.auto_backup_interval_minutes}
                                       onChange={(e) => setSettingsDraft({
                                           ...settingsDraft,
                                           auto_backup_interval_minutes: Math.max(1, Number(e.target.value))
                                       })} dir="ltr"/>
                            </div>
                        )}
                        <div className="form-group">
                            <label><input type="checkbox" checked={settingsDraft.compress_backups}
                                          onChange={(e) => setSettingsDraft({
                                              ...settingsDraft,
                                              compress_backups: e.target.checked
                                          })}/>
                                {" "}{t("settings.compress")}</label>
                        </div>
                        <div className="form-group">
                            <label><input type="checkbox" checked={settingsDraft.compare_image_ids}
                                          onChange={(e) => setSettingsDraft({
                                              ...settingsDraft,
                                              compare_image_ids: e.target.checked
                                          })}/>
                                {" "}{t("settings.compareIds")}</label>
                        </div>
                        <div className="form-group">
                            <label><input type="checkbox" checked={settingsDraft.confirm_load}
                                          onChange={(e) => setSettingsDraft({
                                              ...settingsDraft,
                                              confirm_load: e.target.checked
                                          })}/>
                                {" "}{t("settings.confirmLoad")}</label>
                        </div>
                        <div className="form-group">
                            <label><input type="checkbox" checked={settingsDraft.close_to_tray}
                                          onChange={(e) => setSettingsDraft({
                                              ...settingsDraft,
                                              close_to_tray: e.target.checked
                                          })}/>
                                {" "}{t("settings.closeToTray")}</label>
                        </div>
                        <div className="form-group">
                            <label>{t("settings.keepLast")}</label>
                            <input className="text-input" type="number" min={0}
                                   value={settingsDraft.keep_last_backups}
                                   onChange={(e) => setSettingsDraft({
                                       ...settingsDraft,
                                       keep_last_backups: Math.max(0, Number(e.target.value))
                                   })} dir="ltr"/>
                        </div>
                        <div className="form-group">
                            <label>{t("settings.staleHours")}</label>
                            <input className="text-input" type="number" min={1}
                                   value={settingsDraft.stale_hours}
                                   onChange={(e) => setSettingsDraft({
                                       ...settingsDraft,
                                       stale_hours: Math.max(1, Number(e.target.value))
                                   })} dir="ltr"/>
                        </div>
                        <div className="modal-actions">
                            <button onClick={exportSettingsFn}>📤 {t("settings.export")}</button>
                            <button onClick={importSettingsFn}>📥 {t("settings.import")}</button>
                            <span style={{flex: 1}}/>
                            <button onClick={() => setShowSettings(false)}>{t("preview.cancel")}</button>
                            <button className="btn-primary" onClick={saveSettingsFn}>{t("settings.saved")}</button>
                        </div>
                    </div>
                </div>
            )}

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
                            }}>
                                Delete
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {previewState && (
                <div className="modal-overlay" onClick={() => setPreviewState(null)}>
                    <div className="modal modal-preview" onClick={(e) => e.stopPropagation()}>
                        <h2>👁 {previewState.title}</h2>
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
                            <button className="btn-primary"
                                    onClick={previewState.onConfirm}>{t("preview.proceed")}</button>
                        </div>
                    </div>
                </div>
            )}

            {renderContextMenu()}

            <div className="toast-container">
                {toasts.map((tt) => (
                    <div key={tt.id} className={`toast toast-${tt.kind}`}>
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