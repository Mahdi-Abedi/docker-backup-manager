import {Component, HostListener, inject, signal} from '@angular/core';
import {invoke} from '@tauri-apps/api/core';
import {LucideTrash2} from '@lucide/angular';
import {AnalysisService} from './analysis.service';
import {LangService} from '../../core/lang.service';
import {ToastService} from '../../core/toast.service';
import {ConfirmService} from '../../core/confirm.service';
import {ActionsService} from '../../core/actions.service';
import {HelpBtnComponent} from '../../shared/help-btn.component';

interface CleanupAgeResult {
    deleted: number;
    freed_mb: number;
    kept: number;
    files: string[];
}

@Component({
    selector: 'app-cleanup-age',
    standalone: true,
    imports: [LucideTrash2, HelpBtnComponent],
    template: `
        <div class="modal-overlay" (click)="close()">
            <div class="modal modal-confirm" (click)="$event.stopPropagation()">
                <h2 style="display: flex; align-items: center; gap: 8px">
                    <svg lucideTrash2 [size]="18"></svg>
                    {{ lang.t('cleanupAge.title') }}
                    <app-help-btn section="cleanupAge"/>
                </h2>
                <div class="form-group">
                    <label>{{ lang.t('cleanupAge.prompt') }}</label>
                    <input class="text-input" type="number" min="1"
                           [value]="days()"
                           (input)="onDaysInput($event)"
                           dir="ltr" style="width: 120px"/>
                </div>

                @if (result(); as r) {
                    <div class="compare-section">
                        <div class="compare-item">
                            <span style="color: var(--warn)">🗑</span>
                            {{
                                lang.t('cleanupAge.done', {
                                    deleted: r.deleted,
                                    freed: r.freed_mb.toFixed(1),
                                    kept: r.kept
                                })
                            }}
                        </div>
                    </div>
                }

                <div class="modal-actions">
                    <span style="flex: 1"></span>
                    <button (click)="close()">{{ lang.t('cleanupAge.close') }}</button>
                    <button class="btn-danger" (click)="run()" [disabled]="busy()">
                        🗑 {{ lang.t('cleanupAge.open') }}
                    </button>
                </div>
            </div>
        </div>
    `,
})
export class CleanupAgeComponent {
    analysis = inject(AnalysisService);
    lang = inject(LangService);
    private actions = inject(ActionsService);
    days = signal(30);
    result = signal<CleanupAgeResult | null>(null);
    busy = signal(false);
    private toast = inject(ToastService);
    private confirm = inject(ConfirmService);

    @HostListener('document:keydown.escape')
    onEscape() {
        this.close();
    }

    close() {
        this.analysis.closeCleanupAge();
    }

    async run() {
        this.confirm.ask(
            this.lang.t('cleanupAge.title'),
            this.lang.t('cleanupAge.confirm', {days: this.days()}),
            async () => {
                this.busy.set(true);
                try {
                    const r = await invoke<CleanupAgeResult>('get_cleanup_by_age', {maxAgeDays: this.days()});
                    this.result.set(r);
                    const msg = this.lang.t('cleanupAge.done', {
                        deleted: r.deleted, freed: r.freed_mb.toFixed(1), kept: r.kept,
                    });
                    this.toast.success(msg);
                    this.actions.emit('refresh');
                    this.actions.emit('refreshCounts');
                } catch (e) {
                    this.toast.error(String(e).split('\n')[0]);
                } finally {
                    this.busy.set(false);
                }
            }
        );
    }

    onDaysInput(event: Event) {
        const n = Number((event.target as HTMLInputElement).value);
        this.days.set(isNaN(n) ? 1 : Math.max(1, n));
    }
}