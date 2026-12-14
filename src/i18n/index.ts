import i18n from "i18next";
import {initReactI18next} from "react-i18next";
import en from "./locales/en.json";
import fa from "./locales/fa.json";
import zh from "./locales/zh.json";

// ==================== LANGUAGE METADATA ====================
// To add a new language, only this array and one JSON file need changes.
export interface LangMeta {
    code: string;         // ISO 639-1: "en", "fa", "zh", "ar", "de", ...
    nativeName: string;   // Native name shown in dropdown
    englishName: string;  // English name (for aria/accessibility)
    rtl: boolean;         // Whether this language is RTL
    flag?: string;        // Optional: emoji flag
}

export const LANGS: LangMeta[] = [
    {code: "en", nativeName: "English", englishName: "English", rtl: false, flag: "🇺🇸"},
    {code: "fa", nativeName: "فارسی", englishName: "Persian", rtl: true, flag: "🇮🇷"},
    {code: "zh", nativeName: "中文", englishName: "Chinese", rtl: false, flag: "🇨🇳"},
    // To add a new language:
    // 1) Create a new JSON file in locales/
    // 2) Add an entry to the LANGS array above
    // 3) Add an import at the top and an entry in the resources object below
];

export const SUPPORTED_LNGS = LANGS.map((l) => l.code);

export const getLangMeta = (lang: string): LangMeta | undefined =>
    LANGS.find((l) => lang.startsWith(l.code));

export const isRTL = (lang: string): boolean =>
    getLangMeta(lang)?.rtl ?? false;

// Kept for backward compatibility; prefer isRTL() going forward.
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