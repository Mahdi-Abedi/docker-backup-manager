import {Component, HostListener, inject, signal} from '@angular/core';
import {invoke} from '@tauri-apps/api/core';
import {LucideListChecks} from '@lucide/angular';
import {AdvancedService} from './advanced.service';
import {LangService} from '../../core/lang.service';
import {ToastService} from '../../core/toast.service';
import {HelpBtnComponent} from '../../shared/help-btn.component';

interface SearchHit {
    file_name: string;
    file_path: string;
    matched_images: string[];
}

@Component({
    selector: 'app-layer-search',
    standalone: true,
    imports: [LucideListChecks, HelpBtnComponent],
    template: `
    <div class="modal-overlay" (click)="close()">
      <div class="modal modal-deep-search" (click)="$event.stopPropagation()">
          <h2 style="display: flex; align-items: center; gap: 8px">
              <svg lucideListChecks [size]="18"></svg>
          {{ lang.t('layerSearch.title') }}
              <app-help-btn section="layerSearch"/>
          </h2>

        <div class="form-group">
          <div style="display: flex; gap: 8px">
            <input class="text-input" dir="ltr"
                   [value]="query()"
                   (input)="query.set($any($event.target).value)"
                   (keydown.enter)="run()"
                   [placeholder]="lang.t('layerSearch.placeholder')"
                   autofocus style="flex: 1"/>
            <button class="btn-primary" (click)="run()" [disabled]="!query().trim() || searching()">
              {{ searching() ? lang.t('layerSearch.searching') : lang.t('layerSearch.search') }}
            </button>
          </div>
        </div>

        @if (done() && results().length === 0) {
          <div class="empty-state">
            <div class="empty-title">{{ lang.t('layerSearch.noResults') }}</div>
          </div>
        }

        @if (results().length > 0) {
          <div class="deep-search-list">
            @for (hit of results(); track hit.file_name) {
              <div class="deep-search-hit">
                <div class="deep-search-header">
                  <code class="ltr-cell">{{ hit.file_name }}</code>
                  <button class="mini-btn" (click)="openLocation(hit.file_path)"
                          [title]="lang.t('common.showInFolder')">📂</button>
                </div>
                @if (hit.matched_images.length > 0) {
                  <div class="deep-search-meta">
                    <span class="badge badge-image">{{ hit.matched_images.slice(0, 3).join(', ') }}</span>
                  </div>
                }
              </div>
            }
          </div>
        }

        <div class="modal-actions">
          <span style="flex: 1"></span>
          <button (click)="close()">{{ lang.t('layerSearch.close') }}</button>
        </div>
      </div>
    </div>
  `,
})
export class LayerSearchComponent {
    advanced = inject(AdvancedService);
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
        this.advanced.closeLayerSearch();
    }

    async run() {
        if (!this.query().trim()) return;
        this.searching.set(true);
        this.done.set(false);
        try {
            const r = await invoke<SearchHit[]>('search_backups_by_layer', {layerId: this.query().trim()});
            this.results.set(r);
            this.done.set(true);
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