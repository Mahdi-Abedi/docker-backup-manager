import {Injectable, signal} from '@angular/core';
import en from './i18n/en.json';
import fa from './i18n/fa.json';

export interface LangMeta {
    code: string;
    nativeName: string;
    englishName: string;
    rtl: boolean;
    flag?: string;
}

export const LANGS: LangMeta[] = [
    {code: 'en', nativeName: 'English', englishName: 'English', rtl: false, flag: '🇺🇸'},
    {code: 'fa', nativeName: 'فارسی', englishName: 'Persian', rtl: true, flag: '🇮🇷'},
];

const resources: Record<string, any> = {en, fa};

@Injectable({providedIn: 'root'})
export class LangService {
    lang = signal<string>(localStorage.getItem('dbm-lang') || 'en');

    constructor() {
        const saved = localStorage.getItem('dbm-lang');
        if (saved === 'zh') {
            localStorage.setItem('dbm-lang', 'en');
            this.lang.set('en');
        }
        this.apply();
    }

    setLang(code: string) {
        this.lang.set(code);
        localStorage.setItem('dbm-lang', code);
        this.apply();
    }

    private apply() {
        const meta = LANGS.find(l => l.code === this.lang());
        document.documentElement.setAttribute('dir', meta?.rtl ? 'rtl' : 'ltr');
        document.documentElement.setAttribute('lang', this.lang());
    }

    t(key: string, params?: Record<string, any>): string {
        const resolve = (langCode: string): any => {
            let val: any = resources[langCode];
            for (const p of key.split('.')) {
                val = val?.[p];
                if (val === undefined) return undefined;
            }
            return val;
        };

        let val = resolve(this.lang()) ?? resolve('en');
        if (val === undefined) return key;
        if (typeof val === 'string' && params) {
            return val.replace(/\{\{(\w+)\}\}/g, (_, k) => String(params[k] ?? `{{${k}}}`));
        }
        return String(val);
    }
}