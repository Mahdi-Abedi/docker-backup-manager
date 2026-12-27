import {Component, HostListener, inject, signal} from '@angular/core';
import {invoke} from '@tauri-apps/api/core';
import {open} from '@tauri-apps/plugin-dialog';
import {LucideGitCompare} from '@lucide/angular';
import {AnalysisService} from './analysis.service';
import {LangService} from '../../core/lang.service';
import {ToastService} from '../../core/toast.service';
import {HelpBtnComponent} from '../../shared/help-btn.component';

interface BackupComparison {
    file1_name: string;
    file2_name: string;
    same_image_id: boolean;
    same_tags: boolean;
    size_diff_mb: number;
    image_count_1: number;
    image_count_2: number;
    tags_only_in_1: string[];
    tags_only_in_2: string[];
    tags_in_both: string[];
    id1: string;
    id2: string;
    notes1: string;
    notes2: string;
}

@Component({
    selector: 'app-compare-two',
    standalone: true,
    imports: [LucideGitCompare, HelpBtnComponent],
    template: `
    <div class="modal-overlay" (click)="close()">
      <div class="modal modal-compare-two" (click)="$event.stopPropagation()">
          <h2 style="display: flex; align-items: center; gap: 8px">
              <svg lucideGitCompare [size]="18"></svg>
              {{ lang.t('compareTwo.title') }}
              <app-help-btn section="compareTwo" />
          </h2>

        @if (!result()) {
          <div class="form-group">
            <label>{{ lang.t('compareTwo.pickFile1') }}</label>
            <div style="display: flex; gap: 8px">
              <input class="text-input" [value]="file1()" readonly dir="ltr" style="flex: 1"/>
              <button class="btn btn-secondary" (click)="pick1()">{{ lang.t('compareTwo.select') }}</button>
            </div>
          </div>
          <div class="form-group">
            <label>{{ lang.t('compareTwo.pickFile2') }}</label>
            <div style="display: flex; gap: 8px">
              <input class="text-input" [value]="file2()" readonly dir="ltr" style="flex: 1"/>
              <button class="btn btn-secondary" (click)="pick2()">{{ lang.t('compareTwo.select') }}</button>
            </div>
          </div>
          <div class="modal-actions">
            <span style="flex: 1"></span>
            <button (click)="close()">{{ lang.t('preview.cancel') }}</button>
            <button class="btn-primary" (click)="run()" [disabled]="!file1() || !file2() || busy()">
              {{ busy() ? lang.t('toolbar.loading') : lang.t('compareTwo.open') }}
            </button>
          </div>
        } @else if (result(); as r) {
          <div class="compare-section">
            <h3 [class.compare-common-title]="r.same_image_id" [class.compare-missing-title]="!r.same_image_id">
              {{ r.same_image_id ? lang.t('compareTwo.sameImage') : lang.t('compareTwo.differentImage') }}
            </h3>
            <div class="compare-item">
              <code>{{ r.file1_name }}</code> → <code>{{ r.id1.slice(0, 12) || '—' }}</code>
            </div>
            <div class="compare-item">
              <code>{{ r.file2_name }}</code> → <code>{{ r.id2.slice(0, 12) || '—' }}</code>
            </div>
          </div>

          <div class="compare-section">
            <h3 [class.compare-common-title]="r.same_tags" [class.compare-missing-title]="!r.same_tags">
              {{ r.same_tags ? lang.t('compareTwo.sameTags') : lang.t('compareTwo.differentTags') }}
            </h3>
            <div class="compare-item">
              <span>📏</span> {{ lang.t('compareTwo.sizeDiff', { size: r.size_diff_mb.toFixed(1) }) }}
            </div>
            <div class="compare-item">
              <span>🐳</span> {{ lang.t('compareTwo.imageCount1', { count: r.image_count_1 }) }}
            </div>
            <div class="compare-item">
              <span>🐳</span> {{ lang.t('compareTwo.imageCount2', { count: r.image_count_2 }) }}
            </div>
          </div>

          @if (r.tags_in_both.length > 0) {
            <div class="compare-section">
              <h3 class="compare-common-title">✓ {{ lang.t('compareTwo.tagsInBoth') }} ({{ r.tags_in_both.length }})</h3>
              <div class="compare-list">
                @for (tag of r.tags_in_both; track tag) {
                  <div class="compare-item"><code>{{ tag }}</code></div>
                }
              </div>
            </div>
          }

          @if (r.tags_only_in_1.length > 0) {
            <div class="compare-section">
              <h3 class="compare-missing-title">✗ {{ lang.t('compareTwo.tagsOnlyIn1') }} ({{ r.tags_only_in_1.length }})</h3>
              <div class="compare-list">
                @for (tag of r.tags_only_in_1; track tag) {
                  <div class="compare-item missing"><code>{{ tag }}</code></div>
                }
              </div>
            </div>
          }

          @if (r.tags_only_in_2.length > 0) {
            <div class="compare-section">
              <h3 class="compare-extra-title">➕ {{ lang.t('compareTwo.tagsOnlyIn2') }} ({{ r.tags_only_in_2.length }})</h3>
              <div class="compare-list">
                @for (tag of r.tags_only_in_2; track tag) {
                  <div class="compare-item extra"><code>{{ tag }}</code></div>
                }
              </div>
            </div>
          }

          @if (r.notes1 || r.notes2) {
            <div class="compare-section">
              <h3>{{ lang.t('compareTwo.notes1') }}</h3>
              <div class="compare-item">{{ r.notes1 || lang.t('compareTwo.noNotes') }}</div>
              <h3 style="margin-top: 8px">{{ lang.t('compareTwo.notes2') }}</h3>
              <div class="compare-item">{{ r.notes2 || lang.t('compareTwo.noNotes') }}</div>
            </div>
          }

          <div class="modal-actions">
            <button (click)="result.set(null)">{{ lang.t('compareTwo.back') }}</button>
            <span style="flex: 1"></span>
            <button (click)="close()">{{ lang.t('compareTwo.close') }}</button>
          </div>
        }
      </div>
    </div>
  `,
})
export class CompareTwoComponent {
    analysis = inject(AnalysisService);
    lang = inject(LangService);
    file1 = signal('');
    file2 = signal('');
    result = signal<BackupComparison | null>(null);
    busy = signal(false);
    private toast = inject(ToastService);

    @HostListener('document:keydown.escape')
    onEscape() {
        this.close();
    }

    close() {
        this.analysis.closeCompareTwo();
    }

    async pick1() {
        const p = await open({
            multiple: false,
            filters: [{name: 'Backup', extensions: ['tar', 'gz', 'zst', 'enc']}],
        });
        if (p && typeof p === 'string') this.file1.set(p);
    }

    async pick2() {
        const p = await open({
            multiple: false,
            filters: [{name: 'Backup', extensions: ['tar', 'gz', 'zst', 'enc']}],
        });
        if (p && typeof p === 'string') this.file2.set(p);
    }

    async run() {
        if (!this.file1() || !this.file2()) {
            this.toast.warn(this.lang.t('compareTwo.selectBoth'));
            return;
        }
        const n1 = this.file1().split(/[\\/]/).pop() || '';
        const n2 = this.file2().split(/[\\/]/).pop() || '';
        if (n1.startsWith('volume_') || n2.startsWith('volume_')) {
            this.toast.warn(this.lang.t('compareTwo.noVolume'));
            return;
        }
        this.busy.set(true);
        try {
            const r = await invoke<BackupComparison>('compare_two_backups', {
                file1: this.file1(),
                file2: this.file2(),
            });
            this.result.set(r);
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        } finally {
            this.busy.set(false);
        }
    }
}