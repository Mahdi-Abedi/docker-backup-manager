import {Injectable, signal} from '@angular/core';
import en from './i18n/en.json';
import fa from './i18n/fa.json';
import zh from './i18n/zh.json';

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
    {code: 'zh', nativeName: '中文', englishName: 'Chinese', rtl: false, flag: '🇨🇳'},
];

const resources: Record<string, any> = {en, fa, zh};

@Injectable({providedIn: 'root'})
export class LangService {
    lang = signal<string>(localStorage.getItem('dbm-lang') || 'en');

    constructor() {
        this.apply();
    }

    setLang(code: string) {
        this.lang.set(code);
        localStorage.setItem('dbm-lang', code);
        this.apply();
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

    private apply() {
        const meta = LANGS.find(l => l.code === this.lang());
        document.documentElement.setAttribute('dir', meta?.rtl ? 'rtl' : 'ltr');
        document.documentElement.setAttribute('lang', this.lang());
    }
}