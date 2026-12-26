import {Injectable} from '@angular/core';

@Injectable({providedIn: 'root'})
export class ActionsService {
    private listeners = new Map<string, Set<() => void>>();

    on(action: string, fn: () => void): () => void {
        let set = this.listeners.get(action);
        if (!set) {
            set = new Set();
            this.listeners.set(action, set);
        }
        set.add(fn);
        return () => set!.delete(fn);
    }

    emit(action: string) {
        this.listeners.get(action)?.forEach(fn => fn());
    }
}