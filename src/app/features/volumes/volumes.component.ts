import {Component, OnInit, OnDestroy, signal, inject} from '@angular/core';
import {invoke} from '@tauri-apps/api/core';
import {ToastService} from '../../core/toast.service';
import {LangService} from '../../core/lang.service';
import {ActionsService} from '../../core/actions.service';

export interface VolumeInfo {
    name: string;
    driver: string;
    mountpoint: string;
    size: string;
}

interface BackupFile {
    name: string;
    path: string;
    size_mb: number;
    modified: number;
}

interface SaveResult {
    saved: number;
    skipped: number;
    failed: number;
}

@Component({
    selector: 'app-volumes',
    standalone: true,
    templateUrl: './volumes.component.html',
    styleUrl: './volumes.component.css',
})
export class VolumesComponent implements OnInit, OnDestroy {
    lang = inject(LangService);
    volumes = signal<VolumeInfo[]>([]);
    backups = signal<BackupFile[]>([]);
    loading = signal(false);
    busy = signal(false);
    private toast = inject(ToastService);
    private actions = inject(ActionsService);
    private offs: (() => void)[] = [];

    async ngOnInit() {
        await this.load();
        this.offs.push(this.actions.on('refresh', () => this.load()));
        this.offs.push(this.actions.on('createVolume', () => this.create()));
    }

    ngOnDestroy() {
        this.offs.forEach(off => off());
    }

    async load() {
        this.loading.set(true);
        try {
            const [vols, bks] = await Promise.all([
                invoke<VolumeInfo[]>('list_volumes_details'),
                invoke<BackupFile[]>('list_backup_files'),
            ]);
            this.volumes.set(vols);
            this.backups.set(bks);
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        } finally {
            this.loading.set(false);
        }
    }

    findBackupFor(volName: string): BackupFile | undefined {
        const safe = volName.replace(/[^a-zA-Z0-9_-]/g, '_');
        return this.backups().find(b =>
            b.name === `volume_${safe}.tar.gz` || b.name === `volume_${safe}.tar`
        );
    }

    async create() {
        const name = window.prompt(this.lang.t('volumes.createPrompt'));
        if (!name || !name.trim()) return;
        this.busy.set(true);
        try {
            await invoke('create_volume', {name: name.trim(), driver: 'local'});
            this.toast.success(this.lang.t('volumes.createSuccess', {name: name.trim()}));
            await this.load();
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        } finally {
            this.busy.set(false);
        }
    }

    async deleteVol(name: string) {
        if (!confirm(this.lang.t('volumes.deleteConfirm', {name}))) return;
        this.busy.set(true);
        try {
            await invoke('delete_volume', {name});
            this.toast.success(this.lang.t('volumes.deleteSuccess', {name}));
            await this.load();
        } catch (e) {
            const msg = String(e).split('\n')[0];
            this.toast.error(msg.toLowerCase().includes('in use') ? this.lang.t('volumes.inUseError') : msg);
        } finally {
            this.busy.set(false);
        }
    }

    async backupVol(name: string, compress: boolean) {
        if (this.busy()) return;
        this.busy.set(true);
        try {
            const r = await invoke<SaveResult>('backup_volume', {volume: name, compress});
            if (r.saved > 0) this.toast.success(this.lang.t('volumes.backedUp', {name}));
            else if (r.skipped > 0) this.toast.warn(this.lang.t('volumes.alreadyBackedUp', {name}));
            else this.toast.error(this.lang.t('volumes.backupFailed', {name, error: ''}));
            await this.load();
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        } finally {
            this.busy.set(false);
        }
    }

    async restoreVol(name: string, path: string) {
        this.busy.set(true);
        try {
            let containers: string[] = [];
            try {
                containers = await invoke<string[]>('find_volume_containers', {volume: name});
            } catch {
            }
            let stopContainers = false;
            if (containers.length > 0) {
                const msg = `${name}\n\n${containers.join('\n')}\n\n${this.lang.t('volumes.restoreWithStop')}?`;
                if (confirm(msg)) stopContainers = true;
                else if (!confirm(this.lang.t('volumes.restoreWithoutStop') + '?')) {
                    this.busy.set(false);
                    return;
                }
            }
            await invoke('restore_volume', {volume: name, path, stopContainers});
            this.toast.success(this.lang.t('volumes.restored', {name}));
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        } finally {
            this.busy.set(false);
        }
    }

    formatDate(ts: number): string {
        return new Date(ts * 1000).toLocaleDateString();
    }
}