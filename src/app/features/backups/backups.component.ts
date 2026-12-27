import {Component, computed, inject, OnDestroy, OnInit, signal} from '@angular/core';
import {invoke} from '@tauri-apps/api/core';
import {LucidePencil} from '@lucide/angular';
import {ToastService} from '../../core/toast.service';
import {LangService} from '../../core/lang.service';
import {ConfirmService} from '../../core/confirm.service';
import {ActionsService} from '../../core/actions.service';
import {ContextMenuService} from '../../core/context-menu.service';
import {LogsService} from '../../core/logs.service';
import {SearchService} from '../../core/search.service';
import {ErrorService} from '../../core/error.service';
import {ProgressService} from '../../core/progress.service';
import {SelectionService} from '../../core/selection.service';
import {FilterService} from '../../core/filter.service';
import {PreviewService} from '../../core/preview.service';
import {ModalService} from '../../core/modal.service';
import {EmptyStateComponent} from '../../shared/empty-state.component';

export interface BackupFile {
    name: string;
    path: string;
    size_mb: number;
    modified: number;
    image_name: string | null;
    image_id: string | null;
    sha256: string | null;
    encrypted: boolean;
    notes: string;
    tags: string[];
    favorite: boolean;
    compression: string;
    is_split: boolean;
    parts: string[];
    kind: string;
    backend: string;
}

interface ValidationResult {
    valid: boolean;
    message: string;
}

@Component({
    selector: 'app-backups',
    standalone: true,
    imports: [LucidePencil, EmptyStateComponent],
    templateUrl: './backups.component.html',
    styleUrl: './backups.component.css',
})
export class BackupsComponent implements OnInit, OnDestroy {
    lang = inject(LangService);
    search = inject(SearchService);
    private modal = inject(ModalService);

    files = signal<BackupFile[]>([]);
    loading = signal(false);
    validating = signal<Set<string>>(new Set());
    validationResults = signal<Record<string, ValidationResult>>({});
    showMetadata = signal(false);
    metadataTarget = signal<BackupFile | null>(null);
    metadataNotes = signal('');
    metadataTags = signal('');
    metadataFavorite = signal(false);
    sortField = signal<'image_name' | 'name' | 'size_mb' | 'modified'>('name');
    sortDir = signal<'asc' | 'desc'>('asc');
    private toast = inject(ToastService);
    private confirm = inject(ConfirmService);
    private actions = inject(ActionsService);
    private ctxMenu = inject(ContextMenuService);
    private logs = inject(LogsService);
    private error = inject(ErrorService);
    private progress = inject(ProgressService);
    private selectionSvc = inject(SelectionService);
    selection = this.selectionSvc;
    selected = computed(() => this.selectionSvc.selectedBackups());
    private filter = inject(FilterService);
    filtered = computed(() => {
        const q = this.search.query().trim().toLowerCase();
        let list = this.files();
        if (q) {
            list = list.filter(b =>
                b.name.toLowerCase().includes(q) ||
                (b.notes || '').toLowerCase().includes(q) ||
                (b.tags || []).some(tag => tag.toLowerCase().includes(q)) ||
                (b.image_name && b.image_name.toLowerCase().includes(q))
            );
        }

        const f = this.filter.filters();
        const now = Date.now() / 1000;
        if (f.kind === 'image') list = list.filter(b => b.kind === 'image');
        if (f.kind === 'volume') list = list.filter(b => b.kind === 'volume');
        if (f.encrypted === true) list = list.filter(b => b.encrypted);
        if (f.encrypted === false) list = list.filter(b => !b.encrypted);
        if (f.favorites) list = list.filter(b => b.favorite);
        if (f.split) list = list.filter(b => b.is_split);
        if (f.withNotes) list = list.filter(b => (b.notes || '').trim().length > 0);
        if (f.withTags) list = list.filter(b => (b.tags || []).length > 0);
        if (f.large) list = list.filter(b => b.size_mb > 500);
        if (f.old) list = list.filter(b => (now - b.modified) > 30 * 86400);
        if (f.recent) list = list.filter(b => (now - b.modified) < 7 * 86400);
        if (f.unvalidated) list = list.filter(b => !this.validationResults()[b.path]);
        if (f.corrupted) list = list.filter(b => {
            const r = this.validationResults()[b.path];
            return r && !r.valid;
        });

        const field = this.sortField();
        const dir = this.sortDir();
        return [...list].sort((a, b) => {
            let cmp = 0;
            if (field === 'size_mb') cmp = a.size_mb - b.size_mb;
            else if (field === 'modified') cmp = a.modified - b.modified;
            else cmp = String((a as any)[field] || '').localeCompare(String((b as any)[field] || ''));
            return dir === 'asc' ? cmp : -cmp;
        });
    });
    private preview = inject(PreviewService);
    private offs: (() => void)[] = [];

