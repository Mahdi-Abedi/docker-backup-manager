import {Injectable, signal} from '@angular/core';

export interface ConfirmState {
    title: string;
    message: string;
    onConfirm: () => void | Promise<void>;
}

@Injectable({providedIn: 'root'})
export class ConfirmService {
    state = signal<ConfirmState | null>(null);

    ask(title: string, message: string, onConfirm: () => void | Promise<void>) {
        this.state.set({title, message, onConfirm});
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