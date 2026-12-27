import {Component, HostListener, inject, OnInit, signal} from '@angular/core';
import {invoke} from '@tauri-apps/api/core';
import {LucideRefreshCw} from '@lucide/angular';
import {LangService} from '../../core/lang.service';
import {ToastService} from '../../core/toast.service';
import {UiService} from '../../core/ui.service';
import {HelpBtnComponent} from '../../shared/help-btn.component';

interface DiskUsageRow {
    kind: string;
    total_count: number;
    active: number;
    size: string;
    reclaimable: string;
}

@Component({
    selector: 'app-disk-usage',
    standalone: true,
    imports: [LucideRefreshCw, HelpBtnComponent],
    template: `
    <div class="modal-overlay" (click)="close()">
      <div class="modal modal-disk" (click)="$event.stopPropagation()">
          <h2 style="display: flex; align-items: center; gap: 8px">
              📊 {{ lang.t('diskUsage.title') }}
              <app-help-btn section="diskUsage"/>
          </h2>

          <table class="images-table" style="margin-top: 8px">
          <thead>
            <tr>
              <th>{{ lang.t('diskUsage.kind') }}</th>
              <th>{{ lang.t('diskUsage.total') }}</th>
              <th>{{ lang.t('diskUsage.active') }}</th>
              <th>{{ lang.t('diskUsage.size') }}</th>
              <th>{{ lang.t('diskUsage.reclaimable') }}</th>
            </tr>
          </thead>
          <tbody>
            @if (rows().length === 0) {
              <tr><td colspan="5" class="empty-cell">—</td></tr>
            } @else {
              @for (row of rows(); track $index) {
                <tr>
                  <td class="ltr-cell">{{ row.kind }}</td>
                  <td class="ltr-cell">{{ row.total_count }}</td>
                  <td class="ltr-cell">{{ row.active }}</td>
                  <td class="ltr-cell">{{ row.size }}</td>
                  <td class="ltr-cell">{{ row.reclaimable }}</td>
                </tr>
              }
            }
          </tbody>
        </table>
        <div class="modal-actions">
          <button class="icon-btn" (click)="load()" [title]="lang.t('diskUsage.refresh')">
            <svg lucideRefreshCw [size]="16"></svg>
          </button>
          <span style="flex: 1"></span>
          <button (click)="close()">{{ lang.t('diskUsage.close') }}</button>
        </div>
      </div>
    </div>
  `,
})
export class DiskUsageComponent implements OnInit {
    lang = inject(LangService);
    rows = signal<DiskUsageRow[]>([]);
    private toast = inject(ToastService);
    private ui = inject(UiService);

    async ngOnInit() {
        await this.load();
    }

    @HostListener('document:keydown.escape')
    onEscape() {
        this.close();
    }

    close() {
        this.ui.showDiskUsage.set(false);
    }

    async load() {
        try {
            this.rows.set(await invoke<DiskUsageRow[]>('get_disk_usage'));
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        }
    }
}