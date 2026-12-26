import {Component, input, output} from '@angular/core';

@Component({
    selector: 'app-empty-state',
    standalone: true,
    template: `
        <div class="empty-state">
            <div class="empty-icon">{{ icon() }}</div>
            <div class="empty-title">{{ title() }}</div>
            @if (hint()) {
                <div class="empty-hint">{{ hint() }}</div>
            }
            @if (actionLabel() && hasAction()) {
                <button class="btn btn-primary" (click)="action.emit()" style="margin-top: 8px">
                    {{ actionLabel() }}
                </button>
            }
        </div>
    `,
})
export class EmptyStateComponent {
    icon = input<string>('📦');
    title = input<string>('');
    hint = input<string>('');
    actionLabel = input<string>('');
    hasAction = input<boolean>(false);
    action = output<void>();
}