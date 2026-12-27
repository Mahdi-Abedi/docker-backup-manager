import {inject, Injectable} from '@angular/core';
import {driver, type Driver} from 'driver.js';
import {LangService} from './lang.service';

const STORAGE_KEY = 'dbm-tour-shown';

@Injectable({providedIn: 'root'})
export class TourService {
    private lang = inject(LangService);
    private driverObj: Driver | null = null;

    constructor() {
        // Show automatically on first launch
        if (!localStorage.getItem(STORAGE_KEY)) {
            setTimeout(() => this.start(), 800);
        }
    }

    start() {
        if (this.driverObj) {
            this.driverObj.destroy();
        }

        const t = (k: string) => this.lang.t('tour.' + k);

        this.driverObj = driver({
            showProgress: true,
            progressText: '{{current}} / {{total}}',
            nextBtnText: t('next'),
            prevBtnText: t('prev'),
            doneBtnText: t('done'),
            onDestroyed: () => {
                localStorage.setItem(STORAGE_KEY, '1');
            },
            steps: [
                {
                    popover: {
                        title: t('welcome.title'),
                        description: t('welcome.desc'),
                    },
                },
                {
                    element: '.sidebar',
                    popover: {
                        title: t('sidebar.title'),
                        description: t('sidebar.desc'),
                        side: 'right',
                    },
                },
                {
                    element: '.sidebar-search-hint',
                    popover: {
                        title: t('search.title'),
                        description: t('search.desc'),
                        side: 'right',
                    },
                },
                {
                    element: '.toolbar',
                    popover: {
                        title: t('toolbar.title'),
                        description: t('toolbar.desc'),
                        side: 'bottom',
                    },
                },
                {
                    element: '.content',
                    popover: {
                        title: t('content.title'),
                        description: t('content.desc'),
                        side: 'top',
                    },
                },
                {
                    element: '.activity-drawer',
                    popover: {
                        title: t('activity.title'),
                        description: t('activity.desc'),
                        side: 'top',
                    },
                },
                {
                    element: '.status-bar',
                    popover: {
                        title: t('status.title'),
                        description: t('status.desc'),
                        side: 'top',
                    },
                },
            ],
        });

        this.driverObj.drive();
    }

    reset() {
        localStorage.removeItem(STORAGE_KEY);
    }
}