import {Injectable, signal} from '@angular/core';

export interface PreviewItem {
    name: string;
    action: string;
    reason: string | null;
}

export interface PreviewState {
    title: string;
    items: PreviewItem[];
    onConfirm: () => void | Promise<void>;
}

@Injectable({providedIn: 'root'})
export class PreviewService {
    state = signal<PreviewState | null>(null);

    show(title: string, items: PreviewItem[], onConfirm: () => void | Promise<void>) {
        this.state.set({title, items, onConfirm});
    }

    async accept() {
        const s = this.state();
        this.state.set(null);
        if (s) await s.onConfirm();
    }

    cancel() {
        this.state.set(null);
    }
}