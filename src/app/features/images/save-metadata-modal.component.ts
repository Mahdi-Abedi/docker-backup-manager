import {Component, HostListener, inject, signal} from '@angular/core';
import {invoke} from '@tauri-apps/api/core';
import {LucideSave} from '@lucide/angular';
import {LangService} from '../../core/lang.service';
import {ToastService} from '../../core/toast.service';
import {ActionsService} from '../../core/actions.service';
import {ProgressService} from '../../core/progress.service';
import {ModalService} from '../../core/modal.service';
import {HelpBtnComponent} from '../../shared/help-btn.component';

@Component({
    selector: 'app-save-metadata-modal',
    standalone: true,
    imports: [LucideSave, HelpBtnComponent],
    template: `
    <div class="modal-overlay" (click)="close()">
      <div class="modal modal-metadata" (click)="$event.stopPropagation()">
          <h2 style="display: flex; align-items: center; gap: 8px">
              💾 {{ lang.t('toolbar.saveWithMeta') }}
              <app-help-btn section="saveMetadata" />
          </h2>

          <div class="form-group">
          <label>{{ lang.t('metadata.notes') }}</label>
          <textarea class="text-input" rows="3"
                    [value]="notes()"
                    (input)="notes.set($any($event.target).value)"
                    [placeholder]="lang.t('metadata.notesPlaceholder')"></textarea>
        </div>
        <div class="form-group">
          <label>{{ lang.t('metadata.tags') }}</label>
          <input class="text-input" type="text" dir="ltr"
                 [value]="tags()"
                 (input)="tags.set($any($event.target).value)"
                 [placeholder]="lang.t('metadata.tagsPlaceholder')"/>
          <div class="settings-label-desc" style="margin-top: 4px">{{ lang.t('metadata.tagsHint') }}</div>
        </div>
        <div class="form-group">
          <label style="display: flex; align-items: center; gap: 8px">
            <button type="button" class="toggle" [class.on]="favorite()"
                    (click)="favorite.set(!favorite())"></button>
            <span>{{ lang.t('metadata.favorite') }}</span>
          </label>
        </div>
        <div class="modal-actions">
          <span style="flex: 1"></span>
          <button (click)="close()">{{ lang.t('preview.cancel') }}</button>
          <button class="btn-primary" (click)="save()" [disabled]="busy()">
            <svg lucideSave [size]="14"></svg> <span>{{ lang.t('metadata.save') }}</span>
          </button>
        </div>
      </div>
    </div>
  `,
})
export class SaveMetadataModalComponent {
    lang = inject(LangService);
    notes = signal('');
    tags = signal('');
    favorite = signal(false);
    busy = signal(false);
    private toast = inject(ToastService);
    private actions = inject(ActionsService);
    private progress = inject(ProgressService);
    private modalSvc = inject(ModalService);
    private closeHandler?: () => void;

    @HostListener('document:keydown.escape')
    onEscape() {
        this.close();
    }

    close() {
        this.modalSvc.closeSaveMetadata();
    }

    async save() {
        this.busy.set(true);
        this.progress.start('save', 0);
        try {
            const tags = this.tags().split(',').map(s => s.trim()).filter(s => s.length > 0);
            const params: Record<string, unknown> = {};
            if (this.notes()) params['notes'] = this.notes();
            if (tags.length > 0) params['tags'] = tags;
            if (this.favorite()) params['favorite'] = true;

            const r = await invoke<{ saved: number; skipped: number; failed: number }>(
                'save_all_images', params
            );
            this.toast.success(`Saved: ${r.saved}, Skipped: ${r.skipped}, Failed: ${r.failed}`);
            this.actions.emit('refresh');
            this.close();
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        } finally {
            this.progress.finish();
            this.busy.set(false);
        }
    }

}