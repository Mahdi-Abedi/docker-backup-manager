import {Injectable, signal} from '@angular/core';

@Injectable({providedIn: 'root'})
export class ToolsService {

    showSnapshots = signal(false);
    showRegistry = signal(false);
    showCleanup = signal(false);
    showReport = signal(false);
    showPortable = signal(false);
    showImportAnywhere = signal(false);
    showPrune = signal(false);

    openPrune() {
        this.showPrune.set(true);
    }

    closePrune() {
        this.showPrune.set(false);
    }

    openSnapshots() {
        this.showSnapshots.set(true);
    }

    closeSnapshots() {
        this.showSnapshots.set(false);
    }

    openRegistry() {
        this.showRegistry.set(true);
    }

    closeRegistry() {
        this.showRegistry.set(false);
    }

    openCleanup() {
        this.showCleanup.set(true);
    }

    closeCleanup() {
        this.showCleanup.set(false);
    }

    openReport() {
        this.showReport.set(true);
    }

    closeReport() {
        this.showReport.set(false);
    }

    openPortable() {
        this.showPortable.set(true);
    }

    closePortable() {
        this.showPortable.set(false);
    }

    openImportAnywhere() {
        this.showImportAnywhere.set(true);
    }

    closeImportAnywhere() {
        this.showImportAnywhere.set(false);
    }
}