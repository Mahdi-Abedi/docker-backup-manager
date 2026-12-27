import {Component, HostListener, inject} from '@angular/core';
import {invoke} from '@tauri-apps/api/core';
import {open} from '@tauri-apps/plugin-dialog';
import {LucideDownload, LucideUsb} from '@lucide/angular';
import {ToolsService} from './tools.service';
import {LangService} from '../../core/lang.service';
import {ToastService} from '../../core/toast.service';
import {HelpBtnComponent} from '../../shared/help-btn.component';

@Component({
    selector: 'app-portable',
    standalone: true,
    imports: [LucideUsb, LucideDownload, HelpBtnComponent],
    template: `
    <div class="modal-overlay" (click)="close()">
      <div class="modal modal-portable" (click)="$event.stopPropagation()">
          <h2 style="display: flex; align-items: center; gap: 8px">
              <svg lucideUsb [size]="18"></svg>
          {{ lang.t('portable.title') }}
              <app-help-btn section="portable" />
          </h2>
        <p class="confirm-message" style="margin-bottom: 16px">{{ lang.t('portable.hint') }}</p>
        <div class="modal-actions">
          <button class="btn-primary" (click)="exportPortable()">
            <svg lucideDownload [size]="14"></svg> <span>{{ lang.t('portable.export') }}</span>
          </button>
          <button class="btn-secondary" (click)="importPortable()">
            <svg lucideDownload [size]="14"></svg> <span>{{ lang.t('portable.import') }}</span>
          </button>
          <span style="flex: 1"></span>
          <button (click)="close()">{{ lang.t('portable.close') }}</button>
        </div>
      </div>
    </div>
  `,
})
export class PortableComponent {
    tools = inject(ToolsService);
    lang = inject(LangService);
    private toast = inject(ToastService);

    @HostListener('document:keydown.escape')
    onEscape() {
        this.close();
    }

    close() {
        this.tools.closePortable();
    }

    async exportPortable() {
        const target = await open({directory: true});
        if (!target || typeof target !== 'string') return;
        try {
            const count = await invoke<number>('export_portable_backup', {targetDir: target});
            this.toast.success(this.lang.t('portable.exported', {count}));
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        }
    }

    async importPortable() {
        const source = await open({directory: true});
        if (!source || typeof source !== 'string') return;
        try {
            const count = await invoke<number>('import_portable_backup', {sourceDir: source});
            this.toast.success(this.lang.t('portable.imported', {count}));
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        }
    }
}