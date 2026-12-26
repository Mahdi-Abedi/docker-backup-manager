import {Injectable, signal} from '@angular/core';

@Injectable({providedIn: 'root'})
export class ModalService {
    showDashboard = signal(false);
    showSaveMetadata = signal(false);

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
}