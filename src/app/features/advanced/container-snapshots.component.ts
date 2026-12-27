import {Component, HostListener, inject, OnInit, signal} from '@angular/core';
import {invoke} from '@tauri-apps/api/core';
import {LucideContainer, LucideRefreshCw} from '@lucide/angular';
import {AdvancedService} from './advanced.service';
import {LangService} from '../../core/lang.service';
import {ToastService} from '../../core/toast.service';
import {ConfirmService} from '../../core/confirm.service';
import {HelpBtnComponent} from '../../shared/help-btn.component';

interface ContainerSnapshot {
    name: string;
    path: string;
    container_count: number;
    size_mb: number;
}

@Component({
    selector: 'app-container-snapshots',
    standalone: true,
    imports: [LucideContainer, LucideRefreshCw, HelpBtnComponent],
    template: `
    <div class="modal-overlay" (click)="close()">
      <div class="modal modal-snapshots" (click)="$event.stopPropagation()">
          <h2 style="display: flex; align-items: center; gap: 8px">
              <svg lucideContainer [size]="18"></svg>
          {{ lang.t('containerSnapshots.title') }}
              <app-help-btn section="containerSnapshots" />
          </h2>
        <p class="confirm-message" style="margin-bottom: 12px">{{ lang.t('containerSnapshots.hint') }}</p>

        @if (snapshots().length === 0) {
          <div class="empty-state">
            <div class="empty-title">{{ lang.t('containerSnapshots.empty') }}</div>
          </div>
        } @else {
          <div class="snapshot-list">
            @for (s of snapshots(); track s.name) {
              <div class="snapshot-row">
                <div class="snapshot-info">
                  <div class="snapshot-name">{{ s.name }}</div>
                  <div class="snapshot-meta">
                    {{ lang.t('containerSnapshots.sizeMeta', {
                      count: s.container_count, size: s.size_mb.toFixed(1)
                    }) }}
                  </div>
                </div>
                <div class="snapshot-actions">
                  <button class="mini-btn" (click)="restore(s.name)" [disabled]="busy()"
                          [title]="lang.t('containerSnapshots.restore')">📥</button>
                  <button class="mini-btn" (click)="openLocation(s.path)"
                          [title]="lang.t('containerSnapshots.showInFolder')">📂</button>
                </div>
              </div>
            }
          </div>
        }

        <div class="modal-actions">
          <button class="btn-primary" (click)="create()" [disabled]="busy()">
            <svg lucideContainer [size]="14"></svg> <span>{{ lang.t('containerSnapshots.create') }}</span>
          </button>
          <button class="icon-btn" (click)="load()" [title]="lang.t('containerSnapshots.refresh')">
            <svg lucideRefreshCw [size]="16"></svg>
          </button>
          <span style="flex: 1"></span>
          <button (click)="close()">{{ lang.t('containerSnapshots.close') }}</button>
        </div>
      </div>
    </div>
  `,
})
export class ContainerSnapshotsComponent implements OnInit {
    advanced = inject(AdvancedService);
    lang = inject(LangService);
    snapshots = signal<ContainerSnapshot[]>([]);
    busy = signal(false);
    private toast = inject(ToastService);
    private confirm = inject(ConfirmService);

    async ngOnInit() {
        await this.load();
    }

    @HostListener('document:keydown.escape')
    onEscape() {
        this.close();
    }

    close() {
        this.advanced.closeContainerSnapshots();
    }

    async load() {
        try {
            this.snapshots.set(await invoke<ContainerSnapshot[]>('list_container_snapshots'));
        } catch {
        }
    }

    async create() {
        const name = window.prompt(this.lang.t('containerSnapshots.createPrompt'), '');
        if (name === null) return;
        this.busy.set(true);
        try {
            const info = await invoke<ContainerSnapshot>('create_container_snapshot', {name: name || ''});
            this.toast.success(this.lang.t('containerSnapshots.created', {
                name: info.name, count: info.container_count,
            }));
            await this.load();
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        } finally {
            this.busy.set(false);
        }
    }

    restore(name: string) {
        this.confirm.ask(
            this.lang.t('containerSnapshots.restore'),
            this.lang.t('containerSnapshots.restoreConfirm', {name}),
            async () => {
                this.busy.set(true);
                try {
                    const count = await invoke<number>('restore_container_snapshot', {name});
                    this.toast.success(this.lang.t('containerSnapshots.restored', {count}));
                } catch (e) {
                    this.toast.error(String(e).split('\n')[0]);
                } finally {
                    this.busy.set(false);
                }
            }
        );
    }

    async openLocation(path: string) {
        try {
            await invoke('open_file_location', {path});
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        }
    }
}