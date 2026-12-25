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
    Archive,
    ArrowUpDown,
    BarChart3,
    Battery,
    BatteryCharging,
    BatteryLow,
    Box,
    Calculator,
    Calendar,
    Camera,
    CheckCircle,
    ChevronDown,
    ChevronUp,
    Clock,
    CloudDownload,
    Container,
    Download,
    Eraser,
    Eye,
    FilePlus,
    FileSpreadsheet,
    FileText,
    Filter,
    FolderOpen,
    GitBranch,
    GitCompare,
    Globe,
    HardDrive,
    Heart,
    Layers,
    LayoutDashboard,
    ListChecks,
    Lock,
    Moon,
    MoreVertical,
    Package,
    PanelLeftClose,
    PanelLeftOpen,
    Pencil,
    RefreshCw,
    Save,
    Search,
    SearchX,
    Settings as SettingsIcon,
    ShieldAlert,
    ShieldCheck,
    Sparkles,
    Square,
    Star,
    Sun,
    Terminal,
    Trash2,
    Unlock,
    Usb,
    Wand2,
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
    encrypted: boolean;
    notes: string;
    tags: string[];
    favorite: boolean;
    compression: string;
    is_split: boolean;
    parts: string[];
    kind: string; // "image" | "volume"
    backend: string; // "tar" | "registry"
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
    versioned_filenames: boolean;
    encrypt_backups: boolean;
    smart_schedule: boolean;
    min_battery_percent: number;
    watch_folder: boolean;
    compression_algorithm: string;
    compression_level: number;
    split_size_mb: number;
    secondary_backup_dir: string;
    pre_save_hook: string;
    post_save_hook: string;
    smart_backup_only_changed: boolean;
    cleanup_max_age_days: number;
    export_format: string;
    // v1.4.0
    parallel_save_count: number;
    auto_validate_interval_days: number;
    gfs_keep_daily: number;
    gfs_keep_weekly: number;
    gfs_keep_monthly: number;
    disk_warning_threshold_mb: number;
    cron_enabled: boolean;
    integrity_chain_enabled: boolean;
    resume_enabled: boolean;
    migration_include_settings: boolean;
    incremental_backup_enabled: boolean;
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
    smart_skipped: number;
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

interface ValidationResult {
    valid: boolean;
    message: string;
    image_count: number;
    blob_count_expected: number;
    blob_count_found: number;
}

interface SnapshotInfo {
    name: string;
    path: string;
    created_at: string;
    image_count: number;
    size_mb: number;
}

interface CleanupSuggestion {
    kind: string;
    message: string;
    images: string[];
}

interface BatteryInfo {
    has_battery: boolean;
    percent: number;
    charging: boolean;
}

interface TimelineGroup {
    date: string;
    entries: BackupFile[];
}

// v1.3.0
interface BackupComparison {
    file1_name: string;
    file2_name: string;
    same_image_id: boolean;
    same_tags: boolean;
    size_diff_mb: number;
    image_count_1: number;
    image_count_2: number;
    tags_only_in_1: string[];
    tags_only_in_2: string[];
    tags_in_both: string[];
    id1: string;
    id2: string;
    notes1: string;
    notes2: string;
}

interface HealthCheckRow {
    file: string;
    status: string; // "healthy" | "corrupted" | "unvalidated" | "no_manifest" | "encrypted"
    message: string;
}

interface HealthReport {
    total_backups: number;
    healthy: number;
    corrupted: number;
    unvalidated: number;
    without_manifest: number;
    encrypted_count: number;
    volume_count: number;
    total_size_mb: number;
    oldest_backup_days: number;
    no_backup_images: string[];
    stale_backups: string[];
    health_rows: HealthCheckRow[];
}

interface SizeHistoryPoint {
    date: string;
    total_size_mb: number;
    backup_count: number;
}

interface SearchHit {
    file_name: string;
    file_path: string;
    matched_images: string[];
    match_in_notes: boolean;
    match_in_tags: boolean;
    match_in_filename: boolean;
}

interface ImportResult {
    imported: number;
    skipped: number;
    failed: number;
    files: string[];
}

interface CleanupAgeResult {
    deleted: number;
    freed_mb: number;
    kept: number;
    files: string[];
}

interface RegistryStatus {
    running: boolean;
    port: number;
    container_name: string;
}

interface RegistryImage {
    repository: string;
    tags: string[];
    size_mb: number;
}

interface SizeAnomalyInfo {
    image: string;
    previous_size_mb: number;
    new_size_mb: number;
    ratio: number;
    direction: string;
}

// ==================== NEW v1.4.0 INTERFACES ====================
interface ScheduleProfile {
    name: string;
    enabled: boolean;
    cron_expression: string;
    images: string[];
    compress: boolean;
    encrypt: boolean;
    versioned_filenames: boolean;
    notes: string;
    tags: string[];
    created_at: string;
}

interface CronNextRun {
    iso: string;
    unix: number;
}

interface IntegrityCheckResult {
    total_entries: number;
    chain_valid: boolean;
    first_broken: string | null;
    message: string;
}

interface MigrationPackageResult {
    files_copied: number;
    total_size_mb: number;
    manifest_included: boolean;
    settings_included: boolean;
    script_generated: boolean;
    target_dir: string;
}

interface ContainerSnapshot {
    name: string;
    path: string;
    container_count: number;
    size_mb: number;
}

interface LayerDiffResult {
    file1_name: string;
    file2_name: string;
    layers_only_in_1: string[];
    layers_only_in_2: string[];
    layers_in_both: string[];
}

interface DiskForecast {
    enough_data: boolean;
    current_size_mb?: number;
    daily_growth_mb?: number;
    threshold_mb?: number;
    days_until_full?: number | null;
    message: string;
}

type LogKind = "info" | "success" | "warn" | "error";

interface LogEntry {
    time: string;
    kind: LogKind;
    text: string;
}

type Tab = "images" | "backups" | "volumes" | "timeline" | "settings";
type BusyOp =
    "save"
    | "load"
    | "volume"
    | "pull"
    | "compare"
    | "prune"
    | "snapshot"
    | "validate"
    | "import"
    | "compareTwo"
    | null;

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

