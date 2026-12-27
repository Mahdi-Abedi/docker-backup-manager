import {Component, HostListener, inject, signal} from '@angular/core';
import {invoke} from '@tauri-apps/api/core';
import {LucideRefreshCw, LucideSparkles} from '@lucide/angular';
import {ToolsService} from './tools.service';
import {LangService} from '../../core/lang.service';
import {ToastService} from '../../core/toast.service';
import {ConfirmService} from '../../core/confirm.service';
import {HelpBtnComponent} from '../../shared/help-btn.component';

interface CleanupSuggestion {
    kind: string;
    message: string;
    images: string[];
}

@Component({
    selector: 'app-cleanup',
    standalone: true,
    imports: [LucideSparkles, LucideRefreshCw, HelpBtnComponent],
    template: `
    <div class="modal-overlay" (click)="close()">
      <div class="modal modal-cleanup" (click)="$event.stopPropagation()">
          <h2 style="display: flex; align-items: center; gap: 8px">
              <svg lucideSparkles [size]="18"></svg>
          {{ lang.t('cleanup.title') }}
              <app-help-btn section="cleanup"/>
          </h2>

        @if (suggestions().length === 0) {
          <div class="empty-state">
            <div class="empty-title">{{ lang.t('cleanup.empty') }}</div>
          </div>
        } @else {
          <div class="cleanup-list">
            @for (s of suggestions(); track $index) {
              <div class="cleanup-row">
                <div class="cleanup-info">
                  <div class="cleanup-kind">
                    @switch (s.kind) {
                      @case ('prune') { {{ lang.t('cleanup.kindPrune') }} }
                      @case ('backup') { {{ lang.t('cleanup.kindBackup') }} }
                      @case ('delete_old') { {{ lang.t('cleanup.kindDeleteOld') }} }
                    }
                  </div>
                  <div class="cleanup-message">{{ s.message }}</div>
                  @if (s.images.length > 0 && s.images.length <= 5) {
                    <div class="cleanup-preview">
                      @for (img of s.images; track img) {
                        <code style="display: block">{{ img }}</code>
                      }
                    </div>
                  }
                </div>
                <div class="cleanup-actions">
                  <button class="btn btn-primary" (click)="apply(s)" [disabled]="busy()">
                    @switch (s.kind) {
                      @case ('backup') { {{ lang.t('cleanup.backupNow') }} }
                      @case ('delete_old') { {{ lang.t('cleanup.deleteOld') }} }
                      @default { {{ lang.t('cleanup.apply') }} }
                    }
                  </button>
                </div>
              </div>
            }
          </div>
        }

        <div class="modal-actions">
          <button class="icon-btn" (click)="load()" [title]="lang.t('common.refresh')">
            <svg lucideRefreshCw [size]="16"></svg>
          </button>
          <span style="flex: 1"></span>
          <button (click)="close()">{{ lang.t('cleanup.close') }}</button>
        </div>
      </div>
    </div>
  `,
})
export class CleanupComponent {
    tools = inject(ToolsService);
    lang = inject(LangService);
    suggestions = signal<CleanupSuggestion[]>([]);
    busy = signal(false);
    private toast = inject(ToastService);
    private confirm = inject(ConfirmService);

    async load() {
        try {
            this.suggestions.set(await invoke<CleanupSuggestion[]>('get_cleanup_suggestions'));
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        }
    }

    @HostListener('document:keydown.escape')
    onEscape() {
        this.close();
    }

    close() {
        this.tools.closeCleanup();
    }

    apply(s: CleanupSuggestion) {
        if (s.kind === 'prune') {
            this.confirm.ask(
                this.lang.t('prune.button'),
                this.lang.t('prune.confirm'),
                async () => {
                    this.busy.set(true);
                    try {
                        const r = await invoke<{ reclaimed: string }>('prune_dangling');
                        this.toast.success(this.lang.t('prune.done', {size: r.reclaimed}));
                    } catch (e) {
                        this.toast.error(String(e).split('\n')[0]);
                    } finally {
                        this.busy.set(false);
                    }
                }
            );
            this.close();
        } else if (s.kind === 'backup') {
            this.busy.set(true);
            invoke('save_selected_images', {images: s.images})
                .then(() => this.toast.success('Backup done'))
                .catch(e => this.toast.error(String(e).split('\n')[0]))
                .finally(() => this.busy.set(false));
            this.close();
        } else if (s.kind === 'delete_old') {
            this.confirm.ask(
                this.lang.t('cleanup.kindDeleteOld'),
                this.lang.t('cleanup.applyConfirm'),
                async () => {
                    this.busy.set(true);
                    try {
                        const s2 = await invoke<{ backup_dir: string }>('get_settings');
                        const paths = s.images.map(f => `${s2.backup_dir}/${f}`);
                        const n = await invoke<number>('delete_backup_files', {paths});
                        this.toast.success(this.lang.t('cleanup.applied') + ` (${n})`);
                        await this.load();
                    } catch (e) {
                        this.toast.error(String(e).split('\n')[0]);
                    } finally {
                        this.busy.set(false);
                    }
                }
            );
        }
    }
}