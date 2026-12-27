import {Component, computed, inject, OnDestroy, OnInit, signal} from '@angular/core';
import {invoke} from '@tauri-apps/api/core';
import {ToastService} from '../../core/toast.service';
import {LangService} from '../../core/lang.service';
import {PreviewService} from '../../core/preview.service';
import {ActionsService} from '../../core/actions.service';
import {LogsService} from '../../core/logs.service';
import {SearchService} from '../../core/search.service';
import {ErrorService} from '../../core/error.service';
import {ProgressService} from '../../core/progress.service';
import {SelectionService} from '../../core/selection.service';
import {ContextMenuService} from '../../core/context-menu.service';
import {ConfirmService} from '../../core/confirm.service';
import {EmptyStateComponent} from '../../shared/empty-state.component';

export interface ImageInfo {
    repository: string;
    tag: string;
    id: string;
    size: string;
}

@Component({
    selector: 'app-images',
    standalone: true,
    imports: [EmptyStateComponent],
    templateUrl: './images.component.html',
    styleUrl: './images.component.css',
})
export class ImagesComponent implements OnInit, OnDestroy {
    lang = inject(LangService);
    search = inject(SearchService);
    selection = inject(SelectionService);
    private ctxMenu = inject(ContextMenuService);
    private confirm = inject(ConfirmService);

    images = signal<ImageInfo[]>([]);
    loading = signal(false);
    selected = computed(() => this.selection.selectedImages());
    sortField = signal<'repository' | 'tag' | 'id' | 'size'>('repository');
    sortDir = signal<'asc' | 'desc'>('asc');
    filtered = computed(() => {
        const q = this.search.query().trim().toLowerCase();
        let list = this.images();
        if (q) {
            list = list.filter(i =>
                i.repository.toLowerCase().includes(q) ||
                i.tag.toLowerCase().includes(q) ||
                i.id.toLowerCase().includes(q)
            );
        }
        const field = this.sortField();
        const dir = this.sortDir();
        return [...list].sort((a, b) => {
            const cmp = String(a[field]).localeCompare(String(b[field]));
            return dir === 'asc' ? cmp : -cmp;
        });
    });
    private toast = inject(ToastService);
    private preview = inject(PreviewService);
    private actions = inject(ActionsService);
    private logs = inject(LogsService);
    private error = inject(ErrorService);
    private progress = inject(ProgressService);
    private offs: (() => void)[] = [];

    async ngOnInit() {
        await this.load();
        this.offs.push(this.actions.on('refresh', () => this.load()));
        this.offs.push(this.actions.on('refreshImages', () => this.load()));
        this.offs.push(this.actions.on('saveAll', () => this.saveAll()));
        this.offs.push(this.actions.on('saveSelected', () => this.saveSelected()));
        this.offs.push(this.actions.on('previewSave', () => {
            const sel = this.selected().size > 0 ? Array.from(this.selected()) : null;
            this.previewSave(sel);
        }));
        this.offs.push(this.actions.on('focusSearch', () => {
            const el = document.querySelector<HTMLInputElement>('.search-input');
            el?.focus();
        }));
    }

    ngOnDestroy() {
        this.offs.forEach(off => off());
    }

    async load() {
        this.loading.set(true);
        this.error.clear();
        try {
            const imgs = await invoke<ImageInfo[]>('list_images');
            this.images.set(imgs);
            const validKeys = new Set(imgs.map(i => `${i.repository}:${i.tag}`));
            this.selection.pruneImageSelection(validKeys);
        } catch (e) {
            const msg = String(e).split('\n')[0];
            this.error.set(msg);
            this.logs.add('error', msg);
        } finally {
            this.loading.set(false);
        }
    }

    toggleSelect(key: string) {
        this.selection.toggleImage(key);
    }

    isSelected(key: string) {
        return this.selection.isImageSelected(key);
    }

    isAllSelected(): boolean {
        const f = this.filtered();
        return f.length > 0 && f.every(i => this.isSelected(`${i.repository}:${i.tag}`));
    }