interface VolumeRestoreState {
    volume: string;
    path: string;
    containers: string[];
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

// Filter type for backups tab
interface BackupFilters {
    encrypted: boolean | null;
    favorites: boolean;
    split: boolean;
    withNotes: boolean;
    withTags: boolean;
    large: boolean;
    old: boolean;
    recent: boolean;
    unvalidated: boolean;
    corrupted: boolean;
    kind: "all" | "image" | "volume";
}

const DEFAULT_FILTERS: BackupFilters = {
    encrypted: null,
    favorites: false,
    split: false,
    withNotes: false,
    withTags: false,
    large: false,
    old: false,
    recent: false,
    unvalidated: false,
    corrupted: false,
    kind: "all",
};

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
    iconNode: ReactNode; title: string; hint?: string;
    actionLabel?: string; onAction?: () => void;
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

// ==================== APP ====================
function App() {
    const {t, i18n} = useTranslation();

    // Core state
    const [tab, setTab] = useState<Tab>("images");
    const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
        return localStorage.getItem("dbm-sidebar-collapsed") === "true";
    });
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

    // Activity drawer
    const [logDrawerOpen, setLogDrawerOpen] = useState(false);
    const [newLogCount, setNewLogCount] = useState(0);
    const logDrawerOpenRef = useRef(false);
    useEffect(() => {
        logDrawerOpenRef.current = logDrawerOpen;
    }, [logDrawerOpen]);

    // Command palette
    const [showCommandPalette, setShowCommandPalette] = useState(false);
    const [commandQuery, setCommandQuery] = useState("");
    const [commandIndex, setCommandIndex] = useState(0);

    // Batch 1
    const [logSearch, setLogSearch] = useState("");
    const [validating, setValidating] = useState<Set<string>>(new Set());
    const [validationResults, setValidationResults] = useState<Record<string, ValidationResult>>({});

    // Batch 2
    const [batteryInfo, setBatteryInfo] = useState<BatteryInfo | null>(null);
    const [dockerRunning, setDockerRunning] = useState<boolean | null>(null);
    const [startingDocker, setStartingDocker] = useState(false);
    const [dockerStartProgress, setDockerStartProgress] = useState(0);
    const [pendingFileFromWatcher, setPendingFileFromWatcher] = useState<string | null>(null);

    // Batch 3
    const [showEncryptionModal, setShowEncryptionModal] = useState(false);
    const [hasSessionPassword, setHasSessionPassword] = useState(false);
    const [passwordDraft, setPasswordDraft] = useState("");
    const [passwordConfirmDraft, setPasswordConfirmDraft] = useState("");
    const [showSnapshots, setShowSnapshots] = useState(false);
    const [snapshots, setSnapshots] = useState<SnapshotInfo[]>([]);

    // Batch 4
    const [cleanupSuggestions, setCleanupSuggestions] = useState<CleanupSuggestion[]>([]);
    const [showCleanup, setShowCleanup] = useState(false);
    const [showReportModal, setShowReportModal] = useState(false);
    const [reportFormat, setReportFormat] = useState<"html" | "markdown">("html");
    const [showPortableModal, setShowPortableModal] = useState(false);

    // Timeline
    const [timelineData, setTimelineData] = useState<TimelineGroup[]>([]);
    const [timelineLoading, setTimelineLoading] = useState(false);

    // Volume restore safety
    const [pendingVolumeRestore, setPendingVolumeRestore] = useState<VolumeRestoreState | null>(null);

    // ==================== NEW v1.3.0 STATE ====================
    // Metadata edit modal
    const [showMetadataModal, setShowMetadataModal] = useState(false);
    const [metadataTarget, setMetadataTarget] = useState<BackupFile | null>(null);
    const [metadataNotes, setMetadataNotes] = useState("");
    const [metadataTags, setMetadataTags] = useState("");
    const [metadataFavorite, setMetadataFavorite] = useState(false);

    // Compare two backups
    const [showCompareTwo, setShowCompareTwo] = useState(false);
    const [compareTwoResult, setCompareTwoResult] = useState<BackupComparison | null>(null);
    const [compareTwoFile1, setCompareTwoFile1] = useState<string>("");
    const [compareTwoFile2, setCompareTwoFile2] = useState<string>("");

    // Validate all
    const [showValidateAll, setShowValidateAll] = useState(false);
    const [validateAllRows, setValidateAllRows] = useState<HealthCheckRow[]>([]);
    const [validateAllProgress, setValidateAllProgress] = useState({current: 0, total: 0});

    // Health report
    const [showHealthReport, setShowHealthReport] = useState(false);
    const [healthReport, setHealthReport] = useState<HealthReport | null>(null);

    // Restore as new tag
    const [showRestoreAsNewTag, setShowRestoreAsNewTag] = useState(false);
    const [restoreAsNewTagFile, setRestoreAsNewTagFile] = useState<BackupFile | null>(null);
    const [restoreAsNewTagValue, setRestoreAsNewTagValue] = useState("");
    const [restoreAsNewTagPreserve, setRestoreAsNewTagPreserve] = useState(true);

    // Import from anywhere
    const [showImportAnywhere, setShowImportAnywhere] = useState(false);
    const [importResult, setImportResult] = useState<ImportResult | null>(null);

    // Size history
    const [showSizeHistory, setShowSizeHistory] = useState(false);
    const [sizeHistory, setSizeHistory] = useState<SizeHistoryPoint[]>([]);

    // Deep search
    const [showDeepSearch, setShowDeepSearch] = useState(false);
    const [deepSearchQuery, setDeepSearchQuery] = useState("");
    const [deepSearchResults, setDeepSearchResults] = useState<SearchHit[]>([]);
    const [deepSearching, setDeepSearching] = useState(false);
    const [deepSearchDone, setDeepSearchDone] = useState(false);

    // Cleanup by age
    const [showCleanupAge, setShowCleanupAge] = useState(false);
    const [showRegistryModal, setShowRegistryModal] = useState(false);
    const [registryStatus, setRegistryStatus] = useState<RegistryStatus | null>(null);
    const [registryImages, setRegistryImages] = useState<RegistryImage[]>([]);
    const [registryLoading, setRegistryLoading] = useState(false);
    const [cleanupAgeDays, setCleanupAgeDays] = useState(30);
    const [cleanupAgeResult, setCleanupAgeResult] = useState<CleanupAgeResult | null>(null);

    // Filter
    const [showFilterModal, setShowFilterModal] = useState(false);
    const [filters, setFilters] = useState<BackupFilters>(DEFAULT_FILTERS);

    // ==================== NEW v1.4.0 STATE ====================
    // Schedule profiles
    const [showSchedules, setShowSchedules] = useState(false);
    const [schedules, setSchedules] = useState<ScheduleProfile[]>([]);
    const [scheduleDraft, setScheduleDraft] = useState<ScheduleProfile | null>(null);
    const [cronPreview, setCronPreview] = useState<CronNextRun[]>([]);

    // Container snapshots
    const [showContainerSnapshots, setShowContainerSnapshots] = useState(false);
    const [containerSnapshots, setContainerSnapshots] = useState<ContainerSnapshot[]>([]);

    // Migration
    const [showMigration, setShowMigration] = useState(false);
    const [migrationTargetDir, setMigrationTargetDir] = useState("");
    const [migrationSelectedImages, setMigrationSelectedImages] = useState<Set<string>>(new Set());
    const [migrationResult, setMigrationResult] = useState<MigrationPackageResult | null>(null);

    // Point-in-time restore
    const [showPointInTime, setShowPointInTime] = useState(false);
    const [pointInTimeDate, setPointInTimeDate] = useState("");

    // Integrity
    const [integrityResult, setIntegrityResult] = useState<IntegrityCheckResult | null>(null);

    // Layer diff
    const [showLayerDiff, setShowLayerDiff] = useState(false);
    const [layerDiffResult, setLayerDiffResult] = useState<LayerDiffResult | null>(null);
    const [layerDiffFile1, setLayerDiffFile1] = useState("");
    const [layerDiffFile2, setLayerDiffFile2] = useState("");

    // Disk forecast
    const [diskForecast, setDiskForecast] = useState<DiskForecast | null>(null);

    // Docker Hub import
    const [showDockerHubImport, setShowDockerHubImport] = useState(false);
    const [dockerHubUsername, setDockerHubUsername] = useState("");
    const [dockerHubImporting, setDockerHubImporting] = useState(false);

    // Export script
    const [showExportScript, setShowExportScript] = useState(false);
    const [exportScriptFile, setExportScriptFile] = useState<BackupFile | null>(null);

    // Selective restore
    const [showSelectiveRestore, setShowSelectiveRestore] = useState(false);
    const [selectiveRestoreFile] = useState<BackupFile | null>(null);
    const [selectiveRestorePatterns, setSelectiveRestorePatterns] = useState("");

    // GFS rotation
    const [showGfsRotation, setShowGfsRotation] = useState(false);
    const [gfsDaily, setGfsDaily] = useState(7);
    const [gfsWeekly, setGfsWeekly] = useState(4);
    const [gfsMonthly, setGfsMonthly] = useState(12);

    // Search by layer
    const [showLayerSearch, setShowLayerSearch] = useState(false);
    const [layerSearchQuery, setLayerSearchQuery] = useState("");
    const [layerSearchResults, setLayerSearchResults] = useState<SearchHit[]>([]);
    const [layerSearching, setLayerSearching] = useState(false);
    const [layerSearchDone, setLayerSearchDone] = useState(false);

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

    useEffect(() => {
        localStorage.setItem("dbm-sidebar-collapsed", String(sidebarCollapsed));
    }, [sidebarCollapsed]);

    // ==================== LOG ====================
    const addLog = useCallback((kind: LogKind, text: string) => {
        const time = new Date().toLocaleTimeString("en-GB", {hour12: false});
        setLogs((prev) => [...prev, {time, kind, text}].slice(-500));
        const fileKind = kind === "success" ? "info" : kind;
        invoke("append_user_log", {kind: fileKind, message: text}).catch(() => {
        });
        if (!logDrawerOpenRef.current) setNewLogCount((c) => c + 1);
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

    const loadSessionPasswordStatus = async () => {
        try {
            const has = await invoke<boolean>("has_session_password");
            setHasSessionPassword(has);
        } catch {
        }
    };

    const loadBattery = async () => {
        try {
            setBatteryInfo(await invoke<BatteryInfo>("get_battery_info"));
        } catch {
        }
    };

    const loadTimeline = async () => {
        setTimelineLoading(true);
        try {
            setTimelineData(await invoke<TimelineGroup[]>("get_timeline_data"));
        } catch (e) {
            console.error(e);
        } finally {
            setTimelineLoading(false);
        }
    };

    const refreshAll = async () => {
        await Promise.all([loadImages(), loadBackups(), loadVolumes()]);
        loadDockerContext();
    };

    const startDocker = async () => {
        if (startingDocker) return;
        setStartingDocker(true);
        setDockerStartProgress(0);
        try {
            await invoke<boolean>("start_docker");
            // docker-started event will handle the rest
        } catch (e) {
            showToast("error", String(e).split("\n")[0], 6000);
            setStartingDocker(false);
            setDockerStartProgress(0);
        }
    };

    useEffect(() => {
        let un: UnlistenFn | undefined;
        let cancelled = false;
        (async () => {
            un = await listen<SizeAnomalyInfo>("size-anomaly-detected", (evt) => {
                const d = evt.payload;
                const msg = t("sizeAnomaly.detected", {
                    image: d.image,
                    previous: d.previous_size_mb.toFixed(1),
                    current: d.new_size_mb.toFixed(1),
                    ratio: d.ratio.toFixed(1),
                });
                addLog("warn", msg);
                showToast("warn", msg, 8000);
            });
            if (cancelled) {
                un?.();
            }
        })();
        return () => {
            cancelled = true;
            un?.();
        };
    }, [addLog, showToast, t]);

    useEffect(() => {
        refreshAll();
        loadSettingsFn();
        loadRecentLogs();
        loadDockerContext();
        loadSessionPasswordStatus();
        loadBattery();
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

    useEffect(() => {
        const id = setInterval(loadBattery, 300000);
        return () => clearInterval(id);
    }, []);

    // Auto-check Docker every 15 seconds
    useEffect(() => {
        let lastRunning: boolean | null = null;
        let isFirst = true;

        const check = async () => {
            try {
                const running = await invoke<boolean>("check_docker");
                setDockerRunning(running);

                if (!isFirst) {
                    if (running && lastRunning === false) {
                        // Docker just came back online
                        showToast("success", t("docker.reconnected"), 4000);
                        await refreshAll();
                    } else if (!running && lastRunning === true) {
                        // Docker just went offline
                        showToast("warn", t("docker.stopped"), 5000);
                    }
                }

                lastRunning = running;
                isFirst = false;
            } catch {
                setDockerRunning(false);
            }
        };

        check();
        const id = setInterval(check, 15000);
        return () => clearInterval(id);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Docker start progress
    useEffect(() => {
        let un1: UnlistenFn | undefined;
        let un2: UnlistenFn | undefined;
        let cancelled = false;
        (async () => {
            un1 = await listen<number>("docker-start-progress", (evt) => {
                setDockerStartProgress(evt.payload);
            });
            un2 = await listen("docker-started", () => {
                setStartingDocker(false);
                setDockerStartProgress(0);
                setDockerRunning(true);  // ← اضافه شد: حالت docker را هم true کن
                showToast("success", t("docker.started"), 4000);
                refreshAll();
            });
            if (cancelled) {
                un1?.();
                un2?.();
            }
        })();
        return () => {
            cancelled = true;
            un1?.();
            un2?.();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [showToast, t]);

    useEffect(() => {
        let un1: UnlistenFn | undefined;
        let un2: UnlistenFn | undefined;
        let cancelled = false;
        (async () => {
            un1 = await listen<string>("manifest-save-error", (evt) => {
                const msg = t("errors.manifestSaveFailed", {error: evt.payload});
                addLog("error", msg);
                showToast("error", msg, 8000);
            });
            un2 = await listen<string>("post-save-hook-error", (evt) => {
                addLog("warn", t("errors.postSaveHookFailed", {error: evt.payload}));
            });
            if (cancelled) {
                un1?.();
                un2?.();
            }
        })();
        return () => {
            cancelled = true;
            un1?.();
            un2?.();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [addLog, showToast, t]);

    useEffect(() => {
        let un: UnlistenFn | undefined;
        let cancelled = false;
        (async () => {
            un = await listen<{
                phase: string;
                total?: number;
                current?: number
            }>("dockerhub-import-progress", (evt) => {
                const p = evt.payload;
                if (p.phase === "discovered" && p.total) {
                    addLog("info", t("log.dockerHubReposFound", {count: p.total}));
                } else if (p.phase === "pulling" && p.current && p.total) {
                    setProgress({current: p.current, total: p.total});
                }
            });
            if (cancelled) {
                un?.();
            }
        })();
        return () => {
            cancelled = true;
            un?.();
        };
    }, [addLog, t]);

    useEffect(() => {
        if (tab === "timeline") loadTimeline();
    }, [tab]);

    useEffect(() => {
        if (!settings) return;
        if (settings.watch_folder) {
            invoke("start_file_watcher").catch((e) => console.error("start watcher", e));
        } else {
            invoke("stop_file_watcher").catch((e) => console.error("stop watcher", e));
        }
    }, [settings?.watch_folder]);

    // ==================== NEW v1.3.0 LOADERS ====================
    const loadHealthReport = async () => {
        try {
            setHealthReport(await invoke<HealthReport>("get_health_report"));
        } catch (e) {
            showToast("error", String(e).split("\n")[0]);
        }
    };

    const loadSizeHistory = async () => {
        try {
            setSizeHistory(await invoke<SizeHistoryPoint[]>("get_size_history"));
        } catch (e) {
            showToast("error", String(e).split("\n")[0]);
        }
    };

    // ==================== EVENT LISTENERS ====================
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
                else if (p.status === "cancelled") addLog("warn", t("log.cancelled"));
                else if (p.status === "docker-stopped") {
                    addLog("warn", t("docker.stoppedMidOperation"));
                    showToast("warn", t("docker.stoppedMidOperation"), 8000);
                }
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
                else if (p.status === "cancelled") addLog("warn", t("log.cancelled"));
                else if (p.status === "docker-stopped") {
                    addLog("warn", t("docker.stoppedMidOperation"));
                    showToast("warn", t("docker.stoppedMidOperation"), 8000);
                }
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
                addLog("success", t("notifications.autoBackupFinished"));
                showToast("success", t("notifications.autoBackupFinished"));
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
    }, [addLog, showToast, t]);

    // Tray listeners
    useEffect(() => {
        let un1: UnlistenFn | undefined;
        let un2: UnlistenFn | undefined;
        let un3: UnlistenFn | undefined;
        let cancelled = false;
        (async () => {
            un1 = await listen("tray-save-selected", () => {
                if (selectedImages.size > 0) {
                    runSaveAll(Array.from(selectedImages), null);
                } else {
                    showToast("warn", t("errors.noImagesSelected"));
                }
            });
            un2 = await listen("open-dashboard", () => {
                openDashboard();
            });
            un3 = await listen("open-settings", () => {
                setTab("settings");
            });
            if (cancelled) {
                un1?.();
                un2?.();
                un3?.();
            }
        })();
        return () => {
            cancelled = true;
            un1?.();
            un2?.();
            un3?.();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedImages, t]);

    // File watcher event
    useEffect(() => {
        let un: UnlistenFn | undefined;
        let cancelled = false;
        (async () => {
            un = await listen<string>("file-watcher-detected", (evt) => {
                const name = evt.payload;
                setPendingFileFromWatcher(name);
                addLog("info", t("fileWatcher.newFileDetected", {name}));
            });
            if (cancelled) {
                un?.();
            }
        })();
        return () => {
            cancelled = true;
            un?.();
        };
    }, [addLog, t]);

    // Drag & Drop
    useEffect(() => {
        let unlisten: UnlistenFn | undefined;
        let cancelled = false;
        (async () => {
            const webview = getCurrentWebview();
            unlisten = await webview.onDragDropEvent((event) => {
                if (event.payload.type === "drop") {
                    const paths = event.payload.paths.filter((p) => {
                        const name = p.split(/[\\/]/).pop() || "";
                        return name.endsWith(".tar") || name.endsWith(".tar.gz")
                            || name.endsWith(".tar.zst") || name.endsWith(".enc");
                    });
                    if (paths.length === 0) return;
                    addLog("info", t("log.filesDropped", {count: paths.length}));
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
                        if (ok > 0) showToast("success", t("notifications.filesLoaded", {count: ok}));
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
    }, [addLog, showToast, t]);

    // Close dropdowns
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

    // ==================== SAVE / LOAD HANDLERS ====================
    const runSaveAll = async (imagesList: string[] | null, meta: {
        notes?: string;
        tags?: string[];
        favorite?: boolean
    } | null) => {
        setBusyOp("save");
        setProgress({current: 0, total: imagesList?.length ?? images.length});
        addLog("info", imagesList ? t("log.saveSelectedStart", {count: imagesList.length}) : t("log.saveAllStart"));
        try {
            const params: Record<string, unknown> = {};
            if (meta?.notes) params.notes = meta.notes;
            if (meta?.tags && meta.tags.length > 0) params.tags = meta.tags;
            if (meta?.favorite) params.favorite = meta.favorite;
            if (imagesList) params.images = imagesList;

            const cmd = imagesList ? "save_selected_images" : "save_all_images";
            const r = await invoke<SaveResult>(cmd, params);

            addLog("info", t("log.saveAllDone", {saved: r.saved, skipped: r.skipped, failed: r.failed}));
            if (r.saved > 0) showToast("success", t("notifications.saveResult", {
                saved: r.saved,
                skipped: r.skipped,
                failed: r.failed
            }));
            else if (r.skipped > 0) showToast("warn", t("notifications.allAlreadySaved", {count: r.skipped}));
            if (r.smart_skipped > 0) {
                addLog("info", t("log.smartSkippedCount", {count: r.smart_skipped}));
            }
            if (r.rotated > 0) {
                const rotMsg = t("notifications.rotatedCount", {count: r.rotated});
                showToast("info", rotMsg);
                addLog("info", rotMsg);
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

    const saveAll = useCallback(() => runSaveAll(null, null), [images, busyOp]);

    const saveAllWithMetadata = () => {
        // Open metadata modal first for Save All (with notes/tags)
        setMetadataTarget(null); // null = save all
        setMetadataNotes("");
        setMetadataTags("");
        setMetadataFavorite(false);
        setShowMetadataModal(true);
    };

    const saveSelected = () => {
        if (busyOp || selectedImages.size === 0) return;
        runSaveAll(Array.from(selectedImages), null);
    };

    const previewSave = async (imagesList: string[] | null) => {
        try {
            const items = await invoke<PreviewItem[]>("preview_save", {images: imagesList});
            setPreviewState({
                title: t("preview.saveTitle"),
                items,
                onConfirm: async () => {
                    setPreviewState(null);
                    await runSaveAll(imagesList, null);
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
            if (r.loaded > 0) showToast("success", t("notifications.filesLoaded", {count: r.loaded}));
            else if (r.skipped > 0) showToast("warn", t("notifications.allAlreadyLoaded", {count: r.skipped}));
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
            if (r.loaded > 0) showToast("success", t("notifications.fileLoaded", {name}));
            else if (r.skipped > 0) showToast("warn", t("notifications.fileAlreadyLoaded", {name}));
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
            title: t("confirm.deleteBackupTitle"),
            message: t("confirm.deleteBackupMessage", {name}),
            onConfirm: async () => {
                try {
                    await invoke("delete_backup_file", {path});
                    addLog("warn", t("log.deleted", {name}));
                    showToast("success", t("log.deleted", {name}));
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
            title: t("confirm.deleteBackupsTitle"),
            message: t("confirm.deleteBackupsMessage", {count: selectedBackups.size}),
            onConfirm: async () => {
                try {
                    const n = await invoke<number>("delete_backup_files", {paths: Array.from(selectedBackups)});
                    addLog("warn", t("log.deletedFilesCount", {count: n}));
                    showToast("success", t("log.deletedFilesCount", {count: n}));
                    setSelectedBackups(new Set());
                    await loadBackups();
                } catch (e) {
                    const msg = String(e).split("\n")[0];
                    addLog("error", msg);
                    showToast("error", msg);
                }
            },
        });
    }, [selectedBackups, addLog, showToast, t]);

    const openFolder = async () => {
        try {
            await invoke("open_backup_folder");
        } catch (e) {
            addLog("error", String(e).split("\n")[0]);
        }
    };

    // ==================== SETTINGS HANDLERS ====================
    const settingsDirty = useMemo(() => {
        if (!settings || !settingsDraft) return false;
        return JSON.stringify(settings) !== JSON.stringify(settingsDraft);
    }, [settings, settingsDraft]);

    const saveSettingsFn = async () => {
        if (!settingsDraft) return;
        if (settingsDraft.encrypt_backups && !hasSessionPassword) {
            setShowEncryptionModal(true);
            return;
        }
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

    const pickSecondaryDir = async () => {
        const selected = await open({directory: true});
        if (selected && typeof selected === "string") {
            setSettingsDraft((d) => (d ? {...d, secondary_backup_dir: selected} : d));
        }
    };

    const exportSettingsFn = useCallback(async () => {
        const path = await save({defaultPath: "dbm-settings.json", filters: [{name: "JSON", extensions: ["json"]}]});
        if (path && typeof path === "string") {
            try {
                await invoke("export_settings", {path});
                addLog("success", t("settings.exported"));
                showToast("success", t("settings.exported"));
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
                addLog("success", t("settings.imported"));
                showToast("success", t("settings.imported"));
            } catch (e) {
                const msg = String(e).split("\n")[0];
                addLog("error", msg);
                showToast("error", msg);
            }
        }
    };

    // ==================== NEW v1.4.0 HANDLERS ====================
    const createContainerSnapshot = async () => {
        const name = window.prompt(t("containerSnapshots.createPrompt"), "");
        if (name === null) return;
        try {
            const info = await invoke<ContainerSnapshot>("create_container_snapshot", {name: name || ""});
            showToast("success", t("containerSnapshots.created", {name: info.name, count: info.container_count}));
            await loadContainerSnapshots();
        } catch (e) {
            showToast("error", String(e).split("\n")[0]);
        }
    };

    // ==================== REGISTRY / COMPARE ====================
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

    // ==================== VOLUME HANDLERS ====================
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
        addLog("info", t("volumes.backingUp", {name: vol}));
        try {
            const r = await invoke<SaveResult>("backup_volume", {volume: vol, compress});
            if (r.saved > 0) {
                addLog("success", t("volumes.backedUp", {name: vol}));
                showToast("success", t("volumes.backedUp", {name: vol}));
            } else if (r.skipped > 0) {
                addLog("warn", t("volumes.alreadyBackedUp", {name: vol}));
                showToast("warn", t("volumes.alreadyBackedUp", {name: vol}));
            } else {
                addLog("error", t("volumes.backupFailed", {name: vol, error: r.dir}));
                showToast("error", t("volumes.backupFailedSeeLog", {name: vol}), 6000);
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

    const doRestoreVolume = async (volume: string, path: string, stopContainers: boolean) => {
        setBusyOp("volume");
        addLog("info", t("volumes.restoring", {name: volume}));
        try {
            await invoke("restore_volume", {volume, path, stopContainers});
            addLog("success", t("volumes.restored", {name: volume}));
            showToast("success", t("volumes.restored", {name: volume}));
        } catch (e) {
            const msg = String(e).split("\n")[0];
            addLog("error", msg);
            showToast("error", msg);
        } finally {
            setBusyOp(null);
        }
    };

    const restoreVolume = async (volume: string, path: string) => {
        try {
            const containers = await invoke<string[]>("find_volume_containers", {volume});
            if (containers.length > 0) {
                setPendingVolumeRestore({volume, path, containers});
                return;
            }
        } catch (e) {
            console.error(e);
        }
        await doRestoreVolume(volume, path, false);
    };

    const openFileLocation = async (path: string) => {
        try {
            await invoke("open_file_location", {path});
        } catch (e) {
            addLog("error", String(e).split("\n")[0]);
        }
    };

    // ==================== DISK / PRUNE ====================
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

    // ==================== COMPOSE ====================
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
            showToast("warn", t("compose.noLocalMatch"));
            return;
        }
        setSelectedImages((prev) => {
            const n = new Set(prev);
            valid.forEach((k) => n.add(k));
            return n;
        });
        setShowCompose(false);
        showToast("success", t("compose.addedToSelection", {count: valid.length}));
    };

    const composeSaveThese = async () => {
        const valid = composeImages.filter((i) => composeSelected.has(i.name) && i.dockerMatch).map((i) => i.dockerMatch!);
        if (valid.length === 0) {
            showToast("warn", t("compose.noLocalMatch"));
            return;
        }
        setShowCompose(false);
        await runSaveAll(valid, null);
    };

    // ==================== PROFILES ====================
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

    // ==================== END OF PART 2 ====================
    // ==================== MANIFEST ====================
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

    // ==================== DASHBOARD ====================
    const openDashboard = async () => {
        try {
            setDiskUsage(await invoke<DiskUsageRow[]>("get_disk_usage"));
        } catch {
        }
        loadDockerContext();
        setShowDashboard(true);
    };

    // ==================== CANCEL / VALIDATE ====================
    const cancelOperation = async () => {
        try {
            await invoke("cancel_operation");
            showToast("warn", t("cancel.cancelling"));
        } catch (e) {
            console.error(e);
        }
    };

    const validateBackup = async (path: string, name: string) => {
        setValidating((prev) => new Set(prev).add(path));
        addLog("info", t("log.validatingFile", {name}));
        try {
            const r = await invoke<ValidationResult>("validate_backup_file", {path});
            setValidationResults((prev) => ({...prev, [path]: r}));
            if (r.valid) {
                const msg = t("log.validFile", {name, message: r.message});
                addLog("success", msg);
                showToast("success", msg);
            } else {
                const friendly = r.message.includes("password required") ? t("encryption.passwordRequiredValidate") : r.message;
                const msg = t("log.invalidFile", {name, message: friendly});
                addLog("error", msg);
                showToast("error", msg);
            }
        } catch (e) {
            const msg = String(e).split("\n")[0];
            addLog("error", msg);
            showToast("error", msg);
        } finally {
            setValidating((prev) => {
                const n = new Set(prev);
                n.delete(path);
                return n;
            });
        }
    };

    // ==================== FILE WATCHER ====================
    const handleWatcherLoadNow = async () => {
        if (!pendingFileFromWatcher) return;
        const match = backups.find((b) => b.name === pendingFileFromWatcher);
        if (match) {
            await loadSingleFile(match.path, match.name);
        } else {
            await loadBackups();
            const fresh = (await invoke<BackupFile[]>("list_backup_files")).find((b) => b.name === pendingFileFromWatcher);
            if (fresh) await loadSingleFile(fresh.path, fresh.name);
            else showToast("error", t("log.fileNotFound", {name: pendingFileFromWatcher}));
        }
        setPendingFileFromWatcher(null);
    };

    // ==================== ENCRYPTION ====================
    const openEncryptionModal = () => {
        setPasswordDraft("");
        setPasswordConfirmDraft("");
        setShowEncryptionModal(true);
    };

    const saveEncryptionPassword = async () => {
        if (passwordDraft.length < 4) {
            showToast("warn", t("encryption.passwordTooShort"));
            return;
        }
        if (passwordDraft !== passwordConfirmDraft) {
            showToast("warn", t("encryption.passwordMismatch"));
            return;
        }
        try {
            await invoke("set_session_password", {password: passwordDraft});
            setHasSessionPassword(true);
            setShowEncryptionModal(false);
            setPasswordDraft("");
            setPasswordConfirmDraft("");
            addLog("success", t("encryption.passwordSet"));
            showToast("success", t("encryption.passwordSet"));
        } catch (e) {
            showToast("error", String(e).split("\n")[0]);
        }
    };

    const clearEncryptionPassword = async () => {
        try {
            await invoke("clear_session_password");
            setHasSessionPassword(false);
            setShowEncryptionModal(false);
            addLog("info", t("encryption.passwordCleared"));
            showToast("info", t("encryption.passwordCleared"));
        } catch (e) {
            showToast("error", String(e).split("\n")[0]);
        }
    };

    // ==================== SNAPSHOTS ====================
    const loadSnapshots = async () => {
        try {
            setSnapshots(await invoke<SnapshotInfo[]>("list_snapshots"));
        } catch (e) {
            showToast("error", String(e).split("\n")[0]);
        }
    };

    const openSnapshots = async () => {
        await loadSnapshots();
        setShowSnapshots(true);
    };

    const createSnapshot = () => {
        const name = window.prompt(t("snapshots.createPrompt"), "");
        if (name === null) return;
        (async () => {
            try {
                const info = await invoke<SnapshotInfo>("create_snapshot", {name: name || ""});
                addLog("success", t("snapshots.created", {name: info.name, count: info.image_count}));
                showToast("success", t("snapshots.created", {name: info.name, count: info.image_count}));
                await loadSnapshots();
            } catch (e) {
                const msg = String(e).split("\n")[0];
                addLog("error", msg);
                showToast("error", msg);
            }
        })();
    };

    const restoreSnapshot = (name: string) => {
        setConfirmState({
            title: t("snapshots.restore"),
            message: t("snapshots.restoreConfirm", {name}),
            onConfirm: async () => {
                setBusyOp("snapshot");
                try {
                    await invoke<LoadResult>("restore_snapshot", {name});
                    addLog("success", t("snapshots.restored", {name}));
                    showToast("success", t("snapshots.restored", {name}));
                    await loadImages();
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

    const deleteSnapshotFn = (name: string) => {
        setConfirmState({
            title: t("snapshots.delete"),
            message: t("snapshots.deleteConfirm", {name}),
            onConfirm: async () => {
                try {
                    await invoke("delete_snapshot", {name});
                    addLog("warn", t("snapshots.deleted", {name}));
                    showToast("success", t("snapshots.deleted", {name}));
                    await loadSnapshots();
                } catch (e) {
                    const msg = String(e).split("\n")[0];
                    addLog("error", msg);
                    showToast("error", msg);
                }
            },
        });
    };

    // ==================== PORTABLE BACKUP ====================
    const exportPortable = async () => {
        const target = await open({directory: true});
        if (!target || typeof target !== "string") return;
        try {
            const count = await invoke<number>("export_portable_backup", {targetDir: target});
            addLog("success", t("portable.exported", {count}));
            showToast("success", t("portable.exported", {count}));
        } catch (e) {
            const msg = String(e).split("\n")[0];
            addLog("error", msg);
            showToast("error", msg);
        }
    };

    const importPortable = async () => {
        const source = await open({directory: true});
        if (!source || typeof source !== "string") return;
        try {
            const count = await invoke<number>("import_portable_backup", {sourceDir: source});
            addLog("success", t("portable.imported", {count}));
            showToast("success", t("portable.imported", {count}));
            await loadBackups();
        } catch (e) {
            const msg = String(e).split("\n")[0];
            addLog("error", msg);
            showToast("error", msg);
        }
    };

    // ==================== CLEANUP ====================
    const loadCleanup = async () => {
        try {
            setCleanupSuggestions(await invoke<CleanupSuggestion[]>("get_cleanup_suggestions"));
        } catch (e) {
            showToast("error", String(e).split("\n")[0]);
        }
    };

    const openCleanup = async () => {
        await loadCleanup();
        setShowCleanup(true);
    };

    const applyCleanup = (suggestion: CleanupSuggestion) => {
        if (suggestion.kind === "prune") {
            runPrune();
            setShowCleanup(false);
        } else if (suggestion.kind === "backup") {
            runSaveAll(suggestion.images, null);
            setShowCleanup(false);
        } else if (suggestion.kind === "delete_old") {
            setConfirmState({
                title: t("cleanup.kindDeleteOld"),
                message: t("cleanup.applyConfirm"),
                onConfirm: async () => {
                    try {
                        const dir = settings?.backup_dir || "";
                        const paths = suggestion.images.map((f) => `${dir}/${f}`);
                        const n = await invoke<number>("delete_backup_files", {paths});
                        addLog("warn", `Deleted ${n} file(s)`);
                        showToast("success", t("cleanup.applied"));
                        await loadBackups();
                        await loadCleanup();
                    } catch (e) {
                        showToast("error", String(e).split("\n")[0]);
                    }
                },
            });
            setShowCleanup(false);
        }
    };

    // ==================== REPORT ====================
    const generateReportFn = async () => {
        const path = await save({
            defaultPath: `dbm-report-${new Date().toISOString().slice(0, 10)}.${reportFormat === "html" ? "html" : "md"}`,
            filters: reportFormat === "html"
                ? [{name: "HTML", extensions: ["html"]}]
                : [{name: "Markdown", extensions: ["md"]}],
        });
        if (!path || typeof path !== "string") return;
        try {
            await invoke("generate_report", {path, format: reportFormat});
            addLog("success", t("report.exported"));
            showToast("success", t("report.exported"));
            setShowReportModal(false);
        } catch (e) {
            const msg = String(e).split("\n")[0];
            addLog("error", t("report.failed", {error: msg}));
            showToast("error", t("report.failed", {error: msg}));
        }
    };

    // ==================== TIMELINE ====================
    const loadTimelineGroup = async (group: TimelineGroup) => {
        const files = group.entries.map((e) => e.path);
        if (files.length === 0) return;
        await runLoadAll(false, files);
    };

    // ==================== NEW v1.3.0: METADATA ====================
    const openMetadataModal = (b: BackupFile | null) => {
        setMetadataTarget(b);
        setMetadataNotes(b?.notes || "");
        setMetadataTags((b?.tags || []).join(", "));
        setMetadataFavorite(b?.favorite || false);
        setShowMetadataModal(true);
    };

    const saveMetadataFn = async () => {
        const tags = metadataTags.split(",").map((s) => s.trim()).filter((s) => s.length > 0);

        // If metadataTarget is null → this is "save all with metadata"
        if (metadataTarget === null) {
            setShowMetadataModal(false);
            await runSaveAll(null, {notes: metadataNotes, tags, favorite: metadataFavorite});
            return;
        }

        // Otherwise → update existing backup's metadata
        try {
            await invoke("update_backup_metadata", {
                fileName: metadataTarget.name,
                notes: metadataNotes,
                tags,
                favorite: metadataFavorite,
            });
            addLog("success", t("metadata.saved"));
            showToast("success", t("metadata.saved"));
            setShowMetadataModal(false);
            await loadBackups();
        } catch (e) {
            const msg = String(e).split("\n")[0];
            addLog("error", msg);
            showToast("error", msg);
        }
    };

    const toggleFavorite = async (b: BackupFile) => {
        try {
            const newVal = await invoke<boolean>("toggle_favorite", {fileName: b.name});
            showToast("success", newVal ? `★ ${b.name}` : `☆ ${b.name}`);
            await loadBackups();
        } catch (e) {
            const msg = String(e).split("\n")[0];
            addLog("error", msg);
            showToast("error", msg);
        }
    };

    // ==================== NEW v1.3.0: COMPARE TWO BACKUPS ====================
    const openCompareTwo = () => {
        setCompareTwoFile1("");
        setCompareTwoFile2("");
        setCompareTwoResult(null);
        setShowCompareTwo(true);
    };

    const pickCompareFile1 = async () => {
        const path = await open({
            multiple: false,
            filters: [{name: "Backup", extensions: ["tar", "gz", "zst", "enc"]}]
        });
        if (path && typeof path === "string") setCompareTwoFile1(path);
    };

    const pickCompareFile2 = async () => {
        const path = await open({
            multiple: false,
            filters: [{name: "Backup", extensions: ["tar", "gz", "zst", "enc"]}]
        });
        if (path && typeof path === "string") setCompareTwoFile2(path);
    };

    const runCompareTwo = async () => {
        if (!compareTwoFile1 || !compareTwoFile2) {
            showToast("warn", t("compareTwo.selectBoth"));
            return;
        }
        const name1 = compareTwoFile1.split(/[\\/]/).pop() || "";
        const name2 = compareTwoFile2.split(/[\\/]/).pop() || "";
        if (name1.startsWith("volume_") || name2.startsWith("volume_")) {
            showToast("warn", t("compareTwo.noVolume"));
            return;
        }
        setBusyOp("compareTwo");
        try {
            const r = await invoke<BackupComparison>("compare_two_backups", {
                file1: compareTwoFile1,
                file2: compareTwoFile2,
            });
            setCompareTwoResult(r);
        } catch (e) {
            const msg = String(e).split("\n")[0];
            addLog("error", msg);
            showToast("error", msg);
        } finally {
            setBusyOp(null);
        }
    };

    // ==================== NEW v1.3.0: VALIDATE ALL ====================
    const openValidateAll = async () => {
        setValidateAllRows([]);
        setValidateAllProgress({current: 0, total: 0});
        setShowValidateAll(true);

        // Start async validation
        setBusyOp("validate");
        try {
            const rows = await invoke<HealthCheckRow[]>("validate_all_backups");
            setValidateAllRows(rows);
            const healthy = rows.filter((r) => r.status === "healthy").length;
            const corrupted = rows.filter((r) => r.status === "corrupted").length;
            const unvalidated = rows.filter((r) => r.status === "unvalidated").length;
            addLog("info", t("validateAll.done", {healthy, corrupted, unvalidated}));
            showToast("success", t("validateAll.done", {healthy, corrupted, unvalidated}));
        } catch (e) {
            const msg = String(e).split("\n")[0];
            addLog("error", msg);
            showToast("error", msg);
        } finally {
            setBusyOp(null);
        }
    };

    // ==================== NEW v1.3.0: HEALTH REPORT ====================
    const openHealthReport = () => {
        setHealthReport(null); // Clear previous data → show "loading" state
        setShowHealthReport(true);
        loadHealthReport();     // Fire and forget — modal will update when ready
    };

    // ==================== NEW v1.3.0: RESTORE AS NEW TAG ====================
    const openRestoreAsNewTag = (b: BackupFile) => {
        setRestoreAsNewTagFile(b);
        setRestoreAsNewTagValue("");
        setRestoreAsNewTagPreserve(true);
        setShowRestoreAsNewTag(true);
    };

    const runRestoreAsNewTag = async () => {
        if (!restoreAsNewTagFile) return;
        if (!restoreAsNewTagValue.trim()) {
            showToast("warn", t("restoreAsNewTag.enterTag"));
            return;
        }
        setBusyOp("load");
        setShowRestoreAsNewTag(false);
        try {
            await invoke<LoadResult>("restore_as_new_tag", {
                path: restoreAsNewTagFile.path,
                newTag: restoreAsNewTagValue.trim(),
                preserveOriginal: restoreAsNewTagPreserve,
            });
            const tag = restoreAsNewTagValue.trim();
            addLog("success", t("restoreAsNewTag.restored", {tag}));
            showToast("success", t("restoreAsNewTag.restored", {tag}));
            await loadImages();
        } catch (e) {
            const msg = String(e).split("\n")[0];
            addLog("error", t("restoreAsNewTag.failed", {error: msg}));
            showToast("error", t("restoreAsNewTag.failed", {error: msg}));
        } finally {
            setBusyOp(null);
        }
    };

    const openRegistryModal = async () => {
        setShowRegistryModal(true);
        await refreshRegistryStatus();
        if (registryStatus?.running) {
            await refreshRegistryImages();
        }
    };

    const refreshRegistryStatus = async () => {
        try {
            setRegistryStatus(await invoke<RegistryStatus>("local_registry_status"));
        } catch (e) {
            showToast("error", String(e).split("\n")[0]);
        }
    };

    const refreshRegistryImages = async () => {
        setRegistryLoading(true);
        try {
            setRegistryImages(await invoke<RegistryImage[]>("list_local_registry_images"));
        } catch (e) {
            showToast("error", String(e).split("\n")[0]);
        } finally {
            setRegistryLoading(false);
        }
    };

    const startRegistry = async () => {
        try {
            setRegistryStatus(await invoke<RegistryStatus>("start_local_registry"));
            showToast("success", t("registry.started"));
            await refreshRegistryImages();
        } catch (e) {
            showToast("error", String(e).split("\n")[0]);
        }
    };

    const stopRegistry = async () => {
        try {
            await invoke("stop_local_registry");
            await refreshRegistryStatus();
            showToast("success", t("registry.stopped"));
        } catch (e) {
            showToast("error", String(e).split("\n")[0]);
        }
    };

    const pushImageToRegistry = () => {
        if (selectedImages.size === 0) {
            showToast("warn", t("registry.noSelection"));
            return;
        }
        (async () => {
            let ok = 0;
            for (const img of Array.from(selectedImages)) {
                try {
                    await invoke("push_image_to_local_registry", {image: img});
                    ok++;
                } catch (e) {
                    addLog("error", t("log.pushFailed", {image: img, error: String(e).split("\n")[0]}));
                }
            }
            showToast("success", t("registry.pushed", {count: ok}));
            await refreshRegistryImages();
        })();
    };

    const pullImageFromRegistry = async (repo: string, tag: string) => {
        try {
            await invoke("pull_image_from_local_registry", {repository: repo, tag});
            showToast("success", t("registry.pulled", {repo, tag}));
            await loadImages();
        } catch (e) {
            showToast("error", String(e).split("\n")[0]);
        }
    };

    const deleteImageFromRegistry = async (repo: string, tag: string) => {
        setConfirmState({
            title: t("registry.deleteTitle"),
            message: t("registry.deleteConfirm", {repo, tag}),
            onConfirm: async () => {
                try {
                    await invoke("delete_image_from_local_registry", {repository: repo, tag});
                    showToast("success", t("registry.deleted", {repo, tag}));
                    await refreshRegistryImages();
                } catch (e) {
                    showToast("error", String(e).split("\n")[0]);
                }
            },
        });
    };

    // ==================== NEW v1.3.0: IMPORT FROM ANYWHERE ====================
    const openImportAnywhere = () => {
        setImportResult(null);
        setShowImportAnywhere(true);
    };

    const pickImportFolder = async () => {
        const folder = await open({directory: true});
        if (!folder || typeof folder !== "string") return;
        setBusyOp("import");
        try {
            const r = await invoke<ImportResult>("import_from_anywhere", {sourcePath: folder});
            setImportResult(r);
            addLog("success", t("log.imported", {count: r.imported}));
            showToast("success", t("importAnywhere.done", {
                imported: r.imported, skipped: r.skipped, failed: r.failed,
            }));
            await loadBackups();
        } catch (e) {
            const msg = String(e).split("\n")[0];
            addLog("error", msg);
            showToast("error", msg);
        } finally {
            setBusyOp(null);
        }
    };

    const pickImportFiles = async () => {
        const files = await open({
            multiple: true,
            filters: [{name: "Backup", extensions: ["tar", "gz", "zst", "enc"]}]
        });
        if (!files || files.length === 0) return;
        const fileList = Array.isArray(files) ? files : [files];
        setBusyOp("import");
        try {
            let imported = 0, skipped = 0, failed = 0;
            for (const f of fileList) {
                if (typeof f !== "string") continue;
                try {
                    const r = await invoke<ImportResult>("import_from_anywhere", {sourcePath: f});
                    imported += r.imported;
                    skipped += r.skipped;
                    failed += r.failed;
                } catch {
                    failed++;
                }
            }
            setImportResult({imported, skipped, failed, files: fileList as string[]});
            addLog("success", t("log.imported", {count: imported}));
            showToast("success", t("importAnywhere.done", {imported, skipped, failed}));
            await loadBackups();
        } catch (e) {
            const msg = String(e).split("\n")[0];
            addLog("error", msg);
            showToast("error", msg);
        } finally {
            setBusyOp(null);
        }
    };

    // ==================== NEW v1.3.0: SIZE HISTORY ====================
    const openSizeHistory = async () => {
        await loadSizeHistory();
        setShowSizeHistory(true);
    };

    // ==================== NEW v1.3.0: DEEP SEARCH ====================
    const openDeepSearch = () => {
        setDeepSearchQuery("");
        setDeepSearchResults([]);
        setDeepSearchDone(false);
        setShowDeepSearch(true);
    };

    const runDeepSearch = async () => {
        if (!deepSearchQuery.trim()) return;
        setDeepSearching(true);
        setDeepSearchDone(false);
        try {
            const results = await invoke<SearchHit[]>("search_in_backups", {query: deepSearchQuery});
            setDeepSearchResults(results);
            setDeepSearchDone(true);
            if (results.length === 0) {
                showToast("info", t("deepSearch.noResults"));
            } else {
                addLog("info", t("deepSearch.results", {count: results.length}));
            }
        } catch (e) {
            const msg = String(e).split("\n")[0];
            addLog("error", msg);
            showToast("error", msg);
        } finally {
            setDeepSearching(false);
        }
    };

    // ==================== NEW v1.3.0: CLEANUP BY AGE ====================
    const openCleanupAge = () => {
        setCleanupAgeDays(settings?.cleanup_max_age_days || 30);
        setCleanupAgeResult(null);
        setShowCleanupAge(true);
    };

    const runCleanupAge = async () => {
        if (cleanupAgeDays < 1) {
            showToast("warn", t("cleanupAge.invalidDays"));
            return;
        }
        setConfirmState({
            title: t("cleanupAge.title"),
            message: t("cleanupAge.confirm", {days: cleanupAgeDays}),
            onConfirm: async () => {
                try {
                    const r = await invoke<CleanupAgeResult>("get_cleanup_by_age", {maxAgeDays: cleanupAgeDays});
                    setCleanupAgeResult(r);
                    const msg = t("cleanupAge.done", {
                        deleted: r.deleted, freed: r.freed_mb.toFixed(1), kept: r.kept,
                    });
                    addLog("success", msg);
                    showToast("success", msg);
                    await loadBackups();
                } catch (e) {
                    const msg = String(e).split("\n")[0];
                    addLog("error", msg);
                    showToast("error", msg);
                }
            },
        });
    };

    // ==================== NEW v1.3.0: FILTER HELPERS ====================
    const activeFilterCount = useMemo(() => {
        let count = 0;
        if (filters.encrypted !== null) count++;
        if (filters.favorites) count++;
        if (filters.split) count++;
        if (filters.withNotes) count++;
        if (filters.withTags) count++;
        if (filters.large) count++;
        if (filters.old) count++;
        if (filters.recent) count++;
        if (filters.unvalidated) count++;
        if (filters.corrupted) count++;
        if (filters.kind !== "all") count++;
        return count;
    }, [filters]);

    const clearFilters = () => setFilters(DEFAULT_FILTERS);

    // ==================== NEW v1.4.0 HANDLERS ====================

    // --- Cron ---
    const previewCron = async (expression: string) => {
        try {
            const results = await invoke<CronNextRun[]>("parse_cron_expression", {expression, count: 3});
            setCronPreview(results);
            return results;
        } catch (e) {
            showToast("error", String(e).split("\n")[0]);
            setCronPreview([]);
            return [];
        }
    };

    // --- Schedule profiles ---
    const loadSchedules = async () => {
        try {
            setSchedules(await invoke<ScheduleProfile[]>("list_schedule_profiles"));
        } catch (e) {
            console.error(e);
        }
    };

    const openSchedules = async () => {
        await loadSchedules();
        setScheduleDraft(null);
        setCronPreview([]);
        setShowSchedules(true);
    };

    const editSchedule = (profile: ScheduleProfile | null) => {
        if (profile) {
            setScheduleDraft({...profile});
        } else {
            setScheduleDraft({
                name: "",
                enabled: true,
                cron_expression: "0 0 2 * * * *",
                images: [],
                compress: false,
                encrypt: false,
                versioned_filenames: false,
                notes: "",
                tags: [],
                created_at: "",
            });
        }
        setCronPreview([]);
    };

    const saveSchedule = async () => {
        if (!scheduleDraft) return;
        if (!scheduleDraft.name.trim()) {
            showToast("warn", t("schedules.enterName"));
            return;
        }
        try {
            await invoke("save_schedule_profile", {profile: scheduleDraft});
            showToast("success", t("schedules.saved", {name: scheduleDraft.name}));
            setScheduleDraft(null);
            await loadSchedules();
        } catch (e) {
            showToast("error", String(e).split("\n")[0]);
        }
    };

    const deleteSchedule = async (name: string) => {
        try {
            await invoke("delete_schedule_profile", {name});
            showToast("success", t("schedules.deleted", {name}));
            await loadSchedules();
        } catch (e) {
            showToast("error", String(e).split("\n")[0]);
        }
    };

    const runSchedule = async (name: string) => {
        setBusyOp("save");
        try {
            const r = await invoke<SaveResult>("run_schedule_profile", {name});
            showToast("success", t("schedules.runSuccess", {name, saved: r.saved, skipped: r.skipped}));
            await loadBackups();
        } catch (e) {
            showToast("error", String(e).split("\n")[0]);
        } finally {
            setBusyOp(null);
        }
    };

    // --- Container snapshots ---
    const loadContainerSnapshots = async () => {
        try {
            setContainerSnapshots(await invoke<ContainerSnapshot[]>("list_container_snapshots"));
        } catch (e) {
            console.error(e);
        }
    };

    const openContainerSnapshots = async () => {
        await loadContainerSnapshots();
        setShowContainerSnapshots(true);
    };


    const restoreContainerSnapshot = (name: string) => {
        setConfirmState({
            title: t("containerSnapshots.restore"),
            message: t("containerSnapshots.restoreConfirm", {name}),
            onConfirm: async () => {
                setBusyOp("snapshot");
                try {
                    const count = await invoke<number>("restore_container_snapshot", {name});
                    showToast("success", t("containerSnapshots.restored", {count}));
                } catch (e) {
                    showToast("error", String(e).split("\n")[0]);
                } finally {
                    setBusyOp(null);
                }
            },
        });
    };

    // --- Migration ---
    const openMigration = () => {
        setMigrationTargetDir("");
        setMigrationSelectedImages(new Set());
        setMigrationResult(null);
        setShowMigration(true);
    };

    const pickMigrationTargetDir = async () => {
        const dir = await open({directory: true});
        if (dir && typeof dir === "string") setMigrationTargetDir(dir);
    };

    const createMigration = async () => {
        if (!migrationTargetDir) {
            showToast("warn", t("migration.selectTarget"));
            return;
        }
        setBusyOp("save");
        try {
            const r = await invoke<MigrationPackageResult>("create_migration_package", {
                targetDir: migrationTargetDir,
                imageNames: Array.from(migrationSelectedImages),
            });
            setMigrationResult(r);
            showToast("success", t("migration.created", {files: r.files_copied, size: r.total_size_mb.toFixed(1)}));
        } catch (e) {
            showToast("error", String(e).split("\n")[0]);
        } finally {
            setBusyOp(null);
        }
    };

    // --- Point-in-time restore ---
    const openPointInTime = () => {
        const now = new Date();
        now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
        setPointInTimeDate(now.toISOString().slice(0, 16));
        setShowPointInTime(true);
    };

    const runPointInTime = () => {
        if (!pointInTimeDate) {
            showToast("warn", t("pointInTime.selectDate"));
            return;
        }
        const ts = Math.floor(new Date(pointInTimeDate).getTime() / 1000);
        if (isNaN(ts)) {
            showToast("warn", t("pointInTime.invalidDate"));
            return;
        }
        setConfirmState({
            title: t("pointInTime.title"),
            message: t("pointInTime.confirmMessage", {date: pointInTimeDate}),
            onConfirm: async () => {
                setBusyOp("load");
                try {
                    const r = await invoke<LoadResult>("restore_point_in_time", {timestamp: ts});
                    showToast("success", t("pointInTime.restored", {count: r.loaded}));
                    await loadImages();
                } catch (e) {
                    showToast("error", String(e).split("\n")[0]);
                } finally {
                    setBusyOp(null);
                }
            },
        });
        setShowPointInTime(false);
    };

    // --- Integrity chain ---
    const verifyIntegrity = async () => {
        setBusyOp("validate");
        try {
            const r = await invoke<IntegrityCheckResult>("verify_integrity_chain");
            setIntegrityResult(r);
            if (r.chain_valid) showToast("success", r.message);
            else showToast("error", r.message);
        } catch (e) {
            showToast("error", String(e).split("\n")[0]);
        } finally {
            setBusyOp(null);
        }
    };

    // --- Layer diff ---
    const openLayerDiff = () => {
        setLayerDiffFile1("");
        setLayerDiffFile2("");
        setLayerDiffResult(null);
        setShowLayerDiff(true);
    };

    const pickLayerDiffFile1 = async () => {
        const path = await open({multiple: false, filters: [{name: "Backup", extensions: ["tar", "gz", "zst"]}]});
        if (path && typeof path === "string") setLayerDiffFile1(path);
    };

    const pickLayerDiffFile2 = async () => {
        const path = await open({multiple: false, filters: [{name: "Backup", extensions: ["tar", "gz", "zst"]}]});
        if (path && typeof path === "string") setLayerDiffFile2(path);
    };

    const runLayerDiff = async () => {
        if (!layerDiffFile1 || !layerDiffFile2) {
            showToast("warn", t("layerDiff.selectBoth"));
            return;
        }
        setBusyOp("compare");
        try {
            const r = await invoke<LayerDiffResult>("compare_backup_layers", {
                file1: layerDiffFile1,
                file2: layerDiffFile2,
            });
            setLayerDiffResult(r);
        } catch (e) {
            showToast("error", String(e).split("\n")[0]);
        } finally {
            setBusyOp(null);
        }
    };

    // --- Disk forecast ---
    const loadDiskForecast = async () => {
        try {
            const r = await invoke<DiskForecast>("get_disk_forecast");
            setDiskForecast(r);
            return r;
        } catch (e) {
            console.error(e);
            return null;
        }
    };

    // --- DockerHub import ---
    const openDockerHubImport = () => {
        setDockerHubUsername("");
        setShowDockerHubImport(true);
    };

    const runDockerHubImport = async () => {
        if (!dockerHubUsername.trim()) {
            showToast("warn", t("dockerHubImport.enterUsername"));
            return;
        }
        setDockerHubImporting(true);
        try {
            const r = await invoke<ImportResult>("import_from_dockerhub", {username: dockerHubUsername.trim()});
            showToast("success", t("dockerHubImport.imported", {imported: r.imported, failed: r.failed}));
            setShowDockerHubImport(false);
            await loadImages();
            await loadBackups();
        } catch (e) {
            showToast("error", String(e).split("\n")[0]);
        } finally {
            setDockerHubImporting(false);
        }
    };

    const runExportScript = async () => {
        if (!exportScriptFile) return;
        const isWindows = navigator.platform.toLowerCase().includes("win");
        const ext = isWindows ? "ps1" : "sh";
        const baseName = exportScriptFile.name.replace(/\.tar(\.gz|\.zst)?(\.enc)?$/, "");
        const path = await save({
            defaultPath: `restore-${baseName}.${ext}`,
            filters: [{name: isWindows ? "PowerShell" : "Bash", extensions: [ext]}],
        });
        if (!path || typeof path !== "string") return;
        try {
            await invoke("export_backup_as_script", {backupPath: exportScriptFile.path, outputPath: path});
            showToast("success", t("exportScript.exported"));
            setShowExportScript(false);
        } catch (e) {
            showToast("error", String(e).split("\n")[0]);
        }
    };

    // --- Selective restore ---
    /*const openSelectiveRestore = (backup: BackupFile) => {
        setSelectiveRestoreFile(backup);
        setSelectiveRestorePatterns("");
        setShowSelectiveRestore(true);
    };*/

    const runSelectiveRestore = async (b: BackupFile) => {
        const patternsStr = window.prompt(
            t("selectiveRestore.patternsPrompt"),
            "manifest.json"
        );
        if (patternsStr === null) return;
        const patterns = patternsStr
            .split(",")
            .map((s) => s.trim())
            .filter((s) => s.length > 0);
        if (patterns.length === 0) {
            showToast("warn", t("selectiveRestore.noPatterns"));
            return;
        }

        const outputDir = await open({directory: true});
        if (!outputDir || typeof outputDir !== "string") return;

        setBusyOp("load");
        try {
            const count = await invoke<number>("selective_restore", {
                backupPath: b.path,
                patterns,
                outputDir,
            });
            addLog("success", t("selectiveRestore.done", {count, dir: outputDir}));
            showToast("success", t("selectiveRestore.done", {count, dir: outputDir}), 6000);
        } catch (e) {
            const msg = String(e).split("\n")[0];
            addLog("error", msg);
            showToast("error", msg);
        } finally {
            setBusyOp(null);
        }
    };

    // --- GFS rotation ---
    const openGfsRotation = () => {
        setGfsDaily(settings?.gfs_keep_daily ?? 7);
        setGfsWeekly(settings?.gfs_keep_weekly ?? 4);
        setGfsMonthly(settings?.gfs_keep_monthly ?? 12);
        setShowGfsRotation(true);
    };

    const runGfsRotation = () => {
        setConfirmState({
            title: t("gfsRotation.title"),
            message: t("gfsRotation.confirmMessage", {daily: gfsDaily, weekly: gfsWeekly, monthly: gfsMonthly}),
            onConfirm: async () => {
                setBusyOp("prune");
                try {
                    const deleted = await invoke<number>("rotate_gfs", {
                        keepDaily: gfsDaily,
                        keepWeekly: gfsWeekly,
                        keepMonthly: gfsMonthly,
                    });
                    showToast("success", t("gfsRotation.applied", {count: deleted}));
                    await loadBackups();
                    setShowGfsRotation(false);
                } catch (e) {
                    showToast("error", String(e).split("\n")[0]);
                } finally {
                    setBusyOp(null);
                }
            },
        });
    };

    // --- Search by layer ---
    const openLayerSearch = () => {
        setLayerSearchQuery("");
        setLayerSearchResults([]);
        setLayerSearchDone(false);
        setShowLayerSearch(true);
    };

    const runLayerSearch = async () => {
        if (!layerSearchQuery.trim()) return;
        setLayerSearching(true);
        setLayerSearchDone(false);
        try {
            const results = await invoke<SearchHit[]>("search_backups_by_layer", {layerId: layerSearchQuery.trim()});
            setLayerSearchResults(results);
            setLayerSearchDone(true);
        } catch (e) {
            showToast("error", String(e).split("\n")[0]);
        } finally {
            setLayerSearching(false);
        }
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
            id: "saveWithMeta",
            label: t("toolbar.saveWithMeta"),
            icon: Save,
            action: () => saveAllWithMetadata(),
            keywords: "save backup metadata notes tags favorite",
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
            id: "snapshots",
            label: t("snapshots.open"),
            icon: Camera,
            action: () => openSnapshots(),
            keywords: "snapshot save state timeline"
        },
        {
            id: "cleanup",
            label: t("cleanup.open"),
            icon: Sparkles,
            action: () => openCleanup(),
            keywords: "cleanup cleanup suggestions"
        },
        {
            id: "report",
            label: t("report.open"),
            icon: FileSpreadsheet,
            action: () => setShowReportModal(true),
            keywords: "report export html markdown"
        },
        {
            id: "portable",
            label: t("portable.open"),
            icon: Usb,
            action: () => setShowPortableModal(true),
            keywords: "portable backup usb export import"
        },
        {
            id: "timeline",
            label: t("timeline.title"),
            icon: Clock,
            action: () => setTab("timeline"),
            keywords: "timeline history dates"
        },
        // New v1.3.0
        {
            id: "compareTwo",
            label: t("compareTwo.open"),
            icon: GitCompare,
            action: () => openCompareTwo(),
            keywords: "compare two backups diff"
        },
        {
            id: "validateAll",
            label: t("validateAll.open"),
            icon: ShieldCheck,
            action: () => openValidateAll(),
            keywords: "validate all backups check"
        },
        {
            id: "health",
            label: t("health.open"),
            icon: Heart,
            action: () => openHealthReport(),
            keywords: "health report status"
        },
        {
            id: "importAnywhere",
            label: t("importAnywhere.open"),
            icon: FilePlus,
            action: () => openImportAnywhere(),
            keywords: "import anywhere copy file folder"
        },
        {
            id: "sizeHistory",
            label: t("sizeHistory.open"),
            icon: BarChart3,
            action: () => openSizeHistory(),
            keywords: "size history chart growth"
        },
        {
            id: "deepSearch",
            label: t("deepSearch.open"),
            icon: Search,
            action: () => openDeepSearch(),
            keywords: "deep search find in backups notes tags"
        },
        {
            id: "cleanupAge",
            label: t("cleanupAge.open"),
            icon: Trash2,
            action: () => openCleanupAge(),
            keywords: "cleanup age old delete"
        },
        {
            id: "registry",
            label: t("registry.open"),
            icon: Package,
            action: () => openRegistryModal(),
            keywords: "registry local docker push pull images"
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
        {
            id: "theme",
            label: darkMode ? t("theme.light") : t("theme.dark"),
            icon: darkMode ? Sun : Moon,
            action: () => setDarkMode(d => !d),
            keywords: "theme dark light mode"
        },
        // NEW v1.4.0
        {
            id: "schedules",
            label: t("Schedule Profiles"),
            icon: Calendar,
            action: () => openSchedules(),
            keywords: "schedule cron profile backup timer"
        },
        {
            id: "containerSnapshots",
            label: t("Container Snapshots"),
            icon: Container,
            action: () => openContainerSnapshots(),
            keywords: "container snapshot capture state"
        },
        {
            id: "migration",
            label: t("Migration Package"),
            icon: Wand2,
            action: () => openMigration(),
            keywords: "migration package transfer export"
        },
        {
            id: "pointInTime",
            label: t("Point-in-time Restore"),
            icon: Archive,
            action: () => openPointInTime(),
            keywords: "point in time restore rollback date"
        },
        {
            id: "layerDiff",
            label: t("Compare Layers"),
            icon: GitBranch,
            action: () => openLayerDiff(),
            keywords: "layer diff compare image"
        },
        {
            id: "layerSearch",
            label: t("Search by Layer"),
            icon: Search,
            action: () => openLayerSearch(),
            keywords: "layer search find image"
        },
        {
            id: "dockerHubImport",
            label: t("Import from Docker Hub"),
            icon: CloudDownload,
            action: () => openDockerHubImport(),
            keywords: "dockerhub import user repository"
        },
        {
            id: "gfsRotation",
            label: t("GFS Rotation"),
            icon: ListChecks,
            action: () => openGfsRotation(),
            keywords: "gfs rotation keep daily weekly monthly"
        },
        {
            id: "integrity",
            label: t("Verify Integrity Chain"),
            icon: ShieldAlert,
            action: () => verifyIntegrity(),
            keywords: "integrity chain verify hash"
        },
        {
            id: "diskForecast",
            label: t("Disk Forecast"),
            icon: Calculator,
            action: () => loadDiskForecast(),
            keywords: "disk forecast predict growth"
        },
    ];

    const filteredCommands = useMemo(() => {
        const q = commandQuery.trim().toLowerCase();
        if (!q) return commandList;
        return commandList.filter(c => c.label.toLowerCase().includes(q) || c.keywords.toLowerCase().includes(q));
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

            // Command Palette: Ctrl+K OR Ctrl+Shift+P (fallback)
            const isK = e.key.toLowerCase() === "k" || e.code === "KeyK";
            const isShiftP = e.shiftKey && (e.key.toLowerCase() === "p" || e.code === "KeyP");
            if (mod && (isK || isShiftP)) {
                e.preventDefault();
                e.stopPropagation();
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
                setShowEncryptionModal(false);
                setShowSnapshots(false);
                setShowCleanup(false);
                setShowReportModal(false);
                setShowPortableModal(false);
                setPendingVolumeRestore(null);
                setShowMetadataModal(false);
                setShowCompareTwo(false);
                setShowValidateAll(false);
                setShowHealthReport(false);
                setShowRestoreAsNewTag(false);
                setShowImportAnywhere(false);
                setShowSizeHistory(false);
                setShowDeepSearch(false);
                setShowCleanupAge(false);
                setShowFilterModal(false);
                // v1.4.0 modals
                setShowSchedules(false);
                setScheduleDraft(null);
                setShowContainerSnapshots(false);
                setShowMigration(false);
                setShowPointInTime(false);
                setShowLayerDiff(false);
                setShowDockerHubImport(false);
                setShowExportScript(false);
                setShowSelectiveRestore(false);
                setShowGfsRotation(false);
                setShowLayerSearch(false);
                return;
            }
            if (inInput) return;
            if (mod && (e.key.toLowerCase() === "s" || e.code === "KeyS")) {
                e.preventDefault();
                saveAll();
                return;
            }
            if (mod && (e.key.toLowerCase() === "r" || e.code === "KeyR")) {
                e.preventDefault();
                refreshAll();
                return;
            }
            if (mod && (e.key.toLowerCase() === "f" || e.code === "KeyF")) {
                e.preventDefault();
                searchRef.current?.focus();
                return;
            }
            if (mod && (e.key.toLowerCase() === "e" || e.code === "KeyE")) {
                e.preventDefault();
                exportSettingsFn();
                return;
            }
            if (e.key === "Delete" && tab === "backups" && selectedBackups.size > 0) {
                e.preventDefault();
                deleteSelectedBackups();
            }
        };
        window.addEventListener("keydown", handler, true);  // ← capture: true
        return () => window.removeEventListener("keydown", handler, true);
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
        let f = !q ? backups : backups.filter((b) =>
            b.name.toLowerCase().includes(q) ||
            b.notes.toLowerCase().includes(q) ||
            b.tags.some((tag) => tag.toLowerCase().includes(q)) ||
            (b.image_name && b.image_name.toLowerCase().includes(q))
        );

        // Apply filters
        const now = Date.now() / 1000;
        if (filters.kind === "image") f = f.filter((b) => b.kind === "image");
        if (filters.kind === "volume") f = f.filter((b) => b.kind === "volume");
        if (filters.encrypted === true) f = f.filter((b) => b.encrypted);
        if (filters.encrypted === false) f = f.filter((b) => !b.encrypted);
        if (filters.favorites) f = f.filter((b) => b.favorite);
        if (filters.split) f = f.filter((b) => b.is_split);
        if (filters.withNotes) f = f.filter((b) => b.notes.trim().length > 0);
        if (filters.withTags) f = f.filter((b) => b.tags.length > 0);
        if (filters.large) f = f.filter((b) => b.size_mb > 500);
        if (filters.old) f = f.filter((b) => (now - b.modified) > 30 * 86400);
        if (filters.recent) f = f.filter((b) => (now - b.modified) < 7 * 86400);
        if (filters.unvalidated) f = f.filter((b) => !validationResults[b.path]);
        if (filters.corrupted) f = f.filter((b) => validationResults[b.path] && !validationResults[b.path].valid);

        return [...f].sort((a, b) => {
            let cmp = 0;
            if (backupSort.field === "size_mb") cmp = a.size_mb - b.size_mb;
            else if (backupSort.field === "modified") cmp = a.modified - b.modified;
            else cmp = String(a[backupSort.field] || "").localeCompare(String(b[backupSort.field] || ""));
            return backupSort.dir === "asc" ? cmp : -cmp;
        });
    }, [backups, q, backupSort, filters, validationResults]);

    const totalBackupMB = useMemo(() => backups.reduce((s, b) => s + b.size_mb, 0), [backups]);
    const favoriteCount = useMemo(() => backups.filter((b) => b.favorite).length, [backups]);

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
            showToast("success", t("log.copied", {label}));
        } catch {
            showToast("error", t("errors.copyFailed"));
        }
    };

    const sortIndicator = (active: boolean, dir: "asc" | "desc") => active ? (dir === "asc" ? " ▲" : " ▼") : "";

    const formatRelative = (ts: number): string => {
        if (ts === 0) return t("status.neverBackedUp");
        const diff = Math.floor(Date.now() / 1000) - ts;
        if (diff < 60) return t("relative.justNow");
        if (diff < 3600) return t("relative.minutesAgo", {count: Math.floor(diff / 60)});
        if (diff < 86400) return t("relative.hoursAgo", {count: Math.floor(diff / 3600)});
        return t("relative.daysAgo", {count: Math.floor(diff / 86400)});
    };

    const translateStatus = (status: string): string => {
        const map: Record<string, string> = {
            "healthy": t("validateAll.healthy"),
            "corrupted": t("validateAll.corrupted"),
            "unvalidated": t("validateAll.unvalidated"),
            "encrypted": t("validateAll.encrypted"),
            "no_manifest": t("validateAll.noManifest"),
            "volume": t("validateAll.volume"),
        };
        return map[status] || status;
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
        if (logDrawerOpen) setLogDrawerOpen(false);
        else {
            setLogDrawerOpen(true);
            setNewLogCount(0);
        }
    };

    // ==================== END OF PART 3 ====================
    // ==================== RENDER ====================
    return (
        <div className="app-container">
            {/* ==================== SIDEBAR ==================== */}
            <aside className={`sidebar ${sidebarCollapsed ? "collapsed" : ""}`}>
                {/* Brand at top */}
                <div className="sidebar-brand">
                    <span className="brand-icon">🐳</span>
                    {!sidebarCollapsed && <span className="brand-text">{t("app.title")}</span>}
                </div>

                {/* Main navigation */}
                <div className="sidebar-scroll">
                    <button
                        className={`sidebar-item ${tab === "images" ? "active" : ""}`}
                        onClick={() => setTab("images")}
                        title={t("tabs.images")}
                    >
                        <Box size={18}/>
                        {!sidebarCollapsed && <span>{t("tabs.images")}</span>}
                    </button>
                    <button
                        className={`sidebar-item ${tab === "backups" ? "active" : ""}`}
                        onClick={() => setTab("backups")}
                        title={t("tabs.backups")}
                    >
                        <FileText size={18}/>
                        {!sidebarCollapsed && <span>{t("tabs.backups")}</span>}
                        {!sidebarCollapsed && favoriteCount > 0 && (
                            <span className="sidebar-badge">★{favoriteCount}</span>
                        )}
                    </button>
                    <button
                        className={`sidebar-item ${tab === "volumes" ? "active" : ""}`}
                        onClick={() => setTab("volumes")}
                        title={t("volumes.title")}
                    >
                        <HardDrive size={18}/>
                        {!sidebarCollapsed && <span>{t("volumes.title")}</span>}
                    </button>
                    <button
                        className={`sidebar-item ${tab === "timeline" ? "active" : ""}`}
                        onClick={() => setTab("timeline")}
                        title={t("tabs.timeline")}
                    >
                        <Clock size={18}/>
                        {!sidebarCollapsed && <span>{t("tabs.timeline")}</span>}
                    </button>

                    {!sidebarCollapsed && (
                        <div className="sidebar-group-title">{t("menu.analysis")}</div>
                    )}
                    <button
                        className="sidebar-item"
                        onClick={() => openHealthReport()}
                        title={t("health.open")}
                    >
                        <Heart size={18}/>
                        {!sidebarCollapsed && <span>{t("health.open")}</span>}
                    </button>
                    <button
                        className="sidebar-item"
                        onClick={() => openValidateAll()}
                        title={t("validateAll.open")}
                    >
                        <ShieldCheck size={18}/>
                        {!sidebarCollapsed && <span>{t("validateAll.open")}</span>}
                    </button>
                    <button
                        className="sidebar-item"
                        onClick={() => openCompareTwo()}
                        title={t("compareTwo.open")}
                    >
                        <GitCompare size={18}/>
                        {!sidebarCollapsed && <span>{t("compareTwo.open")}</span>}
                    </button>
                    <button
                        className="sidebar-item"
                        onClick={() => openSizeHistory()}
                        title={t("sizeHistory.open")}
                    >
                        <BarChart3 size={18}/>
                        {!sidebarCollapsed && <span>{t("sizeHistory.open")}</span>}
                    </button>
                    <button
                        className="sidebar-item"
                        onClick={() => openDeepSearch()}
                        title={t("deepSearch.open")}
                    >
                        <Search size={18}/>
                        {!sidebarCollapsed && <span>{t("deepSearch.open")}</span>}
                    </button>

                    {!sidebarCollapsed && (
                        <div className="sidebar-group-title">{t("menu.tools")}</div>
                    )}
                    <button
                        className="sidebar-item"
                        onClick={() => openSnapshots()}
                        title={t("snapshots.open")}
                    >
                        <Camera size={18}/>
                        {!sidebarCollapsed && <span>{t("snapshots.open")}</span>}
                    </button>
                    <button
                        className="sidebar-item"
                        onClick={() => openCleanup()}
                        title={t("cleanup.open")}
                    >
                        <Sparkles size={18}/>
                        {!sidebarCollapsed && <span>{t("cleanup.open")}</span>}
                    </button>
                    <button
                        className="sidebar-item"
                        onClick={() => openCleanupAge()}
                        title={t("cleanupAge.open")}
                    >
                        <Trash2 size={18}/>
                        {!sidebarCollapsed && <span>{t("cleanupAge.open")}</span>}
                    </button>
                    <button
                        className="sidebar-item"
                        onClick={() => setShowPortableModal(true)}
                        title={t("portable.open")}
                    >
                        <Usb size={18}/>
                        {!sidebarCollapsed && <span>{t("portable.open")}</span>}
                    </button>
                    <button
                        className="sidebar-item"
                        onClick={() => openImportAnywhere()}
                        title={t("importAnywhere.open")}
                    >
                        <FilePlus size={18}/>
                        {!sidebarCollapsed && <span>{t("importAnywhere.open")}</span>}
                    </button>
                    <button
                        className="sidebar-item"
                        onClick={() => setShowReportModal(true)}
                        title={t("report.open")}
                    >
                        <FileSpreadsheet size={18}/>
                        {!sidebarCollapsed && <span>{t("report.open")}</span>}
                    </button>

                    <button className="sidebar-item" onClick={() => openSchedules()} title={t("schedules.open")}>
                        <Calendar size={18}/>
                        {!sidebarCollapsed && <span>{t("schedules.open")}</span>}
                    </button>
                    <button className="sidebar-item" onClick={() => openContainerSnapshots()}
                            title={t("containerSnapshots.open")}>
                        <Container size={18}/>
                        {!sidebarCollapsed && <span>{t("containerSnapshots.open")}</span>}
                    </button>
                    <button className="sidebar-item" onClick={() => openMigration()} title={t("migration.open")}>
                        <Wand2 size={18}/>
                        {!sidebarCollapsed && <span>{t("migration.open")}</span>}
                    </button>
                    <button className="sidebar-item" onClick={() => openPointInTime()} title={t("pointInTime.open")}>
                        <Archive size={18}/>
                        {!sidebarCollapsed && <span>{t("pointInTime.open")}</span>}
                    </button>
                    <button className="sidebar-item" onClick={() => openLayerDiff()} title={t("layerDiff.open")}>
                        <GitBranch size={18}/>
                        {!sidebarCollapsed && <span>{t("layerDiff.open")}</span>}
                    </button>
                    <button className="sidebar-item" onClick={() => openLayerSearch()} title={t("layerSearch.open")}>
                        <ListChecks size={18}/>
                        {!sidebarCollapsed && <span>{t("layerSearch.open")}</span>}
                    </button>
                    <button className="sidebar-item" onClick={() => openDockerHubImport()}
                            title={t("dockerHubImport.open")}>
                        <CloudDownload size={18}/>
                        {!sidebarCollapsed && <span>{t("dockerHubImport.open")}</span>}
                    </button>
                    <button className="sidebar-item" onClick={() => openGfsRotation()} title={t("gfsRotation.open")}>
                        <ListChecks size={18}/>
                        {!sidebarCollapsed && <span>{t("gfsRotation.open")}</span>}
                    </button>
                    <button className="sidebar-item" onClick={() => verifyIntegrity()} title={t("integrity.open")}>
                        <ShieldAlert size={18}/>
                        {!sidebarCollapsed && <span>{t("integrity.open")}</span>}
                    </button>
                    <button className="sidebar-item" onClick={() => loadDiskForecast()} title={t("diskForecast.open")}>
                        <Calculator size={18}/>
                        {!sidebarCollapsed && <span>{t("diskForecast.open")}</span>}
                    </button>

                    <div className="sidebar-divider"/>

                    <button
                        className={`sidebar-item ${tab === "settings" ? "active" : ""}`}
                        onClick={() => setTab("settings")}
                        title={t("settings.title")}
                    >
                        <SettingsIcon size={18}/>
                        {!sidebarCollapsed && <span>{t("settings.title")}</span>}
                        {!sidebarCollapsed && settingsDirty && <span className="tab-dirty-dot"/>}
                    </button>
                </div>

                {/* Toggle button at bottom */}
                <button
                    className="sidebar-toggle"
                    onClick={() => setSidebarCollapsed((v) => !v)}
                    title={sidebarCollapsed ? t("sidebar.expand") : t("sidebar.collapse")}
                >
                    {sidebarCollapsed ? <PanelLeftOpen size={16}/> : <PanelLeftClose size={16}/>}
                </button>
            </aside>

            {/* ==================== MAIN CONTENT ==================== */}
            <div className="main-content">
                {/* ==================== HEADER ==================== */}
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
                    <button className="icon-btn" onClick={() => setDarkMode((d) => !d)}
                            title={darkMode ? t("theme.light") : t("theme.dark")}
                            aria-label={darkMode ? t("theme.light") : t("theme.dark")}>
                        {darkMode ? <Sun size={16}/> : <Moon size={16}/>}
                    </button>
                    <div className="menu-wrap">
                        <button className="icon-btn"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setShowMainMenu((v) => !v);
                                }}
                                title={t("common.more")} aria-label={t("common.moreOptions")}>
                            <MoreVertical size={16}/>
                        </button>
                        {showMainMenu && (
                            <div className="dropdown-menu more-menu" onClick={(e) => e.stopPropagation()}>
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
                                <button className="dropdown-item" onClick={() => {
                                    setShowMainMenu(false);
                                    openRegistryModal();
                                }}>
                                    <Package size={14}/> <span>{t("registry.open")}</span>
                                </button>

                                <div className="dropdown-sep"/>

                                <button className="dropdown-item" onClick={() => {
                                    setShowMainMenu(false);
                                    openEncryptionModal();
                                }}>
                                    {hasSessionPassword ? <Lock size={14}/> : <Unlock size={14}/>}
                                    <span>{t("encryption.title")} {hasSessionPassword && "✓"}</span>
                                </button>
                                <button className="dropdown-item" onClick={() => {
                                    setShowMainMenu(false);
                                    openCommandPalette();
                                }}>
                                    <Terminal size={14}/> <span>{t("cmdPalette.title")}</span>
                                    <kbd className="kbd-hint">Ctrl+K</kbd>
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            </header>

            {/* Context banner */}
            {dockerContext && dockerContext !== "default" && dockerContext !== "desktop-linux" && !contextBannerDismissed && (
                <div className="context-banner">
                    <span>{t("context.warning", {name: dockerContext})}</span>
                    <button className="context-dismiss" onClick={() => setContextBannerDismissed(true)}>✕</button>
                </div>
            )}

                {/* Docker offline banner */}
                {dockerRunning === false && (
                    <div className="docker-offline-banner">
                        <AlertTriangle size={14}/>
                        <span>{t("docker.offlineBanner")}</span>
                        <button
                            className="btn btn-primary docker-start-btn"
                            onClick={startDocker}
                            disabled={startingDocker}
                        >
                            {startingDocker
                                ? `${t("docker.starting")} ${dockerStartProgress}s`
                                : t("docker.start")}
                        </button>
                    </div>
                )}

            {/* File watcher notification */}
            {pendingFileFromWatcher && (
                <div className="watcher-banner">
                    <span>{t("fileWatcher.newFileDetected", {name: pendingFileFromWatcher})}</span>
                    <button className="btn btn-primary" onClick={handleWatcherLoadNow}
                            style={{marginInlineStart: "auto"}}>
                        {t("fileWatcher.loadNow")}
                    </button>
                    <button className="btn btn-secondary" onClick={() => setPendingFileFromWatcher(null)}>
                        {t("fileWatcher.ignore")}
                    </button>
                </div>
            )}

            {/* ==================== TOOLBAR ==================== */}
            {tab !== "settings" && tab !== "timeline" && (
                <div className="toolbar">
                    {tab === "images" && (
                        <>
                            <button className="btn btn-primary" onClick={saveAll}
                                    disabled={isBusy || images.length === 0}>
                                <Save size={14}/>
                                <span>{busyOp === "save" ? t("toolbar.saving") : t("toolbar.saveAll")}</span>
                            </button>
                            <button className="btn btn-secondary" onClick={saveAllWithMetadata}
                                    disabled={isBusy || images.length === 0}
                                    title={t("toolbar.saveWithMeta")}>
                                <Pencil size={14}/>
                                <span>{t("toolbar.saveWithMeta")}</span>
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
                                    <span>{t("actions.menu")}</span>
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
                                        <button className="dropdown-item" onClick={() => {
                                            setShowActionsMenu(false);
                                            openCompareTwo();
                                        }}>
                                            <ArrowUpDown size={14}/> <span>{t("compareTwo.title")}</span>
                                        </button>
                                        <button className="dropdown-item" onClick={() => {
                                            setShowActionsMenu(false);
                                            openSnapshots();
                                        }}>
                                            <Camera size={14}/> <span>{t("snapshots.open")}</span>
                                        </button>
                                        <button className="dropdown-item" onClick={() => {
                                            setShowActionsMenu(false);
                                            openCleanup();
                                        }}>
                                            <Sparkles size={14}/> <span>{t("cleanup.open")}</span>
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
                                <span>{t("actions.deleteSelected", {count: selectedBackups.size})}</span>
                            </button>
                            <button className="btn btn-secondary" onClick={openFolder}>
                                <FolderOpen size={14}/>
                                <span>{t("toolbar.openFolder")}</span>
                            </button>
                            {/* v1.3.0 Filter button */}
                            <button
                                className={`btn btn-secondary ${activeFilterCount > 0 ? "btn-active" : ""}`}
                                onClick={() => setShowFilterModal(true)}
                                title={activeFilterCount > 0 ? t("filter.active", {count: activeFilterCount}) : t("filter.title")}
                            >
                                <Filter size={14}/>
                                <span>{t("filter.title")}{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}</span>
                            </button>
                        </>
                    )}
                    {tab === "volumes" && (
                        <>
                            <button className="btn btn-primary" onClick={createVolume} disabled={isBusy}>
                                <Package size={14}/>
                                <span>{t("volumes.create")}</span>
                            </button>
                            <button className="icon-btn" onClick={loadVolumes} disabled={isBusy}
                                    title={t("common.refresh")} aria-label={t("common.refresh")}>
                                <RefreshCw size={16} className={loading ? "spin" : ""}/>
                            </button>
                        </>
                    )}
                    {(tab === "images" || tab === "backups") && (
                        <div className="search-wrap">
                            <Search size={14} className="search-icon"/>
                            <input ref={searchRef} className="search-input" type="text" value={searchQuery}
                                   onChange={(e) => setSearchQuery(e.target.value)}
                                   placeholder={tab === "images" ? t("search.images") : t("search.backups")}/>
                            {searchQuery && (
                                <button className="search-clear" onClick={() => setSearchQuery("")}>
                                    <X size={12}/>
                                </button>
                            )}
                        </div>
                    )}
                </div>
            )}

            {/* Progress with cancel */}
            {isBusy && progress.total > 0 && (
                <div className="progress-wrap">
                    <div className="progress-bar">
                        <div className="progress-fill" style={{width: `${pct}%`}}/>
                    </div>
                    <div className="progress-text">{progress.current} / {progress.total} ({Math.round(pct)}%)</div>
                    <button className="btn btn-secondary cancel-btn" onClick={cancelOperation}
                            title={t("cancel.operation")}>
                        <Square size={12}/>
                        <span>{t("toolbar.cancel")}</span>
                    </button>
                </div>
            )}

            {error && <div className="error">❌ {error}</div>}

            {/* ==================== CONTENT ==================== */}
            <div className="content">
                {tab !== "settings" && tab !== "timeline" && (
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
                                                                    onClick: () => runSaveAll([key], null)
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
                                <table className="images-table backups-table">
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
                                        <th className="star-col">{t("table.favorite")}</th>
                                        <th className="sortable"
                                            onClick={() => setBackupSort((s) => sortToggle(s, "image_name"))}>
                                            {t("table.image")}{sortIndicator(backupSort.field === "image_name", backupSort.dir)}
                                        </th>
                                        <th className="sortable"
                                            onClick={() => setBackupSort((s) => sortToggle(s, "name"))}>
                                            {t("table.file")}{sortIndicator(backupSort.field === "name", backupSort.dir)}
                                        </th>
                                        <th>{t("table.notes")}</th>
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
                                            <td colSpan={8}>
                                                {q || activeFilterCount > 0 ? (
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
                                        filteredBackups.map((b) => {
                                            const validation = validationResults[b.path];
                                            return (
                                                <tr key={b.path}
                                                    className={selectedBackups.has(b.path) ? "row-selected" : ""}
                                                    onContextMenu={(e) => {
                                                        e.preventDefault();
                                                        e.stopPropagation();
                                                        const isVolume = b.kind === "volume";
                                                        const isRegistry = b.backend === "registry";
                                                        setCtxMenu({
                                                            x: e.clientX, y: e.clientY,
                                                            items: [
                                                                {
                                                                    label: `📥 ${t("common.load")}`,
                                                                    onClick: () => loadSingleFile(b.path, b.name)
                                                                },
                                                                ...(isVolume ? [] : [
                                                                    {
                                                                        label: `📥 ${t("restoreAsNewTag.open")}`,
                                                                        onClick: () => openRestoreAsNewTag(b)
                                                                    },
                                                                ]),
                                                                ...(!isVolume && !isRegistry ? [
                                                                    {
                                                                        label: `📂 ${t("selectiveRestore.open")}`,
                                                                        onClick: () => runSelectiveRestore(b)
                                                                    },
                                                                ] : []),
                                                                {
                                                                    label: `✓ ${t("common.validate")}`,
                                                                    onClick: () => validateBackup(b.path, b.name)
                                                                },
                                                                {
                                                                    label: `📝 ${t("metadata.edit")}`,
                                                                    onClick: () => openMetadataModal(b)
                                                                },
                                                                {
                                                                    label: b.favorite ? `☆ ${t("common.unfavorite")}` : `★ ${t("common.favorite")}`,
                                                                    onClick: () => toggleFavorite(b)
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
                                                    <td className="star-col">
                                                        <button
                                                            className={`star-btn ${b.favorite ? "active" : ""}`}
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                toggleFavorite(b);
                                                            }}
                                                            title={b.favorite ? t("common.unfavorite") : t("common.favorite")}
                                                        >
                                                            <Star size={14}
                                                                  fill={b.favorite ? "currentColor" : "none"}/>
                                                        </button>
                                                    </td>
                                                    <td className="ltr-cell">
                                                        {b.kind === "volume" ? (
                                                            <span className="volume-kind-badge"
                                                                  title={t("backupKind.volume")}>
                                                                    💽 {b.image_name?.replace(/^volume:/, "") || b.name.replace(/^volume_/, "").replace(/\.tar(\.gz|\.zst)?(\.enc)?$/, "")}
                                                                </span>
                                                        ) : b.image_name ? (
                                                            <code>{b.image_name}</code>
                                                        ) : (
                                                            <span className="muted">—</span>
                                                        )}
                                                        {b.sha256 &&
                                                            <span className="checksum-badge" title={b.sha256}> 🔒</span>}
                                                        {b.encrypted && <span className="encrypted-badge"
                                                                              title={t("encryption.encryptedBadge")}> 🔐</span>}
                                                        {b.is_split && <span className="split-badge"
                                                                             title={t("split.badge")}> ⧉</span>}
                                                        {b.backend === "registry" && <span className="registry-badge"
                                                                                           title={t("registry.backendBadge")}> 🐋</span>}
                                                    </td>
                                                    <td className="ltr-cell">
                                                        <span className="file-name-cell">{b.name}</span>
                                                        {b.compression !== "none" && b.compression !== "" && (
                                                            <span
                                                                className={`compression-badge compression-${b.compression}`}
                                                                title={b.compression}>
                                                                    {b.compression}
                                                                </span>
                                                        )}
                                                    </td>
                                                    <td className="notes-cell">
                                                        {b.notes ? (
                                                            <span className="notes-preview"
                                                                  title={b.notes}>{b.notes}</span>
                                                        ) : null}
                                                        {b.tags.length > 0 && (
                                                            <div className="tags-preview">
                                                                {b.tags.slice(0, 3).map((tag, i) => (
                                                                    <span key={i} className="tag-badge">{tag}</span>
                                                                ))}
                                                                {b.tags.length > 3 && <span
                                                                    className="tag-more">+{b.tags.length - 3}</span>}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="ltr-cell">{b.size_mb.toFixed(1)}</td>
                                                    <td className="ltr-cell">{new Date(b.modified * 1000).toLocaleString(i18n.language)}</td>
                                                    <td className="actions-col">
                                                        <button className="mini-btn"
                                                                onClick={() => loadSingleFile(b.path, b.name)}
                                                                disabled={isBusy} title={t("common.load")}>📥
                                                        </button>
                                                        <button
                                                            className={`mini-btn ${validation?.valid === false ? "danger" : ""}`}
                                                            onClick={() => validateBackup(b.path, b.name)}
                                                            disabled={isBusy || validating.has(b.path)}
                                                            title={validation?.message || t("common.validate")}
                                                        >
                                                            {validating.has(b.path) ? "…" : validation ? (validation.valid ? "✓" : "✗") : "✓"}
                                                        </button>
                                                        <button className="mini-btn"
                                                                onClick={() => openMetadataModal(b)} disabled={isBusy}
                                                                title={t("metadata.edit")}>
                                                            <Pencil size={11}/>
                                                        </button>
                                                        <button className="mini-btn danger"
                                                                onClick={() => deleteSingleBackup(b.path, b.name)}
                                                                disabled={isBusy} title={t("common.delete")}>🗑
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        })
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
                                                    e.stopPropagation();
                                                    const items: {
                                                        label: string;
                                                        onClick: () => void;
                                                        danger?: boolean
                                                    }[] = [
                                                        {
                                                            label: `📋 ${t("common.copyName")}`,
                                                            onClick: () => copyToClipboard(v.name, "Name")
                                                        },
                                                    ];
                                                    if (v.mountpoint) {
                                                        items.push({
                                                            label: `📋 ${t("volumes.copyMountpoint")}`,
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
                                                        label: `🗑 ${t("volumes.delete")}`,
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
                                                            disabled={isBusy} title={t("volumes.backup")}>💾
                                                    </button>
                                                    {backupFile && (
                                                        <button className="mini-btn"
                                                                onClick={() => restoreVolume(v.name, backupFile.path)}
                                                                disabled={isBusy}
                                                                title={t("volumes.restore")}>📥</button>
                                                    )}
                                                    <button className="mini-btn danger"
                                                            onClick={() => deleteVolume(v.name)} disabled={isBusy}
                                                            title={t("volumes.delete")}>🗑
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

                {/* TIMELINE TAB */}
                {tab === "timeline" && (
                    <div className="timeline-page">
                        <div className="timeline-inner">
                            <h2 className="settings-header">
                                <Clock size={20}/>
                                <span>{t("timeline.title")}</span>
                            </h2>
                            {timelineLoading ? (
                                <div className="empty-state">
                                    <div className="empty-title">{t("toolbar.loading")}</div>
                                </div>
                            ) : timelineData.length === 0 ? (
                                <EmptyState iconNode={<Clock size={36}/>} title={t("timeline.empty")}
                                            hint={t("timeline.emptyHint")}/>
                            ) : (
                                timelineData.map((group) => (
                                    <div key={group.date} className="timeline-group">
                                        <div className="timeline-date">
                                            <strong>{group.date}</strong>
                                            <span
                                                className="muted">{t("timeline.count", {count: group.entries.length})}</span>
                                            <button className="btn btn-secondary mini"
                                                    onClick={() => loadTimelineGroup(group)} disabled={isBusy}>
                                                <Download size={12}/>
                                                <span>{t("timeline.loadAll")}</span>
                                            </button>
                                        </div>
                                        <div className="timeline-entries">
                                            {group.entries.map((b) => (
                                                <div key={b.path} className="timeline-entry">
                                                    {b.favorite &&
                                                        <Star size={12} fill="currentColor" className="star-active"/>}
                                                    <code className="ltr-cell">{b.name}</code>
                                                    <span className="muted ltr-cell">{b.size_mb.toFixed(1)} MB</span>
                                                    <button className="mini-btn"
                                                            onClick={() => loadSingleFile(b.path, b.name)}
                                                            disabled={isBusy} title={t("common.load")}>📥
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                ))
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

                            {/* GENERAL */}
                            <section className="settings-section">
                                <h3>{t("settings.sections.general")}</h3>
                                <div className="settings-row">
                                    <div className="settings-label">
                                        <div className="settings-label-title">{t("settings.backupDir")}</div>
                                        <div className="settings-label-desc">{t("settings.backupDirDesc")}</div>
                                    </div>
                                    <div className="settings-control">
                                        <input className="text-input" value={settingsDraft.backup_dir} readOnly
                                               style={{width: 260}} dir="ltr"/>
                                        <button className="btn btn-secondary" onClick={pickBackupDir}>
                                            <FolderOpen size={14}/> <span>{t("settings.changeDir")}</span>
                                        </button>
                                    </div>
                                </div>
                            </section>

                            {/* AUTOMATION */}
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
                                <div className="settings-row">
                                    <div className="settings-label">
                                        <div className="settings-label-title">{t("settings.smartSchedule")}</div>
                                        <div className="settings-label-desc">{t("settings.smartScheduleDesc")}</div>
                                    </div>
                                    <Toggle value={settingsDraft.smart_schedule}
                                            onChange={(v) => setSettingsDraft({...settingsDraft, smart_schedule: v})}/>
                                </div>
                                {settingsDraft.smart_schedule && (
                                    <div className="settings-row settings-subrow">
                                        <div className="settings-label">
                                            <div className="settings-label-title">{t("settings.minBattery")}</div>
                                        </div>
                                        <input className="text-input" type="number" min={1} max={100}
                                               style={{width: 120}} dir="ltr"
                                               value={settingsDraft.min_battery_percent}
                                               onChange={(e) => setSettingsDraft({
                                                   ...settingsDraft,
                                                   min_battery_percent: Math.min(100, Math.max(1, Number(e.target.value)))
                                               })}/>
                                    </div>
                                )}
                            </section>

                            {/* BACKUP OPTIONS */}
                            <section className="settings-section">
                                <h3>{t("settings.sections.backupOptions")}</h3>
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
                                <div className="settings-row">
                                    <div className="settings-label">
                                        <div className="settings-label-title">{t("settings.versionedFilenames")}</div>
                                        <div
                                            className="settings-label-desc">{t("settings.versionedFilenamesDesc")}</div>
                                    </div>
                                    <Toggle value={settingsDraft.versioned_filenames}
                                            onChange={(v) => setSettingsDraft({
                                                ...settingsDraft,
                                                versioned_filenames: v
                                            })}/>
                                </div>
                                <div className="settings-row">
                                    <div className="settings-label">
                                        <div className="settings-label-title">{t("settings.smartBackup")}</div>
                                        <div className="settings-label-desc">{t("settings.smartBackupDesc")}</div>
                                    </div>
                                    <Toggle value={settingsDraft.smart_backup_only_changed}
                                            onChange={(v) => setSettingsDraft({
                                                ...settingsDraft,
                                                smart_backup_only_changed: v
                                            })}/>
                                </div>
                                <div className="settings-row">
                                    <div className="settings-label">
                                        <div className="settings-label-title">{t("settings.incrementalBackup")}</div>
                                        <div className="settings-label-desc">{t("settings.incrementalBackupDesc")}</div>
                                    </div>
                                    <Toggle value={settingsDraft.incremental_backup_enabled}
                                            onChange={(v) => setSettingsDraft({
                                                ...settingsDraft,
                                                incremental_backup_enabled: v
                                            })}/>
                                </div>
                            </section>

                            {/* COMPRESSION (v1.3.0 new section) */}
                            <section className="settings-section">
                                <h3>{t("settings.sections.compression")}</h3>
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
                                {settingsDraft.compress_backups && (
                                    <>
                                        <div className="settings-row settings-subrow">
                                            <div className="settings-label">
                                                <div
                                                    className="settings-label-title">{t("settings.compressionAlgo")}</div>
                                                <div
                                                    className="settings-label-desc">{t("settings.compressionAlgoDesc")}</div>
                                            </div>
                                            <select
                                                className="text-input"
                                                style={{width: 180}}
                                                value={settingsDraft.compression_algorithm}
                                                onChange={(e) => setSettingsDraft({
                                                    ...settingsDraft,
                                                    compression_algorithm: e.target.value,
                                                    compression_level: e.target.value === "zstd" ? 3 : 6
                                                })}
                                            >
                                                <option value="gzip">{t("compression.gzip")}</option>
                                                <option value="zstd">{t("compression.zstd")}</option>
                                            </select>
                                        </div>
                                        <div className="settings-row settings-subrow">
                                            <div className="settings-label">
                                                <div
                                                    className="settings-label-title">{t("settings.compressionLevel")}</div>
                                                <div
                                                    className="settings-label-desc">{t("settings.compressionLevelDesc")}</div>
                                            </div>
                                            <input className="text-input" type="number" min={1}
                                                   max={settingsDraft.compression_algorithm === "zstd" ? 19 : 9}
                                                   style={{width: 120}} dir="ltr"
                                                   value={settingsDraft.compression_level}
                                                   onChange={(e) => setSettingsDraft({
                                                       ...settingsDraft,
                                                       compression_level: Math.max(1, Number(e.target.value))
                                                   })}/>
                                        </div>
                                    </>
                                )}
                            </section>

                            {/* STORAGE (v1.3.0 new section) */}
                            <section className="settings-section">
                                <h3>{t("settings.sections.storage")}</h3>
                                <div className="settings-row">
                                    <div className="settings-label">
                                        <div className="settings-label-title">{t("settings.splitSize")}</div>
                                        <div className="settings-label-desc">{t("settings.splitSizeDesc")}</div>
                                    </div>
                                    <input className="text-input" type="number" min={0} style={{width: 120}} dir="ltr"
                                           value={settingsDraft.split_size_mb}
                                           onChange={(e) => setSettingsDraft({
                                               ...settingsDraft,
                                               split_size_mb: Math.max(0, Number(e.target.value))
                                           })}/>
                                </div>
                                <div className="settings-row">
                                    <div className="settings-label">
                                        <div className="settings-label-title">{t("settings.secondaryDir")}</div>
                                        <div className="settings-label-desc">{t("settings.secondaryDirDesc")}</div>
                                    </div>
                                    <div className="settings-control">
                                        <input className="text-input" value={settingsDraft.secondary_backup_dir}
                                               readOnly style={{width: 260}} dir="ltr"
                                               placeholder={t("settings.secondaryDirPlaceholder")}/>
                                        <button className="btn btn-secondary" onClick={pickSecondaryDir}>
                                            <FolderOpen size={14}/>
                                        </button>
                                        {settingsDraft.secondary_backup_dir && (
                                            <button className="btn btn-secondary" onClick={() => setSettingsDraft({
                                                ...settingsDraft,
                                                secondary_backup_dir: ""
                                            })}>
                                                <X size={14}/>
                                            </button>
                                        )}
                                    </div>
                                </div>
                                <div className="settings-row">
                                    <div className="settings-label">
                                        <div className="settings-label-title">{t("settings.cleanupMaxAge")}</div>
                                        <div className="settings-label-desc">{t("settings.cleanupMaxAgeDesc")}</div>
                                    </div>
                                    <input className="text-input" type="number" min={0} style={{width: 120}} dir="ltr"
                                           value={settingsDraft.cleanup_max_age_days}
                                           onChange={(e) => setSettingsDraft({
                                               ...settingsDraft,
                                               cleanup_max_age_days: Math.max(0, Number(e.target.value))
                                           })}/>
                                </div>
                            </section>

                            {/* HOOKS (v1.3.0 new section) */}
                            <section className="settings-section">
                                <h3>{t("settings.sections.hooks")}</h3>
                                <div className="settings-row">
                                    <div className="settings-label">
                                        <div className="settings-label-title">{t("settings.preSaveHook")}</div>
                                        <div className="settings-label-desc">{t("settings.preSaveHookDesc")}</div>
                                    </div>
                                </div>
                                <div className="settings-row settings-subrow">
                                    <textarea
                                        className="text-input hook-input"
                                        rows={2}
                                        value={settingsDraft.pre_save_hook}
                                        onChange={(e) => setSettingsDraft({
                                            ...settingsDraft,
                                            pre_save_hook: e.target.value
                                        })}
                                        dir="ltr"
                                        placeholder="echo 'pre-save hook'"
                                    />
                                </div>
                                <div className="settings-row">
                                    <div className="settings-label">
                                        <div className="settings-label-title">{t("settings.postSaveHook")}</div>
                                        <div className="settings-label-desc">{t("settings.postSaveHookDesc")}</div>
                                    </div>
                                </div>
                                <div className="settings-row settings-subrow">
                                    <textarea
                                        className="text-input hook-input"
                                        rows={2}
                                        value={settingsDraft.post_save_hook}
                                        onChange={(e) => setSettingsDraft({
                                            ...settingsDraft,
                                            post_save_hook: e.target.value
                                        })}
                                        dir="ltr"
                                        placeholder="echo 'post-save hook'"
                                    />
                                </div>
                            </section>

                            {/* SECURITY */}
                            <section className="settings-section">
                                <h3>{t("settings.sections.security")}</h3>
                                <div className="settings-row">
                                    <div className="settings-label">
                                        <div className="settings-label-title">{t("settings.encryptBackups")}</div>
                                        <div className="settings-label-desc">{t("settings.encryptBackupsDesc")}</div>
                                    </div>
                                    <Toggle value={settingsDraft.encrypt_backups}
                                            onChange={(v) => setSettingsDraft({...settingsDraft, encrypt_backups: v})}/>
                                </div>
                                <div className="settings-row">
                                    <div className="settings-label">
                                        <div className="settings-label-title">
                                            {hasSessionPassword ?
                                                <Lock size={14} style={{display: "inline", marginInlineEnd: 4}}/> :
                                                <Unlock size={14} style={{display: "inline", marginInlineEnd: 4}}/>}
                                            {t("encryption.title")}
                                        </div>
                                        <div className="settings-label-desc">
                                            {hasSessionPassword ? t("encryption.sessionActive") : t("encryption.sessionInactive")}
                                        </div>
                                    </div>
                                    <div className="settings-control">
                                        <button className="btn btn-secondary" onClick={openEncryptionModal}>
                                            {hasSessionPassword ? <Lock size={14}/> : <Unlock size={14}/>}
                                            <span>{hasSessionPassword ? t("encryption.changePassword") : t("encryption.setPassword")}</span>
                                        </button>
                                    </div>
                                </div>
                            </section>

                            {/* SYSTEM */}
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
                                <div className="settings-row">
                                    <div className="settings-label">
                                        <div className="settings-label-title">{t("settings.watchFolder")}</div>
                                        <div className="settings-label-desc">{t("settings.watchFolderDesc")}</div>
                                    </div>
                                    <Toggle value={settingsDraft.watch_folder}
                                            onChange={(v) => setSettingsDraft({...settingsDraft, watch_folder: v})}/>
                                </div>
                                <div className="settings-row">
                                    <div className="settings-label">
                                        <div className="settings-label-title">{t("settings.exportFormat")}</div>
                                        <div className="settings-label-desc">{t("settings.exportFormatDesc")}</div>
                                    </div>
                                    <select
                                        className="text-input"
                                        style={{width: 180}}
                                        value={settingsDraft.export_format}
                                        onChange={(e) => setSettingsDraft({
                                            ...settingsDraft,
                                            export_format: e.target.value
                                        })}
                                    >
                                        <option value="docker">{t("format.docker")}</option>
                                        <option value="oci">{t("format.oci")}</option>
                                    </select>
                                </div>
                            </section>

                            {/* PERFORMANCE (v1.4.0) */}
                            <section className="settings-section">
                                <h3>{t("settings.sections.performance")}</h3>
                                <div className="settings-row">
                                    <div className="settings-label">
                                        <div className="settings-label-title">{t("settings.parallelSaveCount")}</div>
                                        <div className="settings-label-desc">{t("settings.parallelSaveCountDesc")}</div>
                                    </div>
                                    <input className="text-input" type="number" min={1} max={8} style={{width: 100}}
                                           dir="ltr"
                                           value={settingsDraft.parallel_save_count}
                                           onChange={(e) => setSettingsDraft({
                                               ...settingsDraft,
                                               parallel_save_count: Math.min(8, Math.max(1, Number(e.target.value)))
                                           })}/>
                                </div>
                                <div className="settings-row">
                                    <div className="settings-label">
                                        <div className="settings-label-title">{t("settings.resumeEnabled")}</div>
                                        <div className="settings-label-desc">{t("settings.resumeEnabledDesc")}</div>
                                    </div>
                                    <Toggle value={settingsDraft.resume_enabled}
                                            onChange={(v) => setSettingsDraft({...settingsDraft, resume_enabled: v})}/>
                                </div>
                            </section>

                            {/* SCHEDULING (v1.4.0) */}
                            <section className="settings-section">
                                <h3>{t("settings.sections.scheduling")}</h3>
                                <div className="settings-row">
                                    <div className="settings-label">
                                        <div className="settings-label-title">{t("settings.cronEnabled")}</div>
                                        <div className="settings-label-desc">{t("settings.cronEnabledDesc")}</div>
                                    </div>
                                    <Toggle value={settingsDraft.cron_enabled}
                                            onChange={(v) => setSettingsDraft({...settingsDraft, cron_enabled: v})}/>
                                </div>
                                <div className="settings-row">
                                    <div className="settings-label">
                                        <div className="settings-label-title">{t("settings.autoValidateInterval")}</div>
                                        <div
                                            className="settings-label-desc">{t("settings.autoValidateIntervalDesc")}</div>
                                    </div>
                                    <input className="text-input" type="number" min={0} style={{width: 100}} dir="ltr"
                                           value={settingsDraft.auto_validate_interval_days}
                                           onChange={(e) => setSettingsDraft({
                                               ...settingsDraft,
                                               auto_validate_interval_days: Math.max(0, Number(e.target.value))
                                           })}/>
                                </div>
                            </section>

                            {/* RETENTION (v1.4.0) */}
                            <section className="settings-section">
                                <h3>{t("settings.sections.gfsRetention")}</h3>
                                <div className="settings-row">
                                    <div className="settings-label">
                                        <div className="settings-label-title">{t("settings.gfsKeepDaily")}</div>
                                        <div className="settings-label-desc">{t("settings.gfsKeepDailyDesc")}</div>
                                    </div>
                                    <input className="text-input" type="number" min={0} style={{width: 100}} dir="ltr"
                                           value={settingsDraft.gfs_keep_daily}
                                           onChange={(e) => setSettingsDraft({
                                               ...settingsDraft,
                                               gfs_keep_daily: Math.max(0, Number(e.target.value))
                                           })}/>
                                </div>
                                <div className="settings-row">
                                    <div className="settings-label">
                                        <div className="settings-label-title">{t("settings.gfsKeepWeekly")}</div>
                                    </div>
                                    <input className="text-input" type="number" min={0} style={{width: 100}} dir="ltr"
                                           value={settingsDraft.gfs_keep_weekly}
                                           onChange={(e) => setSettingsDraft({
                                               ...settingsDraft,
                                               gfs_keep_weekly: Math.max(0, Number(e.target.value))
                                           })}/>
                                </div>
                                <div className="settings-row">
                                    <div className="settings-label">
                                        <div className="settings-label-title">{t("settings.gfsKeepMonthly")}</div>
                                    </div>
                                    <input className="text-input" type="number" min={0} style={{width: 100}} dir="ltr"
                                           value={settingsDraft.gfs_keep_monthly}
                                           onChange={(e) => setSettingsDraft({
                                               ...settingsDraft,
                                               gfs_keep_monthly: Math.max(0, Number(e.target.value))
                                           })}/>
                                </div>
                                <div className="settings-row">
                                    <div className="settings-label">
                                        <div className="settings-label-title">{t("settings.diskWarningThreshold")}</div>
                                        <div
                                            className="settings-label-desc">{t("settings.diskWarningThresholdDesc")}</div>
                                    </div>
                                    <input className="text-input" type="number" min={100} style={{width: 120}} dir="ltr"
                                           value={settingsDraft.disk_warning_threshold_mb}
                                           onChange={(e) => setSettingsDraft({
                                               ...settingsDraft,
                                               disk_warning_threshold_mb: Math.max(100, Number(e.target.value))
                                           })}/>
                                </div>
                            </section>

                            {/* INTEGRITY (v1.4.0) */}
                            <section className="settings-section">
                                <h3>{t("settings.sections.integrityMigration")}</h3>
                                <div className="settings-row">
                                    <div className="settings-label">
                                        <div className="settings-label-title">{t("settings.integrityChain")}</div>
                                        <div className="settings-label-desc">{t("settings.integrityChainDesc")}</div>
                                    </div>
                                    <Toggle value={settingsDraft.integrity_chain_enabled}
                                            onChange={(v) => setSettingsDraft({
                                                ...settingsDraft,
                                                integrity_chain_enabled: v
                                            })}/>
                                </div>
                                <div className="settings-row">
                                    <div className="settings-label">
                                        <div
                                            className="settings-label-title">{t("settings.migrationIncludeSettings")}</div>
                                        <div
                                            className="settings-label-desc">{t("settings.migrationIncludeSettingsDesc")}</div>
                                    </div>
                                    <Toggle value={settingsDraft.migration_include_settings}
                                            onChange={(v) => setSettingsDraft({
                                                ...settingsDraft,
                                                migration_include_settings: v
                                            })}/>
                                </div>
                            </section>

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

            {/* ==================== ACTIVITY DRAWER ==================== */}
            {tab !== "settings" && tab !== "timeline" && (logs.length > 0 || newLogCount > 0 || logDrawerOpen) && (
                <div className={`activity-drawer ${logDrawerOpen ? "open" : ""}`}>
                    <button className="activity-header" onClick={toggleActivityDrawer}>
                        {logDrawerOpen ? <ChevronDown size={14}/> : <ChevronUp size={14}/>}
                        <span className="activity-title">{t("activity.title")}</span>
                        {!logDrawerOpen && newLogCount > 0 && <span className="activity-badge">{newLogCount}</span>}
                        {logDrawerOpen && <span className="activity-count">({logs.length})</span>}
                        <span style={{flex: 1}}/>
                        {logDrawerOpen && logs.length > 0 && (
                            <span className="activity-clear" onClick={(e) => {
                                e.stopPropagation();
                                setLogs([]);
                            }} role="button">
                                {t("activity.clear")}
                            </span>
                        )}
                    </button>
                    {logDrawerOpen && (
                        <>
                            <div className="activity-search">
                                <Search size={12} className="activity-search-icon"/>
                                <input type="text" className="activity-search-input" value={logSearch}
                                       onChange={(e) => setLogSearch(e.target.value)}
                                       placeholder={t("log.filterPlaceholder")}/>
                                {logSearch && <button className="activity-search-clear"
                                                      onClick={() => setLogSearch("")}>✕</button>}
                            </div>
                            <div className="activity-body">
                                {(() => {
                                    const filtered = logSearch.trim()
                                        ? logs.filter((l) => l.text.toLowerCase().includes(logSearch.toLowerCase()) || l.kind.toLowerCase().includes(logSearch.toLowerCase()))
                                        : logs;
                                    if (logs.length === 0) return <div
                                        className="log-empty">{t("empty.noActivity")}</div>;
                                    if (filtered.length === 0) return <div className="log-empty">No matches</div>;
                                    return filtered.map((l, i) => (
                                        <div key={i} className={`log-entry log-${l.kind}`}>
                                            <span className="log-time">[{l.time}]</span> {l.text}
                                        </div>
                                    ));
                                })()}
                            </div>
                        </>
                    )}
                </div>
            )}

            {/* ==================== STATUS BAR ==================== */}
            <footer className="status-bar">
                <span>{t("status.images", {count: images.length})}</span>
                <span className="sep">·</span>
                <span>{t("status.files", {count: backups.length, size: totalBackupMB.toFixed(1)})}</span>
                {favoriteCount > 0 && (
                    <>
                        <span className="sep">·</span>
                        <span className="fav-status">★ {favoriteCount}</span>
                    </>
                )}
                <span className="sep">·</span>
                <span className={isStale ? "stale-warning" : ""}>
                    {lastBackupTs > 0
                        ? (isStale ? t("status.stale", {when: formatRelative(lastBackupTs)}) : t("status.lastBackup", {when: formatRelative(lastBackupTs)}))
                        : t("status.neverBackedUp")}
                </span>
                {batteryInfo?.has_battery && (
                    <>
                        <span className="sep">·</span>
                        <span
                            className={`battery-indicator ${batteryInfo.percent < (settings?.min_battery_percent ?? 20) && !batteryInfo.charging ? "battery-low" : ""}`}>
                            {batteryInfo.charging ? <BatteryCharging size={12}/> : batteryInfo.percent < 20 ?
                                <BatteryLow size={12}/> : <Battery size={12}/>}
                            {" "}{batteryInfo.percent}%
                        </span>
                    </>
                )}
                <span className="spacer"/>
                {tab === "images" && selectedImages.size > 0 &&
                    <span className="sel-info">{t("status.selected", {count: selectedImages.size})}</span>}
                {tab === "backups" && selectedBackups.size > 0 &&
                    <span className="sel-info">{t("status.selected", {count: selectedBackups.size})}</span>}
            </footer>

            {/* ==================== MODALS ==================== */}

            {/* Confirm Modal */}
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
                            }}>{t("integrity.ok")}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Preview Modal */}
            {previewState && (
                <div className="modal-overlay" onClick={() => setPreviewState(null)}>
                    <div className="modal modal-preview" onClick={(e) => e.stopPropagation()}>
                        <h2>👁 {previewState.title}</h2>
                        <div className="preview-summary">
                            {t("preview.toDo", {count: previewState.items.filter((i) => i.action !== "skip").length})},{" "}
                            {t("preview.toSkip", {count: previewState.items.filter((i) => i.action === "skip").length})}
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

            {/* Disk Usage Modal */}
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
                            <button className="icon-btn" onClick={refreshDiskUsage}
                                    title={t("diskUsage.refresh")} aria-label={t("diskUsage.refresh")}>
                                <RefreshCw size={16}/>
                            </button>
                            <span style={{flex: 1}}/>
                            <button onClick={() => setShowDiskUsage(false)}>{t("diskUsage.close")}</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Compose Modal */}
            {showCompose && (
                <div className="modal-overlay" onClick={() => setShowCompose(false)}>
                    <div className="modal modal-compose" onClick={(e) => e.stopPropagation()}>
                        <h2>📄 {t("compose.title")}</h2>
                        {composeImages.length === 0 ? (
                            <div className="preview-empty">{t("compose.empty")}</div>
                        ) : (
                            <>
                                <div className="compose-stats">
                                    {t("compose.imageCount", {
                                        total: composeImages.length,
                                        available: composeAvailable
                                    })}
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
                                                className="compose-status">{item.dockerMatch ? t("compose.local") : t("compose.notPulled")}</span>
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
                                        title={t("compose.selectedTooltip", {
                                            valid: composeSelectedValid,
                                            total: composeSelectedTotal
                                        })}>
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

            {/* Profiles Modal */}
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

                {/* Compare Modal */}
                {compareResult && (
                    <div className="modal-overlay" onClick={() => setCompareResult(null)}>
                        <div className="modal modal-compare" onClick={(e) => e.stopPropagation()}>
                            <h2>🔍 {t("compare.title")}</h2>
                            <div className="compare-section">
                                <h3 className="compare-missing-title">✗ {t("compare.missing")} ({compareResult.missing_local.length})</h3>
                                {compareResult.missing_local.length === 0 ? (
                                    <div className="compare-empty">{t("compare.none")}</div>
                                ) : (
                                    <div className="compare-list">
                                        {compareResult.missing_local.map((m) => (
                                            <div key={m} className="compare-item missing"><span>✗</span>
                                                <code>{m}</code>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                            <div className="compare-section">
                                <h3 className="compare-extra-title">➕ {t("compare.extraLocal")} ({compareResult.extra_local.length})</h3>
                                {compareResult.extra_local.length === 0 ? (
                                    <div className="compare-empty">{t("compare.none")}</div>
                                ) : (
                                    <div className="compare-list">
                                        {compareResult.extra_local.slice(0, 100).map((e) => (
                                            <div key={e} className="compare-item extra"><span>➕</span> <code>{e}</code>
                                            </div>
                                        ))}
                                        {compareResult.extra_local.length > 100 && (
                                            <div
                                                className="compare-empty">{t("compare.moreItems", {count: compareResult.extra_local.length - 100})}</div>
                                        )}
                                    </div>
                                )}
                            </div>
                            <div className="compare-section">
                                <h3 className="compare-common-title">✓ {t("compare.inBoth")} ({compareResult.in_both.length})</h3>
                            </div>
                            <div className="modal-actions">
                                <span style={{flex: 1}}/>
                                <button onClick={() => setCompareResult(null)}>{t("common.close")}</button>
                            </div>
                        </div>
                    </div>
                )}

            {/* Dashboard Modal */}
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
                                        {settings?.stale_hours ? t("dashboard.staleLabel", {hours: settings.stale_hours}) : ""}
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
                                        {isCustomContext ? t("dashboard.customContext") : t("dashboard.localContext")}
                                    </div>
                                </div>
                                <div className="dash-card">
                                    <div className="dash-label">💾 {t("dashboard.diskFree")}</div>
                                    <div className="dash-value">{fmt(reclaimableMB)}</div>
                                    <div className="dash-sub">{t("dashboard.systemDf")}</div>
                                </div>
                            </div>
                            <div className="modal-actions">
                                <button className="icon-btn" onClick={async () => {
                                    try {
                                        setDiskUsage(await invoke<DiskUsageRow[]>("get_disk_usage"));
                                    } catch {
                                    }
                                    loadDockerContext();
                                }} title={t("dashboard.refresh")} aria-label={t("dashboard.refresh")}>
                                    <RefreshCw size={16}/>
                                </button>
                                <button onClick={exportManifestFn}>📤 {t("manifest.export")}</button>
                                <button onClick={importManifestFn}>📥 {t("manifest.import")}</button>
                                <span style={{flex: 1}}/>
                                <button onClick={() => setShowDashboard(false)}>{t("dashboard.close")}</button>
                            </div>
                        </div>
                    </div>
                );
            })()}

            {/* Encryption Modal */}
            {showEncryptionModal && (
                <div className="modal-overlay" onClick={() => setShowEncryptionModal(false)}>
                    <div className="modal modal-encryption" onClick={(e) => e.stopPropagation()}>
                        <h2>🔐 {t("encryption.title")}</h2>
                        <p className="confirm-message" style={{marginBottom: 16}}>{t("settings.encryptBackupsDesc")}</p>
                        <div className="form-group">
                            <label>{t("encryption.password")}</label>
                            <input className="text-input" type="password" value={passwordDraft}
                                   onChange={(e) => setPasswordDraft(e.target.value)}
                                   placeholder={t("encryption.passwordPlaceholder")} autoFocus/>
                        </div>
                        <div className="form-group">
                            <label>{t("encryption.confirmPassword")}</label>
                            <input className="text-input" type="password" value={passwordConfirmDraft}
                                   onChange={(e) => setPasswordConfirmDraft(e.target.value)}/>
                        </div>
                        <div className="modal-actions">
                            {hasSessionPassword && (
                                <button className="btn-danger" onClick={clearEncryptionPassword}>
                                    <Unlock size={14}/> <span>{t("encryption.clearPassword")}</span>
                                </button>
                            )}
                            <span style={{flex: 1}}/>
                            <button onClick={() => setShowEncryptionModal(false)}>{t("preview.cancel")}</button>
                            <button className="btn-primary" onClick={saveEncryptionPassword}
                                    disabled={!passwordDraft || !passwordConfirmDraft}>
                                <Lock size={14}/> <span>{t("encryption.setPassword")}</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Snapshots Modal */}
            {showSnapshots && (
                <div className="modal-overlay" onClick={() => setShowSnapshots(false)}>
                    <div className="modal modal-snapshots" onClick={(e) => e.stopPropagation()}>
                        <h2>📸 {t("snapshots.title")}</h2>
                        {snapshots.length === 0 ? (
                            <EmptyState iconNode={<Camera size={36}/>} title={t("snapshots.empty")}/>
                        ) : (
                            <div className="snapshot-list">
                                {snapshots.map((s) => (
                                    <div key={s.name} className="snapshot-row">
                                        <div className="snapshot-info">
                                            <div className="snapshot-name">{s.name}</div>
                                            <div className="snapshot-meta">
                                                {t("snapshots.createdAt")}: {s.created_at} · {s.image_count} {t("snapshots.images")} · {s.size_mb.toFixed(1)} MB
                                            </div>
                                        </div>
                                        <div className="snapshot-actions">
                                            <button className="mini-btn" onClick={() => restoreSnapshot(s.name)}
                                                    disabled={isBusy} title={t("snapshots.restore")}>📥
                                            </button>
                                            <button className="mini-btn" onClick={() => openFileLocation(s.path)}
                                                    title={t("common.showInFolder")}>📂
                                            </button>
                                            <button className="mini-btn danger" onClick={() => deleteSnapshotFn(s.name)}
                                                    disabled={isBusy} title={t("snapshots.delete")}>🗑
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                        <div className="modal-actions">
                            <button className="btn-primary" onClick={createSnapshot}>
                                <Camera size={14}/> <span>{t("snapshots.create")}</span>
                            </button>
                            <button className="icon-btn" onClick={loadSnapshots}
                                    title={t("snapshots.refresh")} aria-label={t("snapshots.refresh")}>
                                <RefreshCw size={16}/>
                            </button>
                            <span style={{flex: 1}}/>
                            <button onClick={() => setShowSnapshots(false)}>{t("snapshots.close")}</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Cleanup Modal */}
            {showCleanup && (
                <div className="modal-overlay" onClick={() => setShowCleanup(false)}>
                    <div className="modal modal-cleanup" onClick={(e) => e.stopPropagation()}>
                        <h2><Sparkles size={18} style={{display: "inline", marginInlineEnd: 6}}/>{t("cleanup.title")}
                        </h2>
                        {cleanupSuggestions.length === 0 ? (
                            <EmptyState iconNode={<CheckCircle size={36}/>} title={t("cleanup.empty")}/>
                        ) : (
                            <div className="cleanup-list">
                                {cleanupSuggestions.map((s, i) => (
                                    <div key={i} className="cleanup-row">
                                        <div className="cleanup-info">
                                            <div className="cleanup-kind">
                                                {s.kind === "prune" && t("cleanup.kindPrune")}
                                                {s.kind === "backup" && t("cleanup.kindBackup")}
                                                {s.kind === "delete_old" && t("cleanup.kindDeleteOld")}
                                            </div>
                                            <div className="cleanup-message">{s.message}</div>
                                            {s.images.length > 0 && s.images.length <= 5 && (
                                                <div className="cleanup-preview">
                                                    {s.images.map((img, j) => <code key={j}
                                                                                    style={{display: "block"}}>{img}</code>)}
                                                </div>
                                            )}
                                        </div>
                                        <div className="cleanup-actions">
                                            <button className="btn btn-primary" onClick={() => applyCleanup(s)}
                                                    disabled={isBusy}>
                                                {s.kind === "backup" ? t("cleanup.backupNow") : s.kind === "delete_old" ? t("cleanup.deleteOld") : t("cleanup.apply")}
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                        <div className="modal-actions">
                            <button className="icon-btn" onClick={loadCleanup}
                                    title={t("common.refresh")} aria-label={t("common.refresh")}>
                                <RefreshCw size={16}/>
                            </button>
                            <span style={{flex: 1}}/>
                            <button onClick={() => setShowCleanup(false)}>{t("cleanup.close")}</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Report Modal */}
            {showReportModal && (
                <div className="modal-overlay" onClick={() => setShowReportModal(false)}>
                    <div className="modal modal-report" onClick={(e) => e.stopPropagation()}>
                        <h2>📊 {t("report.title")}</h2>
                        <div className="form-group">
                            <label>{t("report.format")}</label>
                            <div style={{display: "flex", gap: 8}}>
                                <button className={`btn ${reportFormat === "html" ? "btn-primary" : "btn-secondary"}`}
                                        onClick={() => setReportFormat("html")}>{t("report.formatHtml")}</button>
                                <button
                                    className={`btn ${reportFormat === "markdown" ? "btn-primary" : "btn-secondary"}`}
                                    onClick={() => setReportFormat("markdown")}>{t("report.formatMarkdown")}</button>
                            </div>
                        </div>
                        <div className="modal-actions">
                            <span style={{flex: 1}}/>
                            <button onClick={() => setShowReportModal(false)}>{t("preview.cancel")}</button>
                            <button className="btn-primary" onClick={generateReportFn}>
                                <FileSpreadsheet size={14}/> <span>{t("report.generate")}</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Portable Modal */}
            {showPortableModal && (
                <div className="modal-overlay" onClick={() => setShowPortableModal(false)}>
                    <div className="modal modal-portable" onClick={(e) => e.stopPropagation()}>
                        <h2><Usb size={18} style={{display: "inline", marginInlineEnd: 6}}/>{t("portable.title")}</h2>
                        <p className="confirm-message" style={{marginBottom: 16}}>{t("portable.hint")}</p>
                        <div className="modal-actions">
                            <button className="btn-primary" onClick={exportPortable}>
                                <Download size={14}/> <span>{t("portable.export")}</span>
                            </button>
                            <button className="btn-secondary" onClick={importPortable}>
                                <Download size={14}/> <span>{t("portable.import")}</span>
                            </button>
                            <span style={{flex: 1}}/>
                            <button onClick={() => setShowPortableModal(false)}>{t("portable.close")}</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Volume Restore Safety Modal */}
            {pendingVolumeRestore && (
                <div className="modal-overlay" onClick={() => setPendingVolumeRestore(null)}>
                    <div className="modal modal-confirm" onClick={(e) => e.stopPropagation()}>
                        <h2>⚠ {t("volumes.restoreTitle")}</h2>
                        <p className="confirm-message">
                            {t("volumes.restoreInUseDesc", {
                                containers: pendingVolumeRestore.containers.map((c) => `• ${c}`).join("\n"),
                                count: pendingVolumeRestore.containers.length
                            })}
                        </p>
                        <div className="modal-actions">
                            <button onClick={() => setPendingVolumeRestore(null)}>{t("preview.cancel")}</button>
                            <button className="btn-secondary" onClick={() => {
                                const p = pendingVolumeRestore;
                                setPendingVolumeRestore(null);
                                if (p) doRestoreVolume(p.volume, p.path, false);
                            }}>
                                {t("volumes.restoreWithoutStop")}
                            </button>
                            <button className="btn-primary" onClick={() => {
                                const p = pendingVolumeRestore;
                                setPendingVolumeRestore(null);
                                if (p) doRestoreVolume(p.volume, p.path, true);
                            }}>
                                {t("volumes.restoreWithStop")}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ==================== NEW v1.3.0 MODALS ==================== */}

            {/* Metadata Modal */}
            {showMetadataModal && (
                <div className="modal-overlay" onClick={() => setShowMetadataModal(false)}>
                    <div className="modal modal-metadata" onClick={(e) => e.stopPropagation()}>
                        <h2>📝 {t("metadata.title")}</h2>
                        {metadataTarget && (
                            <p className="confirm-message" style={{marginBottom: 12}}>
                                <code className="ltr-cell">{metadataTarget.name}</code>
                            </p>
                        )}
                        <div className="form-group">
                            <label>{t("metadata.notes")}</label>
                            <textarea
                                className="text-input"
                                rows={3}
                                value={metadataNotes}
                                onChange={(e) => setMetadataNotes(e.target.value)}
                                placeholder={t("metadata.notesPlaceholder")}
                            />
                        </div>
                        <div className="form-group">
                            <label>{t("metadata.tags")}</label>
                            <input
                                className="text-input"
                                type="text"
                                value={metadataTags}
                                onChange={(e) => setMetadataTags(e.target.value)}
                                placeholder={t("metadata.tagsPlaceholder")}
                                dir="ltr"
                            />
                            <div className="settings-label-desc" style={{marginTop: 4}}>{t("metadata.tagsHint")}</div>
                        </div>
                        <div className="form-group">
                            <label style={{display: "flex", alignItems: "center", gap: 8}}>
                                <Toggle value={metadataFavorite} onChange={setMetadataFavorite}/>
                                <span>{t("metadata.favorite")}</span>
                            </label>
                            <div className="settings-label-desc">{t("metadata.favoriteDesc")}</div>
                        </div>
                        <div className="modal-actions">
                            <span style={{flex: 1}}/>
                            <button onClick={() => setShowMetadataModal(false)}>{t("preview.cancel")}</button>
                            <button className="btn-primary" onClick={saveMetadataFn}>
                                <Save size={14}/> <span>{t("metadata.save")}</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Compare Two Backups Modal */}
            {showCompareTwo && (
                <div className="modal-overlay" onClick={() => setShowCompareTwo(false)}>
                    <div className="modal modal-compare-two" onClick={(e) => e.stopPropagation()}>
                        <h2>🔀 {t("compareTwo.title")}</h2>
                        {!compareTwoResult ? (
                            <>
                                <div className="form-group">
                                    <label>{t("compareTwo.pickFile1")}</label>
                                    <div style={{display: "flex", gap: 8}}>
                                        <input className="text-input" value={compareTwoFile1} readOnly dir="ltr"
                                               style={{flex: 1}}/>
                                        <button className="btn btn-secondary"
                                                onClick={pickCompareFile1}>{t("compareTwo.select")}</button>
                                    </div>
                                </div>
                                <div className="form-group">
                                    <label>{t("compareTwo.pickFile2")}</label>
                                    <div style={{display: "flex", gap: 8}}>
                                        <input className="text-input" value={compareTwoFile2} readOnly dir="ltr"
                                               style={{flex: 1}}/>
                                        <button className="btn btn-secondary"
                                                onClick={pickCompareFile2}>{t("compareTwo.select")}</button>
                                    </div>
                                </div>
                                <div className="modal-actions">
                                    <span style={{flex: 1}}/>
                                    <button onClick={() => setShowCompareTwo(false)}>{t("preview.cancel")}</button>
                                    <button className="btn-primary" onClick={runCompareTwo}
                                            disabled={!compareTwoFile1 || !compareTwoFile2 || isBusy}>
                                        {t("compareTwo.open")}
                                    </button>
                                </div>
                            </>
                        ) : (
                            <>
                                <div className="compare-section">
                                    <h3 className={compareTwoResult.same_image_id ? "compare-common-title" : "compare-missing-title"}>
                                        {compareTwoResult.same_image_id ? t("compareTwo.sameImage") : t("compareTwo.differentImage")}
                                    </h3>
                                    <div className="compare-item">
                                        <code>{compareTwoResult.file1_name}</code> → <code>{compareTwoResult.id1.slice(0, 12) || "—"}</code>
                                    </div>
                                    <div className="compare-item">
                                        <code>{compareTwoResult.file2_name}</code> → <code>{compareTwoResult.id2.slice(0, 12) || "—"}</code>
                                    </div>
                                </div>
                                <div className="compare-section">
                                    <h3 className={compareTwoResult.same_tags ? "compare-common-title" : "compare-missing-title"}>
                                        {compareTwoResult.same_tags ? t("compareTwo.sameTags") : t("compareTwo.differentTags")}
                                    </h3>
                                    <div className="compare-item">
                                        <span>📏</span> {t("compareTwo.sizeDiff", {size: compareTwoResult.size_diff_mb.toFixed(1)})}
                                    </div>
                                    <div className="compare-item">
                                        <span>🐳</span> {t("compareTwo.imageCount1", {count: compareTwoResult.image_count_1})}
                                    </div>
                                    <div className="compare-item">
                                        <span>🐳</span> {t("compareTwo.imageCount2", {count: compareTwoResult.image_count_2})}
                                    </div>
                                </div>
                                {compareTwoResult.tags_in_both.length > 0 && (
                                    <div className="compare-section">
                                        <h3 className="compare-common-title">✓ {t("compareTwo.tagsInBoth")} ({compareTwoResult.tags_in_both.length})</h3>
                                        <div className="compare-list">
                                            {compareTwoResult.tags_in_both.map((t2) => (
                                                <div key={t2} className="compare-item"><code>{t2}</code></div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                                {compareTwoResult.tags_only_in_1.length > 0 && (
                                    <div className="compare-section">
                                        <h3 className="compare-missing-title">✗ {t("compareTwo.tagsOnlyIn1")} ({compareTwoResult.tags_only_in_1.length})</h3>
                                        <div className="compare-list">
                                            {compareTwoResult.tags_only_in_1.map((t2) => (
                                                <div key={t2} className="compare-item missing"><code>{t2}</code></div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                                {compareTwoResult.tags_only_in_2.length > 0 && (
                                    <div className="compare-section">
                                        <h3 className="compare-extra-title">➕ {t("compareTwo.tagsOnlyIn2")} ({compareTwoResult.tags_only_in_2.length})</h3>
                                        <div className="compare-list">
                                            {compareTwoResult.tags_only_in_2.map((t2) => (
                                                <div key={t2} className="compare-item extra"><code>{t2}</code></div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                                {(compareTwoResult.notes1 || compareTwoResult.notes2) && (
                                    <div className="compare-section">
                                        <h3>{t("compareTwo.notes1")}</h3>
                                        <div
                                            className="compare-item">{compareTwoResult.notes1 || t("compareTwo.noNotes")}</div>
                                        <h3 style={{marginTop: 8}}>{t("compareTwo.notes2")}</h3>
                                        <div
                                            className="compare-item">{compareTwoResult.notes2 || t("compareTwo.noNotes")}</div>
                                    </div>
                                )}
                                <div className="modal-actions">
                                    <button onClick={() => setCompareTwoResult(null)}>{t("compareTwo.back")}</button>
                                    <span style={{flex: 1}}/>
                                    <button onClick={() => setShowCompareTwo(false)}>{t("compareTwo.close")}</button>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}

            {/* Validate All Modal */}
            {showValidateAll && (
                <div className="modal-overlay" onClick={() => setShowValidateAll(false)}>
                    <div className="modal modal-validate-all" onClick={(e) => e.stopPropagation()}>
                        <h2><ShieldCheck size={18}
                                         style={{display: "inline", marginInlineEnd: 6}}/>{t("validateAll.title")}</h2>
                        {busyOp === "validate" && validateAllRows.length === 0 ? (
                            <div className="empty-state">
                                <div className="empty-title">{t("validateAll.running", {
                                    current: validateAllProgress.current,
                                    total: validateAllProgress.total || "..."
                                })}</div>
                            </div>
                        ) : validateAllRows.length === 0 ? (
                            <EmptyState iconNode={<ShieldCheck size={36}/>} title={t("empty.noHealth")}/>
                        ) : (
                            <div className="validate-all-list">
                                {validateAllRows.map((r) => (
                                    <div key={r.file} className={`validate-row status-${r.status}`}>
                                                                                <span className="validate-icon">
                                            {r.status === "healthy" && "✓"}
                                                                                    {r.status === "corrupted" && "✗"}
                                                                                    {r.status === "unvalidated" && "?"}
                                                                                    {r.status === "encrypted" && "🔒"}
                                                                                    {r.status === "no_manifest" && "—"}
                                                                                    {r.status === "volume" && "💽"}
                                        </span>
                                        <code className="ltr-cell validate-file">{r.file}</code>
                                        <span className="validate-status">{translateStatus(r.status)}</span>
                                        <span className="validate-message">{r.message}</span>
                                    </div>
                                ))}
                            </div>
                        )}
                        <div className="modal-actions">
                            <span style={{flex: 1}}/>
                            <button onClick={() => setShowValidateAll(false)}>{t("validateAll.close")}</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Health Report Modal */}
            {showHealthReport && (
                <div className="modal-overlay" onClick={() => setShowHealthReport(false)}>
                    <div className="modal modal-health" onClick={(e) => e.stopPropagation()}>
                        <h2><Heart size={18} style={{display: "inline", marginInlineEnd: 6}}/>{t("health.title")}</h2>
                        {!healthReport ? (
                            <div className="empty-state">
                                <div className="empty-title">{t("toolbar.loading")}</div>
                            </div>
                        ) : (
                            <>
                                <div className="dash-grid" style={{marginBottom: 12}}>
                                    <div className="dash-card">
                                        <div className="dash-label">{t("health.totalBackups")}</div>
                                        <div className="dash-value">{healthReport.total_backups}</div>
                                        <div
                                            className="dash-sub">{t("health.totalSize")}: {healthReport.total_size_mb.toFixed(1)} MB
                                        </div>
                                    </div>
                                    <div className="dash-card">
                                        <div className="dash-label"
                                             style={{color: "var(--success)"}}>{t("health.healthy")}</div>
                                        <div className="dash-value"
                                             style={{color: "var(--success)"}}>{healthReport.healthy}</div>
                                        <div
                                            className="dash-sub">{t("health.encrypted")}: {healthReport.encrypted_count}</div>
                                    </div>
                                    <div className="dash-card">
                                        <div className="dash-label"
                                             style={{color: "var(--error)"}}>{t("health.corrupted")}</div>
                                        <div className="dash-value"
                                             style={{color: "var(--error)"}}>{healthReport.corrupted}</div>
                                        <div
                                            className="dash-sub">{t("health.unvalidated")}: {healthReport.unvalidated}</div>
                                    </div>
                                    <div className="dash-card">
                                        <div className="dash-label">💽 {t("health.volumeBackups")}</div>
                                        <div className="dash-value">{healthReport.volume_count}</div>
                                        <div className="dash-sub">{t("health.volumeBackupsSub")}</div>
                                    </div>
                                    <div className="dash-card">
                                        <div className="dash-label">{t("health.oldestBackup")}</div>
                                        <div
                                            className="dash-value">{t("health.days", {count: healthReport.oldest_backup_days})}</div>
                                        <div
                                            className="dash-sub">{t("health.withoutManifest")}: {healthReport.without_manifest}</div>
                                    </div>
                                </div>
                                <div className="compare-section">
                                    <h3 className={healthReport.no_backup_images.length > 0 ? "compare-missing-title" : "compare-common-title"}>
                                        {t("health.noBackupImages")} ({healthReport.no_backup_images.length})
                                    </h3>
                                    {healthReport.no_backup_images.length === 0 ? (
                                        <div className="compare-empty">{t("health.noBackupImagesEmpty")}</div>
                                    ) : (
                                        <div className="compare-list">
                                            {healthReport.no_backup_images.map((img) => (
                                                <div key={img} className="compare-item missing"><span>✗</span>
                                                    <code>{img}</code></div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                                <div className="compare-section">
                                    <h3 className={healthReport.stale_backups.length > 0 ? "compare-extra-title" : "compare-common-title"}>
                                        {t("health.staleBackups")} ({healthReport.stale_backups.length})
                                    </h3>
                                    {healthReport.stale_backups.length === 0 ? (
                                        <div className="compare-empty">{t("health.staleBackupsEmpty")}</div>
                                    ) : (
                                        <div className="compare-list">
                                            {healthReport.stale_backups.slice(0, 20).map((fname) => (
                                                <div key={fname} className="compare-item extra"><code>{fname}</code>
                                                </div>
                                            ))}
                                            {healthReport.stale_backups.length > 20 && (
                                                <div
                                                    className="compare-empty">{t("health.moreItems", {count: healthReport.stale_backups.length - 20})}</div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </>
                        )}
                        <div className="modal-actions">
                            <button className="icon-btn" onClick={loadHealthReport}
                                    title={t("health.refresh")} aria-label={t("health.refresh")}>
                                <RefreshCw size={16}/>
                            </button>
                            <button onClick={openValidateAll}>✓ {t("health.revalidate")}</button>
                            <span style={{flex: 1}}/>
                            <button onClick={() => setShowHealthReport(false)}>{t("health.close")}</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Restore as New Tag Modal */}
            {showRestoreAsNewTag && restoreAsNewTagFile && (
                <div className="modal-overlay" onClick={() => setShowRestoreAsNewTag(false)}>
                    <div className="modal modal-confirm" onClick={(e) => e.stopPropagation()}>
                        <h2>🏷 {t("restoreAsNewTag.title")}</h2>
                        <p className="confirm-message" style={{marginBottom: 8}}>
                            <code className="ltr-cell">{restoreAsNewTagFile.name}</code>
                        </p>
                        <div className="form-group">
                            <label>{t("restoreAsNewTag.prompt")}</label>
                            <input
                                className="text-input"
                                type="text"
                                value={restoreAsNewTagValue}
                                onChange={(e) => setRestoreAsNewTagValue(e.target.value)}
                                placeholder="rollback-2026-12-15"
                                dir="ltr"
                                autoFocus
                            />
                        </div>
                        <div className="form-group">
                            <label style={{display: "flex", alignItems: "center", gap: 8}}>
                                <Toggle value={restoreAsNewTagPreserve} onChange={setRestoreAsNewTagPreserve}/>
                                <span>{t("restoreAsNewTag.preserveOriginal")}</span>
                            </label>
                            <div className="settings-label-desc">{t("restoreAsNewTag.preserveOriginalDesc")}</div>
                        </div>
                        <div className="modal-actions">
                            <span style={{flex: 1}}/>
                            <button onClick={() => setShowRestoreAsNewTag(false)}>{t("preview.cancel")}</button>
                            <button className="btn-primary" onClick={runRestoreAsNewTag}
                                    disabled={!restoreAsNewTagValue.trim() || isBusy}>
                                📥 {t("restoreAsNewTag.title")}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Import Anywhere Modal */}
            {showImportAnywhere && (
                <div className="modal-overlay" onClick={() => setShowImportAnywhere(false)}>
                    <div className="modal modal-import" onClick={(e) => e.stopPropagation()}>
                        <h2><FilePlus size={18}
                                      style={{display: "inline", marginInlineEnd: 6}}/>{t("importAnywhere.title")}</h2>
                        <p className="confirm-message" style={{marginBottom: 16}}>{t("importAnywhere.hint")}</p>
                        {importResult && (
                            <div className="compare-section">
                                <div className="compare-item"><span
                                    style={{color: "var(--success)"}}>✓</span> {t("importAnywhere.imported", {count: importResult.imported})}
                                </div>
                                <div className="compare-item"><span
                                    style={{color: "var(--warn)"}}>⊘</span> {t("importAnywhere.skipped", {count: importResult.skipped})}
                                </div>
                                <div className="compare-item"><span
                                    style={{color: "var(--error)"}}>✗</span> {t("importAnywhere.failed", {count: importResult.failed})}
                                </div>
                            </div>
                        )}
                        <div className="modal-actions">
                            <button className="btn-primary" onClick={pickImportFolder} disabled={isBusy}>
                                <FolderOpen size={14}/> <span>{t("importAnywhere.pickFolder")}</span>
                            </button>
                            <button className="btn-secondary" onClick={pickImportFiles} disabled={isBusy}>
                                <FileText size={14}/> <span>{t("importAnywhere.pickFile")}</span>
                            </button>
                            <span style={{flex: 1}}/>
                            <button onClick={() => setShowImportAnywhere(false)}>{t("importAnywhere.close")}</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Size History Modal */}
            {showSizeHistory && (
                <div className="modal-overlay" onClick={() => setShowSizeHistory(false)}>
                    <div className="modal modal-size-history" onClick={(e) => e.stopPropagation()}>
                        <h2><BarChart3 size={18}
                                       style={{display: "inline", marginInlineEnd: 6}}/>{t("sizeHistory.title")}</h2>
                        {sizeHistory.length === 0 ? (
                            <EmptyState iconNode={<BarChart3 size={36}/>} title={t("sizeHistory.empty")}
                                        hint={t("sizeHistory.emptyHint")}/>
                        ) : (
                            <>
                                <div className="size-history-chart">
                                    {(() => {
                                        const maxSize = Math.max(...sizeHistory.map((p) => p.total_size_mb), 1);
                                        return sizeHistory.map((p, i) => (
                                            <div key={i} className="size-bar-wrap"
                                                 title={`${p.date}: ${p.total_size_mb.toFixed(1)} MB (${p.backup_count} backups)`}>
                                                <div className="size-bar"
                                                     style={{height: `${(p.total_size_mb / maxSize) * 100}%`}}>
                                                    <div className="size-bar-label">{p.total_size_mb.toFixed(0)}</div>
                                                </div>
                                                <div className="size-bar-date">{p.date.slice(5)}</div>
                                            </div>
                                        ));
                                    })()}
                                </div>
                                <div className="settings-label-desc" style={{marginTop: 8}}>
                                    {t("sizeHistory.total", {
                                        size: sizeHistory[sizeHistory.length - 1].total_size_mb.toFixed(1),
                                        count: sizeHistory[sizeHistory.length - 1].backup_count,
                                    })}
                                </div>
                            </>
                        )}
                        <div className="modal-actions">
                            <button className="icon-btn" onClick={loadSizeHistory}
                                    title={t("common.refresh")} aria-label={t("common.refresh")}>
                                <RefreshCw size={16}/>
                            </button>
                            <span style={{flex: 1}}/>
                            <button onClick={() => setShowSizeHistory(false)}>{t("sizeHistory.close")}</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Deep Search Modal */}
            {showDeepSearch && (
                <div className="modal-overlay" onClick={() => setShowDeepSearch(false)}>
                    <div className="modal modal-deep-search" onClick={(e) => e.stopPropagation()}>
                        <h2><Search size={18} style={{display: "inline", marginInlineEnd: 6}}/>{t("deepSearch.title")}
                        </h2>
                        <div className="form-group">
                            <div style={{display: "flex", gap: 8}}>
                                <input
                                    className="text-input"
                                    type="text"
                                    value={deepSearchQuery}
                                    onChange={(e) => setDeepSearchQuery(e.target.value)}
                                    placeholder={t("deepSearch.placeholder")}
                                    onKeyDown={(e) => {
                                        if (e.key === "Enter") runDeepSearch();
                                    }}
                                    autoFocus
                                    style={{flex: 1}}
                                />
                                <button className="btn-primary" onClick={runDeepSearch}
                                        disabled={!deepSearchQuery.trim() || deepSearching}>
                                    {deepSearching ? t("deepSearch.searching") : t("deepSearch.search")}
                                </button>
                            </div>
                        </div>
                        {deepSearchDone && deepSearchResults.length === 0 && (
                            <EmptyState iconNode={<SearchX size={36}/>} title={t("deepSearch.noResults")}/>
                        )}
                        {deepSearchResults.length > 0 && (
                            <>
                                <div className="settings-label-desc" style={{marginBottom: 8}}>
                                    {t("deepSearch.results", {count: deepSearchResults.length})}
                                </div>
                                <div className="deep-search-list">
                                    {deepSearchResults.map((hit) => (
                                        <div key={hit.file_name} className="deep-search-hit">
                                            <div className="deep-search-header">
                                                <code className="ltr-cell">{hit.file_name}</code>
                                                <div className="deep-search-actions">
                                                    <button className="mini-btn"
                                                            onClick={() => openFileLocation(hit.file_path)}
                                                            title={t("common.showInFolder")}>📂
                                                    </button>
                                                </div>
                                            </div>
                                            <div className="deep-search-meta">
                                                {hit.match_in_notes && <span
                                                    className="badge badge-notes">{t("deepSearch.matchInNotes")}</span>}
                                                {hit.match_in_tags && <span
                                                    className="badge badge-tags">{t("deepSearch.matchInTags")}</span>}
                                                {hit.match_in_filename && <span
                                                    className="badge badge-filename">{t("deepSearch.matchInFilename")}</span>}
                                                {hit.matched_images.length > 0 && (
                                                    <span
                                                        className="badge badge-image">{t("deepSearch.matchInImages")}: {hit.matched_images.join(", ")}</span>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </>
                        )}
                        <div className="modal-actions">
                            <span style={{flex: 1}}/>
                            <button onClick={() => setShowDeepSearch(false)}>{t("deepSearch.close")}</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Cleanup Age Modal */}
            {showCleanupAge && (
                <div className="modal-overlay" onClick={() => setShowCleanupAge(false)}>
                    <div className="modal modal-confirm" onClick={(e) => e.stopPropagation()}>
                        <h2><Trash2 size={18} style={{display: "inline", marginInlineEnd: 6}}/>{t("cleanupAge.title")}
                        </h2>
                        <div className="form-group">
                            <label>{t("cleanupAge.prompt")}</label>
                            <input
                                className="text-input"
                                type="number"
                                min={1}
                                value={cleanupAgeDays}
                                onChange={(e) => setCleanupAgeDays(Math.max(1, Number(e.target.value)))}
                                dir="ltr"
                                style={{width: 120}}
                            />
                        </div>
                        {cleanupAgeResult && (
                            <div className="compare-section">
                                <div className="compare-item"><span
                                    style={{color: "var(--warn)"}}>🗑</span> {t("cleanupAge.done", {
                                    deleted: cleanupAgeResult.deleted,
                                    freed: cleanupAgeResult.freed_mb.toFixed(1),
                                    kept: cleanupAgeResult.kept
                                })}</div>
                            </div>
                        )}
                        <div className="modal-actions">
                            <span style={{flex: 1}}/>
                            <button onClick={() => setShowCleanupAge(false)}>{t("cleanupAge.close")}</button>
                            <button className="btn-danger" onClick={runCleanupAge} disabled={isBusy}>
                                🗑 {t("cleanupAge.open")}
                            </button>
                        </div>
                    </div>
                </div>
            )}

                {showRegistryModal && (
                    <div className="modal-overlay" onClick={() => setShowRegistryModal(false)}>
                        <div className="modal modal-registry" onClick={(e) => e.stopPropagation()}>
                            <h2><Package size={18}
                                         style={{display: "inline", marginInlineEnd: 6}}/>{t("registry.title")}</h2>

                            <div className="registry-status-row">
                        <span className={`registry-status ${registryStatus?.running ? "running" : "stopped"}`}>
                            {registryStatus?.running ? `✓ ${t("registry.running")}` : `✗ ${t("registry.notRunning")}`}
                        </span>
                                <span className="muted">:{registryStatus?.port || 5000}</span>
                                <span style={{flex: 1}}/>
                                {!registryStatus?.running ? (
                                    <button className="btn btn-primary" onClick={startRegistry}>
                                        <Package size={14}/> {t("registry.start")}
                                    </button>
                                ) : (
                                    <button className="btn btn-secondary" onClick={stopRegistry}>
                                        {t("registry.stop")}
                                    </button>
                                )}
                                <button className="btn btn-secondary" onClick={refreshRegistryImages}
                                        disabled={!registryStatus?.running || registryLoading}>
                                    <RefreshCw size={14} className={registryLoading ? "spin" : ""}/>
                                </button>
                            </div>

                            {registryStatus?.running && (
                                <>
                                    <div className="registry-push-row">
                                        <button className="btn btn-secondary" onClick={pushImageToRegistry}
                                                disabled={selectedImages.size === 0}>
                                            <CloudDownload size={14}/> {t("registry.push")} ({selectedImages.size})
                                        </button>
                                        <span className="muted">{t("registry.pushHint")}</span>
                                    </div>

                                    {registryImages.length === 0 ? (
                                        <div className="preview-empty">{t("registry.empty")}</div>
                                    ) : (
                                        <div className="registry-list">
                                            {registryImages.map((img) => (
                                                <div key={img.repository} className="registry-item">
                                                    <div className="registry-item-info">
                                                        <code className="ltr-cell">{img.repository}</code>
                                                        <span className="muted"
                                                              style={{marginInlineStart: 8}}>{img.size_mb.toFixed(1)} MB</span>
                                                    </div>
                                                    <div className="registry-tags">
                                                        {img.tags.map((tag) => (
                                                            <div key={tag} className="registry-tag-row">
                                                                <span className="tag-badge">{tag}</span>
                                                                <button className="mini-btn"
                                                                        onClick={() => pullImageFromRegistry(img.repository, tag)}
                                                                        title={t("registry.pull")}>📥
                                                                </button>
                                                                <button className="mini-btn danger"
                                                                        onClick={() => deleteImageFromRegistry(img.repository, tag)}
                                                                        title={t("registry.delete")}>🗑
                                                                </button>
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </>
                            )}

                            <div className="modal-actions">
                                <span style={{flex: 1}}/>
                                <button onClick={() => setShowRegistryModal(false)}>{t("registry.close")}</button>
                            </div>
                        </div>
                    </div>
                )}

            {/* Filter Modal */}
            {showFilterModal && (
                <div className="modal-overlay" onClick={() => setShowFilterModal(false)}>
                    <div className="modal modal-filter" onClick={(e) => e.stopPropagation()}>
                        <h2><Filter size={18} style={{display: "inline", marginInlineEnd: 6}}/>{t("filter.title")}</h2>
                        <div className="filter-grid">
                            <div className="filter-row">
                                <div className="settings-label-title">{t("backupKind.title")}</div>
                                <div className="filter-toggle-group">
                                    <button
                                        className={`btn ${filters.kind === "all" ? "btn-primary" : "btn-secondary"} mini`}
                                        onClick={() => setFilters({...filters, kind: "all"})}
                                    >{t("backupKind.all")}</button>
                                    <button
                                        className={`btn ${filters.kind === "image" ? "btn-primary" : "btn-secondary"} mini`}
                                        onClick={() => setFilters({...filters, kind: "image"})}
                                    >{t("backupKind.image")}</button>
                                    <button
                                        className={`btn ${filters.kind === "volume" ? "btn-primary" : "btn-secondary"} mini`}
                                        onClick={() => setFilters({...filters, kind: "volume"})}
                                    >{t("backupKind.volume")}</button>
                                </div>
                            </div>
                            <div className="filter-row">
                                <div className="settings-label-title">{t("filter.encrypted")}</div>
                                <div className="filter-toggle-group">
                                    <button
                                        className={`btn ${filters.encrypted === null ? "btn-primary" : "btn-secondary"} mini`}
                                        onClick={() => setFilters({...filters, encrypted: null})}
                                    >{t("filter.all")}</button>
                                    <button
                                        className={`btn ${filters.encrypted === true ? "btn-primary" : "btn-secondary"} mini`}
                                        onClick={() => setFilters({...filters, encrypted: true})}
                                    >{t("filter.encrypted")}</button>
                                    <button
                                        className={`btn ${filters.encrypted === false ? "btn-primary" : "btn-secondary"} mini`}
                                        onClick={() => setFilters({...filters, encrypted: false})}
                                    >{t("filter.unencrypted")}</button>
                                </div>
                            </div>
                            <div className="filter-row">
                                <label style={{display: "flex", alignItems: "center", gap: 8}}>
                                    <Toggle value={filters.favorites}
                                            onChange={(v) => setFilters({...filters, favorites: v})}/>
                                    <span>{t("filter.favorites")}</span>
                                </label>
                            </div>
                            <div className="filter-row">
                                <label style={{display: "flex", alignItems: "center", gap: 8}}>
                                    <Toggle value={filters.split} onChange={(v) => setFilters({...filters, split: v})}/>
                                    <span>{t("filter.split")}</span>
                                </label>
                            </div>
                            <div className="filter-row">
                                <label style={{display: "flex", alignItems: "center", gap: 8}}>
                                    <Toggle value={filters.withNotes}
                                            onChange={(v) => setFilters({...filters, withNotes: v})}/>
                                    <span>{t("filter.withNotes")}</span>
                                </label>
                            </div>
                            <div className="filter-row">
                                <label style={{display: "flex", alignItems: "center", gap: 8}}>
                                    <Toggle value={filters.withTags}
                                            onChange={(v) => setFilters({...filters, withTags: v})}/>
                                    <span>{t("filter.withTags")}</span>
                                </label>
                            </div>
                            <div className="filter-row">
                                <label style={{display: "flex", alignItems: "center", gap: 8}}>
                                    <Toggle value={filters.large} onChange={(v) => setFilters({...filters, large: v})}/>
                                    <span>{t("filter.large")}</span>
                                </label>
                            </div>
                            <div className="filter-row">
                                <label style={{display: "flex", alignItems: "center", gap: 8}}>
                                    <Toggle value={filters.old} onChange={(v) => setFilters({...filters, old: v})}/>
                                    <span>{t("filter.old")}</span>
                                </label>
                            </div>
                            <div className="filter-row">
                                <label style={{display: "flex", alignItems: "center", gap: 8}}>
                                    <Toggle value={filters.recent}
                                            onChange={(v) => setFilters({...filters, recent: v})}/>
                                    <span>{t("filter.recent")}</span>
                                </label>
                            </div>
                            <div className="filter-row">
                                <label style={{display: "flex", alignItems: "center", gap: 8}}>
                                    <Toggle value={filters.unvalidated}
                                            onChange={(v) => setFilters({...filters, unvalidated: v})}/>
                                    <span>{t("filter.unvalidated")}</span>
                                </label>
                            </div>
                            <div className="filter-row">
                                <label style={{display: "flex", alignItems: "center", gap: 8}}>
                                    <Toggle value={filters.corrupted}
                                            onChange={(v) => setFilters({...filters, corrupted: v})}/>
                                    <span>{t("filter.corrupted")}</span>
                                </label>
                            </div>
                        </div>
                        <div className="modal-actions">
                            <button className="btn-secondary" onClick={clearFilters} disabled={activeFilterCount === 0}>
                                {t("filter.clear")}
                            </button>
                            <span style={{flex: 1}}/>
                            <button className="btn-primary" onClick={() => setShowFilterModal(false)}>
                                {t("common.close")}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ==================== COMMAND PALETTE ==================== */}
            {showCommandPalette && (
                <div className="cmd-overlay" onClick={() => setShowCommandPalette(false)}>
                    <div className="cmd-modal" onClick={(e) => e.stopPropagation()}>
                        <div className="cmd-search">
                            <Search size={16} className="cmd-search-icon"/>
                            <input className="cmd-input" value={commandQuery}
                                   onChange={(e) => {
                                       setCommandQuery(e.target.value);
                                       setCommandIndex(0);
                                   }}
                                   placeholder={t("cmdPalette.placeholder")} autoFocus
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
                                   }}/>
                        </div>
                        <div className="cmd-list">
                            {filteredCommands.length === 0 ? (
                                <div className="cmd-empty">{t("cmdPalette.noResults")}</div>
                            ) : filteredCommands.map((cmd, i) => (
                                <button key={cmd.id}
                                        className={`cmd-item ${i === commandIndex ? "selected" : ""} ${cmd.disabled ? "disabled" : ""}`}
                                        onClick={() => runCommand(cmd)} onMouseEnter={() => setCommandIndex(i)}
                                        disabled={cmd.disabled}>
                                    <cmd.icon size={14} className="cmd-item-icon"/>
                                    <span>{cmd.label}</span>
                                </button>
                            ))}
                        </div>
                        <div className="cmd-hint">{t("cmdPalette.hint")}</div>
                    </div>
                </div>
            )}

                {/* ==================== NEW v1.4.0 MODALS ==================== */}

                {/* ============ SCHEDULES MODAL ============ */}
                {showSchedules && (
                    <div className="modal-overlay" onClick={() => setShowSchedules(false)}>
                        <div className="modal modal-schedules" onClick={(e) => e.stopPropagation()}>
                            <h2><Calendar size={18}
                                          style={{display: "inline", marginInlineEnd: 6}}/>{t("schedules.title")}
                            </h2>
                            {!scheduleDraft ? (
                                <>
                                    {schedules.length === 0 ? (
                                        <EmptyState iconNode={<Calendar size={36}/>} title={t("schedules.empty")}
                                                    hint={t("schedules.emptyHint")}/>
                                    ) : (
                                        <div className="schedule-list">
                                            {schedules.map((s) => (
                                                <div key={s.name} className="schedule-row">
                                                    <div className="schedule-info">
                                                        <div className="schedule-name">
                                                            {s.name}
                                                            {!s.enabled &&
                                                                <span
                                                                    className="schedule-disabled-tag">{t("schedules.disabledTag")}</span>}
                                                        </div>
                                                        <div className="schedule-meta">
                                                            <code>{s.cron_expression}</code>
                                                            <span className="muted">·</span>
                                                            <span
                                                                className="muted">{s.images.length === 0 ? t("schedules.allImages") : t("schedules.imageCount", {count: s.images.length})}</span>
                                                        </div>
                                                    </div>
                                                    <div className="schedule-actions">
                                                        <button className="mini-btn" onClick={() => runSchedule(s.name)}
                                                                disabled={isBusy} title={t("schedules.runNow")}>▶
                                                        </button>
                                                        <button className="mini-btn" onClick={() => editSchedule(s)}
                                                                disabled={isBusy} title={t("schedules.edit")}>✏
                                                        </button>
                                                        <button className="mini-btn danger"
                                                                onClick={() => deleteSchedule(s.name)} disabled={isBusy}
                                                                title={t("schedules.delete")}>🗑
                                                        </button>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                    <div className="modal-actions">
                                        <button className="btn-primary" onClick={() => editSchedule(null)}>
                                            <Calendar size={14}/> <span>{t("schedules.new")}</span>
                                        </button>
                                        <span style={{flex: 1}}/>
                                        <button onClick={() => setShowSchedules(false)}>{t("schedules.close")}</button>
                                    </div>
                                </>
                            ) : (
                                <>
                                    <div className="form-group">
                                        <label>{t("schedules.name")}</label>
                                        <input className="text-input" value={scheduleDraft.name}
                                               onChange={(e) => setScheduleDraft({
                                                   ...scheduleDraft,
                                                   name: e.target.value
                                               })}
                                               placeholder={t("schedules.namePlaceholder")} autoFocus/>
                                    </div>
                                    <div className="form-group">
                                        <label>{t("schedules.cronExpression")}</label>
                                        <input className="text-input" value={scheduleDraft.cron_expression}
                                               onChange={(e) => setScheduleDraft({
                                                   ...scheduleDraft,
                                                   cron_expression: e.target.value
                                               })}
                                               placeholder={t("schedules.cronPlaceholder")} dir="ltr"/>
                                        <div className="settings-label-desc" style={{marginTop: 4}}>
                                            {t("schedules.cronHint")}
                                        </div>
                                        <button className="btn btn-secondary mini" style={{marginTop: 6}}
                                                onClick={() => previewCron(scheduleDraft.cron_expression)}>
                                            {t("schedules.previewNext")}
                                        </button>
                                        {cronPreview.length > 0 && (
                                            <div className="cron-preview">
                                                {cronPreview.map((r, i) => (
                                                    <div key={i} className="cron-preview-row">
                                                        <Calendar size={12}/> {r.iso}
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                    <div className="form-group">
                                        <label>{t("schedules.imagesLabel")}</label>
                                        <input className="text-input" value={scheduleDraft.images.join(", ")}
                                               onChange={(e) => setScheduleDraft({
                                                   ...scheduleDraft,
                                                   images: e.target.value.split(",").map(s => s.trim()).filter(s => s.length > 0),
                                               })}
                                               placeholder={t("schedules.imagesPlaceholder")} dir="ltr"/>
                                    </div>
                                    <div className="form-group">
                                        <label style={{display: "flex", alignItems: "center", gap: 8}}>
                                            <Toggle value={scheduleDraft.enabled}
                                                    onChange={(v) => setScheduleDraft({...scheduleDraft, enabled: v})}/>
                                            <span>{t("schedules.enabled")}</span>
                                        </label>
                                    </div>
                                    <div className="form-group">
                                        <label>{t("schedules.notesLabel")}</label>
                                        <input className="text-input" value={scheduleDraft.notes}
                                               onChange={(e) => setScheduleDraft({
                                                   ...scheduleDraft,
                                                   notes: e.target.value
                                               })}
                                               placeholder={t("schedules.notesPlaceholder")}/>
                                    </div>
                                    <div className="modal-actions">
                                        <button onClick={() => setScheduleDraft(null)}>{t("schedules.back")}</button>
                                        <span style={{flex: 1}}/>
                                        <button onClick={() => setScheduleDraft(null)}>{t("common.cancel")}</button>
                                        <button className="btn-primary" onClick={saveSchedule}
                                                disabled={!scheduleDraft.name.trim()}>
                                            <Save size={14}/> <span>{t("schedules.save")}</span>
                                        </button>
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                )}

                {/* ============ CONTAINER SNAPSHOTS MODAL ============ */}
                {showContainerSnapshots && (
                    <div className="modal-overlay" onClick={() => setShowContainerSnapshots(false)}>
                        <div className="modal modal-snapshots" onClick={(e) => e.stopPropagation()}>
                            <h2><Container size={18} style={{
                                display: "inline",
                                marginInlineEnd: 6
                            }}/>{t("containerSnapshots.title")}</h2>
                            <p className="confirm-message" style={{marginBottom: 12}}>
                                {t("containerSnapshots.hint")}
                            </p>
                            {containerSnapshots.length === 0 ? (
                                <EmptyState iconNode={<Container size={36}/>} title={t("containerSnapshots.empty")}/>
                            ) : (
                                <div className="snapshot-list">
                                    {containerSnapshots.map((s) => (
                                        <div key={s.name} className="snapshot-row">
                                            <div className="snapshot-info">
                                                <div className="snapshot-name">{s.name}</div>
                                                <div className="snapshot-meta">
                                                    {t("containerSnapshots.sizeMeta", {
                                                        count: s.container_count,
                                                        size: s.size_mb.toFixed(1)
                                                    })}
                                                </div>
                                            </div>
                                            <div className="snapshot-actions">
                                                <button className="mini-btn"
                                                        onClick={() => restoreContainerSnapshot(s.name)}
                                                        disabled={isBusy} title={t("containerSnapshots.restore")}>📥
                                                </button>
                                                <button className="mini-btn" onClick={() => openFileLocation(s.path)}
                                                        title={t("containerSnapshots.showInFolder")}>📂
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                            <div className="modal-actions">
                                <button className="btn-primary" onClick={createContainerSnapshot} disabled={isBusy}>
                                    <Container size={14}/> <span>{t("containerSnapshots.create")}</span>
                                </button>
                                <button className="icon-btn" onClick={loadContainerSnapshots}
                                        title={t("containerSnapshots.refresh")}>
                                    <RefreshCw size={16}/>
                                </button>
                                <span style={{flex: 1}}/>
                                <button
                                    onClick={() => setShowContainerSnapshots(false)}>{t("containerSnapshots.close")}</button>
                            </div>
                        </div>
                    </div>
                )}

                {/* ============ MIGRATION MODAL ============ */}
                {showMigration && (
                    <div className="modal-overlay" onClick={() => setShowMigration(false)}>
                        <div className="modal modal-migration" onClick={(e) => e.stopPropagation()}>
                            <h2><Wand2 size={18} style={{display: "inline", marginInlineEnd: 6}}/>{t("migration.title")}
                            </h2>
                            <p className="confirm-message" style={{marginBottom: 12}}>
                                {t("migration.hint")}
                            </p>
                            <div className="form-group">
                                <label>{t("migration.targetDir")}</label>
                                <div style={{display: "flex", gap: 8}}>
                                    <input className="text-input" value={migrationTargetDir} readOnly dir="ltr"
                                           style={{flex: 1}}/>
                                    <button className="btn btn-secondary" onClick={pickMigrationTargetDir}>
                                        <FolderOpen size={14}/> <span>{t("migration.choose")}</span>
                                    </button>
                                </div>
                            </div>
                            <div className="form-group">
                                <label>{t("migration.imagesToInclude")}</label>
                                <div className="migration-image-list">
                                    {backups.filter((b) => b.kind !== "volume" && b.image_name).map((b) => {
                                        const name = b.image_name!;
                                        return (
                                            <label key={name} className="migration-image-row">
                                                <input type="checkbox" checked={migrationSelectedImages.has(name)}
                                                       onChange={() => setMigrationSelectedImages((p) => {
                                                           const n = new Set(p);
                                                           n.has(name) ? n.delete(name) : n.add(name);
                                                           return n;
                                                       })}/>
                                                <span className="ltr-cell">{name}</span>
                                            </label>
                                        );
                                    })}
                                </div>
                                <div className="settings-label-desc">{t("migration.imagesHint")}</div>
                            </div>
                            {migrationResult && (
                                <div className="compare-section">
                                    <div className="compare-item"><span
                                        style={{color: "var(--success)"}}>✓</span> {t("migration.resultSummary", {
                                        files: migrationResult.files_copied,
                                        size: migrationResult.total_size_mb.toFixed(1)
                                    })}
                                    </div>
                                    <div className="compare-item">
                                        <span>📄</span> {t("migration.resultManifest")} {migrationResult.manifest_included ? "✓" : "✗"} ·
                                        {" "}{t("migration.resultSettings")} {migrationResult.settings_included ? "✓" : "✗"} ·
                                        {" "}{t("migration.resultScript")} {migrationResult.script_generated ? "✓" : "✗"}
                                    </div>
                                </div>
                            )}
                            <div className="modal-actions">
                                <button className="btn-primary" onClick={createMigration}
                                        disabled={!migrationTargetDir || isBusy}>
                                    <Wand2 size={14}/> <span>{t("migration.create")}</span>
                                </button>
                                <span style={{flex: 1}}/>
                                <button onClick={() => setShowMigration(false)}>{t("migration.close")}</button>
                            </div>
                        </div>
                    </div>
                )}

                {/* ============ POINT-IN-TIME RESTORE MODAL ============ */}
                {showPointInTime && (
                    <div className="modal-overlay" onClick={() => setShowPointInTime(false)}>
                        <div className="modal modal-confirm" onClick={(e) => e.stopPropagation()}>
                            <h2><Archive size={18}
                                         style={{display: "inline", marginInlineEnd: 6}}/>{t("pointInTime.title")}</h2>
                            <p className="confirm-message" style={{marginBottom: 12}}>
                                {t("pointInTime.hint")}
                            </p>
                            <div className="form-group">
                                <label>{t("pointInTime.dateLabel")}</label>
                                <input className="text-input" type="datetime-local" value={pointInTimeDate}
                                       onChange={(e) => setPointInTimeDate(e.target.value)}/>
                            </div>
                            <div className="modal-actions">
                                <span style={{flex: 1}}/>
                                <button onClick={() => setShowPointInTime(false)}>{t("pointInTime.cancel")}</button>
                                <button className="btn-primary" onClick={runPointInTime}
                                        disabled={!pointInTimeDate || isBusy}>
                                    <Archive size={14}/> <span>{t("pointInTime.restore")}</span>
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* ============ LAYER DIFF MODAL ============ */}
                {showLayerDiff && (
                    <div className="modal-overlay" onClick={() => setShowLayerDiff(false)}>
                        <div className="modal modal-compare-two" onClick={(e) => e.stopPropagation()}>
                            <h2><GitBranch size={18}
                                           style={{display: "inline", marginInlineEnd: 6}}/>{t("layerDiff.title")}
                            </h2>
                            {!layerDiffResult ? (
                                <>
                                    <p className="confirm-message" style={{marginBottom: 12}}>
                                        {t("layerDiff.hint")}
                                    </p>
                                    <div className="form-group">
                                        <label>{t("layerDiff.firstFile")}</label>
                                        <div style={{display: "flex", gap: 8}}>
                                            <input className="text-input" value={layerDiffFile1} readOnly dir="ltr"
                                                   style={{flex: 1}}/>
                                            <button className="btn btn-secondary"
                                                    onClick={pickLayerDiffFile1}>{t("layerDiff.select")}
                                            </button>
                                        </div>
                                    </div>
                                    <div className="form-group">
                                        <label>{t("layerDiff.secondFile")}</label>
                                        <div style={{display: "flex", gap: 8}}>
                                            <input className="text-input" value={layerDiffFile2} readOnly dir="ltr"
                                                   style={{flex: 1}}/>
                                            <button className="btn btn-secondary"
                                                    onClick={pickLayerDiffFile2}>{t("layerDiff.select")}
                                            </button>
                                        </div>
                                    </div>
                                    <div className="modal-actions">
                                        <span style={{flex: 1}}/>
                                        <button onClick={() => setShowLayerDiff(false)}>{t("common.cancel")}</button>
                                        <button className="btn-primary" onClick={runLayerDiff}
                                                disabled={!layerDiffFile1 || !layerDiffFile2 || isBusy}>
                                            {t("layerDiff.compare")}
                                        </button>
                                    </div>
                                </>
                            ) : (
                                <>
                                    <div className="compare-section">
                                        <h3 className="compare-common-title">{t("layerDiff.inBothHeading", {count: layerDiffResult.layers_in_both.length})}</h3>
                                        <div className="compare-list">
                                            {layerDiffResult.layers_in_both.map((l) => (
                                                <div key={l} className="compare-item"><code>{l.slice(0, 16)}...</code>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                    <div className="compare-section">
                                        <h3 className="compare-missing-title">{t("layerDiff.onlyIn1Heading", {
                                            name: layerDiffResult.file1_name,
                                            count: layerDiffResult.layers_only_in_1.length
                                        })}</h3>
                                        <div className="compare-list">
                                            {layerDiffResult.layers_only_in_1.map((l) => (
                                                <div key={l} className="compare-item missing">
                                                    <code>{l.slice(0, 16)}...</code></div>
                                            ))}
                                        </div>
                                    </div>
                                    <div className="compare-section">
                                        <h3 className="compare-extra-title">{t("layerDiff.onlyIn2Heading", {
                                            name: layerDiffResult.file2_name,
                                            count: layerDiffResult.layers_only_in_2.length
                                        })}</h3>
                                        <div className="compare-list">
                                            {layerDiffResult.layers_only_in_2.map((l) => (
                                                <div key={l} className="compare-item extra">
                                                    <code>{l.slice(0, 16)}...</code></div>
                                            ))}
                                        </div>
                                    </div>
                                    <div className="modal-actions">
                                        <button onClick={() => setLayerDiffResult(null)}>{t("layerDiff.back")}</button>
                                        <span style={{flex: 1}}/>
                                        <button onClick={() => setShowLayerDiff(false)}>{t("layerDiff.close")}</button>
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                )}

                {/* ============ DOCKERHUB IMPORT MODAL ============ */}
                {showDockerHubImport && (
                    <div className="modal-overlay" onClick={() => setShowDockerHubImport(false)}>
                        <div className="modal modal-confirm" onClick={(e) => e.stopPropagation()}>
                            <h2><CloudDownload size={18} style={{
                                display: "inline",
                                marginInlineEnd: 6
                            }}/>{t("dockerHubImport.title")}</h2>
                            <p className="confirm-message" style={{marginBottom: 12}}>
                                {t("dockerHubImport.hint")}
                            </p>
                            <div className="form-group">
                                <label>{t("dockerHubImport.username")}</label>
                                <input className="text-input" value={dockerHubUsername}
                                       onChange={(e) => setDockerHubUsername(e.target.value)}
                                       placeholder={t("dockerHubImport.usernamePlaceholder")} dir="ltr" autoFocus/>
                            </div>
                            <div className="modal-actions">
                                <span style={{flex: 1}}/>
                                <button
                                    onClick={() => setShowDockerHubImport(false)}>{t("dockerHubImport.cancel")}</button>
                                <button className="btn-primary" onClick={runDockerHubImport}
                                        disabled={!dockerHubUsername.trim() || dockerHubImporting}>
                                    {dockerHubImporting ? t("dockerHubImport.importingLabel") : t("dockerHubImport.import")}
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* ============ EXPORT SCRIPT MODAL ============ */}
                {showExportScript && exportScriptFile && (
                    <div className="modal-overlay" onClick={() => setShowExportScript(false)}>
                        <div className="modal modal-confirm" onClick={(e) => e.stopPropagation()}>
                            <h2>📜 {t("exportScript.title")}</h2>
                            <p className="confirm-message" style={{marginBottom: 12}}>
                                {t("exportScript.hint")}
                            </p>
                            <p className="confirm-message">
                                <code className="ltr-cell">{exportScriptFile.name}</code>
                            </p>
                            <div className="modal-actions">
                                <span style={{flex: 1}}/>
                                <button onClick={() => setShowExportScript(false)}>{t("exportScript.cancel")}</button>
                                <button className="btn-primary" onClick={runExportScript}>
                                    <FileText size={14}/> <span>{t("exportScript.export")}</span>
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* ============ SELECTIVE RESTORE MODAL ============ */}
                {showSelectiveRestore && selectiveRestoreFile && (
                    <div className="modal-overlay" onClick={() => setShowSelectiveRestore(false)}>
                        <div className="modal modal-confirm" onClick={(e) => e.stopPropagation()}>
                            <h2><Archive size={18}
                                         style={{display: "inline", marginInlineEnd: 6}}/>{t("selectiveRestore.title")}
                            </h2>
                            <p className="confirm-message" style={{marginBottom: 12}}>
                                {t("selectiveRestore.hint")}
                            </p>
                            <p className="confirm-message">
                                <code className="ltr-cell">{selectiveRestoreFile.name}</code>
                            </p>
                            <div className="form-group">
                                <label>{t("selectiveRestore.patterns")}</label>
                                <input className="text-input" value={selectiveRestorePatterns}
                                       onChange={(e) => setSelectiveRestorePatterns(e.target.value)}
                                       placeholder={t("selectiveRestore.patternsPlaceholder")} dir="ltr"/>
                            </div>
                            <div className="modal-actions">
                                <span style={{flex: 1}}/>
                                <button
                                    onClick={() => setShowSelectiveRestore(false)}>{t("selectiveRestore.cancel")}</button>
                                <button className="btn-primary"
                                        onClick={() => runSelectiveRestore(selectiveRestoreFile)}
                                        disabled={!selectiveRestorePatterns.trim() || isBusy}>
                                    <Archive size={14}/> <span>{t("selectiveRestore.restore")}</span>
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* ============ GFS ROTATION MODAL ============ */}
                {showGfsRotation && (
                    <div className="modal-overlay" onClick={() => setShowGfsRotation(false)}>
                        <div className="modal modal-confirm" onClick={(e) => e.stopPropagation()}>
                            <h2><ListChecks size={18}
                                            style={{display: "inline", marginInlineEnd: 6}}/>{t("gfsRotation.title")}
                            </h2>
                            <p className="confirm-message" style={{marginBottom: 12}}>
                                {t("gfsRotation.hint")}
                            </p>
                            <div className="form-group">
                                <label>{t("gfsRotation.keepDaily")}</label>
                                <input className="text-input" type="number" min={0} value={gfsDaily}
                                       onChange={(e) => setGfsDaily(Math.max(0, Number(e.target.value)))} dir="ltr"
                                       style={{width: 100}}/>
                            </div>
                            <div className="form-group">
                                <label>{t("gfsRotation.keepWeekly")}</label>
                                <input className="text-input" type="number" min={0} value={gfsWeekly}
                                       onChange={(e) => setGfsWeekly(Math.max(0, Number(e.target.value)))} dir="ltr"
                                       style={{width: 100}}/>
                            </div>
                            <div className="form-group">
                                <label>{t("gfsRotation.keepMonthly")}</label>
                                <input className="text-input" type="number" min={0} value={gfsMonthly}
                                       onChange={(e) => setGfsMonthly(Math.max(0, Number(e.target.value)))} dir="ltr"
                                       style={{width: 100}}/>
                            </div>
                            <div className="modal-actions">
                                <span style={{flex: 1}}/>
                                <button onClick={() => setShowGfsRotation(false)}>{t("gfsRotation.cancel")}</button>
                                <button className="btn-danger" onClick={runGfsRotation} disabled={isBusy}>
                                    <ListChecks size={14}/> <span>{t("gfsRotation.apply")}</span>
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* ============ LAYER SEARCH MODAL ============ */}
                {showLayerSearch && (
                    <div className="modal-overlay" onClick={() => setShowLayerSearch(false)}>
                        <div className="modal modal-deep-search" onClick={(e) => e.stopPropagation()}>
                            <h2><ListChecks size={18}
                                            style={{display: "inline", marginInlineEnd: 6}}/>{t("layerSearch.title")}
                            </h2>
                            <div className="form-group">
                                <div style={{display: "flex", gap: 8}}>
                                    <input className="text-input" value={layerSearchQuery}
                                           onChange={(e) => setLayerSearchQuery(e.target.value)}
                                           placeholder={t("layerSearch.placeholder")}
                                           onKeyDown={(e) => {
                                               if (e.key === "Enter") runLayerSearch();
                                           }}
                                           autoFocus style={{flex: 1}} dir="ltr"/>
                                    <button className="btn-primary" onClick={runLayerSearch}
                                            disabled={!layerSearchQuery.trim() || layerSearching}>
                                        {layerSearching ? t("layerSearch.searching") : t("layerSearch.search")}
                                    </button>
                                </div>
                            </div>
                            {layerSearchDone && layerSearchResults.length === 0 && (
                                <EmptyState iconNode={<SearchX size={36}/>} title={t("layerSearch.noResults")}/>
                            )}
                            {layerSearchResults.length > 0 && (
                                <div className="deep-search-list">
                                    {layerSearchResults.map((hit) => (
                                        <div key={hit.file_name} className="deep-search-hit">
                                            <div className="deep-search-header">
                                                <code className="ltr-cell">{hit.file_name}</code>
                                                <div className="deep-search-actions">
                                                    <button className="mini-btn"
                                                            onClick={() => openFileLocation(hit.file_path)}
                                                            title={t("common.showInFolder")}>📂
                                                    </button>
                                                </div>
                                            </div>
                                            {hit.matched_images.length > 0 && (
                                                <div className="deep-search-meta">
                                                    <span
                                                        className="badge badge-image">{hit.matched_images.slice(0, 3).join(", ")}</span>
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                            <div className="modal-actions">
                                <span style={{flex: 1}}/>
                                <button onClick={() => setShowLayerSearch(false)}>{t("layerSearch.close")}</button>
                            </div>
                        </div>
                    </div>
                )}

                {/* ============ INTEGRITY RESULT (toast-like modal) ============ */}
                {integrityResult && (
                    <div className="modal-overlay" onClick={() => setIntegrityResult(null)}>
                        <div className="modal modal-confirm" onClick={(e) => e.stopPropagation()}>
                            <h2>
                                {integrityResult.chain_valid
                                    ? <CheckCircle size={18} style={{
                                        display: "inline",
                                        color: "var(--success)",
                                        marginInlineEnd: 6
                                    }}/>
                                    : <AlertTriangle size={18} style={{
                                        display: "inline",
                                        color: "var(--error)",
                                        marginInlineEnd: 6
                                    }}/>}
                                {t("integrity.title")}
                            </h2>
                            <p className="confirm-message">{integrityResult.message}</p>
                            {integrityResult.first_broken && (
                                <p className="confirm-message">
                                    {t("integrity.firstBroken", {name: integrityResult.first_broken})}
                                </p>
                            )}
                            <div className="modal-actions">
                                <span style={{flex: 1}}/>
                                <button className="btn-primary"
                                        onClick={() => setIntegrityResult(null)}>{t("integrity.ok")}</button>
                            </div>
                        </div>
                    </div>
                )}

                {/* ============ DISK FORECAST MODAL ============ */}
                {diskForecast && (
                    <div className="modal-overlay" onClick={() => setDiskForecast(null)}>
                        <div className="modal modal-confirm" onClick={(e) => e.stopPropagation()}>
                            <h2><Calculator size={18}
                                            style={{display: "inline", marginInlineEnd: 6}}/>{t("diskForecast.title")}
                            </h2>
                            <p className="confirm-message">{diskForecast.message}</p>
                            {diskForecast.enough_data && (
                                <div className="dash-grid" style={{marginTop: 12}}>
                                    <div className="dash-card">
                                        <div className="dash-label">{t("diskForecast.currentSize")}</div>
                                        <div className="dash-value">{diskForecast.current_size_mb?.toFixed(1)} MB</div>
                                    </div>
                                    <div className="dash-card">
                                        <div className="dash-label">{t("diskForecast.dailyGrowth")}</div>
                                        <div className="dash-value">{diskForecast.daily_growth_mb?.toFixed(1)} MB</div>
                                    </div>
                                    <div className="dash-card">
                                        <div className="dash-label">{t("diskForecast.threshold")}</div>
                                        <div className="dash-value">{diskForecast.threshold_mb?.toFixed(0)} MB</div>
                                    </div>
                                </div>
                            )}
                            <div className="modal-actions">
                                <span style={{flex: 1}}/>
                                <button className="btn-primary"
                                        onClick={() => setDiskForecast(null)}>{t("diskForecast.close")}</button>
                            </div>
                        </div>
                    </div>
                )}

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
            {/* end .main-content */}
        </div>
    );
}

export default App;