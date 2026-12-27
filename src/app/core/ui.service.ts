import {Injectable, signal} from '@angular/core';

@Injectable({providedIn: 'root'})
export class UiService {
    showEncryption = signal(false);
    showDiskUsage = signal(false);
    showPrune = signal(false);
    showCompose = signal(false);
    showProfiles = signal(false);
    showHelp = signal(false);
    showErrorDetail = signal(false);
    helpSection = signal('getting-started');
    showHotkeys = signal(false);

    openHotkeys() {
        this.showHotkeys.set(true);
    }

    closeHotkeys() {
        this.showHotkeys.set(false);
    }

    openHelp(section: string = 'getting-started') {
        this.helpSection.set(section);
        this.showHelp.set(true);
    }

    closeHelp() {
        this.showHelp.set(false);
    }
}