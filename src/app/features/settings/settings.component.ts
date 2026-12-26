import {Component, OnInit, signal, computed, inject} from '@angular/core';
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
export class SettingsComponent implements OnInit {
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
    private toast = inject(ToastService);
    private actions = inject(ActionsService);
    private ui = inject(UiService);
    private offs: (() => void)[] = [];

    async ngOnInit() {
        await this.load();

        this.offs.push(this.actions.on('saveSettings', () => this.save()));
        this.offs.push(this.actions.on('exportSettings', () => this.exportSettings()));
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
}