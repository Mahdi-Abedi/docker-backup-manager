import {
    Component,
    computed,
    ElementRef,
    HostListener,
    inject,
    OnDestroy,
    OnInit,
    signal,
    ViewChild
} from '@angular/core';
import {invoke} from '@tauri-apps/api/core';
import {listen, type UnlistenFn} from '@tauri-apps/api/event';
import {getCurrentWebview} from '@tauri-apps/api/webview';
import {
    LucideAlertTriangle,
    LucideArchive,
    LucideArrowUpDown,
    LucideBarChart3,
    LucideBattery,
    LucideBatteryCharging,
    LucideBatteryLow,
    LucideBox,
    LucideCalculator,
    LucideCalendar,
    LucideCamera,
    LucideChevronDown,
    LucideChevronUp,
    LucideCircleHelp,
    LucideClock,
    LucideCloudDownload,
    LucideContainer,
    LucideDownload,
    LucideEraser,
    LucideEye,
    LucideFilePlus,
    LucideFileSpreadsheet,
    LucideFileText,
    LucideFilter,
    LucideFolderOpen,
    LucideGitBranch,
    LucideGitCompare,
    LucideGlobe,
    LucideHardDrive,
    LucideHeart,
    LucideLayers,
    LucideLayoutDashboard,
    LucideListChecks,
    LucideMoon,
    LucideMoreVertical,
    LucidePackage,
    LucidePanelLeftClose,
    LucidePanelLeftOpen,
    LucidePencil,
    LucideRefreshCw,
    LucideSave,
    LucideSearch,
    LucideSettings,
    LucideShieldAlert,
    LucideShieldCheck,
    LucideSparkles,
    LucideSquare,
    LucideSun,
    LucideTerminal,
    LucideTrash2,
    LucideUnlock,
    LucideUsb,
    LucideWand2,
    LucideX,
} from '@lucide/angular';

import {ImagesComponent} from './features/images/images.component';
import {BackupsComponent} from './features/backups/backups.component';
import {VolumesComponent} from './features/volumes/volumes.component';
import {SettingsComponent} from './features/settings/settings.component';
import {TimelineComponent} from './features/timeline/timeline.component';
import {HealthReportComponent} from './features/analysis/health-report.component';
import {ValidateAllComponent} from './features/analysis/validate-all.component';
import {CompareTwoComponent} from './features/analysis/compare-two.component';
import {SizeHistoryComponent} from './features/analysis/size-history.component';
import {DeepSearchComponent} from './features/analysis/deep-search.component';
import {CleanupAgeComponent} from './features/analysis/cleanup-age.component';
import {SnapshotsComponent} from './features/tools/snapshots.component';
import {RegistryComponent} from './features/tools/registry.component';
import {CleanupComponent} from './features/tools/cleanup.component';
import {ReportComponent} from './features/tools/report.component';
import {PortableComponent} from './features/tools/portable.component';
import {ImportAnywhereComponent} from './features/tools/import-anywhere.component';
import {EncryptionModalComponent} from './features/tools/encryption-modal.component';
import {DiskUsageComponent} from './features/tools/disk-usage.component';
import {PruneComponent} from './features/tools/prune.component';
import {ComposeComponent} from './features/images/compose.component';
import {ProfilesComponent} from './features/images/profiles.component';
import {FilterModalComponent} from './features/backups/filter-modal.component';
import {SaveMetadataModalComponent} from './features/images/save-metadata-modal.component';
import {DashboardComponent} from './features/dashboard/dashboard.component';
import {SchedulesComponent} from './features/advanced/schedules.component';
import {ContainerSnapshotsComponent} from './features/advanced/container-snapshots.component';
import {MigrationComponent} from './features/advanced/migration.component';
import {PointInTimeComponent} from './features/advanced/point-in-time.component';
import {LayerDiffComponent} from './features/advanced/layer-diff.component';
import {LayerSearchComponent} from './features/advanced/layer-search.component';
import {DockerHubImportComponent} from './features/advanced/dockerhub-import.component';
import {GfsRotationComponent} from './features/advanced/gfs-rotation.component';
import {IntegrityComponent} from './features/advanced/integrity.component';
import {DiskForecastComponent} from './features/advanced/disk-forecast.component';

import {ToastService} from './core/toast.service';
import {LANGS, LangService} from './core/lang.service';
import {ConfirmService} from './core/confirm.service';
import {PreviewService} from './core/preview.service';
import {ContextMenuItem, ContextMenuService} from './core/context-menu.service';
import {ActionsService} from './core/actions.service';
import {LogsService} from './core/logs.service';
import {SearchService} from './core/search.service';
import {ErrorService} from './core/error.service';
import {ProgressService} from './core/progress.service';
import {SelectionService} from './core/selection.service';
import {AnalysisService} from './features/analysis/analysis.service';
import {ToolsService} from './features/tools/tools.service';
import {AdvancedService} from './features/advanced/advanced.service';
import {FilterService} from './core/filter.service';
import {ModalService} from './core/modal.service';
import {UiService} from './core/ui.service';
import {open} from '@tauri-apps/plugin-dialog';
import {RestoreAsNewTagComponent} from './features/backups/restore-as-new-tag.component';
import {SelectiveRestoreComponent} from './features/backups/selective-restore.component';
import {ExportScriptComponent} from './features/backups/export-script.component';
import {DockerStatusComponent} from './shared/docker-status.component';
import {WelcomeService} from './core/welcome.service';
import {WelcomeWizardComponent} from './shared/welcome-wizard.component';
import {HelpModalComponent} from './shared/help-modal.component';
import {ErrorModalComponent} from './shared/error-modal.component';
import {TourService} from './core/tour.service';
import {HotkeysModalComponent} from './shared/hotkeys-modal.component';

