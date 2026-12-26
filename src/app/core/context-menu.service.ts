import {Injectable, signal} from '@angular/core';

export interface ContextMenuItem {
    label: string;
    onClick: () => void | Promise<void>;
    danger?: boolean;
}

export interface ContextMenuState {
    x: number;
    y: number;
    items: ContextMenuItem[];
}

@Injectable({providedIn: 'root'})
export class ContextMenuService {
    state = signal<ContextMenuState | null>(null);

    show(x: number, y: number, items: ContextMenuItem[]) {
        this.state.set({x, y, items});
    }

    close() {
        this.state.set(null);
    }
}