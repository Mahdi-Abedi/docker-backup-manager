import {Component, computed, HostListener, inject, OnInit, signal} from '@angular/core';
import {marked} from 'marked';
import {LangService} from '../core/lang.service';
import {UiService} from '../core/ui.service';

interface HelpSection {
    id: string;
    title: string;
    content: string;
}

@Component({
    selector: 'app-help-modal',
    standalone: true,
    template: `
        <div class="modal-overlay" (click)="close()">
            <div class="modal"
                 style="width: 960px; max-width: 95vw; max-height: 88vh; display: flex; flex-direction: column; padding: 0; overflow: hidden"
                 (click)="$event.stopPropagation()">
                <div style="padding: 20px 24px; border-bottom: 1px solid var(--border); display: flex; align-items: center; gap: 8px">
                    <h2 style="margin: 0; font-size: 18px">{{ lang.t('help.title') }}</h2>
                    <span style="flex: 1"></span>
                    <button class="icon-btn" (click)="close()" [attr.aria-label]="lang.t('common.close')"
                            [title]="lang.t('common.close')">✕
                    </button>
                </div>

                <div style="display: flex; flex: 1; min-height: 0">

                    <!-- Sidebar -->
                    <div style="width: 260px; border-inline-end: 1px solid var(--border); display: flex; flex-direction: column; flex-shrink: 0">

                        <!-- Search box -->
                        <div style="padding: 10px; border-bottom: 1px solid var(--border); flex-shrink: 0">
                            <div style="position: relative; display: flex; align-items: center">
                                <input type="text"
                                       [value]="query()"
                                       (input)="query.set($any($event.target).value)"
                                       [placeholder]="lang.t('help.searchPlaceholder')"
                                       style="width: 100%; height: 30px; padding: 0 26px 0 8px; border: 1px solid var(--border-strong); border-radius: 6px; background: var(--bg); color: var(--fg); font-size: 12px; font-family: inherit; outline: none"/>
                                @if (query()) {
                                    <button (click)="query.set('')"
                                            style="position: absolute; inset-inline-end: 4px; width: 20px; height: 20px; border: none; background: transparent; color: var(--fg-muted); cursor: pointer; border-radius: 4px; display: flex; align-items: center; justify-content: center; padding: 0">
                                        ✕
                                    </button>
                                }
                            </div>
                            @if (query()) {
                                <div style="font-size: 10px; color: var(--fg-muted); margin-top: 6px; padding-inline-start: 2px">
                                    {{ filteredSections().length }} / {{ sections().length }}
                                </div>
                            }
                        </div>

                        <!-- Section list -->
                        <div style="flex: 1; overflow-y: auto; padding: 8px">
                            @if (filteredSections().length === 0) {
                                <div style="text-align: center; padding: 16px; color: var(--fg-muted); font-size: 12px; font-style: italic">
                                    {{ lang.t('help.noResults') }}
                                </div>
                            } @else {
                                @for (s of filteredSections(); track s.id) {
                                    <button class="help-nav-item" [class.active]="activeSection() === s.id"
                                            (click)="activeSection.set(s.id)">
                                        {{ s.title }}
                                    </button>
                                }
                            }
                        </div>
                    </div>

                    <!-- Content -->
                    <div style="flex: 1; overflow-y: auto; padding: 24px; min-width: 0">
                        @if (currentSection(); as s) {
                            <div class="help-content" [innerHTML]="renderMarkdown(s.content)"></div>
                        } @else {
                            <div class="empty-state">
                                <div class="empty-title">{{ lang.t('help.noResults') }}</div>
                            </div>
                        }
                    </div>
                </div>
            </div>
        </div>
    `,
})
export class HelpModalComponent implements OnInit {
    lang = inject(LangService);
    ui = inject(UiService);

    activeSection = signal('getting-started');
    query = signal('');