interface BatteryInfo {
    has_battery: boolean;
    percent: number;
    charging: boolean;
}

interface BackupFile {
    name: string;
    path: string;
    size_mb: number;
    favorite: boolean;
}

interface SettingsShape {
    backup_dir: string;
    watch_folder: boolean;
    stale_hours: number;
    min_battery_percent: number;
}

@Component({
    selector: 'app-root',
    standalone: true,
    imports: [
        LucideBox, LucideFileText, LucideHardDrive, LucideClock, LucideHeart,
        LucideShieldCheck, LucideGitCompare, LucideBarChart3, LucideSearch,
        LucideCamera, LucideSparkles, LucideTrash2, LucideUsb, LucideFilePlus,
        LucideFileSpreadsheet, LucideCalendar, LucideContainer, LucideWand2,
        LucideArchive, LucideGitBranch, LucideListChecks, LucideCloudDownload,
        LucideShieldAlert, LucideCalculator, LucideSettings, LucidePanelLeftClose,
        LucidePanelLeftOpen, LucideGlobe, LucideSun, LucideMoon, LucideMoreVertical,
        LucideLayoutDashboard, LucidePackage, LucideUnlock,
        LucideTerminal, LucideAlertTriangle, LucideBattery, LucideBatteryCharging,
        LucideBatteryLow, LucideChevronUp, LucideChevronDown, LucideSave, LucidePencil,
        LucideEye, LucideLayers, LucideEraser, LucideArrowUpDown, LucideDownload,
        LucideFolderOpen, LucideFilter, LucideRefreshCw, LucideX, LucideSquare, LucideCircleHelp,
        ImagesComponent, BackupsComponent, VolumesComponent, SettingsComponent, TimelineComponent,
        HealthReportComponent, ValidateAllComponent, CompareTwoComponent,
        SizeHistoryComponent, DeepSearchComponent, CleanupAgeComponent,
        SnapshotsComponent, RegistryComponent, CleanupComponent, ReportComponent,
        PortableComponent, ImportAnywhereComponent, EncryptionModalComponent,
        DiskUsageComponent, PruneComponent, ComposeComponent, ProfilesComponent,
        FilterModalComponent, SaveMetadataModalComponent, DashboardComponent,
        SchedulesComponent, ContainerSnapshotsComponent, MigrationComponent,
        PointInTimeComponent, LayerDiffComponent, LayerSearchComponent,
        DockerHubImportComponent, GfsRotationComponent, IntegrityComponent, DiskForecastComponent,
        RestoreAsNewTagComponent, SelectiveRestoreComponent, ExportScriptComponent,
        DockerStatusComponent, WelcomeWizardComponent, HelpModalComponent, ErrorModalComponent, HotkeysModalComponent,
    ],
    templateUrl: './app.component.html',
    styleUrl: './app.component.css',
})
export class AppComponent implements OnInit, OnDestroy {
    toastService = inject(ToastService);
    lang = inject(LangService);
    confirm = inject(ConfirmService);
    preview = inject(PreviewService);
    ctxMenu = inject(ContextMenuService);
    actions = inject(ActionsService);
    logs = inject(LogsService);
    search = inject(SearchService);
    error = inject(ErrorService);
    progress = inject(ProgressService);
    selection = inject(SelectionService);
    analysis = inject(AnalysisService);
    tools = inject(ToolsService);
    advanced = inject(AdvancedService);
    filter = inject(FilterService);
    modal = inject(ModalService);
    ui = inject(UiService);
    welcome = inject(WelcomeService);
    tour = inject(TourService);

    LANGS = LANGS;
    readonly APP_VERSION = '1.6.0';

    activeTab = signal<string>('images');
    darkMode = signal<boolean>(false);
    sidebarCollapsed = signal<boolean>(false);
    collapsedGroups = signal<Record<string, boolean>>({
        daily: false,
        analysis: true,
        tools: true,
        advanced: true,
    });
    showLangMenu = signal(false);
    showMainMenu = signal(false);
    showActionsMenu = signal(false);
    showCommandPalette = signal(false);
    paletteQuery = signal('');
    paletteIndex = signal(0);

    dockerRunning = signal<boolean | null>(null);
    dockerContext = signal<string>('');
    contextBannerDismissed = signal(false);
    startingDocker = signal(false);
    dockerStartProgress = signal(0);
    pendingWatcherFile = signal<string | null>(null);

    imagesCount = signal(0);
    backupsCount = signal(0);
    totalBackupMB = signal(0);
    favoriteCount = signal(0);
    lastBackupTs = signal(0);
    showErrorDetail = signal(false);
    batteryInfo = signal<BatteryInfo | null>(null);
    settingsCache = signal<SettingsShape | null>(null);

