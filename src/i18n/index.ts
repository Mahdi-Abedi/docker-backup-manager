import i18n from "i18next";
import {initReactI18next} from "react-i18next";
import en from "./locales/en.json";
import fa from "./locales/fa.json";

export const RTL_LANGS = ["fa", "ar", "he", "ur"];
export const isRTL = (lang: string) => RTL_LANGS.some((l) => lang.startsWith(l));

const savedLang = localStorage.getItem("dbm-lang") || "en";

i18n.use(initReactI18next).init({
    resources: {
        en: {translation: en},
        fa: {translation: fa},
    },
    lng: savedLang,
    fallbackLng: "en",
    supportedLngs: ["en", "fa"],
    nonExplicitSupportedLngs: true,
    interpolation: {escapeValue: false},
});

i18n.on("languageChanged", (lng) => {
    localStorage.setItem("dbm-lang", lng);
});

export default i18n;