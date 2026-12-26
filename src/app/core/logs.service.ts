import {computed, Injectable, signal} from '@angular/core';
import {invoke} from '@tauri-apps/api/core';

export type LogKind = 'info' | 'success' | 'warn' | 'error';

export interface LogEntry {
    time: string;
    kind: LogKind;
    text: string;
}

@Injectable({providedIn: 'root'})
export class LogsService {
    logs = signal<LogEntry[]>([]);
    newCount = signal(0);
    drawerOpen = signal(false);
    searchQuery = signal('');

    filtered = computed(() => {
        const q = this.searchQuery().trim().toLowerCase();
        if (!q) return this.logs();
        return this.logs().filter(l =>
            l.text.toLowerCase().includes(q) ||
            l.kind.toLowerCase().includes(q)
        );
    });

    add(kind: LogKind, text: string) {
        const time = new Date().toLocaleTimeString('en-GB', {hour12: false});
        this.logs.update(l => [...l, {time, kind, text}].slice(-500));
        const fileKind = kind === 'success' ? 'info' : kind;
        invoke('append_user_log', {kind: fileKind, message: text}).catch(() => {
        });
        if (!this.drawerOpen()) this.newCount.update(c => c + 1);
    }

    clear() {
        this.logs.set([]);
        this.newCount.set(0);
        this.searchQuery.set('');
    }

    toggleDrawer() {
        const open = !this.drawerOpen();
        this.drawerOpen.set(open);
        if (open) this.newCount.set(0);
        else this.searchQuery.set('');
    }
}