    @ViewChild('cmdInput') cmdInput?: ElementRef<HTMLInputElement>;
    nextLang = computed(() => {
        const idx = LANGS.findIndex(l => l.code === this.lang.lang());
        return LANGS[(idx + 1) % LANGS.length];
    });
    commands = computed(() => {
        const t = (k: string, p?: any) => this.lang.t(k, p);
        const d = (k: string) => this.lang.t('featureDesc.' + k);
        const list: {
            id: string;
            label: string;
            desc: string;
            icon: string;
            action: () => void;
            keywords: string
        }[] = [
            {
                id: 'refresh',
                label: t('common.refresh'),
                desc: d('refresh'),
                icon: '↻',
                action: () => this.actions.emit('refresh'),
                keywords: 'refresh reload update'
            },
            {
                id: 'dashboard',
                label: t('dashboard.open'),
                desc: d('dashboard'),
                icon: '🏠',
                action: () => this.modal.openDashboard(),
                keywords: 'dashboard stats overview'
            },
            {
                id: 'diskUsage',
                label: t('diskUsage.open'),
                desc: d('diskUsage'),
                icon: '💾',
                action: () => this.ui.showDiskUsage.set(true),
                keywords: 'disk usage space'
            },
            {
                id: 'settings',
                label: t('settings.title'),
                desc: d('settings'),
                icon: '⚙',
                action: () => this.setTab('settings'),
                keywords: 'settings preferences config'
            },
            {
                id: 'images',
                label: t('tabs.images'),
                desc: d('images'),
                icon: '📦',
                action: () => this.setTab('images'),
                keywords: 'images docker'
            },
            {
                id: 'backups',
                label: t('tabs.backups'),
                desc: d('backups'),
                icon: '📄',
                action: () => this.setTab('backups'),
                keywords: 'backups files'
            },
            {
                id: 'volumes',
                label: t('volumes.title'),
                desc: d('volumes'),
                icon: '💽',
                action: () => this.setTab('volumes'),
                keywords: 'volumes'
            },
            {
                id: 'timeline',
                label: t('timeline.title'),
                desc: d('timeline'),
                icon: '🕒',
                action: () => this.setTab('timeline'),
                keywords: 'timeline history'
            },
            {
                id: 'compose',
                label: t('compose.button'),
                desc: d('compose'),
                icon: '📄',
                action: () => this.ui.showCompose.set(true),
                keywords: 'docker compose yml'
            },
            {
                id: 'profiles',
                label: t('profiles.button'),
                desc: d('profiles'),
                icon: '📁',
                action: () => this.ui.showProfiles.set(true),
                keywords: 'profiles presets'
            },
            {
                id: 'registry',
                label: t('registry.open'),
                desc: d('registry'),
                icon: '📦',
                action: () => this.tools.openRegistry(),
                keywords: 'registry docker push pull'
            },
            {
                id: 'prune',
                label: t('prune.button'),
                desc: d('prune'),
                icon: '🧹',
                action: () => this.ui.showPrune.set(true),
                keywords: 'prune clean dangling'
            },
            {
                id: 'snapshots',
                label: t('snapshots.open'),
                desc: d('snapshots'),
                icon: '📸',
                action: () => this.tools.openSnapshots(),
                keywords: 'snapshot save state'
            },
            {
                id: 'cleanup',
                label: t('cleanup.open'),
                desc: d('cleanup'),
                icon: '✨',
                action: () => this.tools.openCleanup(),
                keywords: 'cleanup suggestions'
            },
            {
                id: 'report',
                label: t('report.open'),
                desc: d('report'),
                icon: '📊',
                action: () => this.tools.openReport(),
                keywords: 'report export html markdown'
            },
            {
                id: 'portable',
                label: t('portable.open'),
                desc: d('portable'),
                icon: '💾',
                action: () => this.tools.openPortable(),
                keywords: 'portable usb export import'
            },
            {
                id: 'importAnywhere',
                label: t('importAnywhere.open'),
                desc: d('importAnywhere'),
                icon: '➕',
                action: () => this.tools.openImportAnywhere(),
                keywords: 'import anywhere'
            },
            {
                id: 'compareTwo',
                label: t('compareTwo.open'),
                desc: d('compareTwo'),
                icon: '🔀',
                action: () => this.analysis.openCompareTwo(),
                keywords: 'compare two backups diff'
            },
            {
                id: 'validateAll',
                label: t('validateAll.open'),
                desc: d('validateAll'),
                icon: '✓',
                action: () => this.analysis.openValidateAll(),
                keywords: 'validate all backups'
            },
            {
                id: 'health',
                label: t('health.open'),
                desc: d('health'),
                icon: '❤',
                action: () => this.analysis.openHealth(),
                keywords: 'health report status'
            },
            {
                id: 'sizeHistory',
                label: t('sizeHistory.open'),
                desc: d('sizeHistory'),
                icon: '📊',
                action: () => this.analysis.openSizeHistory(),
                keywords: 'size history chart'
            },
            {
                id: 'deepSearch',
                label: t('deepSearch.open'),
                desc: d('deepSearch'),
                icon: '🔍',
                action: () => this.analysis.openDeepSearch(),
                keywords: 'deep search notes tags'
            },
            {
                id: 'cleanupAge',
                label: t('cleanupAge.open'),
                desc: d('cleanupAge'),
                icon: '🗑',
                action: () => this.analysis.openCleanupAge(),
                keywords: 'cleanup age old delete'
            },
            {
                id: 'schedules',
                label: t('schedules.open'),
                desc: d('schedules'),
                icon: '📅',
                action: () => this.advanced.openSchedules(),
                keywords: 'schedule cron'
            },
            {
                id: 'containerSnapshots',
                label: t('containerSnapshots.open'),
                desc: d('containerSnapshots'),
                icon: '📦',
                action: () => this.advanced.openContainerSnapshots(),
                keywords: 'container snapshot'
            },
            {
                id: 'migration',
                label: t('migration.open'),
                desc: d('migration'),
                icon: '🪄',
                action: () => this.advanced.openMigration(),
                keywords: 'migration transfer export'
            },
            {
                id: 'pointInTime',
                label: t('pointInTime.open'),
                desc: d('pointInTime'),
                icon: '📦',
                action: () => this.advanced.openPointInTime(),
                keywords: 'point in time restore'
            },
            {
                id: 'layerDiff',
                label: t('layerDiff.open'),
                desc: d('layerDiff'),
                icon: '🌿',
                action: () => this.advanced.openLayerDiff(),
                keywords: 'layer diff compare'
            },
            {
                id: 'layerSearch',
                label: t('layerSearch.open'),
                desc: d('layerSearch'),
                icon: '✓',
                action: () => this.advanced.openLayerSearch(),
                keywords: 'layer search find'
            },
            {
                id: 'dockerHubImport',
                label: t('dockerHubImport.open'),
                desc: d('dockerHubImport'),
                icon: '☁',
                action: () => this.advanced.openDockerHubImport(),
                keywords: 'dockerhub import user'
            },
            {
                id: 'gfsRotation',
                label: t('gfsRotation.open'),
                desc: d('gfsRotation'),
                icon: '✓',
                action: () => this.advanced.openGfsRotation(),
                keywords: 'gfs rotation daily weekly monthly'
            },
            {
                id: 'integrity',
                label: t('integrity.open'),
                desc: d('integrity'),
                icon: '🛡',
                action: () => this.advanced.openIntegrity(),
                keywords: 'integrity chain verify hash'
            },
            {
                id: 'diskForecast',
                label: t('diskForecast.open'),
                desc: d('diskForecast'),
                icon: '🧮',
                action: () => this.advanced.openDiskForecast(),
                keywords: 'disk forecast predict growth'
            },
            {
                id: 'theme',
                label: this.darkMode() ? t('theme.light') : t('theme.dark'),
                desc: d('theme'),
                icon: '☾',
                action: () => this.toggleDark(),
                keywords: 'theme dark light mode'
            },
            {
                id: 'lang',
                label: t('lang.switchTo', {next: this.nextLang().nativeName}),
                desc: d('lang'),
                icon: '🌐',
                action: () => this.setLang(this.nextLang().code),
                keywords: 'language lang'
            },
        ];
        if (this.activeTab() === 'images') {
            list.splice(1, 0, {
                id: 'saveAll',
                label: t('toolbar.saveAll'),
                desc: d('saveAll'),
                icon: '💾',
                action: () => this.actions.emit('saveAll'),
                keywords: 'save backup all'
            });
            list.splice(2, 0, {
                id: 'saveWithMeta',
                label: t('toolbar.saveWithMeta'),
                desc: d('saveWithMeta'),
                icon: '💾',
                action: () => this.modal.openSaveMetadata(),
                keywords: 'save metadata notes tags'
            });
        }
        if (this.activeTab() === 'backups') {
            list.splice(1, 0, {
                id: 'loadAll',
                label: t('toolbar.loadAll'),
                desc: d('loadAll'),
                icon: '📥',
                action: () => this.actions.emit('loadAll'),
                keywords: 'load restore all'
            });
        }
        return list;
    });
    filteredCommands = computed(() => {
        const q = this.paletteQuery().trim().toLowerCase();
        if (!q) return this.commands();
        return this.commands().filter(c => c.label.toLowerCase().includes(q) || c.keywords.toLowerCase().includes(q));
    });

