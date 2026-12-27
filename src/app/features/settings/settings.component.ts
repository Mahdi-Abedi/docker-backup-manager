import {Component, computed, inject, OnDestroy, OnInit, signal} from '@angular/core';
import {invoke} from '@tauri-apps/api/core';
import {open} from '@tauri-apps/plugin-dialog';
import {ToastService} from '../../core/toast.service';
import {LangService} from '../../core/lang.service';
import {ActionsService} from '../../core/actions.service';
import {UiService} from '../../core/ui.service';

export interface Settings {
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

@Component({
    selector: 'app-settings',
    standalone: true,
    templateUrl: './settings.component.html',
    styleUrl: './settings.component.css',
})
export class SettingsComponent implements OnInit, OnDestroy {
    lang = inject(LangService);
    settings = signal<Settings | null>(null);
    draft = signal<Settings | null>(null);
    loading = signal(false);
    saving = signal(false);
    dirty = computed(() => {
        const s = this.settings();
        const d = this.draft();
        if (!s || !d) return false;
        return JSON.stringify(s) !== JSON.stringify(d);
    });
    searchQuery = signal('');
    showAdvanced = signal(false);

    private sectionKeys: Record<string, string[]> = {
        general: ['settings.sections.general', 'settings.backupDir', 'settings.backupDirDesc', 'settings.changeDir'],
        automation: ['settings.sections.automation', 'settings.autoBackupEnabled', 'settings.autoBackupDesc', 'settings.interval', 'settings.autoBackupOnPull', 'settings.autoBackupOnPullDesc', 'settings.smartSchedule', 'settings.smartScheduleDesc', 'settings.minBattery'],
        backupOptions: ['settings.sections.backupOptions', 'settings.compareIds', 'settings.compareIdsDesc', 'settings.verifyChecksums', 'settings.verifyChecksumsDesc', 'settings.confirmLoad', 'settings.confirmLoadDesc', 'settings.versionedFilenames', 'settings.versionedFilenamesDesc', 'settings.smartBackup', 'settings.smartBackupDesc', 'settings.incrementalBackup', 'settings.incrementalBackupDesc'],
        compression: ['settings.sections.compression', 'settings.compress', 'settings.compressDesc', 'settings.compressionAlgo', 'settings.compressionAlgoDesc', 'settings.compressionLevel', 'settings.compressionLevelDesc', 'compression.gzip', 'compression.zstd'],
        storage: ['settings.sections.storage', 'settings.splitSize', 'settings.splitSizeDesc', 'settings.secondaryDir', 'settings.secondaryDirDesc', 'settings.secondaryDirPlaceholder', 'settings.cleanupMaxAge', 'settings.cleanupMaxAgeDesc'],
        hooks: ['settings.sections.hooks', 'settings.preSaveHook', 'settings.preSaveHookDesc', 'settings.postSaveHook', 'settings.postSaveHookDesc'],
        security: ['settings.sections.security', 'settings.encryptBackups', 'settings.encryptBackupsDesc'],
        system: ['settings.sections.system', 'settings.closeToTray', 'settings.closeToTrayDesc', 'settings.keepLast', 'settings.keepLastDesc', 'settings.staleHours', 'settings.staleHoursDesc', 'settings.watchFolder', 'settings.watchFolderDesc', 'settings.exportFormat', 'settings.exportFormatDesc', 'format.docker', 'format.oci'],
        performance: ['settings.sections.performance', 'settings.parallelSaveCount', 'settings.parallelSaveCountDesc', 'settings.resumeEnabled', 'settings.resumeEnabledDesc'],
        scheduling: ['settings.sections.scheduling', 'settings.cronEnabled', 'settings.cronEnabledDesc', 'settings.autoValidateInterval', 'settings.autoValidateIntervalDesc'],
        gfsRetention: ['settings.sections.gfsRetention', 'settings.gfsKeepDaily', 'settings.gfsKeepDailyDesc', 'settings.gfsKeepWeekly', 'settings.gfsKeepMonthly', 'settings.diskWarningThreshold', 'settings.diskWarningThresholdDesc'],
        integrityMigration: ['settings.sections.integrityMigration', 'settings.integrityChain', 'settings.integrityChainDesc', 'settings.migrationIncludeSettings', 'settings.migrationIncludeSettingsDesc'],
    };

