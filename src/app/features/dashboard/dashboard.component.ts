import {Component, HostListener, inject, OnInit, signal} from '@angular/core';
import {invoke} from '@tauri-apps/api/core';
import {
    LucideBattery,
    LucideBatteryCharging,
    LucideBatteryLow,
    LucideLayoutDashboard,
    LucideRefreshCw
} from '@lucide/angular';
import {LangService} from '../../core/lang.service';
import {ToastService} from '../../core/toast.service';
import {ModalService} from '../../core/modal.service';
import {ActionsService} from '../../core/actions.service';
import {HelpBtnComponent} from '../../shared/help-btn.component';

interface DiskUsageRow {
    kind: string;
    total_count: number;
    active: number;
    size: string;
    reclaimable: string;
}

@Component({
    selector: 'app-dashboard',
    standalone: true,
    imports: [LucideLayoutDashboard, LucideRefreshCw, LucideBattery, LucideBatteryCharging, LucideBatteryLow, HelpBtnComponent],
    template: `
        <div class="modal-overlay" (click)="close()">
            <div class="modal modal-dashboard" (click)="$event.stopPropagation()">
                <h2 style="display: flex; align-items: center; gap: 8px">
                    <svg lucideLayoutDashboard [size]="18"></svg>
                    {{ lang.t('dashboard.title') }}
                    <app-help-btn section="dashboard" />
                </h2>

                <div class="dash-grid">
                    <div class="dash-card">
                        <div class="dash-label">🐳 {{ lang.t('dashboard.imagesCount') }}</div>
                        <div class="dash-value">{{ imageCount() }}</div>
                        <div class="dash-sub">{{ lang.t('dashboard.imagesSize') }}: {{ totalImageMB().toFixed(1) }}MB
                        </div>
                    </div>
                    <div class="dash-card">
                        <div class="dash-label">📁 {{ lang.t('dashboard.backupsCount') }}</div>
                        <div class="dash-value">{{ backupCount() }}</div>
                        <div class="dash-sub">{{ lang.t('dashboard.backupsSize') }}: {{ totalBackupMB().toFixed(1) }}
                            MB
                        </div>
                    </div>
                    <div class="dash-card">
                        <div class="dash-label">🕒 {{ lang.t('dashboard.lastBackup') }}</div>
                        <div class="dash-value">{{ lastBackupStr() }}</div>
                        <div class="dash-sub">{{ lang.t('dashboard.staleLabel', {hours: staleHours()}) }}</div>
                    </div>
                    <div class="dash-card">
                        <div class="dash-label">⏰ {{ lang.t('dashboard.autoBackup') }}</div>
                        <div class="dash-value">{{ autoBackupEnabled() ? lang.t('dashboard.enabled') : lang.t('dashboard.disabled') }}</div>
                        <div class="dash-sub">
                            @if (autoBackupEnabled()) {
                                {{ lang.t('dashboard.intervalMin', {n: autoBackupInterval()}) }}
                            } @else {
                                —
                            }
                        </div>
                    </div>
                    <div class="dash-card">
                        <div class="dash-label">🔌 {{ lang.t('dashboard.context') }}</div>
                        <div class="dash-value ltr-cell" style="font-size: 16px">{{ dockerContext() || '—' }}</div>
                        <div class="dash-sub">{{ lang.t('dashboard.localContext') }}</div>
                    </div>
                    <div class="dash-card">
                        <div class="dash-label">💾 {{ lang.t('dashboard.diskFree') }}</div>
                        <div class="dash-value">{{ fmtMB(reclaimableMB()) }}</div>
                        <div class="dash-sub">{{ lang.t('dashboard.systemDf') }}</div>
                    </div>
                    @if (battery()?.has_battery) {
                        <div class="dash-card">
                            <div class="dash-label">
                                @if (battery()!.charging) {
                                    <svg lucideBatteryCharging [size]="14" style="display: inline"></svg>
                                } @else if (battery()!.percent < 20) {
                                    <svg lucideBatteryLow [size]="14" style="display: inline"></svg>
                                } @else {
                                    <svg lucideBattery [size]="14" style="display: inline"></svg>
                                }
                                {{ lang.t('dashboard.battery') }}
                            </div>
                            <div class="dash-value">{{ battery()!.percent }}%</div>
                            <div class="dash-sub">
                                @if (battery()!.charging) {
                                    {{ lang.t('dashboard.charging') }}
                                } @else {
                                    {{ lang.t('dashboard.onBattery') }}
                                }
                            </div>
                        </div>
                    }
                </div>

                <div class="modal-actions">
                    <button class="icon-btn" (click)="load()" [title]="lang.t('dashboard.refresh')">
                        <svg lucideRefreshCw [size]="16"></svg>
                    </button>
                    <button (click)="exportManifest()">📤 {{ lang.t('manifest.export') }}</button>
                    <button (click)="importManifest()">📥 {{ lang.t('manifest.import') }}</button>
                    <span style="flex: 1"></span>
                    <button (click)="close()">{{ lang.t('dashboard.close') }}</button>
                </div>
            </div>
        </div>
    `,
})
export class DashboardComponent implements OnInit {
    lang = inject(LangService);
    imageCount = signal(0);
    backupCount = signal(0);
    totalImageMB = signal(0);
    totalBackupMB = signal(0);
    lastBackupStr = signal('—');
    staleHours = signal(24);
    autoBackupEnabled = signal(false);
    autoBackupInterval = signal(60);
    dockerContext = signal('');
    reclaimableMB = signal(0);
    battery = signal<{ has_battery: boolean; percent: number; charging: boolean } | null>(null);
    private toast = inject(ToastService);
    private modalSvc = inject(ModalService);
    private actions = inject(ActionsService);
    private closeHandler?: () => void;

