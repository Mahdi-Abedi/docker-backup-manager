import {Component, HostListener, inject, signal} from '@angular/core';
import {invoke} from '@tauri-apps/api/core';
import {LucideListChecks} from '@lucide/angular';
import {AdvancedService} from './advanced.service';
import {LangService} from '../../core/lang.service';
import {ToastService} from '../../core/toast.service';
import {ConfirmService} from '../../core/confirm.service';
import {UiService} from '../../core/ui.service';
import {HelpBtnComponent} from "../../shared/help-btn.component";

@Component({
    selector: 'app-gfs-rotation',
    standalone: true,
    imports: [LucideListChecks, HelpBtnComponent],
    template: `
    <div class="modal-overlay" (click)="close()">
      <div class="modal modal-confirm" (click)="$event.stopPropagation()">
          <h2 style="display: flex; align-items: center; gap: 8px">
              <svg lucideListChecks [size]="18"></svg>
              {{ lang.t('gfsRotation.title') }}
              <app-help-btn section="gfs-rotation" />
          </h2>
        <p class="confirm-message" style="margin-bottom: 12px">{{ lang.t('gfsRotation.hint') }}</p>

        <div class="form-group">
          <label>{{ lang.t('gfsRotation.keepDaily') }}</label>
          <input class="text-input" type="number" min="0" dir="ltr" style="width: 100px"
                 [value]="daily()" (input)="onNum($event, 'daily')"/>
        </div>
        <div class="form-group">
          <label>{{ lang.t('gfsRotation.keepWeekly') }}</label>
          <input class="text-input" type="number" min="0" dir="ltr" style="width: 100px"
                 [value]="weekly()" (input)="onNum($event, 'weekly')"/>
        </div>
        <div class="form-group">
          <label>{{ lang.t('gfsRotation.keepMonthly') }}</label>
          <input class="text-input" type="number" min="0" dir="ltr" style="width: 100px"
                 [value]="monthly()" (input)="onNum($event, 'monthly')"/>
        </div>

        <div class="modal-actions">
          <span style="flex: 1"></span>
          <button (click)="close()">{{ lang.t('gfsRotation.cancel') }}</button>
          <button class="btn-danger" (click)="apply()" [disabled]="busy()">
            <svg lucideListChecks [size]="14"></svg> <span>{{ lang.t('gfsRotation.apply') }}</span>
          </button>
        </div>
      </div>
    </div>
  `,
})
export class GfsRotationComponent {
    advanced = inject(AdvancedService);
    lang = inject(LangService);
    ui = inject(UiService);

    daily = signal(7);
    weekly = signal(4);
    monthly = signal(12);
    busy = signal(false);
    private toast = inject(ToastService);
    private confirm = inject(ConfirmService);

    @HostListener('document:keydown.escape')
    onEscape() {
        this.close();
    }

    close() {
        this.advanced.closeGfsRotation();
    }

    onNum(e: Event, which: 'daily' | 'weekly' | 'monthly') {
        const n = Number((e.target as HTMLInputElement).value);
        const v = isNaN(n) ? 0 : Math.max(0, n);
        if (which === 'daily') this.daily.set(v);
        else if (which === 'weekly') this.weekly.set(v);
        else this.monthly.set(v);
    }

    apply() {
        this.confirm.ask(
            this.lang.t('gfsRotation.title'),
            this.lang.t('gfsRotation.confirmMessage', {
                daily: this.daily(), weekly: this.weekly(), monthly: this.monthly(),
            }),
            async () => {
                this.busy.set(true);
                try {
                    const deleted = await invoke<number>('rotate_gfs', {
                        keepDaily: this.daily(), keepWeekly: this.weekly(), keepMonthly: this.monthly(),
                    });
                    this.toast.success(this.lang.t('gfsRotation.applied', {count: deleted}));
                    this.close();
                } catch (e) {
                    this.toast.error(String(e).split('\n')[0]);
                } finally {
                    this.busy.set(false);
                }
            }
        );
    }

    openHelp() {
        this.ui.openHelp('gfs-rotation');
    }

}