    previewToDo = computed(() => {
        const s = this.preview.state();
        if (!s) return 0;
        return s.items.filter(i => i.action !== 'skip').length;
    });

    previewToSkip = computed(() => {
        const s = this.preview.state();
        if (!s) return 0;
        return s.items.filter(i => i.action === 'skip').length;
    });

    previewProceedDisabled = computed(() => {
        const s = this.preview.state();
        if (!s) return true;
        return s.items.filter(i => i.action !== 'skip').length === 0;
    });

    private unlisteners: UnlistenFn[] = [];
    private intervals: any[] = [];
    private unlistenDrag?: () => void;
    private offCountsRefresh?: () => void;
    private offSettingsRefresh?: () => void;
    private offGoToTab?: () => void;

    async ngOnInit() {
        if (localStorage.getItem('dbm-theme') === 'dark') this.darkMode.set(true);
        if (localStorage.getItem('dbm-sidebar-collapsed') === 'true') this.sidebarCollapsed.set(true);
        this.applyTheme();

        this.refreshCounts();
        this.checkDocker();
        this.loadBattery();
        this.loadContext();
        this.loadSettingsCache();

        setTimeout(() => {
            const s = this.settingsCache();
            if (s?.watch_folder) {
                invoke('start_file_watcher').catch(() => {
                });
            }
        }, 500);

        // Event listeners
        await this.setupEventListeners();

        // Drag & drop
        (async () => {
            const webview = getCurrentWebview();
            this.unlistenDrag = await webview.onDragDropEvent((event: any) => {
                if (event.payload.type === 'drop') {
                    const paths = (event.payload.paths as string[]).filter(p => {
                        const name = p.split(/[\\/]/).pop() || '';
                        return name.endsWith('.tar') || name.endsWith('.tar.gz')
                            || name.endsWith('.tar.zst') || name.endsWith('.enc');
                    });
                    if (paths.length === 0) return;
                    this.handleDroppedFiles(paths);
                }
            });
        })();

        // Refresh counts
        this.offCountsRefresh = this.actions.on('refreshCounts', () => this.refreshCounts());
        this.offSettingsRefresh = this.actions.on('refreshSettings', () => this.loadSettingsCache());
        document.addEventListener('mousedown', this.globalMouseDown, true);

        // Periodic tasks
        this.intervals.push(setInterval(() => this.refreshCounts(), 60000));
        this.intervals.push(setInterval(() => this.checkDocker(), 15000));
        this.intervals.push(setInterval(() => this.loadBattery(), 300000));
        this.intervals.push(setInterval(() => this.loadContext(), 300000));

        try {
            const saved = localStorage.getItem('dbm-sidebar-groups-v2');
            if (saved) this.collapsedGroups.set(JSON.parse(saved));
        } catch {
        }

        this.offGoToTab = this.actions.on('gotoTab:backups', () => this.setTab('backups'));
    }

