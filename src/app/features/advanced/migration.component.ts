import {Component, HostListener, inject, signal} from '@angular/core';
import {invoke} from '@tauri-apps/api/core';
import {open} from '@tauri-apps/plugin-dialog';
import {LucideFolderOpen, LucideWand2} from '@lucide/angular';
import {AdvancedService} from './advanced.service';
import {LangService} from '../../core/lang.service';
import {ToastService} from '../../core/toast.service';
import {UiService} from '../../core/ui.service';
import {HelpBtnComponent} from '../../shared/help-btn.component';

interface MigrationPackageResult {
    files_copied: number;
    total_size_mb: number;
    manifest_included: boolean;
    settings_included: boolean;
    script_generated: boolean;
    target_dir: string;
}

interface BackupFile {
    kind: string;
    image_name: string | null;
}

@Component({
    selector: 'app-migration',
    standalone: true,
    imports: [LucideWand2, LucideFolderOpen, HelpBtnComponent],
    template: `
        <div class="modal-overlay" (click)="close()">
            <div class="modal modal-migration" (click)="$event.stopPropagation()">
                <h2 style="display: flex; align-items: center; gap: 8px">
                    <svg lucideWand2 [size]="18"></svg>
                    {{ lang.t('migration.title') }}
                    <app-help-btn section="migration"/>
                </h2>
                <p class="confirm-message" style="margin-bottom: 12px">{{ lang.t('migration.hint') }}</p>

                <div class="form-group">
                    <label>{{ lang.t('migration.targetDir') }}</label>
                    <div style="display: flex; gap: 8px">
                        <input class="text-input" [value]="targetDir()" readonly dir="ltr" style="flex: 1"/>
                        <button class="btn btn-secondary" (click)="pickDir()">
                            <svg lucideFolderOpen [size]="14"></svg>
                            <span>{{ lang.t('migration.choose') }}</span>
                        </button>
                    </div>
                </div>

                <div class="form-group">
                    <label>{{ lang.t('migration.imagesToInclude') }}</label>
                    <div class="migration-image-list">
                        @for (name of imageNames(); track name) {
                            <label class="migration-image-row">
                                <input type="checkbox" [checked]="selected().has(name)" (change)="toggle(name)"/>
                                <span class="ltr-cell">{{ name }}</span>
                            </label>
                        }
                    </div>
                    <div class="settings-label-desc">{{ lang.t('migration.imagesHint') }}</div>
                </div>

                @if (result(); as r) {
                    <div class="compare-section">
                        <div class="compare-item">
                            <span style="color: var(--success)">✓</span>
                            {{
                                lang.t('migration.resultSummary', {
                                    files: r.files_copied, size: r.total_size_mb.toFixed(1)
                                })
                            }}
                        </div>
                        <div class="compare-item">
                            <span>📄</span> {{ lang.t('migration.resultManifest') }} {{ r.manifest_included ? '✓' : '✗' }}
                            · {{ lang.t('migration.resultSettings') }} {{ r.settings_included ? '✓' : '✗' }}
                            · {{ lang.t('migration.resultScript') }} {{ r.script_generated ? '✓' : '✗' }}
                        </div>
                    </div>
                }

                <div class="modal-actions">
                    <button class="btn-primary" (click)="create()" [disabled]="!targetDir() || busy()">
                        <svg lucideWand2 [size]="14"></svg>
                        <span>{{ lang.t('migration.create') }}</span>
                    </button>
                    <span style="flex: 1"></span>
                    <button (click)="close()">{{ lang.t('migration.close') }}</button>
                </div>
            </div>
        </div>
    `,
})
export class MigrationComponent {
    advanced = inject(AdvancedService);
    lang = inject(LangService);
    ui = inject(UiService);

    targetDir = signal('');
    imageNames = signal<string[]>([]);
    selected = signal<Set<string>>(new Set());
    result = signal<MigrationPackageResult | null>(null);
    busy = signal(false);
    private toast = inject(ToastService);

    constructor() {
        this.loadImages();
    }

    @HostListener('document:keydown.escape')
    onEscape() {
        this.close();
    }

    close() {
        this.advanced.closeMigration();
    }

    async loadImages() {
        try {
            const list = await invoke<BackupFile[]>('list_backup_files');
            const names = list
                .filter(b => b.kind !== 'volume' && b.image_name)
                .map(b => b.image_name as string);
            this.imageNames.set([...new Set(names)]);
        } catch {
        }
    }

    async pickDir() {
        const dir = await open({directory: true});
        if (dir && typeof dir === 'string') this.targetDir.set(dir);
    }

    toggle(name: string) {
        const s = new Set(this.selected());
        s.has(name) ? s.delete(name) : s.add(name);
        this.selected.set(s);
    }

    async create() {
        if (!this.targetDir()) {
            this.toast.warn(this.lang.t('migration.selectTarget'));
            return;
        }
        this.busy.set(true);
        try {
            const r = await invoke<MigrationPackageResult>('create_migration_package', {
                targetDir: this.targetDir(),
                imageNames: Array.from(this.selected()),
            });
            this.result.set(r);
            this.toast.success(this.lang.t('migration.created', {
                files: r.files_copied, size: r.total_size_mb.toFixed(1),
            }));
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        } finally {
            this.busy.set(false);
        }
    }

    openHelp() {
        this.ui.openHelp('migration');
    }

}