    visibleSections = computed(() => {
        const q = this.searchQuery().trim().toLowerCase();
        if (!q) return Object.keys(this.sectionKeys);
        return Object.keys(this.sectionKeys).filter(id =>
            this.sectionKeys[id].some(k => this.lang.t(k).toLowerCase().includes(q))
        );
    });

    isSectionVisible(id: string): boolean {
        return this.visibleSections().includes(id);
    }

    matches(...keys: string[]): boolean {
        const q = this.searchQuery().trim().toLowerCase();
        if (!q) return true;
        return keys.some(k => this.lang.t(k).toLowerCase().includes(q));
    }
    private toast = inject(ToastService);
    private actions = inject(ActionsService);
    private ui = inject(UiService);
    private offs: (() => void)[] = [];

    async ngOnInit() {
        await this.load();

        this.offs.push(this.actions.on('saveSettings', () => this.save()));
        this.offs.push(this.actions.on('exportSettings', () => this.exportSettings()));

        try {
            this.showAdvanced.set(localStorage.getItem('dbm-settings-advanced') === '1');
        } catch {
        }
    }

    ngOnDestroy() {
        this.offs.forEach(off => off());
    }

    async load() {
        this.loading.set(true);
        try {
            const s = await invoke<Settings>('get_settings');
            this.settings.set(s);
            this.draft.set({...s});
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        } finally {
            this.loading.set(false);
        }
    }

    patch<K extends keyof Settings>(key: K, value: Settings[K]) {
        const d = this.draft();
        if (!d) return;
        this.draft.set({...d, [key]: value});
    }

    async save() {
        const d = this.draft();
        if (!d) return;

        if (d.encrypt_backups) {
            try {
                const has = await invoke<boolean>('has_session_password');
                if (!has) {
                    this.ui.showEncryption.set(true);
                    return;
                }
            } catch {
            }
        }

        this.saving.set(true);
        try {
            await invoke('update_settings', {settings: d});
            this.settings.set({...d});
            this.toast.success('Settings saved');

            try {
                if (d.watch_folder) {
                    await invoke('start_file_watcher');
                } else {
                    await invoke('stop_file_watcher');
                }
            } catch (e) {
                console.error('watcher toggle failed', e);
            }

            this.actions.emit('refreshSettings');
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        } finally {
            this.saving.set(false);
        }
    }

    discard() {
        const s = this.settings();
        if (s) this.draft.set({...s});
    }

    async pickBackupDir() {
        const selected = await open({directory: true});
        if (selected && typeof selected === 'string') {
            this.patch('backup_dir', selected);
        }
    }

    async pickSecondaryDir() {
        const selected = await open({directory: true});
        if (selected && typeof selected === 'string') {
            this.patch('secondary_backup_dir', selected);
        }
    }

    onInput<K extends keyof Settings>(key: K, event: Event, num = false, min = 0, max = 999999) {
        const el = event.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
        let value: any = el.value;
        if (num) {
            const n = Number(value);
            value = Math.min(max, Math.max(min, isNaN(n) ? min : n));
        }
        this.patch(key, value);
    }

    async exportSettings() {
        const {save} = await import('@tauri-apps/plugin-dialog');
        const path = await save({defaultPath: 'dbm-settings.json', filters: [{name: 'JSON', extensions: ['json']}]});
        if (path && typeof path === 'string') {
            try {
                await invoke('export_settings', {path});
                this.toast.success('Settings exported');
            } catch (e) {
                this.toast.error(String(e).split('\n')[0]);
            }
        }
    }

    toggleAdvanced() {
        this.showAdvanced.set(!this.showAdvanced());
        try {
            localStorage.setItem('dbm-settings-advanced', this.showAdvanced() ? '1' : '0');
        } catch {
        }
    }
}