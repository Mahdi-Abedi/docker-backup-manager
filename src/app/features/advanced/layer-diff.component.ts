import {Component, HostListener, inject, signal} from '@angular/core';
import {invoke} from '@tauri-apps/api/core';
import {open} from '@tauri-apps/plugin-dialog';
import {LucideGitBranch} from '@lucide/angular';
import {AdvancedService} from './advanced.service';
import {LangService} from '../../core/lang.service';
import {ToastService} from '../../core/toast.service';
import {HelpBtnComponent} from '../../shared/help-btn.component';

interface LayerDiffResult {
    file1_name: string;
    file2_name: string;
    layers_only_in_1: string[];
    layers_only_in_2: string[];
    layers_in_both: string[];
}

@Component({
    selector: 'app-layer-diff',
    standalone: true,
    imports: [LucideGitBranch, HelpBtnComponent],
    template: `
    <div class="modal-overlay" (click)="close()">
      <div class="modal modal-compare-two" (click)="$event.stopPropagation()">
          <h2 style="display: flex; align-items: center; gap: 8px">
              <svg lucideGitBranch [size]="18"></svg>
          {{ lang.t('layerDiff.title') }}
              <app-help-btn section="layerDiff" />
          </h2>

        @if (!result()) {
          <p class="confirm-message" style="margin-bottom: 12px">{{ lang.t('layerDiff.hint') }}</p>
          <div class="form-group">
            <label>{{ lang.t('layerDiff.firstFile') }}</label>
            <div style="display: flex; gap: 8px">
              <input class="text-input" [value]="file1()" readonly dir="ltr" style="flex: 1"/>
              <button class="btn btn-secondary" (click)="pick1()">{{ lang.t('layerDiff.select') }}</button>
            </div>
          </div>
          <div class="form-group">
            <label>{{ lang.t('layerDiff.secondFile') }}</label>
            <div style="display: flex; gap: 8px">
              <input class="text-input" [value]="file2()" readonly dir="ltr" style="flex: 1"/>
              <button class="btn btn-secondary" (click)="pick2()">{{ lang.t('layerDiff.select') }}</button>
            </div>
          </div>
          <div class="modal-actions">
            <span style="flex: 1"></span>
            <button (click)="close()">{{ lang.t('common.cancel') }}</button>
            <button class="btn-primary" (click)="run()" [disabled]="!file1() || !file2() || busy()">
              {{ lang.t('layerDiff.compare') }}
            </button>
          </div>
        } @else if (result(); as r) {
          <div class="compare-section">
            <h3 class="compare-common-title">
              {{ lang.t('layerDiff.inBothHeading', { count: r.layers_in_both.length }) }}
            </h3>
            <div class="compare-list">
              @for (l of r.layers_in_both; track l) {
                <div class="compare-item"><code>{{ l.slice(0, 16) }}...</code></div>
              }
            </div>
          </div>
          <div class="compare-section">
            <h3 class="compare-missing-title">
              {{ lang.t('layerDiff.onlyIn1Heading', { name: r.file1_name, count: r.layers_only_in_1.length }) }}
            </h3>
            <div class="compare-list">
              @for (l of r.layers_only_in_1; track l) {
                <div class="compare-item missing"><code>{{ l.slice(0, 16) }}...</code></div>
              }
            </div>
          </div>
          <div class="compare-section">
            <h3 class="compare-extra-title">
              {{ lang.t('layerDiff.onlyIn2Heading', { name: r.file2_name, count: r.layers_only_in_2.length }) }}
            </h3>
            <div class="compare-list">
              @for (l of r.layers_only_in_2; track l) {
                <div class="compare-item extra"><code>{{ l.slice(0, 16) }}...</code></div>
              }
            </div>
          </div>
          <div class="modal-actions">
            <button (click)="result.set(null)">{{ lang.t('layerDiff.back') }}</button>
            <span style="flex: 1"></span>
            <button (click)="close()">{{ lang.t('layerDiff.close') }}</button>
          </div>
        }
      </div>
    </div>
  `,
})
export class LayerDiffComponent {
    advanced = inject(AdvancedService);
    lang = inject(LangService);
    file1 = signal('');
    file2 = signal('');
    result = signal<LayerDiffResult | null>(null);
    busy = signal(false);
    private toast = inject(ToastService);

    @HostListener('document:keydown.escape')
    onEscape() {
        this.close();
    }

    close() {
        this.advanced.closeLayerDiff();
    }

    async pick1() {
        const p = await open({multiple: false, filters: [{name: 'Backup', extensions: ['tar', 'gz', 'zst']}]});
        if (p && typeof p === 'string') this.file1.set(p);
    }

    async pick2() {
        const p = await open({multiple: false, filters: [{name: 'Backup', extensions: ['tar', 'gz', 'zst']}]});
        if (p && typeof p === 'string') this.file2.set(p);
    }

    async run() {
        if (!this.file1() || !this.file2()) {
            this.toast.warn(this.lang.t('layerDiff.selectBoth'));
            return;
        }
        this.busy.set(true);
        try {
            const r = await invoke<LayerDiffResult>('compare_backup_layers', {
                file1: this.file1(), file2: this.file2(),
            });
            this.result.set(r);
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        } finally {
            this.busy.set(false);
        }
    }
}