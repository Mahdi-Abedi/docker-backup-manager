import {Component, OnInit, signal, inject} from '@angular/core';
import {invoke} from '@tauri-apps/api/core';
import {ToastService} from '../../core/toast.service';
import {LangService} from '../../core/lang.service';

export interface BackupFile {
    name: string;
    path: string;
    size_mb: number;
    modified: number;
    favorite: boolean;
}

export interface TimelineGroup {
    date: string;
    entries: BackupFile[];
}

@Component({
    selector: 'app-timeline',
    standalone: true,
    templateUrl: './timeline.component.html',
    styleUrl: './timeline.component.css',
})
export class TimelineComponent implements OnInit {
    lang = inject(LangService);
    groups = signal<TimelineGroup[]>([]);
    loading = signal(false);
    error = signal('');
    busy = signal(false);
    private toast = inject(ToastService);

    async ngOnInit() {
        await this.load();
    }

    async load() {
        this.loading.set(true);
        this.error.set('');
        try {
            this.groups.set(await invoke<TimelineGroup[]>('get_timeline_data'));
        } catch (e) {
            const msg = String(e).split('\n')[0];
            this.error.set(msg);
            this.toast.error(msg);
        } finally {
            this.loading.set(false);
        }
    }

    async loadSingle(b: BackupFile) {
        if (this.busy()) return;
        this.busy.set(true);
        try {
            await invoke('load_single_file', {path: b.path});
            this.toast.success(this.lang.t('notifications.fileLoaded', {name: b.name}));
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        } finally {
            this.busy.set(false);
        }
    }

    async loadGroup(g: TimelineGroup) {
        if (this.busy() || g.entries.length === 0) return;
        this.busy.set(true);
        try {
            const files = g.entries.map(e => e.path);
            const r = await invoke<{ loaded: number; skipped: number; failed: number }>(
                'load_selected_files', {files, force: false}
            );
            this.toast.success(this.lang.t('notifications.filesLoaded', {count: r.loaded}));
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        } finally {
            this.busy.set(false);
        }
    }
}