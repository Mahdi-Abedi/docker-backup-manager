import {Component, HostListener, inject, OnInit, signal} from '@angular/core';
import {invoke} from '@tauri-apps/api/core';
import {LucideShieldCheck} from '@lucide/angular';
import {AnalysisService} from './analysis.service';
import {LangService} from '../../core/lang.service';
import {ToastService} from '../../core/toast.service';
import {HelpBtnComponent} from '../../shared/help-btn.component';

interface HealthCheckRow {
    file: string;
    status: string;
    message: string;
}

@Component({
    selector: 'app-validate-all',
    standalone: true,
    imports: [LucideShieldCheck, HelpBtnComponent],
    template: `
    <div class="modal-overlay" (click)="close()">
      <div class="modal modal-validate-all" (click)="$event.stopPropagation()">
          <h2 style="display: flex; align-items: center; gap: 8px">
              <svg lucideShieldCheck [size]="18"></svg>
          {{ lang.t('validateAll.title') }}
              <app-help-btn section="validateAll" />
          </h2>
        @if (running() && rows().length === 0) {
          <div class="empty-state">
            <div class="empty-title">{{ lang.t('validateAll.running', { current: 0, total: '...' }) }}</div>
          </div>
        } @else if (rows().length === 0) {
          <div class="empty-state">
            <div class="empty-title">{{ lang.t('empty.noHealth') }}</div>
          </div>
        } @else {
          <div class="validate-all-list">
            @for (r of rows(); track r.file) {
              <div class="validate-row"
                   [class.status-healthy]="r.status === 'healthy'"
                   [class.status-corrupted]="r.status === 'corrupted'"
                   [class.status-unvalidated]="r.status === 'unvalidated'"
                   [class.status-encrypted]="r.status === 'encrypted'"
                   [class.status-no_manifest]="r.status === 'no_manifest'"
                   [class.status-volume]="r.status === 'volume'">
                <span class="validate-icon">
                  @switch (r.status) {
                    @case ('healthy') { ✓ }
                    @case ('corrupted') { ✗ }
                    @case ('unvalidated') { ? }
                    @case ('encrypted') { 🔒 }
                    @case ('no_manifest') { — }
                    @case ('volume') { 💽 }
                  }
                </span>
                <code class="ltr-cell validate-file">{{ r.file }}</code>
                <span class="validate-status">{{ translateStatus(r.status) }}</span>
                <span class="validate-message">{{ r.message }}</span>
              </div>
            }
          </div>
        }
        <div class="modal-actions">
          <span style="flex: 1"></span>
          <button (click)="close()">{{ lang.t('validateAll.close') }}</button>
        </div>
      </div>
    </div>
  `,
})
export class ValidateAllComponent implements OnInit {
    analysis = inject(AnalysisService);
    lang = inject(LangService);
    rows = signal<HealthCheckRow[]>([]);
    running = signal(true);
    private toast = inject(ToastService);

    async ngOnInit() {
        this.running.set(true);
        try {
            const r = await invoke<HealthCheckRow[]>('validate_all_backups');
            this.rows.set(r);
            const healthy = r.filter(x => x.status === 'healthy').length;
            const corrupted = r.filter(x => x.status === 'corrupted').length;
            const unvalidated = r.filter(x => x.status === 'unvalidated').length;
            this.toast.success(this.lang.t('validateAll.done', {healthy, corrupted, unvalidated}));
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        } finally {
            this.running.set(false);
        }
    }

    @HostListener('document:keydown.escape')
    onEscape() {
        this.close();
    }

    close() {
        this.analysis.closeValidateAll();
    }

    translateStatus(status: string): string {
        const map: Record<string, string> = {
            'healthy': this.lang.t('validateAll.healthy'),
            'corrupted': this.lang.t('validateAll.corrupted'),
            'unvalidated': this.lang.t('validateAll.unvalidated'),
            'encrypted': this.lang.t('validateAll.encrypted'),
            'no_manifest': this.lang.t('validateAll.noManifest'),
            'volume': this.lang.t('validateAll.volume'),
        };
        return map[status] || status;
    }
}