    toggleSelectAll() {
        const f = this.filtered();
        const all = this.isAllSelected();
        const keys = f.map(i => `${i.repository}:${i.tag}`);
        if (all) {
            const current = this.selected();
            const remaining = Array.from(current).filter(k => !keys.includes(k));
            this.selection.setImageSelection(remaining);
        } else {
            this.selection.addImages(keys);
        }
    }

    async saveAll() {
        await this.doSave('save_all_images', {}, this.images().length);
    }

    async saveSelected() {
        const sel = Array.from(this.selected());
        if (sel.length === 0) return;
        await this.doSave('save_selected_images', {images: sel}, sel.length);
    }

    async previewSave(imagesList: string[] | null) {
        try {
            const items = await invoke<{ name: string; action: string; reason: string | null }[]>(
                'preview_save', {images: imagesList}
            );
            this.preview.show(this.lang.t('preview.saveTitle'), items, async () => {
                if (imagesList) await this.doSave('save_selected_images', {images: imagesList}, imagesList.length);
                else await this.saveAll();
            });
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        }
    }

    setSort(field: 'repository' | 'tag' | 'id' | 'size') {
        if (this.sortField() === field) this.sortDir.set(this.sortDir() === 'asc' ? 'desc' : 'asc');
        else {
            this.sortField.set(field);
            this.sortDir.set('asc');
        }
    }

    sortIndicator(field: 'repository' | 'tag' | 'id' | 'size'): string {
        if (this.sortField() !== field) return '';
        return this.sortDir() === 'asc' ? ' ▲' : ' ▼';
    }

    private async doSave(cmd: string, params: Record<string, unknown>, total: number) {
        this.progress.start('save', total);
        this.error.clear();
        try {
            const r = await invoke<{ saved: number; skipped: number; failed: number }>(cmd, params);
            this.logs.add('info', `Saved: ${r.saved}, Skipped: ${r.skipped}, Failed: ${r.failed}`);
            if (r.saved > 0) {
                this.toast.success(
                    `Saved: ${r.saved}, Skipped: ${r.skipped}, Failed: ${r.failed}`,
                    [
                        {label: 'Open Folder', onClick: () => invoke('open_backup_folder')},
                        {label: 'View Backups', onClick: () => this.actions.emit('gotoTab:backups')},
                    ]
                );
            } else if (r.skipped > 0) {
                this.toast.warn(`Skipped: ${r.skipped}`);
            }
            this.actions.emit('refreshCounts');
        } catch (e) {
            const msg = String(e).split('\n')[0];
            this.error.set(msg);
            this.logs.add('error', msg);
            this.toast.error(msg);
        } finally {
            this.progress.finish();
        }
    }

    async copyToClipboard(text: string, label: string) {
        try {
            await navigator.clipboard.writeText(text);
            this.toast.success(this.lang.t('log.copied', {label}));
        } catch {
            this.toast.error(this.lang.t('errors.copyFailed'));
        }
    }

    async saveThisImage(key: string) {
        await this.doSave('save_selected_images', {images: [key]}, 1);
    }

    onRightClick(event: MouseEvent, img: ImageInfo) {
        event.preventDefault();
        event.stopPropagation();
        const key = `${img.repository}:${img.tag}`;
        this.ctxMenu.show(event.clientX, event.clientY, [
            {
                label: '📋 ' + this.lang.t('common.copyId'),
                onClick: () => this.copyToClipboard(img.id, 'ID'),
            },
            {
                label: '📋 ' + this.lang.t('common.copyName'),
                onClick: () => this.copyToClipboard(key, 'Name'),
            },
            {
                label: '👁 ' + this.lang.t('common.previewSave'),
                onClick: () => this.previewSave([key]),
            },
            {
                label: '💾 ' + this.lang.t('common.saveThisImage'),
                onClick: () => this.saveThisImage(key),
            },
        ]);
    }

    async pullImage() {
        const name = window.prompt(this.lang.t('registry.prompt'));
        if (!name || !name.trim()) return;
        const image = name.trim();
        this.toast.info(`Pulling ${image}...`);
        try {
            await invoke('pull_from_registry', {image});
            this.toast.success(`Pulled ${image}`);
            this.actions.emit('refreshCounts');
            await this.load();
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        }
    }
}