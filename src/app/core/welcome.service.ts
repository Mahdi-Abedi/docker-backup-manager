import {Injectable, signal} from '@angular/core';

const STORAGE_KEY = 'dbm-welcome-shown';

@Injectable({providedIn: 'root'})
export class WelcomeService {
    show = signal(false);

    constructor() {
        if (!localStorage.getItem(STORAGE_KEY)) {
            // Show on first launch only
            setTimeout(() => this.show.set(true), 500);
        }
    }

    close() {
        this.show.set(false);
        localStorage.setItem(STORAGE_KEY, '1');
    }

    reopen() {
        this.show.set(true);
    }
}