    async ngOnInit() {
        await this.load();
        this.offs.push(this.actions.on('refresh', () => this.load()));
        this.offs.push(this.actions.on('loadAll', () => this.loadAll(false)));
        this.offs.push(this.actions.on('forceLoadAll', () => this.loadAll(true)));
        this.offs.push(this.actions.on('loadSelected', () => this.loadSelected()));
        this.offs.push(this.actions.on('deleteSelected', () => this.deleteSelected()));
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
            const files = await invoke<BackupFile[]>('list_backup_files');
            this.files.set(files);
            const validPaths = new Set(files.map(f => f.path));
            const current = this.selected();
            const filtered = Array.from(current).filter(p => validPaths.has(p));
            if (filtered.length !== current.size) {
                this.selectionSvc.setBackupSelection(filtered);
            }
        } catch (e) {
            const msg = String(e).split('\n')[0];
            this.error.set(msg);
            this.toast.error(msg);
        } finally {
            this.loading.set(false);
        }
    }

    toggleSelect(path: string) {
        this.selectionSvc.toggleBackup(path);
    }

    isSelected(path: string) {
        return this.selectionSvc.isBackupSelected(path);
    }

    isAllSelected(): boolean {
        const f = this.filtered();
        return f.length > 0 && f.every(b => this.isSelected(b.path));
    }

    toggleSelectAll() {
        const f = this.filtered();
        const all = this.isAllSelected();
        const paths = f.map(b => b.path);
        if (all) {
            const current = this.selected();
            const remaining = Array.from(current).filter(p => !paths.includes(p));
            this.selectionSvc.setBackupSelection(remaining);
        } else {
            const merged = new Set(this.selected());
            paths.forEach(p => merged.add(p));
            this.selectionSvc.setBackupSelection(Array.from(merged));
        }
    }

    async loadAll(force: boolean) {
        await this.checkAndLoad(force, null);
    }

    async loadSelected() {
        const sel = Array.from(this.selected());
        if (sel.length === 0) return;
        await this.checkAndLoad(false, sel);
    }

    async loadSingle(b: BackupFile) {
        if (this.progress.state().busy) return;
        this.progress.start('load', 1);
        try {
            const r = await invoke<{ loaded: number; skipped: number; failed: number }>(
                'load_single_file', {path: b.path}
            );
            if (r.loaded > 0) this.toast.success(b.name);
            else if (r.skipped > 0) this.toast.warn(`${b.name} already loaded`);
            this.actions.emit('refreshImages');
            this.actions.emit('refreshCounts');
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        } finally {
            this.progress.finish();
        }
    }

    deleteOne(b: BackupFile) {
        this.confirm.ask(
            this.lang.t('confirm.deleteBackupTitle'),
            this.lang.t('confirm.deleteBackupMessage', {name: b.name}),
            async () => {
                try {
                    await invoke('delete_backup_file', {path: b.path});
                    this.toast.success(this.lang.t('log.deleted', {name: b.name}));
                    await this.load();
                    this.actions.emit('refreshCounts');
                } catch (e) {
                    this.toast.error(String(e).split('\n')[0]);
                }
            }, 'delete-backup'
        );
    }

    deleteSelected() {
        const sel = Array.from(this.selected());
        if (sel.length === 0) return;
        this.confirm.ask(
            this.lang.t('confirm.deleteBackupsTitle'),
            this.lang.t('confirm.deleteBackupsMessage', {count: sel.length}),
            async () => {
                try {
                    const n = await invoke<number>('delete_backup_files', {paths: sel});
                    this.toast.success(this.lang.t('log.deletedFilesCount', {count: n}));
                    this.selectionSvc.clearBackupSelection();
                    await this.load();
                    this.actions.emit('refreshCounts');
                } catch (e) {
                    this.toast.error(String(e).split('\n')[0]);
                }
            }, 'delete-backup'
        );
    }

    async validateBackup(b: BackupFile) {
        this.validating.update(s => new Set(s).add(b.path));
        try {
            const r = await invoke<ValidationResult>('validate_backup_file', {path: b.path});
            this.validationResults.update(m => ({...m, [b.path]: r}));
            if (r.valid) this.toast.success(`${b.name}: ${r.message}`);
            else this.toast.error(`${b.name}: ${r.message}`);
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        } finally {
            this.validating.update(s => {
                const n = new Set(s);
                n.delete(b.path);
                return n;
            });
        }
    }

    openMetadata(b: BackupFile) {
        this.metadataTarget.set(b);
        this.metadataNotes.set(b.notes || '');
        this.metadataTags.set((b.tags || []).join(', '));
        this.metadataFavorite.set(b.favorite || false);
        this.showMetadata.set(true);
    }

    async saveMetadata() {
        const target = this.metadataTarget();
        if (!target) return;
        const tags = this.metadataTags().split(',').map(s => s.trim()).filter(s => s.length > 0);
        try {
            await invoke('update_backup_metadata', {
                fileName: target.name,
                notes: this.metadataNotes(),
                tags, favorite: this.metadataFavorite(),
            });
            this.toast.success(this.lang.t('metadata.saved'));
            this.showMetadata.set(false);
            await this.load();
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        }
    }

    async toggleFavorite(b: BackupFile) {
        try {
            const v = await invoke<boolean>('toggle_favorite', {fileName: b.name});
            this.toast.success(v ? `★ ${b.name}` : `☆ ${b.name}`);
            await this.load();
            this.actions.emit('refreshCounts');
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        }
    }

    setSort(field: 'image_name' | 'name' | 'size_mb' | 'modified') {
        if (this.sortField() === field) this.sortDir.set(this.sortDir() === 'asc' ? 'desc' : 'asc');
        else {
            this.sortField.set(field);
            this.sortDir.set('asc');
        }
    }

    sortIndicator(field: 'image_name' | 'name' | 'size_mb' | 'modified'): string {
        if (this.sortField() !== field) return '';
        return this.sortDir() === 'asc' ? ' ▲' : ' ▼';
    }

    formatDate(ts: number): string {
        return new Date(ts * 1000).toLocaleString();
    }

    isVal(path: string): ValidationResult | undefined {
        return this.validationResults()[path];
    }

    isValidating(path: string): boolean {
        return this.validating().has(path);
    }

    onRightClick(event: MouseEvent, b: BackupFile) {
        event.preventDefault();
        event.stopPropagation();
        const isVolume = b.kind === 'volume';
        const isRegistry = b.backend === 'registry';

        const items: { label: string; onClick: () => void | Promise<void>; danger?: boolean }[] = [];

        items.push({
            label: '📥 ' + this.lang.t('common.load'),
            onClick: () => this.loadSingle(b),
        });

        if (!isVolume) {
            items.push({
                label: '🏷 ' + this.lang.t('restoreAsNewTag.open'),
                onClick: () => this.modal.openRestoreAsNewTag(b),
            });
        }

        if (!isVolume && !isRegistry) {
            items.push({
                label: '📦 ' + this.lang.t('selectiveRestore.open'),
                onClick: () => this.modal.openSelectiveRestore(b),
            });
        }

        if (!isRegistry) {
            items.push({
                label: '📜 ' + this.lang.t('exportScript.title'),
                onClick: () => this.modal.openExportScript(b),
            });
        }

        items.push({
            label: '✓ ' + this.lang.t('common.validate'),
            onClick: () => this.validateBackup(b),
        });

        items.push({
            label: '📝 ' + this.lang.t('metadata.edit'),
            onClick: () => this.openMetadata(b),
        });

        items.push({
            label: '★ ' + (b.favorite ? this.lang.t('common.unfavorite') : this.lang.t('common.favorite')),
            onClick: () => this.toggleFavorite(b),
        });

        items.push({
            label: '🗑 ' + this.lang.t('common.delete'),
            onClick: () => this.deleteOne(b),
            danger: true,
        });

        this.ctxMenu.show(event.clientX, event.clientY, items);
    }

    private async checkAndLoad(force: boolean, filesList: string[] | null) {
        if (this.progress.state().busy) return;
        if (!force) {
            try {
                const s = await invoke<{ confirm_load: boolean }>('get_settings');
                if (s.confirm_load) {
                    const items = await invoke<{ name: string; action: string; reason: string | null }[]>(
                        'preview_load', {files: filesList, force: false}
                    );
                    const wouldSkip = items.filter(i => i.action === 'skip').length;
                    if (wouldSkip > 0) {
                        this.preview.show(
                            this.lang.t('preview.loadTitle'),
                            items,
                            () => this.doLoad(force, filesList)
                        );
                        return;
                    }
                }
            } catch {
            }
        }
        await this.doLoad(force, filesList);
    }

    private async doLoad(force: boolean, filesList: string[] | null) {
        this.progress.start('load', filesList?.length ?? this.files().length);
        this.error.clear();
        try {
            const cmd = filesList ? 'load_selected_files' : 'load_all_files';
            const params: Record<string, unknown> = {force};
            if (filesList) params['files'] = filesList;
            const r = await invoke<{ loaded: number; skipped: number; failed: number }>(cmd, params);
            this.logs.add('info', `Loaded: ${r.loaded}, Skipped: ${r.skipped}, Failed: ${r.failed}`);
            this.toast.success(`Loaded: ${r.loaded}, Skipped: ${r.skipped}, Failed: ${r.failed}`);
            this.actions.emit('refreshImages');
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
}