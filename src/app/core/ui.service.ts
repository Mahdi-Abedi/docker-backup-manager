import {Injectable, signal} from '@angular/core';

@Injectable({providedIn: 'root'})
export class UiService {
    showEncryption = signal(false);
    showDiskUsage = signal(false);
    showPrune = signal(false);
    showCompose = signal(false);
    showProfiles = signal(false);
}