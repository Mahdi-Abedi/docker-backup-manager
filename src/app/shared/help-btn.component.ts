import {Component, inject, input} from '@angular/core';
import {UiService} from '../core/ui.service';
import {LangService} from '../core/lang.service';

@Component({
    selector: 'app-help-btn',
    standalone: true,
    host: {
        'style': 'margin-inline-start: auto; display: inline-flex; align-items: center;'
    },
    styles: [`
    button {
      width: 24px;
      height: 24px;
      padding: 0;
      border-radius: 50%;
      border: 1px solid var(--border-strong);
      background: transparent;
      color: var(--fg-muted);
      cursor: pointer;
      font-size: 12px;
      font-weight: 700;
      font-family: inherit;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      transition: background 0.15s, color 0.15s, border-color 0.15s;
      line-height: 1;
    }
    button:hover {
      background: var(--bg-subtle);
      color: var(--fg);
      border-color: var(--fg-muted);
    }
  `],
    template: `
        <button (click)="open()" [title]="lang.t('help.title')">?</button>
    `,
})
export class HelpBtnComponent {
    section = input<string>('getting-started');
    lang = inject(LangService);
    private ui = inject(UiService);

    open() {
        this.ui.openHelp(this.section());
    }
}