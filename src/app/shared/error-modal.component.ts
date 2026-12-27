import {Component, HostListener, inject, signal} from '@angular/core';
import {ErrorService} from '../core/error.service';
import {LangService} from '../core/lang.service';
import {UiService} from '../core/ui.service';
import {ToastService} from '../core/toast.service';

@Component({
    selector: 'app-error-modal',
    standalone: true,
    template: `
        <div class="modal-overlay" (click)="close()" style="z-index: 3500">
            <div class="modal modal-confirm" style="width: 600px; max-width: 95vw" (click)="$event.stopPropagation()">
                <h2>❌ {{ lang.t('error.title') }}</h2>
                <pre style="background: var(--code-bg); padding: 12px; border-radius: 6px; max-height: 300px; overflow: auto; font-family: 'Cascadia Code', Consolas, monospace; font-size: 12px; white-space: pre-wrap; direction: ltr; text-align: left; margin: 12px 0">{{ error.message() }}</pre>
                <div class="modal-actions">
                    <button class="btn btn-secondary" (click)="copy()">
                        📋 {{ copied() ? lang.t('error.copied') : lang.t('error.copy') }}
                    </button>
                    <span style="flex: 1"></span>
                    <button class="btn-primary" (click)="close()">{{ lang.t('error.close') }}</button>
                </div>
            </div>
        </div>
    `,
})
export class ErrorModalComponent {
    error = inject(ErrorService);
    lang = inject(LangService);
    ui = inject(UiService);
    copied = signal(false);
    private toast = inject(ToastService);

    async copy() {
        try {
            await navigator.clipboard.writeText(this.error.message() || '');
            this.copied.set(true);
            this.toast.success(this.lang.t('error.copied'));
            setTimeout(() => this.copied.set(false), 2000);
        } catch {
        }
    }

    @HostListener('document:keydown.escape')
    onEscape() {
        this.close();
    }

    close() {
        this.error.clear();
        this.ui.showErrorDetail.set(false);
    }
}