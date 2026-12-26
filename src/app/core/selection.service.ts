import {computed, Injectable, signal} from '@angular/core';

@Injectable({providedIn: 'root'})
export class SelectionService {
    selectedImages = signal<Set<string>>(new Set());
    selectedBackups = signal<Set<string>>(new Set());

    images = computed(() => this.selectedImages().size);
    backups = computed(() => this.selectedBackups().size);

    toggleImage(key: string) {
        const s = new Set(this.selectedImages());
        if (s.has(key)) s.delete(key); else s.add(key);
        this.selectedImages.set(s);
    }

    isImageSelected(key: string): boolean {
        return this.selectedImages().has(key);
    }

    addImages(keys: string[]) {
        const s = new Set(this.selectedImages());
        keys.forEach(k => s.add(k));
        this.selectedImages.set(s);
    }

    setImageSelection(keys: string[]) {
        this.selectedImages.set(new Set(keys));
    }

    clearImageSelection() {
        this.selectedImages.set(new Set());
    }

    pruneImageSelection(validKeys: Set<string>) {
        const current = this.selectedImages();
        const filtered = new Set<string>();
        current.forEach(k => {
            if (validKeys.has(k)) filtered.add(k);
        });
        this.selectedImages.set(filtered);
    }

    toggleBackup(path: string) {
        const s = new Set(this.selectedBackups());
        if (s.has(path)) s.delete(path); else s.add(path);
        this.selectedBackups.set(s);
    }

    isBackupSelected(path: string): boolean {
        return this.selectedBackups().has(path);
    }

    setBackupSelection(paths: string[]) {
        this.selectedBackups.set(new Set(paths));
    }

    clearBackupSelection() {
        this.selectedBackups.set(new Set());
    }
}