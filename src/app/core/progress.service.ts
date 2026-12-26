import {Injectable, signal} from '@angular/core';

export interface ProgressState {
    busy: boolean;
    current: number;
    total: number;
    op: string;
}

@Injectable({providedIn: 'root'})
export class ProgressService {
    state = signal<ProgressState>({busy: false, current: 0, total: 0, op: ''});

    start(op: string, total: number) {
        this.state.set({busy: true, current: 0, total, op});
    }

    update(current: number, total: number) {
        this.state.update(s => ({...s, current, total}));
    }

    finish() {
        this.state.set({busy: false, current: 0, total: 0, op: ''});
    }
}