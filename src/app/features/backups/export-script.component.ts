import {Component, HostListener, inject, signal} from '@angular/core';
import {invoke} from '@tauri-apps/api/core';
import {save} from '@tauri-apps/plugin-dialog';
import {ModalService} from '../../core/modal.service';
import {LangService} from '../../core/lang.service';
import {ToastService} from '../../core/toast.service';
import {HelpBtnComponent} from '../../shared/help-btn.component';

@Component({
    selector: 'app-export-script',
    standalone: true,
    imports: [HelpBtnComponent],
    template: `
        <div class="modal-overlay" (click)="close()">
            <div class="modal modal-confirm" (click)="$event.stopPropagation()">
                <h2 style="display: flex; align-items: center; gap: 8px">
                    📜 {{ lang.t('exportScript.title') }}
                    <app-help-btn section="exportScript" />
                </h2>

                <p class="confirm-message" style="margin-bottom: 12px">{{ lang.t('exportScript.hint') }}</p>

                @if (modal.targetBackup(); as b) {
                    <p class="confirm-message">
                        <code class="ltr-cell">{{ b.name }}</code>
                    </p>
                }

                <div class="modal-actions">
                    <span style="flex: 1"></span>
                    <button (click)="close()">{{ lang.t('exportScript.cancel') }}</button>
                    <button class="btn-primary" (click)="run()" [disabled]="busy()">
                        📄 {{ lang.t('exportScript.export') }}
                    </button>
                </div>
            </div>
        </div>
    `,
})
export class ExportScriptComponent {
    modal = inject(ModalService);
    lang = inject(LangService);
    busy = signal(false);
    private toast = inject(ToastService);

    @HostListener('document:keydown.escape')
    onEscape() {
        this.close();
    }

    close() {
        this.modal.closeExportScript();
    }

    async run() {
        const b = this.modal.targetBackup();
        if (!b) return;

        const isWindows = navigator.platform.toLowerCase().includes('win');
        const ext = isWindows ? 'ps1' : 'sh';
        const baseName = b.name.replace(/\.tar(\.gz|\.zst)?(\.enc)?$/, '');

        const path = await save({
            defaultPath: `restore-${baseName}.${ext}`,
            filters: [{name: isWindows ? 'PowerShell' : 'Bash', extensions: [ext]}],
        });
        if (!path || typeof path !== 'string') return;

        this.busy.set(true);
        try {
            await invoke('export_backup_as_script', {
                backupPath: b.path,
                outputPath: path,
            });
            this.toast.success(this.lang.t('exportScript.exported'));
            this.close();
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        } finally {
            this.busy.set(false);
        }
    }
}