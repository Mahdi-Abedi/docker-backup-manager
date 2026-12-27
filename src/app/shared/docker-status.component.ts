import {Component, input, output} from '@angular/core';
import {LucideBox} from '@lucide/angular';

@Component({
    selector: 'app-docker-status',
    standalone: true,
    imports: [LucideBox],
    template: `
        <button class="icon-btn" style="position: relative; gap: 6px; padding: 0 8px"
                [title]="tooltip()"
                (click)="clicked.emit()">
      <span style="position: relative; display: inline-flex; align-items: center">
        <svg lucideBox [size]="16"></svg>
        <span [style]="'position: absolute; bottom: -1px; right: -1px; width: 7px; height: 7px; border-radius: 50%; border: 1.5px solid var(--bg); background: ' + (running() ? '#10b981' : '#ef4444')"></span>
      </span>
            @if (contextName()) {
                <span style="font-size: 10px; color: var(--fg-muted); max-width: 90px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap">
          {{ contextName() }}
        </span>
            }
        </button>
    `,
})
export class DockerStatusComponent {
    running = input<boolean | null>(null);
    contextName = input<string>('');
    tooltip = input<string>('');
    clicked = output<void>();
}