import {Component, HostListener, inject, OnInit, signal} from '@angular/core';
import {invoke} from '@tauri-apps/api/core';
import {LucideCalendar, LucideSave} from '@lucide/angular';
import {AdvancedService} from './advanced.service';
import {LangService} from '../../core/lang.service';
import {ToastService} from '../../core/toast.service';
import {ConfirmService} from '../../core/confirm.service';
import {UiService} from '../../core/ui.service';
import {HelpBtnComponent} from "../../shared/help-btn.component";

interface ScheduleProfile {
    name: string;
    enabled: boolean;
    cron_expression: string;
    images: string[];
    compress: boolean;
    encrypt: boolean;
    versioned_filenames: boolean;
    notes: string;
    tags: string[];
    created_at: string;
}

interface CronNextRun {
    iso: string;
    unix: number;
}

@Component({
    selector: 'app-schedules',
    standalone: true,
    imports: [LucideCalendar, LucideSave, HelpBtnComponent],
    template: `
    <div class="modal-overlay" (click)="close()">
      <div class="modal modal-schedules" (click)="$event.stopPropagation()">
          <h2 style="display: flex; align-items: center; gap: 8px">
              <svg lucideCalendar [size]="18"></svg>
              {{ lang.t('schedules.title') }}
              <app-help-btn section="schedules" />
          </h2>

        @if (!draft()) {
          @if (schedules().length === 0) {
            <div class="empty-state">
              <div class="empty-title">{{ lang.t('schedules.empty') }}</div>
              <div class="empty-hint">{{ lang.t('schedules.emptyHint') }}</div>
            </div>
          } @else {
            <div class="schedule-list">
              @for (s of schedules(); track s.name) {
                <div class="schedule-row">
                  <div class="schedule-info">
                    <div class="schedule-name">
                      {{ s.name }}
                      @if (!s.enabled) {
                        <span class="schedule-disabled-tag">{{ lang.t('schedules.disabledTag') }}</span>
                      }
                    </div>
                    <div class="schedule-meta">
                      <code>{{ s.cron_expression }}</code>
                      <span class="muted">·</span>
                      <span class="muted">
                        @if (s.images.length === 0) {
                          {{ lang.t('schedules.allImages') }}
                        } @else {
                          {{ lang.t('schedules.imageCount', { count: s.images.length }) }}
                        }
                      </span>
                    </div>
                  </div>
                  <div class="schedule-actions">
                    <button class="mini-btn" (click)="runNow(s.name)" [disabled]="busy()"
                            [title]="lang.t('schedules.runNow')">▶</button>
                    <button class="mini-btn" (click)="edit(s)" [disabled]="busy()"
                            [title]="lang.t('schedules.edit')">✏</button>
                    <button class="mini-btn danger" (click)="remove(s.name)" [disabled]="busy()"
                            [title]="lang.t('schedules.delete')">🗑</button>
                  </div>
                </div>
              }
            </div>
          }
          <div class="modal-actions">
            <button class="btn-primary" (click)="newSchedule()">
              <svg lucideCalendar [size]="14"></svg> <span>{{ lang.t('schedules.new') }}</span>
            </button>
            <span style="flex: 1"></span>
            <button (click)="close()">{{ lang.t('schedules.close') }}</button>
          </div>
        } @else {
            @let d = draft()!;
        <div class="form-group">
            <label>{{ lang.t('schedules.name') }}</label>
            <input class="text-input" [value]="d.name"
                   (input)="patch({ name: $any($event.target).value })"
                   [placeholder]="lang.t('schedules.namePlaceholder')" autofocus/>
          </div>
          <div class="form-group">
            <label>{{ lang.t('schedules.cronExpression') }}</label>
            <input class="text-input" [value]="d.cron_expression" dir="ltr"
                   (input)="patch({ cron_expression: $any($event.target).value })"
                   [placeholder]="lang.t('schedules.cronPlaceholder')"/>
            <div class="settings-label-desc" style="margin-top: 4px">{{ lang.t('schedules.cronHint') }}</div>
            <button class="btn btn-secondary mini" style="margin-top: 6px"
                    (click)="previewCron(d.cron_expression)">
              {{ lang.t('schedules.previewNext') }}
            </button>
            @if (cronPreview().length > 0) {
              <div class="cron-preview">
                @for (r of cronPreview(); track r.iso) {
                  <div class="cron-preview-row">
                    <svg lucideCalendar [size]="12"></svg> {{ r.iso }}
                  </div>
                }
              </div>
            }
          </div>
          <div class="form-group">
            <label>{{ lang.t('schedules.imagesLabel') }}</label>
            <input class="text-input" dir="ltr"
                   [value]="d.images.join(', ')"
                   (input)="patch({ images: splitCsv($any($event.target).value) })"
                   [placeholder]="lang.t('schedules.imagesPlaceholder')"/>
          </div>
          <div class="form-group">
            <label style="display: flex; align-items: center; gap: 8px">
              <button type="button" class="toggle" [class.on]="d.enabled"
                      (click)="patch({ enabled: !d.enabled })"></button>
              <span>{{ lang.t('schedules.enabled') }}</span>
            </label>
          </div>
          <div class="form-group">
            <label>{{ lang.t('schedules.notesLabel') }}</label>
            <input class="text-input" [value]="d.notes"
                   (input)="patch({ notes: $any($event.target).value })"
                   [placeholder]="lang.t('schedules.notesPlaceholder')"/>
          </div>
          <div class="modal-actions">
            <button (click)="draft.set(null)">{{ lang.t('schedules.back') }}</button>
            <span style="flex: 1"></span>
            <button (click)="draft.set(null)">{{ lang.t('common.cancel') }}</button>
            <button class="btn-primary" (click)="save()" [disabled]="!d.name.trim()">
              <svg lucideSave [size]="14"></svg> <span>{{ lang.t('schedules.save') }}</span>
            </button>
          </div>
        }
      </div>
    </div>
  `,
})
export class SchedulesComponent implements OnInit {
    advanced = inject(AdvancedService);
    lang = inject(LangService);
    ui = inject(UiService);

