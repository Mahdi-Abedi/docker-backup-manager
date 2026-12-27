import {Component, HostListener, inject, signal} from '@angular/core';
import {invoke} from '@tauri-apps/api/core';
import {save} from '@tauri-apps/plugin-dialog';
import {ToolsService} from './tools.service';
import {LangService} from '../../core/lang.service';
import {ToastService} from '../../core/toast.service';
import {HelpBtnComponent} from '../../shared/help-btn.component';

@Component({
    selector: 'app-report',
    standalone: true,
    imports: [HelpBtnComponent],
    template: `
    <div class="modal-overlay" (click)="close()">
      <div class="modal modal-report" (click)="$event.stopPropagation()">
          <h2 style="display: flex; align-items: center; gap: 8px">
              📊 {{ lang.t('report.title') }}
              <app-help-btn section="report" />
          </h2>


          <div class="form-group">
          <label>{{ lang.t('report.format') }}</label>
          <div style="display: flex; gap: 8px">
            <button [class]="format() === 'html' ? 'btn btn-primary' : 'btn btn-secondary'"
                    (click)="format.set('html')">
              {{ lang.t('report.formatHtml') }}
            </button>
            <button [class]="format() === 'markdown' ? 'btn btn-primary' : 'btn btn-secondary'"
                    (click)="format.set('markdown')">
              {{ lang.t('report.formatMarkdown') }}
            </button>
          </div>
        </div>

        <div class="modal-actions">
          <span style="flex: 1"></span>
          <button (click)="close()">{{ lang.t('preview.cancel') }}</button>
          <button class="btn-primary" (click)="generate()" [disabled]="busy()">
            📄 {{ lang.t('report.generate') }}
          </button>
        </div>
      </div>
    </div>
  `,
})
export class ReportComponent {
    tools = inject(ToolsService);
    lang = inject(LangService);
    format = signal<'html' | 'markdown'>('html');
    busy = signal(false);
    private toast = inject(ToastService);

    @HostListener('document:keydown.escape')
    onEscape() {
        this.close();
    }

    close() {
        this.tools.closeReport();
    }

    async generate() {
        const ext = this.format() === 'html' ? 'html' : 'md';
        const path = await save({
            defaultPath: `dbm-report-${new Date().toISOString().slice(0, 10)}.${ext}`,
            filters: [this.format() === 'html'
                ? {name: 'HTML', extensions: ['html']}
                : {name: 'Markdown', extensions: ['md']}],
        });
        if (!path || typeof path !== 'string') return;
        this.busy.set(true);
        try {
            await invoke('generate_report', {path, format: this.format()});
            this.toast.success(this.lang.t('report.exported'));
            this.close();
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        } finally {
            this.busy.set(false);
        }
    }
}