import {Component, HostListener, inject, signal} from '@angular/core';
import {invoke} from '@tauri-apps/api/core';
import {open} from '@tauri-apps/plugin-dialog';
import {ModalService} from '../../core/modal.service';
import {LangService} from '../../core/lang.service';
import {ToastService} from '../../core/toast.service';
import {ActionsService} from '../../core/actions.service';
import {UiService} from '../../core/ui.service';
import {HelpBtnComponent} from '../../shared/help-btn.component';

@Component({
    selector: 'app-selective-restore',
    standalone: true,
    imports: [HelpBtnComponent],
    template: `
        <div class="modal-overlay" (click)="close()">
            <div class="modal modal-confirm" (click)="$event.stopPropagation()">
                <h2 style="display: flex; align-items: center; gap: 8px">
                    {{ lang.t('selectiveRestore.title') }}
                    <app-help-btn section="selective-restore" />
                </h2>
                <p class="confirm-message" style="margin-bottom: 12px">{{ lang.t('selectiveRestore.hint') }}</p>

                @if (modal.targetBackup(); as b) {
                    <p class="confirm-message">
                        <code class="ltr-cell">{{ b.name }}</code>
                    </p>
                }

                <div class="form-group">
                    <label>{{ lang.t('selectiveRestore.patterns') }}</label>
                    <input class="text-input" dir="ltr"
                           [value]="patterns()"
                           (input)="patterns.set($any($event.target).value)"
                           placeholder="manifest.json, repositories"/>
                    <div class="settings-label-desc" style="margin-top: 4px">
                        Comma-separated patterns (e.g. manifest.json,repositories)
                    </div>
                </div>

                <div class="form-group">
                    <label>Output directory</label>
                    <div style="display: flex; gap: 8px">
                        <input class="text-input" dir="ltr" [value]="outputDir()" readonly style="flex: 1"/>
                        <button class="btn btn-secondary" (click)="pickOut()">📂</button>
                    </div>
                </div>

                <div class="modal-actions">
                    <span style="flex: 1"></span>
                    <button (click)="close()">{{ lang.t('selectiveRestore.cancel') }}</button>
                    <button class="btn-primary" (click)="run()"
                            [disabled]="!patterns().trim() || !outputDir() || busy()">
                        📦 {{ lang.t('selectiveRestore.restore') }}
                    </button>
                </div>
            </div>
        </div>
    `,
})
export class SelectiveRestoreComponent {
    modal = inject(ModalService);
    lang = inject(LangService);
    ui = inject(UiService);

    patterns = signal('manifest.json');
    outputDir = signal('');
    busy = signal(false);
    private toast = inject(ToastService);
    private actions = inject(ActionsService);

    @HostListener('document:keydown.escape')
    onEscape() {
        this.close();
    }

    close() {
        this.modal.closeSelectiveRestore();
    }

    async pickOut() {
        const dir = await open({directory: true});
        if (dir && typeof dir === 'string') this.outputDir.set(dir);
    }

    async run() {
        const b = this.modal.targetBackup();
        if (!b) return;
        const patterns = this.patterns()
            .split(',')
            .map(s => s.trim())
            .filter(s => s.length > 0);
        if (patterns.length === 0) {
            this.toast.warn(this.lang.t('selectiveRestore.noPatterns'));
            return;
        }
        if (!this.outputDir()) {
            this.toast.warn('Please select an output directory');
            return;
        }
        this.busy.set(true);
        try {
            const count = await invoke<number>('selective_restore', {
                backupPath: b.path,
                patterns,
                outputDir: this.outputDir(),
            });
            this.toast.success(this.lang.t('selectiveRestore.done', {
                count, dir: this.outputDir(),
            }));
            this.close();
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        } finally {
            this.busy.set(false);
        }
    }

    openHelp() {
        this.ui.openHelp('selective-restore');
    }

}