    ngOnDestroy() {
        this.unlisteners.forEach(un => un());
        this.intervals.forEach(id => clearInterval(id));
        this.unlistenDrag?.();
        this.offCountsRefresh?.();
        this.offSettingsRefresh?.();
        document.removeEventListener('mousedown', this.globalMouseDown, true);
        this.offGoToTab?.();
    }

    goHome() {
        this.setTab('images');
    }

    async pullImage() {
        const name = window.prompt(this.lang.t('registry.prompt'));
        if (!name || !name.trim()) return;
        const image = name.trim();
        this.logs.add('info', `Pulling ${image}...`);
        this.toastService.info(`Pulling ${image}...`);
        try {
            await invoke('pull_from_registry', {image});
            this.logs.add('success', `Pulled ${image}`);
            this.toastService.success(`Pulled ${image}`);
            this.actions.emit('refresh');
            this.actions.emit('refreshImages');
            this.refreshCounts();
        } catch (e) {
            const msg = String(e).split('\n')[0];
            this.logs.add('error', msg);
            this.toastService.error(msg);
        }
    }

    async refreshCounts() {
        try {
            const imgs = await invoke<any[]>('list_images');
            this.imagesCount.set(imgs.length);
        } catch {
        }
        try {
            const b = await invoke<BackupFile[]>('list_backup_files');
            this.backupsCount.set(b.length);
            this.totalBackupMB.set(b.reduce((s, x) => s + (x.size_mb || 0), 0));
            this.favoriteCount.set(b.filter(x => x.favorite).length);
        } catch {
        }
        try {
            this.lastBackupTs.set((await invoke<number | null>('get_last_backup_info')) ?? 0);
        } catch {
        }
    }

    async checkDocker() {
        try {
            this.dockerRunning.set(await invoke<boolean>('check_docker'));
        } catch {
            this.dockerRunning.set(false);
        }
    }

    async loadBattery() {
        try {
            this.batteryInfo.set(await invoke<BatteryInfo>('get_battery_info'));
        } catch {
        }
    }

    async loadContext() {
        try {
            this.dockerContext.set(await invoke<string>('get_docker_context'));
        } catch {
        }
    }

    async loadSettingsCache() {
        try {
            this.settingsCache.set(await invoke<SettingsShape>('get_settings'));
        } catch {
        }
    }

    async handleDroppedFiles(paths: string[]) {
        this.logs.add('info', this.lang.t('log.filesDropped', {count: paths.length}));
        let ok = 0;
        for (const p of paths) {
            try {
                await invoke('load_single_file', {path: p});
                ok++;
            } catch (e) {
                this.logs.add('error', String(e).split('\n')[0]);
            }
        }
        if (ok > 0) {
            this.toastService.success(this.lang.t('notifications.filesLoaded', {count: ok}));
            this.actions.emit('refreshImages');
            this.refreshCounts();
        }
    }

    async startDocker() {
        if (this.startingDocker()) return;
        this.startingDocker.set(true);
        this.dockerStartProgress.set(0);
        try {
            await invoke<boolean>('start_docker');
        } catch (e) {
            this.toastService.error(String(e).split('\n')[0]);
            this.startingDocker.set(false);
            this.dockerStartProgress.set(0);
        }
    }

    @HostListener('document:contextmenu', ['$event'])
    onDocumentContextMenu(e: MouseEvent) {
        // Close any open menus first
        this.ctxMenu.close();
        this.showLangMenu.set(false);
        this.showMainMenu.set(false);
        this.showActionsMenu.set(false);

        const target = e.target as HTMLElement;
        const isInput = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;

        // Always block the browser context menu
        e.preventDefault();

        if (!isInput) return;

        const input = target as HTMLInputElement | HTMLTextAreaElement;
        const hasSelection = (input.selectionStart ?? 0) !== (input.selectionEnd ?? 0);
        const isReadonly = input.readOnly || input.disabled;

        const items: ContextMenuItem[] = [];

        // Cut — only when editable and there is a selection
        if (!isReadonly && hasSelection) {
            items.push({
                label: '✂ Cut',
                onClick: () => {
                    input.focus();
                    document.execCommand('cut');
                },
            });
        }

        // Copy — always available (copies selection or whole value)
        items.push({
            label: '📋 Copy',
            onClick: () => {
                input.focus();
                if (hasSelection) {
                    document.execCommand('copy');
                } else {
                    navigator.clipboard.writeText(input.value).catch(() => {
                    });
                }
            },
        });

        // Paste — only when editable
        if (!isReadonly) {
            items.push({
                label: '📋 Paste',
                onClick: async () => {
                    input.focus();
                    try {
                        const text = await navigator.clipboard.readText();
                        const start = input.selectionStart ?? input.value.length;
                        const end = input.selectionEnd ?? input.value.length;
                        input.value = input.value.slice(0, start) + text + input.value.slice(end);
                        const newCursor = start + text.length;
                        input.selectionStart = input.selectionEnd = newCursor;
                        input.dispatchEvent(new Event('input', {bubbles: true}));
                    } catch {
                        // Clipboard permission denied or empty
                    }
                },
            });
        }

        // Select All — always available
        items.push({
            label: '▢ Select All',
            onClick: () => {
                input.focus();
                input.select();
            },
        });

        this.ctxMenu.show(e.clientX, e.clientY, items);
    }

