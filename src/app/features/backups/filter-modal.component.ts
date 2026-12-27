import {Component, HostListener, inject} from '@angular/core';
import {LucideFilter} from '@lucide/angular';
import {BackupFilters, FilterService} from '../../core/filter.service';
import {LangService} from '../../core/lang.service';
import {HelpBtnComponent} from '../../shared/help-btn.component';

@Component({
    selector: 'app-filter-modal',
    standalone: true,
    imports: [LucideFilter, HelpBtnComponent],
    template: `
    <div class="modal-overlay" (click)="close()">
      <div class="modal modal-filter" (click)="$event.stopPropagation()">
          <h2 style="display: flex; align-items: center; gap: 8px">
              <svg lucideFilter [size]="18"></svg>
          {{ lang.t('filter.title') }}
              <app-help-btn section="filter" />
          </h2>

        <div class="filter-grid">
          <div class="filter-row">
            <div class="settings-label-title">{{ lang.t('backupKind.title') }}</div>
            <div class="filter-toggle-group">
              <button [class]="f.kind === 'all' ? 'btn btn-primary mini' : 'btn btn-secondary mini'"
                      (click)="patch({ kind: 'all' })">{{ lang.t('backupKind.all') }}</button>
              <button [class]="f.kind === 'image' ? 'btn btn-primary mini' : 'btn btn-secondary mini'"
                      (click)="patch({ kind: 'image' })">{{ lang.t('backupKind.image') }}</button>
              <button [class]="f.kind === 'volume' ? 'btn btn-primary mini' : 'btn btn-secondary mini'"
                      (click)="patch({ kind: 'volume' })">{{ lang.t('backupKind.volume') }}</button>
            </div>
          </div>

          <div class="filter-row">
            <div class="settings-label-title">{{ lang.t('filter.encrypted') }}</div>
            <div class="filter-toggle-group">
              <button [class]="f.encrypted === null ? 'btn btn-primary mini' : 'btn btn-secondary mini'"
                      (click)="patch({ encrypted: null })">{{ lang.t('filter.all') }}</button>
              <button [class]="f.encrypted === true ? 'btn btn-primary mini' : 'btn btn-secondary mini'"
                      (click)="patch({ encrypted: true })">{{ lang.t('filter.encrypted') }}</button>
              <button [class]="f.encrypted === false ? 'btn btn-primary mini' : 'btn btn-secondary mini'"
                      (click)="patch({ encrypted: false })">{{ lang.t('filter.unencrypted') }}</button>
            </div>
          </div>

          <div class="filter-row">
            <label style="display: flex; align-items: center; gap: 8px">
              <button type="button" class="toggle" [class.on]="f.favorites"
                      (click)="patch({ favorites: !f.favorites })"></button>
              <span>{{ lang.t('filter.favorites') }}</span>
            </label>
          </div>
          <div class="filter-row">
            <label style="display: flex; align-items: center; gap: 8px">
              <button type="button" class="toggle" [class.on]="f.split"
                      (click)="patch({ split: !f.split })"></button>
              <span>{{ lang.t('filter.split') }}</span>
            </label>
          </div>
          <div class="filter-row">
            <label style="display: flex; align-items: center; gap: 8px">
              <button type="button" class="toggle" [class.on]="f.withNotes"
                      (click)="patch({ withNotes: !f.withNotes })"></button>
              <span>{{ lang.t('filter.withNotes') }}</span>
            </label>
          </div>
          <div class="filter-row">
            <label style="display: flex; align-items: center; gap: 8px">
              <button type="button" class="toggle" [class.on]="f.withTags"
                      (click)="patch({ withTags: !f.withTags })"></button>
              <span>{{ lang.t('filter.withTags') }}</span>
            </label>
          </div>
          <div class="filter-row">
            <label style="display: flex; align-items: center; gap: 8px">
              <button type="button" class="toggle" [class.on]="f.large"
                      (click)="patch({ large: !f.large })"></button>
              <span>{{ lang.t('filter.large') }}</span>
            </label>
          </div>
          <div class="filter-row">
            <label style="display: flex; align-items: center; gap: 8px">
              <button type="button" class="toggle" [class.on]="f.old"
                      (click)="patch({ old: !f.old })"></button>
              <span>{{ lang.t('filter.old') }}</span>
            </label>
          </div>
          <div class="filter-row">
            <label style="display: flex; align-items: center; gap: 8px">
              <button type="button" class="toggle" [class.on]="f.recent"
                      (click)="patch({ recent: !f.recent })"></button>
              <span>{{ lang.t('filter.recent') }}</span>
            </label>
          </div>
          <div class="filter-row">
            <label style="display: flex; align-items: center; gap: 8px">
              <button type="button" class="toggle" [class.on]="f.unvalidated"
                      (click)="patch({ unvalidated: !f.unvalidated })"></button>
              <span>{{ lang.t('filter.unvalidated') }}</span>
            </label>
          </div>
          <div class="filter-row">
            <label style="display: flex; align-items: center; gap: 8px">
              <button type="button" class="toggle" [class.on]="f.corrupted"
                      (click)="patch({ corrupted: !f.corrupted })"></button>
              <span>{{ lang.t('filter.corrupted') }}</span>
            </label>
          </div>
        </div>

        <div class="modal-actions">
          <button class="btn-secondary" (click)="clear()" [disabled]="filter.activeCount() === 0">
            {{ lang.t('filter.clear') }}
          </button>
          <span style="flex: 1"></span>
          <button class="btn-primary" (click)="close()">{{ lang.t('common.close') }}</button>
        </div>
      </div>
    </div>
  `,
})
export class FilterModalComponent {
    filter = inject(FilterService);
    lang = inject(LangService);

    get f(): BackupFilters {
        return this.filter.filters();
    }

    patch(p: Partial<BackupFilters>) {
        this.filter.filters.update(cur => ({...cur, ...p}));
    }

    clear() {
        this.filter.clear();
    }

    @HostListener('document:keydown.escape')
    onEscape() {
        this.close();
    }

    close() {
        this.filter.close();
    }
}