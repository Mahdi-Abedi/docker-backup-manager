import {Component, HostListener, inject, OnInit, signal} from '@angular/core';
import {invoke} from '@tauri-apps/api/core';
import {LucideCloudDownload, LucidePackage, LucideRefreshCw} from '@lucide/angular';
import {ToolsService} from './tools.service';
import {LangService} from '../../core/lang.service';
import {ToastService} from '../../core/toast.service';
import {ConfirmService} from '../../core/confirm.service';
import {SelectionService} from '../../core/selection.service';
import {LogsService} from '../../core/logs.service';
import {HelpBtnComponent} from '../../shared/help-btn.component';

interface RegistryStatus {
    running: boolean;
    port: number;
    container_name: string;
}

interface RegistryImage {
    repository: string;
    tags: string[];
    size_mb: number;
}

@Component({
    selector: 'app-registry',
    standalone: true,
    imports: [LucidePackage, LucideRefreshCw, LucideCloudDownload, HelpBtnComponent],
    template: `
        <div class="modal-overlay" (click)="close()">
            <div class="modal modal-registry" (click)="$event.stopPropagation()">
                <h2 style="display: flex; align-items: center; gap: 8px">
                    <svg lucidePackage [size]="18"></svg>
                    {{ lang.t('registry.title') }}
                    <app-help-btn section="registry"/>
                </h2>

                <div class="registry-status-row">
          <span class="registry-status" [class.running]="status()?.running" [class.stopped]="!status()?.running">
            @if (status()?.running) {
                ✓ {{ lang.t('registry.running') }}
            } @else {
                ✗ {{ lang.t('registry.notRunning') }}
            }
          </span>
                    <span class="muted">:{{ status()?.port || 5000 }}</span>
                    <span style="flex: 1"></span>
                    @if (!status()?.running) {
                        <button class="btn btn-primary" (click)="start()">
                            <svg lucidePackage [size]="14"></svg> {{ lang.t('registry.start') }}
                        </button>
                    } @else {
                        <button class="btn btn-secondary" (click)="stop()">{{ lang.t('registry.stop') }}</button>
                    }
                    <button class="btn btn-secondary" (click)="refreshImages()"
                            [disabled]="!status()?.running || loading()">
                        <svg lucideRefreshCw [size]="14"></svg>
                    </button>
                </div>

                @if (status()?.running) {
                    <div class="registry-push-row">
                        <button class="btn btn-secondary" (click)="pushSelected()"
                                [disabled]="selection.images() === 0 || pushing()">
                            <svg lucideCloudDownload [size]="14"></svg>
                            {{ lang.t('registry.push') }} ({{ selection.images() }})
                        </button>
                        <span class="muted">{{ lang.t('registry.pushHint') }}</span>
                    </div>

                    @if (images().length === 0) {
                        <div class="preview-empty">{{ lang.t('registry.empty') }}</div>
                    } @else {
                        <div class="registry-list">
                            @for (img of images(); track img.repository) {
                                <div class="registry-item">
                                    <div class="registry-item-info">
                                        <code class="ltr-cell">{{ img.repository }}</code>
                                        <span class="muted" style="margin-inline-start: 8px">
                      {{ img.size_mb.toFixed(1) }} MB
                    </span>
                                    </div>
                                    <div class="registry-tags">
                                        @for (tag of img.tags; track tag) {
                                            <div class="registry-tag-row">
                                                <span class="tag-badge">{{ tag }}</span>
                                                <button class="mini-btn" (click)="pullFromRegistry(img.repository, tag)"
                                                        [title]="lang.t('registry.pull')">📥</button>
                                                <button class="mini-btn danger" (click)="deleteFromRegistry(img.repository, tag)"
                                                        [title]="lang.t('registry.delete')">🗑</button>
                                            </div>
                                        }
                                    </div>
                                </div>
                            }
                        </div>
                    }
                }

                <div class="modal-actions">
                    <span style="flex: 1"></span>
                    <button (click)="close()">{{ lang.t('registry.close') }}</button>
                </div>
            </div>
        </div>
    `,
})
export class RegistryComponent implements OnInit {
    lang = inject(LangService);
    selection = inject(SelectionService);
    status = signal<RegistryStatus | null>(null);
    images = signal<RegistryImage[]>([]);
    loading = signal(false);
    pushing = signal(false);
    private tools = inject(ToolsService);
    private toast = inject(ToastService);
    private confirm = inject(ConfirmService);
    private logs = inject(LogsService);

    async ngOnInit() {
        await this.refreshStatus();
        if (this.status()?.running) await this.refreshImages();
    }

    @HostListener('document:keydown.escape')
    onEscape() {
        this.close();
    }

    close() {
        this.tools.closeRegistry();
    }

    async refreshStatus() {
        try {
            this.status.set(await invoke<RegistryStatus>('local_registry_status'));
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        }
    }

    async refreshImages() {
        this.loading.set(true);
        try {
            this.images.set(await invoke<RegistryImage[]>('list_local_registry_images'));
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        } finally {
            this.loading.set(false);
        }
    }

    async start() {
        try {
            this.status.set(await invoke<RegistryStatus>('start_local_registry'));
            this.toast.success(this.lang.t('registry.started'));
            await this.refreshImages();
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        }
    }

    async stop() {
        try {
            await invoke('stop_local_registry');
            await this.refreshStatus();
            this.toast.success(this.lang.t('registry.stopped'));
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        }
    }

    async pushSelected() {
        const sel = Array.from(this.selection.selectedImages());
        if (sel.length === 0) {
            this.toast.warn(this.lang.t('registry.noSelection'));
            return;
        }
        this.pushing.set(true);
        let ok = 0;
        for (const img of sel) {
            try {
                await invoke('push_image_to_local_registry', {image: img});
                ok++;
            } catch (e) {
                this.logs.add('error', this.lang.t('log.pushFailed', {
                    image: img, error: String(e).split('\n')[0],
                }));
            }
        }
        this.pushing.set(false);
        this.toast.success(this.lang.t('registry.pushed', {count: ok}));
        await this.refreshImages();
    }

    async pullFromRegistry(repository: string, tag: string) {
        try {
            await invoke('pull_image_from_local_registry', {repository, tag});
            this.toast.success(this.lang.t('registry.pulled', {repo: repository, tag}));
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        }
    }

    deleteFromRegistry(repository: string, tag: string) {
        this.confirm.ask(
            this.lang.t('registry.deleteTitle'),
            this.lang.t('registry.deleteConfirm', {repo: repository, tag}),
            async () => {
                try {
                    await invoke('delete_image_from_local_registry', {repository, tag});
                    this.toast.success(this.lang.t('registry.deleted', {repo: repository, tag}));
                    await this.refreshImages();
                } catch (e) {
                    this.toast.error(String(e).split('\n')[0]);
                }
            }
        );
    }
}