    async compareSystem() {
        const path = await open({
            multiple: false,
            filters: [{name: 'JSON', extensions: ['json']}],
        });
        if (!path || typeof path !== 'string') return;
        this.progress.start('compare', 1);
        try {
            const result = await invoke<{
                missing_local: string[];
                extra_local: string[];
                in_both: string[];
            }>('compare_with_manifest', {manifestPath: path});
            this.toastService.info(
                `Missing: ${result.missing_local.length}, Extra: ${result.extra_local.length}, In both: ${result.in_both.length}`
            );
            this.logs.add('info', `Compare: ${result.missing_local.length} missing, ${result.extra_local.length} extra`);
        } catch (e) {
            const msg = String(e).split('\n')[0];
            this.logs.add('error', msg);
            this.toastService.error(msg);
        } finally {
            this.progress.finish();
        }
    }

    async cancelOperation() {
        try {
            await invoke('cancel_operation');
            this.toastService.warn(this.lang.t('cancel.cancelling'));
        } catch (e) {
            console.error(e);
        }
    }

    isCustomContext(): boolean {
        const c = this.dockerContext();
        return !!c && c !== 'default' && c !== 'desktop-linux';
    }

    async watcherLoadNow() {
        const name = this.pendingWatcherFile();
        if (!name) return;
        try {
            const files = await invoke<BackupFile[]>('list_backup_files');
            const match = files.find(b => b.name === name);
            if (match) {
                await invoke('load_single_file', {path: (match as any).path || name});
            } else {
                await invoke('load_single_file', {path: name});
            }
            this.actions.emit('refreshImages');
            this.refreshCounts();
        } catch (e) {
            this.toastService.error(String(e).split('\n')[0]);
        }
        this.pendingWatcherFile.set(null);
    }

    formatRelative(ts: number): string {
        const diff = Math.floor(Date.now() / 1000) - ts;
        if (diff < 60) return this.lang.t('relative.justNow');
        if (diff < 3600) return this.lang.t('relative.minutesAgo', {count: Math.floor(diff / 60)});
        if (diff < 86400) return this.lang.t('relative.hoursAgo', {count: Math.floor(diff / 3600)});
        return this.lang.t('relative.daysAgo', {count: Math.floor(diff / 86400)});
    }

    isStale(): boolean {
        if (!this.lastBackupTs()) return false;
        const staleHours = this.settingsCache()?.stale_hours ?? 24;
        return (Date.now() / 1000 - this.lastBackupTs()) > staleHours * 3600;
    }

    @HostListener('document:click')
    onDocClick() {
        this.showLangMenu.set(false);
        this.showMainMenu.set(false);
        this.showActionsMenu.set(false);
        this.ctxMenu.close();
    }

    @HostListener('document:keydown', ['$event'])
    onKeydown(e: KeyboardEvent) {
        const inInput = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
        const mod = e.ctrlKey || e.metaKey;

        if (mod && (e.code === 'KeyK' || (e.shiftKey && e.code === 'KeyP'))) {
            e.preventDefault();
            this.openPalette();
            return;
        }
        if (e.key === 'Escape') {
            this.confirm.cancel();
            this.preview.cancel();
            this.ctxMenu.close();
            this.showCommandPalette.set(false);
            this.showLangMenu.set(false);
            this.showMainMenu.set(false);
            this.showActionsMenu.set(false);
            if (inInput) (e.target as HTMLElement).blur();
            return;
        }
        // ? → Hotkeys modal (only outside inputs, no modifier keys)
        if (!inInput && !mod && !e.altKey && e.key === '?') {
            e.preventDefault();
            this.ui.openHotkeys();
            return;
        }
        if (inInput) return;
        if (mod && e.code === 'KeyS') {
            e.preventDefault();
            if (this.activeTab() === 'images') this.actions.emit('saveAll');
            else if (this.activeTab() === 'settings') this.actions.emit('saveSettings');
            return;
        }
        if (mod && e.code === 'KeyR') {
            e.preventDefault();
            this.actions.emit('refresh');
            return;
        }

        if (mod && e.code === 'KeyF') {
            e.preventDefault();
            this.actions.emit('focusSearch');
            return;
        }

        if (mod && e.code === 'KeyE') {
            e.preventDefault();
            if (this.activeTab() === 'settings') {
                this.actions.emit('exportSettings');
            }
            return;
        }
        if (e.key === 'Delete' && this.activeTab() === 'backups' && this.selection.backups() > 0) {
            e.preventDefault();
            this.actions.emit('deleteSelected');
        }
    }

