import {Injectable, signal} from '@angular/core';

export interface BackupFilters {
    encrypted: boolean | null;
    favorites: boolean;
    split: boolean;
    withNotes: boolean;
    withTags: boolean;
    large: boolean;
    old: boolean;
    recent: boolean;
    unvalidated: boolean;
    corrupted: boolean;
    kind: 'all' | 'image' | 'volume';
}

export const DEFAULT_FILTERS: BackupFilters = {
    encrypted: null, favorites: false, split: false, withNotes: false,
    withTags: false, large: false, old: false, recent: false,
    unvalidated: false, corrupted: false, kind: 'all',
};

@Injectable({providedIn: 'root'})
export class FilterService {
    show = signal(false);
    filters = signal<BackupFilters>({...DEFAULT_FILTERS});
    activeCount = signal(0);

    open() {
        this.show.set(true);
    }

    close() {
        this.show.set(false);
    }

    clear() {
        this.filters.set({...DEFAULT_FILTERS});
    }

    updateCount() {
        const f = this.filters();
        let c = 0;
        if (f.encrypted !== null) c++;
        if (f.favorites) c++;
        if (f.split) c++;
        if (f.withNotes) c++;
        if (f.withTags) c++;
        if (f.large) c++;
        if (f.old) c++;
        if (f.recent) c++;
        if (f.unvalidated) c++;
        if (f.corrupted) c++;
        if (f.kind !== 'all') c++;
        this.activeCount.set(c);
    }
}