import {Component, HostListener, inject, signal} from '@angular/core';
import {invoke} from '@tauri-apps/api/core';
import {ModalService} from '../../core/modal.service';
import {LangService} from '../../core/lang.service';
import {ToastService} from '../../core/toast.service';
import {ActionsService} from '../../core/actions.service';
import {HelpBtnComponent} from '../../shared/help-btn.component';

@Component({
    selector: 'app-restore-as-new-tag',
    standalone: true,
    imports: [HelpBtnComponent],
    template: `
        <div class="modal-overlay" (click)="close()">
            <div class="modal modal-confirm" (click)="$event.stopPropagation()">
                <h2 style="display: flex; align-items: center; gap: 8px">
                    🏷 {{ lang.t('restoreAsNewTag.title') }}
                    <app-help-btn section="restoreAsNewTag" />
                </h2>


                @if (modal.targetBackup(); as b) {
                    <p class="confirm-message" style="margin-bottom: 8px">
                        <code class="ltr-cell">{{ b.name }}</code>
                    </p>
                }

                <div class="form-group">
                    <label>{{ lang.t('restoreAsNewTag.prompt') }}</label>
                    <input class="text-input" type="text" dir="ltr"
                           [value]="newTag()"
                           (input)="newTag.set($any($event.target).value)"
                           placeholder="rollback-2026-12-15"
                           autofocus/>
                </div>

                <div class="form-group">
                    <label style="display: flex; align-items: center; gap: 8px">
                        <button type="button" class="toggle" [class.on]="preserve()"
                                (click)="preserve.set(!preserve())"></button>
                        <span>{{ lang.t('restoreAsNewTag.preserveOriginal') }}</span>
                    </label>
                    <div class="settings-label-desc">{{ lang.t('restoreAsNewTag.preserveOriginalDesc') }}</div>
                </div>

                <div class="modal-actions">
                    <span style="flex: 1"></span>
                    <button (click)="close()">{{ lang.t('preview.cancel') }}</button>
                    <button class="btn-primary" (click)="run()"
                            [disabled]="!newTag().trim() || busy()">
                        📥 {{ lang.t('restoreAsNewTag.title') }}
                    </button>
                </div>
            </div>
        </div>
    `,
})
export class RestoreAsNewTagComponent {
    modal = inject(ModalService);
    lang = inject(LangService);
    newTag = signal('');
    preserve = signal(true);
    busy = signal(false);
    private toast = inject(ToastService);
    private actions = inject(ActionsService);

    @HostListener('document:keydown.escape')
    onEscape() {
        this.close();
    }

    close() {
        this.modal.closeRestoreAsNewTag();
    }

    async run() {
        const b = this.modal.targetBackup();
        if (!b) return;
        if (!this.newTag().trim()) {
            this.toast.warn(this.lang.t('restoreAsNewTag.enterTag'));
            return;
        }
        this.busy.set(true);
        try {
            await invoke('restore_as_new_tag', {
                path: b.path,
                newTag: this.newTag().trim(),
                preserveOriginal: this.preserve(),
            });
            this.toast.success(this.lang.t('restoreAsNewTag.restored', {tag: this.newTag().trim()}));
            this.actions.emit('refreshImages');
            this.actions.emit('refreshCounts');
            this.close();
        } catch (e) {
            this.toast.error(this.lang.t('restoreAsNewTag.failed', {
                error: String(e).split('\n')[0],
            }));
        } finally {
            this.busy.set(false);
        }
    }
}