    async openBackupFolder() {
        try {
            await invoke('open_backup_folder');
        } catch (e) {
            this.toastService.error(String(e).split('\n')[0]);
        }
    }

    setTab(tab: string) {
        this.activeTab.set(tab);
        this.error.clear();
    }

    toggleDark() {
        this.darkMode.set(!this.darkMode());
        this.applyTheme();
    }

    toggleSidebar() {
        const v = !this.sidebarCollapsed();
        this.sidebarCollapsed.set(v);
        localStorage.setItem('dbm-sidebar-collapsed', String(v));
    }

    toggleLangMenu(e: Event) {
        e.stopPropagation();
        this.showLangMenu.set(!this.showLangMenu());
        this.showMainMenu.set(false);
    }

    toggleMainMenu(e: Event) {
        e.stopPropagation();
        this.showMainMenu.set(!this.showMainMenu());
        this.showLangMenu.set(false);
    }

    toggleActionsMenu(e: Event) {
        e.stopPropagation();
        this.showActionsMenu.set(!this.showActionsMenu());
    }

    setLang(code: string) {
        this.lang.setLang(code);
        this.showLangMenu.set(false);
    }

    stub(key: string) {
        this.toastService.info(`${this.lang.t(key)} - coming soon`);
    }

    onSearchInput(e: Event) {
        this.search.query.set((e.target as HTMLInputElement).value);
    }

    clearSearch() {
        this.search.query.set('');
    }

    openPalette() {
        this.showCommandPalette.set(true);
        this.paletteQuery.set('');
        this.paletteIndex.set(0);
        setTimeout(() => this.cmdInput?.nativeElement.focus(), 0);
    }

    onPaletteInput(e: Event) {
        this.paletteQuery.set((e.target as HTMLInputElement).value);
        this.paletteIndex.set(0);
    }

