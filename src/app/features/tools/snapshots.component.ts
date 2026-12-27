import {Component, HostListener, inject, OnInit, signal} from '@angular/core';
import {invoke} from '@tauri-apps/api/core';
import {LucideCamera, LucideRefreshCw} from '@lucide/angular';
import {ToolsService} from './tools.service';
import {LangService} from '../../core/lang.service';
import {ToastService} from '../../core/toast.service';
import {ConfirmService} from '../../core/confirm.service';
import {HelpBtnComponent} from '../../shared/help-btn.component';

interface SnapshotInfo {
    name: string;
    path: string;
    created_at: string;
    image_count: number;
    size_mb: number;
}

@Component({
    selector: 'app-snapshots',
    standalone: true,
    imports: [LucideCamera, LucideRefreshCw, HelpBtnComponent],
    template: `
    <div class="modal-overlay" (click)="close()">
      <div class="modal modal-snapshots" (click)="$event.stopPropagation()">
          <h2 style="display: flex; align-items: center; gap: 8px">
              📸 {{ lang.t('snapshots.title') }}
              <app-help-btn section="snapshots"/>
          </h2>


          @if (snapshots().length === 0) {
          <div class="empty-state">
            <div class="empty-title">{{ lang.t('snapshots.empty') }}</div>
          </div>
        } @else {
          <div class="snapshot-list">
            @for (s of snapshots(); track s.name) {
              <div class="snapshot-row">
                <div class="snapshot-info">
                  <div class="snapshot-name">{{ s.name }}</div>
                  <div class="snapshot-meta">
                    {{ lang.t('snapshots.createdAt') }}: {{ s.created_at }}
                    · {{ s.image_count }} {{ lang.t('snapshots.images') }}
                    · {{ s.size_mb.toFixed(1) }} MB
                  </div>
                </div>
                <div class="snapshot-actions">
                  <button class="mini-btn" (click)="restore(s.name)" [disabled]="busy()"
                          [title]="lang.t('snapshots.restore')">📥</button>
                  <button class="mini-btn" (click)="openLocation(s.path)"
                          [title]="lang.t('common.showInFolder')">📂</button>
                  <button class="mini-btn danger" (click)="remove(s.name)" [disabled]="busy()"
                          [title]="lang.t('snapshots.delete')">🗑</button>
                </div>
              </div>
            }
          </div>
        }

        <div class="modal-actions">
          <button class="btn-primary" (click)="create()" [disabled]="busy()">
            <svg lucideCamera [size]="14"></svg> <span>{{ lang.t('snapshots.create') }}</span>
          </button>
          <button class="icon-btn" (click)="load()" [title]="lang.t('snapshots.refresh')">
            <svg lucideRefreshCw [size]="16"></svg>
          </button>
          <span style="flex: 1"></span>
          <button (click)="close()">{{ lang.t('snapshots.close') }}</button>
        </div>
      </div>
    </div>
  `,
})
export class SnapshotsComponent implements OnInit {
    tools = inject(ToolsService);
    lang = inject(LangService);
    snapshots = signal<SnapshotInfo[]>([]);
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
        this.tools.closeSnapshots();
    }

    async load() {
        try {
            this.snapshots.set(await invoke<SnapshotInfo[]>('list_snapshots'));
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        }
    }

    async create() {
        const name = window.prompt(this.lang.t('snapshots.createPrompt'), '');
        if (name === null) return;
        this.busy.set(true);
        try {
            const info = await invoke<SnapshotInfo>('create_snapshot', {name: name || ''});
            this.toast.success(this.lang.t('snapshots.created', {
                name: info.name, count: info.image_count,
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
            this.lang.t('snapshots.restore'),
            this.lang.t('snapshots.restoreConfirm', {name}),
            async () => {
                this.busy.set(true);
                try {
                    await invoke('restore_snapshot', {name});
                    this.toast.success(this.lang.t('snapshots.restored', {name}));
                } catch (e) {
                    this.toast.error(String(e).split('\n')[0]);
                } finally {
                    this.busy.set(false);
                }
            }
        );
    }

    remove(name: string) {
        this.confirm.ask(
            this.lang.t('snapshots.delete'),
            this.lang.t('snapshots.deleteConfirm', {name}),
            async () => {
                try {
                    await invoke('delete_snapshot', {name});
                    this.toast.success(this.lang.t('snapshots.deleted', {name}));
                    await this.load();
                } catch (e) {
                    this.toast.error(String(e).split('\n')[0]);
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