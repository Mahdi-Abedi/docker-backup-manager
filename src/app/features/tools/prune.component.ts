import {Component, HostListener, inject, signal} from '@angular/core';
import {invoke} from '@tauri-apps/api/core';
import {LucideEraser} from '@lucide/angular';
import {LangService} from '../../core/lang.service';
import {ToastService} from '../../core/toast.service';
import {UiService} from '../../core/ui.service';
import {HelpBtnComponent} from '../../shared/help-btn.component';

@Component({
    selector: 'app-prune',
    standalone: true,
    imports: [LucideEraser, HelpBtnComponent],
    template: `
    <div class="modal-overlay" (click)="close()">
      <div class="modal modal-confirm" (click)="$event.stopPropagation()">
          <h2 style="display: flex; align-items: center; gap: 8px">
              <svg lucideEraser [size]="18"></svg>
          {{ lang.t('prune.button') }}
              <app-help-btn section="prune" />
          </h2>
        <p class="confirm-message">{{ lang.t('prune.confirm') }}</p>
        <div class="modal-actions">
          <span style="flex: 1"></span>
          <button (click)="close()">{{ lang.t('preview.cancel') }}</button>
          <button class="btn-danger" (click)="run()" [disabled]="busy()">
            {{ busy() ? lang.t('toolbar.loading') : lang.t('prune.button') }}
          </button>
        </div>
      </div>
    </div>
  `,
})
export class PruneComponent {
    busy = signal(false);
    private langSvc = inject(LangService);
    private toast = inject(ToastService);
    private ui = inject(UiService);

    get lang() {
        return this.langSvc;
    }

    @HostListener('document:keydown.escape')
    onEscape() {
        this.close();
    }

    close() {
        this.ui.showPrune.set(false);
    }

    async run() {
        this.busy.set(true);
        try {
            const r = await invoke<{ reclaimed: string }>('prune_dangling');
            this.toast.success(this.lang.t('prune.done', {size: r.reclaimed}));
            this.close();
        } catch (e) {
            this.toast.error(this.lang.t('prune.failed', {error: String(e).split('\n')[0]}));
        } finally {
            this.busy.set(false);
        }
    }
}