import {Injectable, signal} from '@angular/core';

@Injectable({providedIn: 'root'})
export class ModalService {
    showDashboard = signal(false);
    showSaveMetadata = signal(false);
    showRestoreAsNewTag = signal(false);
    showSelectiveRestore = signal(false);
    showExportScript = signal(false);

    // context target for these modals
    targetBackup = signal<any | null>(null);

    openDashboard() {
        this.showDashboard.set(true);
    }

    closeDashboard() {
        this.showDashboard.set(false);
    }

    openSaveMetadata() {
        this.showSaveMetadata.set(true);
    }

    closeSaveMetadata() {
        this.showSaveMetadata.set(false);
    }

    openRestoreAsNewTag(backup: any) {
        this.targetBackup.set(backup);
        this.showRestoreAsNewTag.set(true);
    }

    closeRestoreAsNewTag() {
        this.showRestoreAsNewTag.set(false);
        this.targetBackup.set(null);
    }

    openSelectiveRestore(backup: any) {
        this.targetBackup.set(backup);
        this.showSelectiveRestore.set(true);
    }

    closeSelectiveRestore() {
        this.showSelectiveRestore.set(false);
        this.targetBackup.set(null);
    }

    openExportScript(backup: any) {
        this.targetBackup.set(backup);
        this.showExportScript.set(true);
    }

    closeExportScript() {
        this.showExportScript.set(false);
        this.targetBackup.set(null);
    }
}