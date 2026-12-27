import {Component, HostListener, inject, OnInit, signal} from '@angular/core';
import {invoke} from '@tauri-apps/api/core';
import {LucideCalculator} from '@lucide/angular';
import {AdvancedService} from './advanced.service';
import {LangService} from '../../core/lang.service';
import {ToastService} from '../../core/toast.service';
import {HelpBtnComponent} from '../../shared/help-btn.component';

interface DiskForecast {
    enough_data: boolean;
    current_size_mb?: number;
    daily_growth_mb?: number;
    threshold_mb?: number;
    days_until_full?: number | null;
    message: string;
}

@Component({
    selector: 'app-disk-forecast',
    standalone: true,
    imports: [LucideCalculator, HelpBtnComponent],
    template: `
    <div class="modal-overlay" (click)="close()">
      <div class="modal modal-confirm" (click)="$event.stopPropagation()">
          <h2 style="display: flex; align-items: center; gap: 8px">
              <svg lucideCalculator [size]="18"></svg>
          {{ lang.t('diskForecast.title') }}
              <app-help-btn section="diskForecast" />
          </h2>

        @if (result(); as r) {
          <p class="confirm-message">{{ r.message }}</p>
          @if (r.enough_data) {
            <div class="dash-grid" style="margin-top: 12px">
              <div class="dash-card">
                <div class="dash-label">{{ lang.t('diskForecast.currentSize') }}</div>
                <div class="dash-value">{{ r.current_size_mb?.toFixed(1) }} MB</div>
              </div>
              <div class="dash-card">
                <div class="dash-label">{{ lang.t('diskForecast.dailyGrowth') }}</div>
                <div class="dash-value">{{ r.daily_growth_mb?.toFixed(1) }} MB</div>
              </div>
              <div class="dash-card">
                <div class="dash-label">{{ lang.t('diskForecast.threshold') }}</div>
                <div class="dash-value">{{ r.threshold_mb?.toFixed(0) }} MB</div>
              </div>
            </div>
          }
        } @else {
          <p class="confirm-message">{{ lang.t('toolbar.loading') }}</p>
        }

        <div class="modal-actions">
          <span style="flex: 1"></span>
          <button class="btn-primary" (click)="close()">{{ lang.t('diskForecast.close') }}</button>
        </div>
      </div>
    </div>
  `,
})
export class DiskForecastComponent implements OnInit {
    advanced = inject(AdvancedService);
    lang = inject(LangService);
    result = signal<DiskForecast | null>(null);
    private toast = inject(ToastService);

    async ngOnInit() {
        try {
            this.result.set(await invoke<DiskForecast>('get_disk_forecast'));
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        }
    }

    @HostListener('document:keydown.escape')
    onEscape() {
        this.close();
    }

    close() {
        this.advanced.closeDiskForecast();
    }
}