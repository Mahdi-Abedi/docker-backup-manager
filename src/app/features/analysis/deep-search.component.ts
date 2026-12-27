import {Component, HostListener, inject, signal} from '@angular/core';
import {invoke} from '@tauri-apps/api/core';
import {LucideSearch} from '@lucide/angular';
import {AnalysisService} from './analysis.service';
import {LangService} from '../../core/lang.service';
import {ToastService} from '../../core/toast.service';
import {HelpBtnComponent} from '../../shared/help-btn.component';

interface SearchHit {
    file_name: string;
    file_path: string;
    matched_images: string[];
    match_in_notes: boolean;
    match_in_tags: boolean;
    match_in_filename: boolean;
}

@Component({
    selector: 'app-deep-search',
    standalone: true,
    imports: [LucideSearch, HelpBtnComponent],
    template: `
    <div class="modal-overlay" (click)="close()">
      <div class="modal modal-deep-search" (click)="$event.stopPropagation()">
          <h2 style="display: flex; align-items: center; gap: 8px">
              <svg lucideSearch [size]="18"></svg>
          {{ lang.t('deepSearch.title') }}
              <app-help-btn section="deepSearch"/>
          </h2>

        <div class="form-group">
          <div style="display: flex; gap: 8px">
            <input class="text-input" type="text"
                   [value]="query()"
                   (input)="query.set($any($event.target).value)"
                   (keydown.enter)="run()"
                   [placeholder]="lang.t('deepSearch.placeholder')"
                   autofocus style="flex: 1"/>
            <button class="btn-primary" (click)="run()" [disabled]="!query().trim() || searching()">
              {{ searching() ? lang.t('deepSearch.searching') : lang.t('deepSearch.search') }}
            </button>
          </div>
        </div>

        @if (done() && results().length === 0) {
          <div class="empty-state">
            <div class="empty-title">{{ lang.t('deepSearch.noResults') }}</div>
          </div>
        }

        @if (results().length > 0) {
          <div class="settings-label-desc" style="margin-bottom: 8px">
            {{ lang.t('deepSearch.results', { count: results().length }) }}
          </div>
          <div class="deep-search-list">
            @for (hit of results(); track hit.file_name) {
              <div class="deep-search-hit">
                <div class="deep-search-header">
                  <code class="ltr-cell">{{ hit.file_name }}</code>
                  <div class="deep-search-actions">
                    <button class="mini-btn" (click)="openLocation(hit.file_path)"
                            [title]="lang.t('common.showInFolder')">📂</button>
                  </div>
                </div>
                <div class="deep-search-meta">
                  @if (hit.match_in_notes) { <span class="badge badge-notes">{{ lang.t('deepSearch.matchInNotes') }}</span> }
                  @if (hit.match_in_tags) { <span class="badge badge-tags">{{ lang.t('deepSearch.matchInTags') }}</span> }
                  @if (hit.match_in_filename) { <span class="badge badge-filename">{{ lang.t('deepSearch.matchInFilename') }}</span> }
                  @if (hit.matched_images.length > 0) {
                    <span class="badge badge-image">{{ lang.t('deepSearch.matchInImages') }}: {{ hit.matched_images.join(', ') }}</span>
                  }
                </div>
              </div>
            }
          </div>
        }

        <div class="modal-actions">
          <span style="flex: 1"></span>
          <button (click)="close()">{{ lang.t('deepSearch.close') }}</button>
        </div>
      </div>
    </div>
  `,
})
export class DeepSearchComponent {
    analysis = inject(AnalysisService);
    lang = inject(LangService);
    query = signal('');
    results = signal<SearchHit[]>([]);
    searching = signal(false);
    done = signal(false);
    private toast = inject(ToastService);

    @HostListener('document:keydown.escape')
    onEscape() {
        this.close();
    }

    close() {
        this.analysis.closeDeepSearch();
    }

    async run() {
        if (!this.query().trim()) return;
        this.searching.set(true);
        this.done.set(false);
        try {
            const r = await invoke<SearchHit[]>('search_in_backups', {query: this.query()});
            this.results.set(r);
            this.done.set(true);
            if (r.length === 0) this.toast.info(this.lang.t('deepSearch.noResults'));
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        } finally {
            this.searching.set(false);
        }
    }

    async openLocation(path: string) {
        try {
            await invoke('open_file_location', {path});
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        }
    }
}