# Adding a Language

Docker Backup Manager supports multiple languages with automatic RTL/LTR.

## Current Languages

- **English** (`en`) — LTR
- **فارسی** (`fa`) — RTL
- **中文** (`zh`) — LTR

## Adding a New Language

Only **three steps** are needed. The whole system is config-driven.

### Step 1: Create the translation file

Copy `src/app/core/i18n/en.json` to a new file, e.g. `src/app/core/i18n/de.json` for German:

```bash
cp src/app/core/i18n/en.json src/app/core/i18n/de.json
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

Edit `src/app/core/lang.service.ts`:

```ts
// 1) Import at the top
import de from './i18n/de.json';

// 2) Add an entry to LANGS
export const LANGS: LangMeta[] = [
    {code: 'en', nativeName: 'English', englishName: 'English', rtl: false, flag: '🇺🇸'},
    {code: 'fa', nativeName: 'فارسی', englishName: 'Persian', rtl: true, flag: '🇮🇷'},
    {code: 'zh', nativeName: '中文', englishName: 'Chinese', rtl: false, flag: '🇨🇳'},
    {code: 'de', nativeName: 'Deutsch', englishName: 'German', rtl: false, flag: '🇩🇪'},
];

// 3) Add to resources
const resources: Record<string, any> = {en, fa, zh, de};
```

Also ensure `resolveJsonModule: true` in `tsconfig.json` (already set if JSON imports work).

### Step 3: Test

```bash
npm run tauri dev
```

Open the language dropdown in the header — your new language should be listed by its **native name**.

## RTL Support

RTL is automatic from the `rtl` field in `LANGS`:

```ts
{
    code: 'ar', nativeName
:
    'العربية', englishName
:
    'Arabic', rtl
:
    true, flag
:
    '🇸🇦'
}
```

When the user selects Arabic, `LangService.setLang()` sets `dir="rtl"` on `<html>`, and all UI flips automatically via
CSS logical properties. No per-component changes needed.

### RTL Testing Checklist

- [ ] Sidebar flips to the right
- [ ] Text reads right to left
- [ ] Input fields keep LTR (for code/paths/URLs)
- [ ] Code blocks stay LTR
- [ ] Tables are readable
- [ ] Modals are centered correctly
- [ ] Dropdowns align to the start side

## What Needs Translating

Every key in `en.json` must be translated. As of v1.2.0:

| Section                                     | Count | What                               |
|---------------------------------------------|-------|------------------------------------|
| `app`, `tabs`, `toolbar`                    | ~15   | Main UI labels                     |
| `settings`                                  | ~45   | All settings rows and descriptions |
| `volumes`, `registry`, `compare`            | ~30   | Tab-specific labels                |
| `log`, `status`, `empty`                    | ~30   | Status messages                    |
| `errors`, `confirm`, `notifications`        | ~15   | Error and confirmation text        |
| `encryption`                                | ~13   | Encryption password flow           |
| `validation`                                | ~8    | Backup validation                  |
| `snapshots`                                 | ~16   | Snapshot management                |
| `timeline`, `cleanup`, `report`, `portable` | ~30   | v1.2.0 features                    |
| `fileWatcher`, `battery`, `cancel`          | ~12   | System features                    |
| `common`, `actions`                         | ~25   | Repeated action labels             |

**Total:** ~200+ keys. Take your time — translation quality matters.

## Conventions

- Use **native names** in `nativeName` (e.g. `Deutsch`, not `German`)
- `englishName` is for accessibility and search
- Emoji flags are optional but recommended
- Keys stay **English** (only values are translated)
- Use `{{variable}}` for interpolation
- Preserve placeholders: `{{count}}`, `{{name}}`, `{{when}}`, `{{size}}`, etc.
- Keep **line breaks** (`\n`) where the original has them (e.g. confirm messages)

## Verification

After adding a language, run the app and check:

- [ ] Language appears in the dropdown menu in the header (by native name)
- [ ] All major tabs display translated text
- [ ] Settings tab has no untranslated labels
- [ ] Error messages appear translated
- [ ] Modals (Snapshot, Cleanup, Report, Portable, Encryption) are translated
- [ ] Command palette (Ctrl+K) shows translated labels
- [ ] Context menu items are translated
- [ ] Toasts and activity logs are translated

If any key shows as-is (e.g. `common.validate`), that key is missing from your JSON file.

## Adding a Language to the Docs

The docs (VitePress) are bilingual by default (English + فارسی). To add a third language:

1. Create a folder `docs/<lang-code>/`
2. Translate the `.md` files from `docs/` into that folder
3. Add a new locale entry to `docs/.vitepress/config.mts`:

```ts
// In docs/.vitepress/config.mts -> locales

de: {
    label: "Deutsch",
        lang
:
    "de-DE",
        link
:
    "/de/",
        themeConfig
:
    {
        nav: [
            {text: "Anleitung", link: "/de/getting-started"},
// ...
        ],
            sidebar
    :
        [
            {
                text: "Anleitung",
                items: [
                    {text: "Erste Schritte", link: "/de/getting-started"},
                    {text: "Images", link: "/de/images"},
// ...
                ],
            },
        ],
            footer
    :
        {
            message: "Veröffentlicht unter der MIT-Lizenz.",
                copyright
        :
            "Copyright © 2026 Mahdi Abedi",
        }
    ,
        docFooter: {
            prev: "Vorherige Seite", next
        :
            "Nächste Seite"
        }
    ,
        outline: {
            label: "Auf dieser Seite"
        }
    ,
    }
,
}
```

4. Translate the VitePress sidebar, nav, and footer labels

See [VitePress i18n guide](https://vitepress.dev/guide/i18n) for details.

## Adding RTL Language

If the new language is RTL (Arabic, Hebrew, Urdu, Persian):

- Set `rtl: true` in `LANGS`
- No other code changes needed — the CSS uses logical properties (`margin-inline-start`, `inset-inline-end`, etc.)
- Test both LTR and RTL modes side by side
- Check that code blocks and file paths stay LTR even in RTL mode