    async ngOnInit() {
        await this.load();

        try {
            this.battery.set(await invoke('get_battery_info'));
        } catch {
        }
    }

    @HostListener('document:keydown.escape')
    onEscape() {
        this.close();
    }

    close() {
        this.modalSvc.closeDashboard();
    }

    async load() {
        try {
            const imgs = await invoke<{ size: string }[]>('list_images');
            this.imageCount.set(imgs.length);
            let totalBytes = 0;
            for (const i of imgs) {
                const m = i.size.match(/([\d.]+)\s*(B|KB|MB|GB|TB|kB)/i);
                if (!m) continue;
                const v = parseFloat(m[1]);
                const u = m[2].toUpperCase();
                const mult: Record<string, number> = {B: 1, KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3, TB: 1024 ** 4};
                totalBytes += v * (mult[u] || 1);
            }
            this.totalImageMB.set(totalBytes / (1024 * 1024));
        } catch {
        }

        try {
            const b = await invoke<{ size_mb: number }[]>('list_backup_files');
            this.backupCount.set(b.length);
            this.totalBackupMB.set(b.reduce((s, x) => s + (x.size_mb || 0), 0));
        } catch {
        }

        try {
            const ts = await invoke<number | null>('get_last_backup_info');
            if (ts) {
                const diff = Math.floor(Date.now() / 1000) - ts;
                this.lastBackupStr.set(this.formatRelative(diff));
            } else {
                this.lastBackupStr.set(this.lang.t('dashboard.never'));
            }
        } catch {
        }

        try {
            const s = await invoke<{
                stale_hours: number;
                auto_backup_enabled: boolean;
                auto_backup_interval_minutes: number
            }>('get_settings');
            this.staleHours.set(s.stale_hours);
            this.autoBackupEnabled.set(s.auto_backup_enabled);
            this.autoBackupInterval.set(s.auto_backup_interval_minutes);
        } catch {
        }

        try {
            this.dockerContext.set(await invoke<string>('get_docker_context'));
        } catch {
        }

        try {
            const rows = await invoke<DiskUsageRow[]>('get_disk_usage');
            let total = 0;
            for (const r of rows) {
                const m = r.reclaimable.match(/([\d.]+)\s*([A-Z]+)/i);
                if (!m) continue;
                const v = parseFloat(m[1]);
                const u = m[2].toUpperCase();
                const mult: Record<string, number> = {B: 1, KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3, TB: 1024 ** 4};
                total += v * (mult[u] || 0);
            }
            this.reclaimableMB.set(total / (1024 * 1024));
        } catch {
        }
    }

    async exportManifest() {
        const {save} = await import('@tauri-apps/plugin-dialog');
        const path = await save({
            defaultPath: 'dbm-manifest.json',
            filters: [{name: 'JSON', extensions: ['json']}],
        });
        if (path && typeof path === 'string') {
            try {
                await invoke('export_backup_manifest', {path});
                this.toast.success(this.lang.t('manifest.exported'));
            } catch (e) {
                this.toast.error(String(e).split('\n')[0]);
            }
        }
    }

    async importManifest() {
        const {open} = await import('@tauri-apps/plugin-dialog');
        const path = await open({
            multiple: false,
            filters: [{name: 'JSON', extensions: ['json']}],
        });
        if (path && typeof path === 'string') {
            try {
                const count = await invoke<number>('import_backup_manifest', {path});
                this.toast.success(this.lang.t('manifest.imported', {count}));
                await this.load();
                this.actions.emit('refresh');
            } catch (e) {
                this.toast.error(String(e).split('\n')[0]);
            }
        }
    }

    formatRelative(diff: number): string {
        if (diff < 60) return this.lang.t('relative.justNow');
        if (diff < 3600) return this.lang.t('relative.minutesAgo', {count: Math.floor(diff / 60)});
        if (diff < 86400) return this.lang.t('relative.hoursAgo', {count: Math.floor(diff / 3600)});
        return this.lang.t('relative.daysAgo', {count: Math.floor(diff / 86400)});
    }

    fmtMB(mb: number): string {
        return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${mb.toFixed(1)} MB`;
    }
}