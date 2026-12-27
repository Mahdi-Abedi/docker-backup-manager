import {Injectable, signal} from '@angular/core';

export interface ConfirmState {
    title: string;
    message: string;
    onConfirm: () => void | Promise<void>;
    kind?: string;
}

@Injectable({providedIn: 'root'})
export class ConfirmService {
    state = signal<ConfirmState | null>(null);
    private dontAskAgain = new Set<string>();

    ask(title: string, message: string, onConfirm: () => void | Promise<void>, kind?: string) {
        if (kind && this.dontAskAgain.has(kind)) {
            onConfirm();
            return;
        }
        this.state.set({title, message, onConfirm, kind});
    }

    async accept() {
        const s = this.state();
        this.state.set(null);
        if (s) await s.onConfirm();
    }

    acceptAndDontAsk() {
        const s = this.state();
        if (s?.kind) this.dontAskAgain.add(s.kind);
        this.state.set(null);
        if (s) s.onConfirm();
    }

    cancel() {
        this.state.set(null);
    }
}