import {Component, OnInit, HostListener, signal, inject} from '@angular/core';
import {invoke} from '@tauri-apps/api/core';
import {LucideShieldAlert, LucideCheckCircle, LucideAlertTriangle} from '@lucide/angular';
import {AdvancedService} from './advanced.service';
import {LangService} from '../../core/lang.service';
import {ToastService} from '../../core/toast.service';

interface IntegrityCheckResult {
    total_entries: number;
    chain_valid: boolean;
    first_broken: string | null;
    message: string;
}

@Component({
    selector: 'app-integrity',
    standalone: true,
    imports: [LucideShieldAlert, LucideCheckCircle, LucideAlertTriangle],
    template: `
    <div class="modal-overlay" (click)="close()">
      <div class="modal modal-confirm" (click)="$event.stopPropagation()">
        <h2>
          <svg lucideShieldAlert [size]="18" style="display: inline; margin-inline-end: 6px"></svg>
          {{ lang.t('integrity.title') }}
        </h2>

        @if (result(); as r) {
          <p class="confirm-message">{{ r.message }}</p>
          @if (r.first_broken) {
            <p class="confirm-message">
              {{ lang.t('integrity.firstBroken', { name: r.first_broken }) }}
            </p>
          }
        } @else {
          <p class="confirm-message">{{ lang.t('toolbar.loading') }}</p>
        }

        <div class="modal-actions">
          <span style="flex: 1"></span>
          <button class="btn-primary" (click)="close()">{{ lang.t('integrity.ok') }}</button>
        </div>
      </div>
    </div>
  `,
})
export class IntegrityComponent implements OnInit {
    advanced = inject(AdvancedService);
    lang = inject(LangService);
    result = signal<IntegrityCheckResult | null>(null);
    private toast = inject(ToastService);

    async ngOnInit() {
        try {
            const r = await invoke<IntegrityCheckResult>('verify_integrity_chain');
            this.result.set(r);
            if (r.chain_valid) this.toast.success(r.message);
            else this.toast.error(r.message);
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        }
    }

    @HostListener('document:keydown.escape')
    onEscape() {
        this.close();
    }

    close() {
        this.advanced.closeIntegrity();
    }
}