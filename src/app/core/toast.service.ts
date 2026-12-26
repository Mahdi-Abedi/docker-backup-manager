import {Injectable, signal} from '@angular/core';

export interface Toast {
    id: number;
    kind: 'success' | 'error' | 'warn' | 'info';
    message: string;
}

@Injectable({providedIn: 'root'})
export class ToastService {
    toasts = signal<Toast[]>([]);
    private nextId = 0;

    show(kind: Toast['kind'], message: string, duration = 3500) {
        const id = ++this.nextId;
        this.toasts.update(t => [...t, {id, kind, message}]);
        setTimeout(() => {
            this.toasts.update(t => t.filter(x => x.id !== id));
        }, duration);
    }

    success(msg: string) {
        this.show('success', msg);
    }

    error(msg: string) {
        this.show('error', msg);
    }

    warn(msg: string) {
        this.show('warn', msg);
    }

    info(msg: string) {
        this.show('info', msg);
    }
}