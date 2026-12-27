import {Injectable, signal} from '@angular/core';

export interface ToastAction {
    label: string;
    onClick: () => void;
}

export interface Toast {
    id: number;
    kind: 'success' | 'error' | 'warn' | 'info';
    message: string;
    actions?: ToastAction[];
}

@Injectable({providedIn: 'root'})
export class ToastService {
    toasts = signal<Toast[]>([]);
    private nextId = 0;

    show(kind: Toast['kind'], message: string, duration = 3500, actions?: ToastAction[]) {
        const id = ++this.nextId;
        const toast: Toast = {id, kind, message};
        if (actions && actions.length > 0) toast.actions = actions;
        this.toasts.update(t => [...t, toast]);
        const realDuration = actions ? duration * 2 : duration;
        setTimeout(() => {
            this.toasts.update(t => t.filter(x => x.id !== id));
        }, realDuration);
    }

    success(msg: string, actions?: ToastAction[]) {
        this.show('success', msg, 3500, actions);
    }

    error(msg: string, actions?: ToastAction[]) {
        this.show('error', msg, 5000, actions);
    }

    warn(msg: string, actions?: ToastAction[]) {
        this.show('warn', msg, 4000, actions);
    }

    info(msg: string, actions?: ToastAction[]) {
        this.show('info', msg, 3500, actions);
    }
}