import {Component, HostListener, inject, OnInit, signal} from '@angular/core';
import {invoke} from '@tauri-apps/api/core';
import {LangService} from '../../core/lang.service';
import {ToastService} from '../../core/toast.service';
import {UiService} from '../../core/ui.service';
import {SelectionService} from '../../core/selection.service';
import {HelpBtnComponent} from '../../shared/help-btn.component';

interface Profile {
    name: string;
    images: string[];
    created_at: string;
}

interface ImageInfo {
    repository: string;
    tag: string;
}

@Component({
    selector: 'app-profiles',
    standalone: true,
    imports: [HelpBtnComponent],
    template: `
        <div class="modal-overlay" (click)="close()">
            <div class="modal modal-profiles" (click)="$event.stopPropagation()">
                <h2 style="display: flex; align-items: center; gap: 8px">
                    📁 {{ lang.t('profiles.title') }}
                    <app-help-btn section="profiles"/>
                </h2>


                @if (profiles().length === 0) {
                    <div class="preview-empty">{{ lang.t('profiles.empty') }}</div>
                } @else {
                    <div class="profile-list">
                        @for (p of profiles(); track p.name) {
                            <div class="profile-row">
                                <span class="profile-name">{{ p.name }}</span>
                                <span class="profile-count">({{ p.images.length }})</span>
                                <span style="flex: 1"></span>
                                <button class="mini-btn" (click)="apply(p)">{{ lang.t('profiles.apply') }}</button>
                                <button class="mini-btn danger" (click)="remove(p.name)">{{ lang.t('profiles.delete') }}</button>
                            </div>
                        }
                    </div>
                }

                <div class="profile-new">
                    <input class="text-input" style="flex: 1"
                           [value]="newName()"
                           (input)="newName.set($any($event.target).value)"
                           [placeholder]="lang.t('profiles.newProfilePlaceholder')"/>
                    <button class="btn-primary" (click)="saveCurrent()" [disabled]="!newName().trim()">
                        {{ lang.t('profiles.saveCurrent') }}
                    </button>
                </div>

                <div class="modal-actions">
                    <span style="flex: 1"></span>
                    <button (click)="close()">{{ lang.t('profiles.close') }}</button>
                </div>
            </div>
        </div>
    `,
})
export class ProfilesComponent implements OnInit {
    lang = inject(LangService);
    profiles = signal<Profile[]>([]);
    newName = signal('');
    private toast = inject(ToastService);
    private ui = inject(UiService);
    private selectionSvc = inject(SelectionService);

    async ngOnInit() {
        await this.load();
    }

    @HostListener('document:keydown.escape')
    onEscape() {
        this.close();
    }

    close() {
        this.ui.showProfiles.set(false);
    }

    async load() {
        try {
            this.profiles.set(await invoke<Profile[]>('list_profiles'));
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        }
    }

    async apply(p: Profile) {
        try {
            const images = await invoke<ImageInfo[]>('list_images');
            const validKeys = new Set(images.map(i => `${i.repository}:${i.tag}`));
            const clean = p.images.filter(k => validKeys.has(k));
            this.selectionSvc.setImageSelection(clean);
            this.toast.success(this.lang.t('profiles.applied', {
                name: p.name, count: clean.length,
            }));
            this.close();
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        }
    }

    async remove(name: string) {
        try {
            await invoke('delete_profile', {name});
            this.toast.success(this.lang.t('profiles.deleted', {name}));
            await this.load();
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        }
    }

    async saveCurrent() {
        if (!this.newName().trim()) return;
        const sel = Array.from(this.selectionSvc.selectedImages());
        if (sel.length === 0) {
            this.toast.warn(this.lang.t('profiles.noSelection'));
            return;
        }
        try {
            await invoke('save_profile', {
                name: this.newName().trim(),
                images: sel,
            });
            this.toast.success(this.lang.t('profiles.saved', {name: this.newName().trim()}));
            this.newName.set('');
            await this.load();
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        }
    }
}