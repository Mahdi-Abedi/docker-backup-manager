import {Component, computed, HostListener, inject, signal} from '@angular/core';
import {invoke} from '@tauri-apps/api/core';
import {open} from '@tauri-apps/plugin-dialog';
import {LangService} from '../../core/lang.service';
import {ToastService} from '../../core/toast.service';
import {ActionsService} from '../../core/actions.service';
import {UiService} from '../../core/ui.service';
import {SelectionService} from '../../core/selection.service';
import {HelpBtnComponent} from '../../shared/help-btn.component';

interface ComposeItem {
    name: string;
    dockerMatch: string | null;
}

interface ImageInfo {
    repository: string;
    tag: string;
}

@Component({
    selector: 'app-compose',
    standalone: true,
    imports: [HelpBtnComponent],
    template: `
        <div class="modal-overlay" (click)="close()">
            <div class="modal modal-compose" (click)="$event.stopPropagation()">
                <h2 style="display: flex; align-items: center; gap: 8px">
                    📄 {{ lang.t('compose.title') }}
                    <app-help-btn section="compose" />
                </h2>


                @if (items().length === 0) {
                    <div class="preview-empty">{{ lang.t('compose.empty') }}</div>
                } @else {
                    <div class="compose-stats">
                        {{ lang.t('compose.imageCount', { total: items().length, available: available() }) }}
                    </div>
                    <div class="preview-list">
                        @for (item of items(); track item.name) {
                            <label class="preview-item" [class.compose-item-ok]="item.dockerMatch"
                                   [class.compose-item-missing]="!item.dockerMatch" style="cursor: pointer">
                                <input type="checkbox" [checked]="selected().has(item.name)"
                                       (change)="toggle(item.name)"/>
                                <span class="preview-name">{{ item.name }}</span>
                                <span class="compose-status">
                  {{ item.dockerMatch ? lang.t('compose.local') : lang.t('compose.notPulled') }}
                </span>
                            </label>
                        }
                    </div>
                }

                <div class="compose-footer">
                    <div class="compose-btn-group">
                        <button (click)="selectAll()">{{ lang.t('compose.selectAll') }}</button>
                        <button (click)="selectNone()">{{ lang.t('compose.selectNone') }}</button>
                    </div>
                    <div style="flex: 1"></div>
                    <div class="compose-btn-group">
                        <button (click)="close()">{{ lang.t('compose.close') }}</button>
                        <button (click)="pullMissing()" [disabled]="busy() || missingCount() === 0">
                            ⬇ {{ lang.t('compose.pullMissing') }} ({{ missingCount() }})
                        </button>
                        <button (click)="addToSelection()" [disabled]="selectedValid() === 0">
                            ➕ {{ lang.t('compose.addSelection') }} ({{ selectedValid() }})
                        </button>
                        <button class="btn-primary" (click)="saveThese()" [disabled]="selectedValid() === 0">
                            💾 {{ lang.t('compose.saveThese') }} ({{ selectedValid() }})
                        </button>
                    </div>
                </div>
            </div>
        </div>
    `,
})
export class ComposeComponent {
    lang = inject(LangService);
    items = signal<ComposeItem[]>([]);
    selected = signal<Set<string>>(new Set());
    available = signal(0);
    selectedValid = signal(0);
    busy = signal(false);
    missingCount = computed(() => this.items().filter(i => !i.dockerMatch).length);
    private toast = inject(ToastService);
    private actions = inject(ActionsService);
    private ui = inject(UiService);
    private selectionSvc = inject(SelectionService);

    constructor() {
        this.load();
    }

    @HostListener('document:keydown.escape')
    onEscape() {
        this.close();
    }

    close() {
        this.ui.showCompose.set(false);
    }

    async load() {
        const path = await open({
            multiple: false,
            filters: [{name: 'Compose', extensions: ['yml', 'yaml']}],
        });
        if (!path || typeof path !== 'string') {
            this.close();
            return;
        }
        try {
            const names = await invoke<string[]>('parse_compose_file', {path});
            const images = await invoke<ImageInfo[]>('list_images');
            const matched: ComposeItem[] = names.map(n => ({
                name: n,
                dockerMatch: this.matchToLocal(n, images),
            }));
            this.items.set(matched);
            this.selected.set(new Set(matched.map(i => i.name)));
            this.available.set(matched.filter(i => i.dockerMatch).length);
            this.updateSelectedValid();
            if (matched.length === 0) this.toast.warn(this.lang.t('compose.empty'));
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
            this.close();
        }
    }

    matchToLocal(name: string, images: ImageInfo[]): string | null {
        if (!name) return null;
        if (images.some(d => `${d.repository}:${d.tag}` === name)) return name;
        if (!name.includes(':')) {
            const withLatest = `${name}:latest`;
            if (images.some(d => `${d.repository}:${d.tag}` === withLatest)) return withLatest;
            const any = images.find(d => d.repository === name);
            if (any) return `${any.repository}:${any.tag}`;
        }
        return null;
    }

    toggle(name: string) {
        const s = new Set(this.selected());
        if (s.has(name)) s.delete(name); else s.add(name);
        this.selected.set(s);
        this.updateSelectedValid();
    }

    updateSelectedValid() {
        const count = this.items().filter(i => this.selected().has(i.name) && i.dockerMatch).length;
        this.selectedValid.set(count);
    }

    selectAll() {
        this.selected.set(new Set(this.items().map(i => i.name)));
        this.updateSelectedValid();
    }

    selectNone() {
        this.selected.set(new Set());
        this.updateSelectedValid();
    }

    addToSelection() {
        const valid = this.items()
            .filter(i => this.selected().has(i.name) && i.dockerMatch)
            .map(i => i.dockerMatch!);
        if (valid.length === 0) {
            this.toast.warn(this.lang.t('compose.noLocalMatch'));
            return;
        }
        this.selectionSvc.addImages(valid);
        this.toast.success(this.lang.t('compose.addedToSelection', {count: valid.length}));
        this.close();
    }

    async pullMissing() {
        const missing = this.items().filter(i => !i.dockerMatch);
        if (missing.length === 0) return;
        this.busy.set(true);
        let ok = 0;
        for (const item of missing) {
            try {
                await invoke('pull_from_registry', {image: item.name});
                ok++;
            } catch (e) {
                this.toast.error(String(e).split('\n')[0]);
            }
        }
        this.busy.set(false);
        this.toast.success(`Pulled ${ok}/${missing.length}`);
        await this.reloadMatchStatus();
    }

    async reloadMatchStatus() {
        try {
            const images = await invoke<ImageInfo[]>('list_images');
            const updated = this.items().map(item => ({
                ...item,
                dockerMatch: item.dockerMatch || this.matchToLocal(item.name, images),
            }));
            this.items.set(updated);
            this.available.set(updated.filter(i => i.dockerMatch).length);
            this.updateSelectedValid();
        } catch {
        }
    }

    async saveThese() {
        const valid = this.items()
            .filter(i => this.selected().has(i.name) && i.dockerMatch)
            .map(i => i.dockerMatch!);
        if (valid.length === 0) {
            this.toast.warn(this.lang.t('compose.noLocalMatch'));
            return;
        }
        try {
            const r = await invoke<{ saved: number; skipped: number; failed: number }>(
                'save_selected_images', {images: valid}
            );
            this.toast.success(`Saved: ${r.saved}, Skipped: ${r.skipped}, Failed: ${r.failed}`);
            this.actions.emit('refresh');
            this.actions.emit('refreshCounts');
            this.close();
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        }
    }
}