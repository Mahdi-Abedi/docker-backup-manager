import {Component, HostListener, inject, signal} from '@angular/core';
import {invoke} from '@tauri-apps/api/core';
import {open} from '@tauri-apps/plugin-dialog';
import {LucideFilePlus, LucideFileText, LucideFolderOpen} from '@lucide/angular';
import {ToolsService} from './tools.service';
import {LangService} from '../../core/lang.service';
import {ToastService} from '../../core/toast.service';
import {HelpBtnComponent} from '../../shared/help-btn.component';

interface ImportResult {
    imported: number;
    skipped: number;
    failed: number;
}

@Component({
    selector: 'app-import-anywhere',
    standalone: true,
    imports: [LucideFilePlus, LucideFolderOpen, LucideFileText, HelpBtnComponent],
    template: `
    <div class="modal-overlay" (click)="close()">
      <div class="modal modal-import" (click)="$event.stopPropagation()">
          <h2 style="display: flex; align-items: center; gap: 8px">
              <svg lucideFilePlus [size]="18"></svg>
          {{ lang.t('importAnywhere.title') }}
              <app-help-btn section="importAnywhere" />
          </h2>
        <p class="confirm-message" style="margin-bottom: 16px">{{ lang.t('importAnywhere.hint') }}</p>

        @if (result(); as r) {
          <div class="compare-section">
            <div class="compare-item">
              <span style="color: var(--success)">✓</span>
              {{ lang.t('importAnywhere.imported', { count: r.imported }) }}
            </div>
            <div class="compare-item">
              <span style="color: var(--warn)">⊘</span>
              {{ lang.t('importAnywhere.skipped', { count: r.skipped }) }}
            </div>
            <div class="compare-item">
              <span style="color: var(--error)">✗</span>
              {{ lang.t('importAnywhere.failed', { count: r.failed }) }}
            </div>
          </div>
        }

        <div class="modal-actions">
          <button class="btn-primary" (click)="pickFolder()" [disabled]="busy()">
            <svg lucideFolderOpen [size]="14"></svg> <span>{{ lang.t('importAnywhere.pickFolder') }}</span>
          </button>
          <button class="btn-secondary" (click)="pickFiles()" [disabled]="busy()">
            <svg lucideFileText [size]="14"></svg> <span>{{ lang.t('importAnywhere.pickFile') }}</span>
          </button>
          <span style="flex: 1"></span>
          <button (click)="close()">{{ lang.t('importAnywhere.close') }}</button>
        </div>
      </div>
    </div>
  `,
})
export class ImportAnywhereComponent {
    tools = inject(ToolsService);
    lang = inject(LangService);
    result = signal<ImportResult | null>(null);
    busy = signal(false);
    private toast = inject(ToastService);

    @HostListener('document:keydown.escape')
    onEscape() {
        this.close();
    }

    close() {
        this.tools.closeImportAnywhere();
    }

    async pickFolder() {
        const folder = await open({directory: true});
        if (!folder || typeof folder !== 'string') return;
        this.busy.set(true);
        try {
            const r = await invoke<ImportResult>('import_from_anywhere', {sourcePath: folder});
            this.result.set(r);
            this.toast.success(this.lang.t('importAnywhere.done', {
                imported: r.imported, skipped: r.skipped, failed: r.failed,
            }));
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        } finally {
            this.busy.set(false);
        }
    }

    async pickFiles() {
        const files = await open({
            multiple: true,
            filters: [{name: 'Backup', extensions: ['tar', 'gz', 'zst', 'enc']}],
        });
        if (!files || files.length === 0) return;
        const list = Array.isArray(files) ? files : [files];
        this.busy.set(true);
        try {
            let imported = 0, skipped = 0, failed = 0;
            for (const f of list) {
                if (typeof f !== 'string') continue;
                try {
                    const r = await invoke<ImportResult>('import_from_anywhere', {sourcePath: f});
                    imported += r.imported;
                    skipped += r.skipped;
                    failed += r.failed;
                } catch {
                    failed++;
                }
            }
            const r = {imported, skipped, failed};
            this.result.set(r);
            this.toast.success(this.lang.t('importAnywhere.done', r));
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        } finally {
            this.busy.set(false);
        }
    }
}