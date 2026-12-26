import {Injectable, signal} from '@angular/core';

@Injectable({providedIn: 'root'})
export class AdvancedService {
    showSchedules = signal(false);
    showContainerSnapshots = signal(false);
    showMigration = signal(false);
    showPointInTime = signal(false);
    showLayerDiff = signal(false);
    showLayerSearch = signal(false);
    showDockerHubImport = signal(false);
    showGfsRotation = signal(false);
    showIntegrity = signal(false);
    showDiskForecast = signal(false);

    openSchedules() {
        this.showSchedules.set(true);
    }

    closeSchedules() {
        this.showSchedules.set(false);
    }

    openContainerSnapshots() {
        this.showContainerSnapshots.set(true);
    }

    closeContainerSnapshots() {
        this.showContainerSnapshots.set(false);
    }

    openMigration() {
        this.showMigration.set(true);
    }

    closeMigration() {
        this.showMigration.set(false);
    }

    openPointInTime() {
        this.showPointInTime.set(true);
    }

    closePointInTime() {
        this.showPointInTime.set(false);
    }

    openLayerDiff() {
        this.showLayerDiff.set(true);
    }

    closeLayerDiff() {
        this.showLayerDiff.set(false);
    }

    openLayerSearch() {
        this.showLayerSearch.set(true);
    }

    closeLayerSearch() {
        this.showLayerSearch.set(false);
    }

    openDockerHubImport() {
        this.showDockerHubImport.set(true);
    }

    closeDockerHubImport() {
        this.showDockerHubImport.set(false);
    }

    openGfsRotation() {
        this.showGfsRotation.set(true);
    }

    closeGfsRotation() {
        this.showGfsRotation.set(false);
    }

    openIntegrity() {
        this.showIntegrity.set(true);
    }

    closeIntegrity() {
        this.showIntegrity.set(false);
    }

    openDiskForecast() {
        this.showDiskForecast.set(true);
    }

    closeDiskForecast() {
        this.showDiskForecast.set(false);
    }
}