import {Component, HostListener, inject, OnInit, signal} from '@angular/core';
import {invoke} from '@tauri-apps/api/core';
import {LucideBarChart3, LucideRefreshCw} from '@lucide/angular';
import {AnalysisService} from './analysis.service';
import {LangService} from '../../core/lang.service';
import {ToastService} from '../../core/toast.service';
import {HelpBtnComponent} from '../../shared/help-btn.component';

interface SizeHistoryPoint {
    date: string;
    total_size_mb: number;
    backup_count: number;
}

@Component({
    selector: 'app-size-history',
    standalone: true,
    imports: [LucideBarChart3, LucideRefreshCw, HelpBtnComponent],
    template: `
    <div class="modal-overlay" (click)="close()">
      <div class="modal modal-size-history" (click)="$event.stopPropagation()">
          <h2 style="display: flex; align-items: center; gap: 8px">
              <svg lucideBarChart3 [size]="18"></svg>
          {{ lang.t('sizeHistory.title') }}
              <app-help-btn section="sizeHistory"/>
          </h2>

        @if (history().length === 0) {
          <div class="empty-state">
            <div class="empty-title">{{ lang.t('sizeHistory.empty') }}</div>
            <div class="empty-hint">{{ lang.t('sizeHistory.emptyHint') }}</div>
          </div>
        } @else {
          <div class="size-history-chart">
            @for (p of history(); track p.date) {
              <div class="size-bar-wrap"
                   [title]="p.date + ': ' + p.total_size_mb.toFixed(1) + ' MB (' + p.backup_count + ' backups)'">
                <div class="size-bar" [style.height.%]="(p.total_size_mb / maxSize()) * 100">
                  <div class="size-bar-label">{{ p.total_size_mb.toFixed(0) }}</div>
                </div>
                <div class="size-bar-date">{{ p.date.slice(5) }}</div>
              </div>
            }
          </div>
          @if (history().length > 0) {
            <div class="settings-label-desc" style="margin-top: 8px">
              {{ lang.t('sizeHistory.total', {
                size: history()[history().length - 1].total_size_mb.toFixed(1),
                count: history()[history().length - 1].backup_count
              }) }}
            </div>
          }
        }

        <div class="modal-actions">
          <button class="icon-btn" (click)="load()" [title]="lang.t('common.refresh')">
            <svg lucideRefreshCw [size]="16"></svg>
          </button>
          <span style="flex: 1"></span>
          <button (click)="close()">{{ lang.t('sizeHistory.close') }}</button>
        </div>
      </div>
    </div>
  `,
})
export class SizeHistoryComponent implements OnInit {
    analysis = inject(AnalysisService);
    lang = inject(LangService);
    history = signal<SizeHistoryPoint[]>([]);
    maxSize = signal(1);
    private toast = inject(ToastService);

    async ngOnInit() {
        await this.load();
    }

    async load() {
        try {
            const h = await invoke<SizeHistoryPoint[]>('get_size_history');
            this.history.set(h);
            this.maxSize.set(Math.max(...h.map(p => p.total_size_mb), 1));
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        }
    }

    @HostListener('document:keydown.escape')
    onEscape() {
        this.close();
    }

    close() {
        this.analysis.closeSizeHistory();
    }
}