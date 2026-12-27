import {Component, HostListener, inject, signal} from '@angular/core';
import {invoke} from '@tauri-apps/api/core';
import {LucideArchive} from '@lucide/angular';
import {AdvancedService} from './advanced.service';
import {LangService} from '../../core/lang.service';
import {ToastService} from '../../core/toast.service';
import {ConfirmService} from '../../core/confirm.service';
import {HelpBtnComponent} from '../../shared/help-btn.component';

@Component({
    selector: 'app-point-in-time',
    standalone: true,
    imports: [LucideArchive, HelpBtnComponent],
    template: `
    <div class="modal-overlay" (click)="close()">
      <div class="modal modal-confirm" (click)="$event.stopPropagation()">
          <h2 style="display: flex; align-items: center; gap: 8px">
              <svg lucideArchive [size]="18"></svg>
              {{ lang.t('pointInTime.title') }}
              <app-help-btn section="pointInTime" />
          </h2>
        <p class="confirm-message" style="margin-bottom: 12px">{{ lang.t('pointInTime.hint') }}</p>

        <div class="form-group">
          <label>{{ lang.t('pointInTime.dateLabel') }}</label>
          <input class="text-input" type="datetime-local"
                 [value]="date()"
                 (input)="date.set($any($event.target).value)"/>
        </div>

        <div class="modal-actions">
          <span style="flex: 1"></span>
          <button (click)="close()">{{ lang.t('pointInTime.cancel') }}</button>
          <button class="btn-primary" (click)="run()" [disabled]="!date() || busy()">
            <svg lucideArchive [size]="14"></svg> <span>{{ lang.t('pointInTime.restore') }}</span>
          </button>
        </div>
      </div>
    </div>
  `,
})
export class PointInTimeComponent {
    advanced = inject(AdvancedService);
    lang = inject(LangService);
    date = signal(new Date().toISOString().slice(0, 16));
    busy = signal(false);
    private toast = inject(ToastService);
    private confirm = inject(ConfirmService);

    @HostListener('document:keydown.escape')
    onEscape() {
        this.close();
    }

    close() {
        this.advanced.closePointInTime();
    }

    run() {
        if (!this.date()) {
            this.toast.warn(this.lang.t('pointInTime.selectDate'));
            return;
        }
        const ts = Math.floor(new Date(this.date()).getTime() / 1000);
        if (isNaN(ts)) {
            this.toast.warn(this.lang.t('pointInTime.invalidDate'));
            return;
        }
        this.confirm.ask(
            this.lang.t('pointInTime.title'),
            this.lang.t('pointInTime.confirmMessage', {date: this.date()}),
            async () => {
                this.busy.set(true);
                try {
                    const r = await invoke<{ loaded: number }>('restore_point_in_time', {timestamp: ts});
                    this.toast.success(this.lang.t('pointInTime.restored', {count: r.loaded}));
                    this.close();
                } catch (e) {
                    this.toast.error(String(e).split('\n')[0]);
                } finally {
                    this.busy.set(false);
                }
            }
        );
    }
}