    schedules = signal<ScheduleProfile[]>([]);
    draft = signal<ScheduleProfile | null>(null);
    cronPreview = signal<CronNextRun[]>([]);
    busy = signal(false);
    private toast = inject(ToastService);
    private confirm = inject(ConfirmService);

    async ngOnInit() {
        await this.load();
    }

    @HostListener('document:keydown.escape')
    onEscape() {
        this.close();
    }

    close() {
        this.advanced.closeSchedules();
    }

    async load() {
        try {
            this.schedules.set(await invoke<ScheduleProfile[]>('list_schedule_profiles'));
        } catch {
        }
    }

    newSchedule() {
        this.draft.set({
            name: '', enabled: true, cron_expression: '0 0 2 * * * *',
            images: [], compress: false, encrypt: false, versioned_filenames: false,
            notes: '', tags: [], created_at: '',
        });
        this.cronPreview.set([]);
    }

    edit(s: ScheduleProfile) {
        this.draft.set({...s});
        this.cronPreview.set([]);
    }

    patch(p: Partial<ScheduleProfile>) {
        const d = this.draft();
        if (d) this.draft.set({...d, ...p});
    }

    splitCsv(v: string): string[] {
        return v.split(',').map(s => s.trim()).filter(s => s.length > 0);
    }

    async previewCron(expr: string) {
        try {
            const r = await invoke<CronNextRun[]>('parse_cron_expression', {expression: expr, count: 3});
            this.cronPreview.set(r);
        } catch (e) {
            this.cronPreview.set([]);
            this.toast.error(String(e).split('\n')[0]);
        }
    }

    async save() {
        const d = this.draft();
        if (!d || !d.name.trim()) return;
        try {
            await invoke('save_schedule_profile', {profile: d});
            this.toast.success(this.lang.t('schedules.saved', {name: d.name}));
            this.draft.set(null);
            await this.load();
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        }
    }

    remove(name: string) {
        this.confirm.ask(
            this.lang.t('schedules.delete'),
            `${name}?`,
            async () => {
                try {
                    await invoke('delete_schedule_profile', {name});
                    this.toast.success(this.lang.t('schedules.deleted', {name}));
                    await this.load();
                } catch (e) {
                    this.toast.error(String(e).split('\n')[0]);
                }
            }
        );
    }

    async runNow(name: string) {
        this.busy.set(true);
        try {
            const r = await invoke<{ saved: number; skipped: number }>('run_schedule_profile', {name});
            this.toast.success(this.lang.t('schedules.runSuccess', {
                name, saved: r.saved, skipped: r.skipped,
            }));
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        } finally {
            this.busy.set(false);
        }
    }

    openHelp() {
        this.ui.openHelp('schedules');
    }

}