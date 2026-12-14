# Adding a Language

Docker Backup Manager supports multiple languages with automatic RTL/LTR.

## Current Languages

- **English** (`en`) — LTR
- **فارسی** (`fa`) — RTL
- **中文** (`zh`) — LTR

## Adding a New Language

Only **three steps** are needed. The whole system is config-driven.

### Step 1: Create the translation file

Copy `src/i18n/locales/en.json` to a new file, e.g. `src/i18n/locales/de.json` for German:

```bash
cp src/i18n/locales/en.json src/i18n/locales/de.json
```

Translate every value (keys stay the same):

```json
{
"app": {
"title": "Docker Backup Manager",
"refresh": "Aktualisieren"
}
}
```

> **Tip:** Use the English file as the reference. Every key must exist in your file.

### Step 2: Add the language to the config

Edit `src/i18n/index.ts`:

```ts
// 1) Import at the top
import de from "./locales/de.json";

// 2) Add an entry to LANGS
export const LANGS: LangMeta[] = [
{ code: "en", nativeName: "English", englishName: "English", rtl: false, flag: "🇺🇸" },
{ code: "fa", nativeName: "فارسی",  englishName: "Persian", rtl: true,  flag: "🇮🇷" },
{ code: "zh", nativeName: "中文",    englishName: "Chinese", rtl: false, flag: "🇨🇳" },
{ code: "de", nativeName: "Deutsch", englishName: "German",  rtl: false, flag: "🇩🇪" },
];

// 3) Add to resources
i18n.use(initReactI18next).init({
resources: {
en: { translation: en },
fa: { translation: fa },
zh: { translation: zh },
de: { translation: de },
},
// ...
});
```

### Step 3: Test

```bash
npm run tauri dev
```

Open the language dropdown in the header — your new language should be listed by its **native name**.

## RTL Support

RTL is **automatic** from the `rtl` field in `LANGS`:

```ts
{ code: "ar", nativeName: "العربية", englishName: "Arabic", rtl: true, flag: "🇸🇦" }
```

When the user selects Arabic, the app sets `dir="rtl"` on `<html>`, and all UI flips automatically. No per-component
changes needed.

### RTL Testing Checklist

- [ ] Sidebar flips to the right
- [ ] Text reads right to left
- [ ] Input fields keep LTR (for code/paths/URLs)
- [ ] Code blocks stay LTR
- [ ] Tables are readable

## What Needs Translating

Every key in `en.json` must be translated:

| Section                              | Count | What                               |
|--------------------------------------|-------|------------------------------------|
| `app`, `tabs`, `toolbar`             | ~10   | Main UI labels                     |
| `settings`                           | ~40   | All settings rows and descriptions |
| `volumes`, `registry`, `compare`     | ~30   | Tab-specific labels                |
| `log`, `status`, `empty`             | ~25   | Status messages                    |
| `errors`, `confirm`, `notifications` | ~15   | Error and confirmation text        |
| `common`                             | ~15   | Repeated action labels             |

**Total:** ~150 keys. Take your time — translation quality matters.

## Conventions

- Use **native names** in `nativeName` (e.g. `Deutsch`, not `German`)
- `englishName` is for accessibility and search
- Emoji flags are optional but recommended
- Keys stay **English** (only values are translated)
- Use `{{variable}}` for interpolation
- Preserve placeholders: `{{count}}`, `{{name}}`, etc.

## Adding a Language to the Docs

The docs (VitePress) are bilingual by default (English + فارسی). To add a third language, see
VitePress's [i18n guide](https://vitepress.dev/guide/i18n).