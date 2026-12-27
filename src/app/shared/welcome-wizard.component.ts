import {Component, HostListener, inject, signal} from '@angular/core';
import {invoke} from '@tauri-apps/api/core';
import {open} from '@tauri-apps/plugin-dialog';
import {LucideCheckCircle, LucideSave} from '@lucide/angular';
import {WelcomeService} from '../core/welcome.service';
import {LangService} from '../core/lang.service';
import {ToastService} from '../core/toast.service';
import {ActionsService} from '../core/actions.service';

@Component({
    selector: 'app-welcome-wizard',
    standalone: true,
    imports: [LucideSave, LucideCheckCircle],
    template: `
        <div class="modal-overlay" style="z-index: 4000" (click)="skip()">
            <div class="modal modal-welcome" style="width: 560px; max-width: 92vw" (click)="$event.stopPropagation()">
                <div style="text-align: center; margin-bottom: 24px">
                    <div style="font-size: 42px; margin-bottom: 8px">🐳</div>
                    <h2 style="margin: 0 0 6px 0; font-size: 20px">{{ lang.t('welcome.title') }}</h2>
                    <p style="margin: 0; color: var(--fg-muted); font-size: 13px">{{ lang.t('welcome.subtitle') }}</p>
                </div>

                <div style="display: flex; justify-content: center; gap: 8px; margin-bottom: 24px">
                    @for (i of [1, 2, 3]; track i) {
                        <div [style]="'width: 8px; height: 8px; border-radius: 50%; background: ' + (step() >= i ? 'var(--accent)' : 'var(--border-strong)')"></div>
                    }
                </div>

                @if (step() === 1) {
                    <div style="text-align: center; margin-bottom: 20px">
                        <div style="font-size: 32px; margin-bottom: 12px">📁</div>
                        <h3 style="margin: 0 0 8px 0">{{ lang.t('welcome.step1Title') }}</h3>
                        <p style="margin: 0 0 16px 0; color: var(--fg-muted); line-height: 1.6">{{ lang.t('welcome.step1Desc') }}</p>
                        <div style="background: var(--bg-subtle); border: 1px solid var(--border); border-radius: 8px; padding: 12px; text-align: start; margin-bottom: 12px">
                            <div style="font-size: 11px; color: var(--fg-muted); margin-bottom: 4px">{{ lang.t('welcome.currentDir') }}</div>
                            <code style="font-size: 12px; direction: ltr; display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap">
                                {{ currentDir() || '—' }}
                            </code>
                        </div>
                        <button class="btn btn-primary" (click)="pickDir()">📂 {{ lang.t('welcome.changeDir') }}</button>
                    </div>
                }

                @if (step() === 2) {
                    <div style="text-align: center; margin-bottom: 20px">
                        <div style="font-size: 32px; margin-bottom: 12px">💾</div>
                        <h3 style="margin: 0 0 8px 0">{{ lang.t('welcome.step2Title') }}</h3>
                        <p style="margin: 0 0 16px 0; color: var(--fg-muted); line-height: 1.6">{{ lang.t('welcome.step2Desc') }}</p>
                        <div style="background: var(--bg-subtle); border: 1px solid var(--border); border-radius: 8px; padding: 12px; text-align: start; margin-bottom: 12px">
                            <div style="font-size: 11px; color: var(--fg-muted); margin-bottom: 4px">Docker images
                                available
                            </div>
                            <code style="font-size: 13px; direction: ltr">{{ imageCount() }} image(s)</code>
                        </div>
                        <button class="btn btn-primary" (click)="doSave()" [disabled]="busy()">
                            <svg lucideSave [size]="14"></svg>
                            {{ busy() ? lang.t('toolbar.saving') : lang.t('welcome.step2Title') }}
                        </button>
                    </div>
                }

                @if (step() === 3) {
                    <div style="text-align: center; margin-bottom: 20px">
                        <svg lucideCheckCircle [size]="42" style="color: var(--success); margin-bottom: 12px"></svg>
                        <h3 style="margin: 0 0 8px 0">{{ lang.t('welcome.step3Title') }}</h3>
                        <p style="margin: 0; color: var(--fg-muted); line-height: 1.6">{{ lang.t('welcome.step3Desc') }}</p>
                    </div>
                }

                <div class="modal-actions" style="justify-content: space-between">
                    <button class="btn btn-secondary" (click)="skip()">{{ lang.t('welcome.skip') }}</button>
                    <div style="display: flex; gap: 8px">
                        @if (step() > 1) {
                            <button class="btn btn-secondary" (click)="prev()">{{ lang.t('welcome.back') }}</button>
                        }
                        @if (step() < 3) {
                            <button class="btn btn-primary" (click)="next()">{{ lang.t('welcome.next') }}</button>
                        } @else {
                            <button class="btn btn-primary" (click)="finish()">{{ lang.t('welcome.finish') }}</button>
                        }
                    </div>
                </div>
            </div>
        </div>
    `,
})
export class WelcomeWizardComponent {
    welcome = inject(WelcomeService);
    lang = inject(LangService);
    step = signal(1);
    currentDir = signal('');
    imageCount = signal(0);
    busy = signal(false);
    private toast = inject(ToastService);
    private actions = inject(ActionsService);

    constructor() {
        this.load();
    }

    async load() {
        try {
            const s = await invoke<{ backup_dir: string }>('get_settings');
            this.currentDir.set(s.backup_dir || '');
        } catch {
        }
        try {
            const imgs = await invoke<any[]>('list_images');
            this.imageCount.set(imgs.length);
        } catch {
        }
    }

    @HostListener('document:keydown.escape')
    onEscape() {
        this.skip();
    }

    skip() {
        this.welcome.close();
    }

    finish() {
        this.welcome.close();
    }

    next() {
        if (this.step() < 3) this.step.set(this.step() + 1);
    }

    prev() {
        if (this.step() > 1) this.step.set(this.step() - 1);
    }

    async pickDir() {
        const dir = await open({directory: true});
        if (dir && typeof dir === 'string') {
            try {
                const s = await invoke<any>('get_settings');
                s.backup_dir = dir;
                await invoke('update_settings', {settings: s});
                this.currentDir.set(dir);
                this.toast.success('Backup directory updated');
            } catch (e) {
                this.toast.error(String(e).split('\n')[0]);
            }
        }
    }

    async doSave() {
        this.busy.set(true);
        try {
            const r = await invoke<{ saved: number; skipped: number; failed: number }>('save_all_images', {});
            this.toast.success(`Saved: ${r.saved}, Skipped: ${r.skipped}, Failed: ${r.failed}`);
            this.actions.emit('refresh');
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        } finally {
            this.busy.set(false);
        }
    }
}