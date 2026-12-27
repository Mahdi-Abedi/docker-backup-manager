import {Component, HostListener, inject, OnInit, signal} from '@angular/core';
import {invoke} from '@tauri-apps/api/core';
import {LucideHeart, LucideRefreshCw} from '@lucide/angular';
import {AnalysisService} from './analysis.service';
import {LangService} from '../../core/lang.service';
import {ToastService} from '../../core/toast.service';
import {UiService} from '../../core/ui.service';
import {HelpBtnComponent} from "../../shared/help-btn.component";

interface HealthReport {
    total_backups: number;
    healthy: number;
    corrupted: number;
    unvalidated: number;
    without_manifest: number;
    encrypted_count: number;
    volume_count: number;
    total_size_mb: number;
    oldest_backup_days: number;
    no_backup_images: string[];
    stale_backups: string[];
    health_rows: { file: string; status: string; message: string; }[];
}

@Component({
    selector: 'app-health-report',
    standalone: true,
    imports: [LucideHeart, LucideRefreshCw, HelpBtnComponent],
    template: `
    <div class="modal-overlay" (click)="close()">
      <div class="modal modal-health" (click)="$event.stopPropagation()">
          <h2 style="display: flex; align-items: center; gap: 8px">
              <svg lucideHeart [size]="18"></svg>
              {{ lang.t('health.title') }}
              <app-help-btn section="health-report"/>
          </h2>
        @if (report(); as r) {
          <div class="dash-grid" style="margin-bottom: 12px">
            <div class="dash-card">
              <div class="dash-label">{{ lang.t('health.totalBackups') }}</div>
              <div class="dash-value">{{ r.total_backups }}</div>
              <div class="dash-sub">{{ lang.t('health.totalSize') }}: {{ r.total_size_mb.toFixed(1) }} MB</div>
            </div>
            <div class="dash-card">
              <div class="dash-label" style="color: var(--success)">{{ lang.t('health.healthy') }}</div>
              <div class="dash-value" style="color: var(--success)">{{ r.healthy }}</div>
              <div class="dash-sub">{{ lang.t('health.encrypted') }}: {{ r.encrypted_count }}</div>
            </div>
            <div class="dash-card">
              <div class="dash-label" style="color: var(--error)">{{ lang.t('health.corrupted') }}</div>
              <div class="dash-value" style="color: var(--error)">{{ r.corrupted }}</div>
              <div class="dash-sub">{{ lang.t('health.unvalidated') }}: {{ r.unvalidated }}</div>
            </div>
            <div class="dash-card">
              <div class="dash-label">💽 {{ lang.t('health.volumeBackups') }}</div>
              <div class="dash-value">{{ r.volume_count }}</div>
              <div class="dash-sub">{{ lang.t('health.volumeBackupsSub') }}</div>
            </div>
            <div class="dash-card">
              <div class="dash-label">{{ lang.t('health.oldestBackup') }}</div>
              <div class="dash-value">{{ lang.t('health.days', { count: r.oldest_backup_days }) }}</div>
              <div class="dash-sub">{{ lang.t('health.withoutManifest') }}: {{ r.without_manifest }}</div>
            </div>
          </div>

          <div class="compare-section">
            <h3 [class.compare-missing-title]="r.no_backup_images.length > 0"
                [class.compare-common-title]="r.no_backup_images.length === 0">
              {{ lang.t('health.noBackupImages') }} ({{ r.no_backup_images.length }})
            </h3>
            @if (r.no_backup_images.length === 0) {
              <div class="compare-empty">{{ lang.t('health.noBackupImagesEmpty') }}</div>
            } @else {
              <div class="compare-list">
                @for (img of r.no_backup_images; track img) {
                  <div class="compare-item missing"><span>✗</span> <code>{{ img }}</code></div>
                }
              </div>
            }
          </div>

          <div class="compare-section">
            <h3 [class.compare-extra-title]="r.stale_backups.length > 0"
                [class.compare-common-title]="r.stale_backups.length === 0">
              {{ lang.t('health.staleBackups') }} ({{ r.stale_backups.length }})
            </h3>
            @if (r.stale_backups.length === 0) {
              <div class="compare-empty">{{ lang.t('health.staleBackupsEmpty') }}</div>
            } @else {
              <div class="compare-list">
                @for (fname of r.stale_backups.slice(0, 20); track fname) {
                  <div class="compare-item extra"><code>{{ fname }}</code></div>
                }
                @if (r.stale_backups.length > 20) {
                  <div class="compare-empty">{{ lang.t('health.moreItems', { count: r.stale_backups.length - 20 }) }}</div>
                }
              </div>
            }
          </div>
        } @else {
          <div class="empty-state">
            <div class="empty-title">{{ lang.t('toolbar.loading') }}</div>
          </div>
        }
        <div class="modal-actions">
          <button class="icon-btn" (click)="load()" [title]="lang.t('health.refresh')">
            <svg lucideRefreshCw [size]="16"></svg>
          </button>
          <button (click)="revalidate()">✓ {{ lang.t('health.revalidate') }}</button>
          <span style="flex: 1"></span>
          <button (click)="close()">{{ lang.t('health.close') }}</button>
        </div>
      </div>
    </div>
  `,
})
export class HealthReportComponent implements OnInit {
    analysis = inject(AnalysisService);
    lang = inject(LangService);
    ui = inject(UiService);

    report = signal<HealthReport | null>(null);
    private toast = inject(ToastService);

    async ngOnInit() {
        await this.load();
    }

    async load() {
        this.report.set(null);
        try {
            this.report.set(await invoke<HealthReport>('get_health_report'));
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        }
    }

    @HostListener('document:keydown.escape')
    onEscape() {
        this.close();
    }

    close() {
        this.analysis.closeHealth();
    }

    revalidate() {
        this.analysis.closeHealth();
        this.analysis.openValidateAll();
    }

    openHelp() {
        this.ui.openHelp('health-report');
    }

}