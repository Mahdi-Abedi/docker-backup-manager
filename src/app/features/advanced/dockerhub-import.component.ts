import {Component, HostListener, inject, signal} from '@angular/core';
import {invoke} from '@tauri-apps/api/core';
import {LucideCloudDownload} from '@lucide/angular';
import {AdvancedService} from './advanced.service';
import {LangService} from '../../core/lang.service';
import {ToastService} from '../../core/toast.service';

@Component({
    selector: 'app-dockerhub-import',
    standalone: true,
    imports: [LucideCloudDownload],
    template: `
    <div class="modal-overlay" (click)="close()">
      <div class="modal modal-confirm" (click)="$event.stopPropagation()">
        <h2>
          <svg lucideCloudDownload [size]="18" style="display: inline; margin-inline-end: 6px"></svg>
          {{ lang.t('dockerHubImport.title') }}
        </h2>
        <p class="confirm-message" style="margin-bottom: 12px">{{ lang.t('dockerHubImport.hint') }}</p>

        <div class="form-group">
          <label>{{ lang.t('dockerHubImport.username') }}</label>
          <input class="text-input" dir="ltr"
                 [value]="username()"
                 (input)="username.set($any($event.target).value)"
                 [placeholder]="lang.t('dockerHubImport.usernamePlaceholder')" autofocus/>
        </div>

        <div class="modal-actions">
          <span style="flex: 1"></span>
          <button (click)="close()">{{ lang.t('dockerHubImport.cancel') }}</button>
          <button class="btn-primary" (click)="run()" [disabled]="!username().trim() || busy()">
            {{ busy() ? lang.t('dockerHubImport.importingLabel') : lang.t('dockerHubImport.import') }}
          </button>
        </div>
      </div>
    </div>
  `,
})
export class DockerHubImportComponent {
    advanced = inject(AdvancedService);
    lang = inject(LangService);
    username = signal('');
    busy = signal(false);
    private toast = inject(ToastService);

    @HostListener('document:keydown.escape')
    onEscape() {
        this.close();
    }

    close() {
        this.advanced.closeDockerHubImport();
    }

    async run() {
        if (!this.username().trim()) {
            this.toast.warn(this.lang.t('dockerHubImport.enterUsername'));
            return;
        }
        this.busy.set(true);
        try {
            const r = await invoke<{ imported: number; failed: number }>('import_from_dockerhub', {
                username: this.username().trim(),
            });
            this.toast.success(this.lang.t('dockerHubImport.imported', {
                imported: r.imported, failed: r.failed,
            }));
            this.close();
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        } finally {
            this.busy.set(false);
        }
    }
}