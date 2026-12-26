import {Injectable, signal} from '@angular/core';

@Injectable({providedIn: 'root'})
export class AnalysisService {
    showHealth = signal(false);
    showValidateAll = signal(false);
    showCompareTwo = signal(false);
    showSizeHistory = signal(false);
    showDeepSearch = signal(false);
    showCleanupAge = signal(false);

    openHealth() {
        this.showHealth.set(true);
    }

    closeHealth() {
        this.showHealth.set(false);
    }

    openValidateAll() {
        this.showValidateAll.set(true);
    }

    closeValidateAll() {
        this.showValidateAll.set(false);
    }

    openCompareTwo() {
        this.showCompareTwo.set(true);
    }

    closeCompareTwo() {
        this.showCompareTwo.set(false);
    }

    openSizeHistory() {
        this.showSizeHistory.set(true);
    }

    closeSizeHistory() {
        this.showSizeHistory.set(false);
    }

    openDeepSearch() {
        this.showDeepSearch.set(true);
    }

    closeDeepSearch() {
        this.showDeepSearch.set(false);
    }

    openCleanupAge() {
        this.showCleanupAge.set(true);
    }

    closeCleanupAge() {
        this.showCleanupAge.set(false);
    }
}