    sections = computed<HelpSection[]>(() => [
        {
            id: 'getting-started',
            title: this.lang.t('help.sections.gettingStarted.title'),
            content: this.lang.t('help.sections.gettingStarted.content')
        },
        {
            id: 'features',
            title: this.lang.t('help.sections.features.title'),
            content: this.lang.t('help.sections.features.content')
        },
        {
            id: 'shortcuts',
            title: this.lang.t('help.sections.shortcuts.title'),
            content: this.lang.t('help.sections.shortcuts.content')
        },
        {
            id: 'troubleshooting',
            title: this.lang.t('help.sections.troubleshooting.title'),
            content: this.lang.t('help.sections.troubleshooting.content')
        },
        {
            id: 'schedules',
            title: this.lang.t('help.sections.schedules.title'),
            content: this.lang.t('help.sections.schedules.content')
        },
        {
            id: 'gfs-rotation',
            title: this.lang.t('help.sections.gfsRotation.title'),
            content: this.lang.t('help.sections.gfsRotation.content')
        },
        {
            id: 'health-report',
            title: this.lang.t('help.sections.healthReport.title'),
            content: this.lang.t('help.sections.healthReport.content')
        },
        {
            id: 'migration',
            title: this.lang.t('help.sections.migration.title'),
            content: this.lang.t('help.sections.migration.content')
        },
        {
            id: 'selective-restore',
            title: this.lang.t('help.sections.selectiveRestore.title'),
            content: this.lang.t('help.sections.selectiveRestore.content')
        },
        {
            id: 'pointInTime',
            title: this.lang.t('help.sections.pointInTime.title'),
            content: this.lang.t('help.sections.pointInTime.content')
        },
        {
            id: 'layerDiff',
            title: this.lang.t('help.sections.layerDiff.title'),
            content: this.lang.t('help.sections.layerDiff.content')
        },
        {
            id: 'layerSearch',
            title: this.lang.t('help.sections.layerSearch.title'),
            content: this.lang.t('help.sections.layerSearch.content')
        },
        {
            id: 'integrity',
            title: this.lang.t('help.sections.integrity.title'),
            content: this.lang.t('help.sections.integrity.content')
        },
        {
            id: 'cleanup',
            title: this.lang.t('help.sections.cleanup.title'),
            content: this.lang.t('help.sections.cleanup.content')
        },
        {
            id: 'snapshots',
            title: this.lang.t('help.sections.snapshots.title'),
            content: this.lang.t('help.sections.snapshots.content')
        },
        {
            id: 'containerSnapshots',
            title: this.lang.t('help.sections.containerSnapshots.title'),
            content: this.lang.t('help.sections.containerSnapshots.content')
        },
        {
            id: 'diskForecast',
            title: this.lang.t('help.sections.diskForecast.title'),
            content: this.lang.t('help.sections.diskForecast.content')
        },
        {
            id: 'validateAll',
            title: this.lang.t('help.sections.validateAll.title'),
            content: this.lang.t('help.sections.validateAll.content')
        },
        {
            id: 'compareTwo',
            title: this.lang.t('help.sections.compareTwo.title'),
            content: this.lang.t('help.sections.compareTwo.content')
        },
        {
            id: 'deepSearch',
            title: this.lang.t('help.sections.deepSearch.title'),
            content: this.lang.t('help.sections.deepSearch.content')
        },
        {
            id: 'sizeHistory',
            title: this.lang.t('help.sections.sizeHistory.title'),
            content: this.lang.t('help.sections.sizeHistory.content')
        },
        {
            id: 'cleanupAge',
            title: this.lang.t('help.sections.cleanupAge.title'),
            content: this.lang.t('help.sections.cleanupAge.content')
        },
        {
            id: 'dockerHubImport',
            title: this.lang.t('help.sections.dockerHubImport.title'),
            content: this.lang.t('help.sections.dockerHubImport.content')
        },
        {
            id: 'exportScript',
            title: this.lang.t('help.sections.exportScript.title'),
            content: this.lang.t('help.sections.exportScript.content')
        },
        {
            id: 'importAnywhere',
            title: this.lang.t('help.sections.importAnywhere.title'),
            content: this.lang.t('help.sections.importAnywhere.content')
        },
        {
            id: 'portable',
            title: this.lang.t('help.sections.portable.title'),
            content: this.lang.t('help.sections.portable.content')
        },
        {
            id: 'report',
            title: this.lang.t('help.sections.report.title'),
            content: this.lang.t('help.sections.report.content')
        },
        {
            id: 'registry',
            title: this.lang.t('help.sections.registry.title'),
            content: this.lang.t('help.sections.registry.content')
        },
        {
            id: 'prune',
            title: this.lang.t('help.sections.prune.title'),
            content: this.lang.t('help.sections.prune.content')
        },
        {
            id: 'compose',
            title: this.lang.t('help.sections.compose.title'),
            content: this.lang.t('help.sections.compose.content')
        },
        {
            id: 'profiles',
            title: this.lang.t('help.sections.profiles.title'),
            content: this.lang.t('help.sections.profiles.content')
        },
        {
            id: 'dashboard',
            title: this.lang.t('help.sections.dashboard.title'),
            content: this.lang.t('help.sections.dashboard.content')
        },
        {
            id: 'diskUsage',
            title: this.lang.t('help.sections.diskUsage.title'),
            content: this.lang.t('help.sections.diskUsage.content')
        },
        {
            id: 'encryption',
            title: this.lang.t('help.sections.encryption.title'),
            content: this.lang.t('help.sections.encryption.content')
        },
        {
            id: 'saveMetadata',
            title: this.lang.t('help.sections.saveMetadata.title'),
            content: this.lang.t('help.sections.saveMetadata.content')
        },
        {
            id: 'filter',
            title: this.lang.t('help.sections.filter.title'),
            content: this.lang.t('help.sections.filter.content')
        },
        {
            id: 'restoreAsNewTag',
            title: this.lang.t('help.sections.restoreAsNewTag.title'),
            content: this.lang.t('help.sections.restoreAsNewTag.content')
        },
    ]);

    filteredSections = computed<HelpSection[]>(() => {
        const q = this.query().trim().toLowerCase();
        if (!q) return this.sections();
        return this.sections().filter(s =>
            s.title.toLowerCase().includes(q) ||
            s.content.toLowerCase().includes(q)
        );
    });

    currentSection = computed<HelpSection | null>(() => {
        const list = this.filteredSections();
        const active = list.find(s => s.id === this.activeSection());
        return active ?? list[0] ?? null;
    });

    ngOnInit() {
        this.activeSection.set(this.ui.helpSection());
    }

    renderMarkdown(md: string): string {
        try {
            return marked.parse(md, {breaks: true, gfm: true}) as string;
        } catch {
            return md;
        }
    }

    @HostListener('document:keydown.escape')
    onEscape() {
        this.close();
    }

    close() {
        this.ui.closeHelp();
    }
}