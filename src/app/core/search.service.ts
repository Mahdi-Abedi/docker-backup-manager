import {Injectable, signal} from '@angular/core';

@Injectable({providedIn: 'root'})
export class SearchService {
    query = signal('');

    clear() {
        this.query.set('');
    }
}