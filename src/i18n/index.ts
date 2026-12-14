import i18n from "i18next";
import {initReactI18next} from "react-i18next";
import en from "./locales/en.json";
import fa from "./locales/fa.json";
import zh from "./locales/zh.json";

// ==================== LANGUAGE METADATA ====================
export interface LangMeta {
    code: string;
    nativeName: string;
    englishName: string;
    rtl: boolean;
    flag?: string;
}

export const LANGS: LangMeta[] = [
    {code: "en", nativeName: "English", englishName: "English", rtl: false, flag: "🇺🇸"},
    {code: "fa", nativeName: "فارسی", englishName: "Persian", rtl: true, flag: "🇮🇷"},
    {code: "zh", nativeName: "中文", englishName: "Chinese", rtl: false, flag: "🇨🇳"},
];

export const SUPPORTED_LNGS = LANGS.map((l) => l.code);

export const getLangMeta = (lang: string): LangMeta | undefined =>
    LANGS.find((l) => lang.startsWith(l.code));

export const isRTL = (lang: string): boolean =>
    getLangMeta(lang)?.rtl ?? false;

export const RTL_LANGS = LANGS.filter((l) => l.rtl).map((l) => l.code);

// ==================== i18next setup ====================
const savedLang = localStorage.getItem("dbm-lang") || "en";

i18n.use(initReactI18next).init({
    resources: {
        en: {translation: en},
        fa: {translation: fa},
        zh: {translation: zh},
    },
    lng: savedLang,
    fallbackLng: "en",
    supportedLngs: SUPPORTED_LNGS,
    nonExplicitSupportedLngs: true,
    interpolation: {escapeValue: false},
});

i18n.on("languageChanged", (lng) => {
    localStorage.setItem("dbm-lang", lng);
});

export default i18n;