    onPaletteKeydown(e: KeyboardEvent) {
        const max = this.filteredCommands().length - 1;
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            this.paletteIndex.set(Math.min(this.paletteIndex() + 1, max));
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            this.paletteIndex.set(Math.max(this.paletteIndex() - 1, 0));
        } else if (e.key === 'Enter') {
            e.preventDefault();
            const cmd = this.filteredCommands()[this.paletteIndex()];
            if (cmd) this.runCommand(cmd);
        }
    }

    runCommand(cmd: any) {
        this.showCommandPalette.set(false);
        this.paletteQuery.set('');
        this.paletteIndex.set(0);
        setTimeout(() => cmd.action(), 50);
    }

    runCtxItem(item: ContextMenuItem) {
        this.ctxMenu.close();
        item.onClick();
    }

    private globalMouseDown = (e: MouseEvent) => {
        if (!this.ctxMenu.state()) return;
        const target = e.target;
        if (!(target instanceof Element)) return;
        if (target.closest('.context-menu')) return;
        this.ctxMenu.close();
    };

    private applyTheme() {
        const theme = this.darkMode() ? 'dark' : 'light';
        document.documentElement.setAttribute('data-theme', theme);
        localStorage.setItem('dbm-theme', theme);
    }

    private async setupEventListeners() {
        // Save progress
        this.unlisteners.push(await listen('save-progress', (evt: any) => {
            const p = evt.payload;
            this.progress.update(p.current, p.total);
            if (p.status === 'saving') this.logs.add('info', this.lang.t('log.saving', {image: p.image}));
            else if (p.status === 'saved') this.logs.add('success', this.lang.t('log.saved', {image: p.image}));
            else if (p.status === 'skipped') this.logs.add('warn', this.lang.t('log.skippedExists', {image: p.image}));
            else if (p.status === 'cancelled') this.logs.add('warn', this.lang.t('log.cancelled'));
            else if (p.status === 'docker-stopped') {
                this.logs.add('warn', this.lang.t('docker.stoppedMidOperation'));
                this.toastService.warn(this.lang.t('docker.stoppedMidOperation'));
            } else if (String(p.status).startsWith('failed|')) {
                this.logs.add('error', this.lang.t('log.saveFailed', {
                    image: p.image, error: String(p.status).slice(7).split('\n')[0],
                }));
            }
        }));

        // Load progress
        this.unlisteners.push(await listen('load-progress', (evt: any) => {
            const p = evt.payload;
            this.progress.update(p.current, p.total);
            if (p.status === 'loading') this.logs.add('info', this.lang.t('log.loading', {file: p.file}));
            else if (p.status === 'loaded') this.logs.add('success', this.lang.t('log.loaded', {file: p.file}));
            else if (p.status === 'skipped') this.logs.add('warn', this.lang.t('log.skippedLoaded', {file: p.file}));
            else if (p.status === 'cancelled') this.logs.add('warn', this.lang.t('log.cancelled'));
            else if (p.status === 'docker-stopped') {
                this.logs.add('warn', this.lang.t('docker.stoppedMidOperation'));
                this.toastService.warn(this.lang.t('docker.stoppedMidOperation'));
            } else if (String(p.status).startsWith('failed|')) {
                this.logs.add('error', this.lang.t('log.loadFailed', {
                    file: p.file, error: String(p.status).slice(7).split('\n')[0],
                }));
            }
        }));

        // Auto backup finished
        this.unlisteners.push(await listen('auto-backup-finished', () => {
            this.logs.add('success', this.lang.t('notifications.autoBackupFinished'));
            this.toastService.success(this.lang.t('notifications.autoBackupFinished'));
            this.refreshCounts();
            this.actions.emit('refresh');
        }));

        // Docker start progress
        this.unlisteners.push(await listen('docker-start-progress', (evt: any) => {
            this.dockerStartProgress.set(evt.payload);
        }));

        this.unlisteners.push(await listen('docker-started', () => {
            this.startingDocker.set(false);
            this.dockerStartProgress.set(0);
            this.dockerRunning.set(true);
            this.toastService.success(this.lang.t('docker.started'));
            this.refreshCounts();
            this.actions.emit('refresh');
        }));

        // Size anomaly detected
        this.unlisteners.push(await listen('size-anomaly-detected', (evt: any) => {
            const d = evt.payload;
            const msg = this.lang.t('sizeAnomaly.detected', {
                image: d.image,
                previous: d.previous_size_mb.toFixed(1),
                current: d.new_size_mb.toFixed(1),
                ratio: d.ratio.toFixed(1),
            });
            this.logs.add('warn', msg);
            this.toastService.warn(msg);
        }));

        // Manifest save error
        this.unlisteners.push(await listen('manifest-save-error', (evt: any) => {
            const msg = this.lang.t('errors.manifestSaveFailed', {error: evt.payload});
            this.logs.add('error', msg);
            this.toastService.error(msg);
        }));

        // Post-save hook error
        this.unlisteners.push(await listen('post-save-hook-error', (evt: any) => {
            this.logs.add('warn', this.lang.t('errors.postSaveHookFailed', {error: evt.payload}));
        }));

        // Dockerhub import progress
        this.unlisteners.push(await listen('dockerhub-import-progress', (evt: any) => {
            const p = evt.payload;
            if (p.phase === 'discovered' && p.total) {
                this.logs.add('info', this.lang.t('log.dockerHubReposFound', {count: p.total}));
            } else if (p.phase === 'pulling' && p.current && p.total) {
                this.progress.update(p.current, p.total);
            }
        }));

        // File watcher
        this.unlisteners.push(await listen('file-watcher-detected', (evt: any) => {
            const name = evt.payload;
            this.pendingWatcherFile.set(name);
            this.logs.add('info', this.lang.t('fileWatcher.newFileDetected', {name}));
        }));

        // Tray events
        this.unlisteners.push(await listen('tray-save-selected', () => {
            if (this.selection.images() > 0) {
                this.actions.emit('saveSelected');
            } else {
                this.toastService.warn(this.lang.t('errors.noImagesSelected'));
            }
        }));

        this.unlisteners.push(await listen('open-dashboard', () => {
            this.modal.openDashboard();
        }));

        this.unlisteners.push(await listen('open-settings', () => {
            this.setTab('settings');
        }));

        // Auto-validate events
        this.unlisteners.push(await listen('auto-validate-started', () => {
            this.logs.add('info', this.lang.t('log.autoValidateStarted'));
        }));

        this.unlisteners.push(await listen('auto-validate-finished', () => {
            this.logs.add('success', this.lang.t('log.autoValidateFinished'));
        }));

        this.unlisteners.push(await listen('auto-validate-error', (evt: any) => {
            this.logs.add('error', this.lang.t('log.autoValidateError', {error: String(evt.payload).slice(0, 100)}));
        }));

// Schedule triggered
        this.unlisteners.push(await listen('schedule-triggered', (evt: any) => {
            this.logs.add('info', this.lang.t('log.scheduleTriggered', {name: evt.payload}));
            this.toastService.info(this.lang.t('log.scheduleTriggered', {name: evt.payload}));
        }));

// Resume cleaned
        this.unlisteners.push(await listen('resume-cleaned', (evt: any) => {
            this.logs.add('info', this.lang.t('log.resumeCleaned', {count: evt.payload}));
        }));

// Auto-backup started
        this.unlisteners.push(await listen('auto-backup-started', () => {
            this.logs.add('info', this.lang.t('log.autoBackupStarted'));
        }));

// Files deleted
        this.unlisteners.push(await listen('files-deleted', (evt: any) => {
            this.actions.emit('refresh');
            this.refreshCounts();
        }));
    }

    openBackupDirFromHeader() {
        const dir = this.settingsCache()?.backup_dir;
        if (!dir) {
            this.setTab('settings');
        } else {
            this.openBackupFolder();
        }
    }


    dockerStatusTooltip(): string {
        const r = this.dockerRunning();
        if (r === null) return this.lang.t('docker.status');
        if (r) {
            const ctx = this.dockerContext();
            return `${this.lang.t('docker.running')}${ctx ? ' · ' + this.lang.t('docker.context') + ': ' + ctx : ''}`;
        }
        return `${this.lang.t('docker.stopped')} — ${this.lang.t('docker.clickToStart')}`;
    }

    async dockerStatusClick() {
        if (this.dockerRunning() === false) {
            await this.startDocker();
        } else {
            this.actions.emit('refresh');
            this.refreshCounts();
            this.checkDocker();
            this.loadContext();
        }
    }

    toggleGroup(name: string) {
        const g = {...this.collapsedGroups()};
        g[name] = !g[name];
        this.collapsedGroups.set(g);
        try {
            localStorage.setItem('dbm-sidebar-groups-v2', JSON.stringify(g));
        } catch {
        }
    }

    isGroupCollapsed(name: string): boolean {
        return this.collapsedGroups()[name] ?? false;
    }

    showErrorModal() {
        this.ui.showErrorDetail.set(true);
    }
}