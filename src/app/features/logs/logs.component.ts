import {Component, inject, OnInit, signal} from '@angular/core';
import {invoke} from '@tauri-apps/api/core';
import {LangService} from '../../core/lang.service';

@Component({
    selector: 'app-logs',
    standalone: true,
    templateUrl: './logs.component.html',
    styleUrl: './logs.component.css',
})
export class LogsComponent implements OnInit {
    lang = inject(LangService);

    logs = signal('');
    loading = signal(false);
    error = signal('');

    async ngOnInit() {
        await this.load();
    }

    async load() {
        this.loading.set(true);
        this.error.set('');
        try {
            const result = await invoke<string>('read_recent_logs');
            this.logs.set(result);
        } catch (e) {
            this.error.set(String(e));
        } finally {
            this.loading.set(false);
        }
    }
}