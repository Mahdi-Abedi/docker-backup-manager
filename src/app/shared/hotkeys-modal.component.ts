import {Component, HostListener, inject} from '@angular/core';
import {UiService} from '../core/ui.service';
import {LangService} from '../core/lang.service';

interface HotkeyRow {
    keys: string[];
    description: string;
}

@Component({
    selector: 'app-hotkeys-modal',
    standalone: true,
    template: `
        <div class="modal-overlay" (click)="close()">
            <div class="modal" style="width: 500px; max-width: 95vw" (click)="$event.stopPropagation()">
                <h2 style="display: flex; align-items: center; gap: 8px">
                    <span>⌨</span>
                    {{ lang.t('hotkeys.title') }}
                    <span style="flex: 1"></span>
                    <button class="icon-btn" (click)="close()" [attr.aria-label]="lang.t('common.close')"
                            [title]="lang.t('common.close')">✕
                    </button>
                </h2>

                <div style="display: flex; flex-direction: column; gap: 2px; margin-top: 12px">
                    @for (row of rows; track $index) {
                        <div style="display: flex; align-items: center; gap: 8px; padding: 8px 12px; border-radius: 6px"
                             [style.background]="$index % 2 === 0 ? 'var(--bg-subtle)' : 'transparent'">
                            <div style="display: flex; gap: 4px; flex-shrink: 0; min-width: 130px">
                                @for (k of row.keys; track $index; let last = $last) {
                                    <kbd style="padding: 3px 8px; background: var(--bg); border: 1px solid var(--border-strong); border-radius: 4px; font-size: 11px; font-family: 'Cascadia Code', Consolas, monospace; color: var(--fg); min-width: 24px; text-align: center">{{ k }}</kbd>
                                    @if (!last) {
                                        <span style="color: var(--fg-muted); font-size: 11px">+</span>
                                    }
                                }
                            </div>
                            <span style="flex: 1; font-size: 13px; color: var(--fg)">{{ row.description }}</span>
                        </div>
                    }
                </div>

                <div class="modal-actions">
                    <span style="flex: 1"></span>
                    <button class="btn-primary" (click)="close()">{{ lang.t('common.close') }}</button>
                </div>
            </div>
        </div>
    `,
})
export class HotkeysModalComponent {
    ui = inject(UiService);
    lang = inject(LangService);

    get rows(): HotkeyRow[] {
        return [
            {keys: ['Ctrl', 'K'], description: this.lang.t('hotkeys.cmdPalette')},
            {keys: ['Ctrl', 'S'], description: this.lang.t('hotkeys.saveAll')},
            {keys: ['Ctrl', 'R'], description: this.lang.t('hotkeys.refresh')},
            {keys: ['Ctrl', 'F'], description: this.lang.t('hotkeys.focusSearch')},
            {keys: ['Ctrl', 'E'], description: this.lang.t('hotkeys.exportSettings')},
            {keys: ['Delete'], description: this.lang.t('hotkeys.deleteSelected')},
            {keys: ['Escape'], description: this.lang.t('hotkeys.closeModal')},
            {keys: ['?'], description: this.lang.t('hotkeys.showThisModal')},
        ];
    }

    @HostListener('document:keydown.escape')
    onEscape() {
        this.close();
    }

    close() {
        this.ui.closeHotkeys();
    }
}