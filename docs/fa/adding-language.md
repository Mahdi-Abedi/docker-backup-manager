# افزودن یک زبان

Docker Backup Manager از چندین زبان با پشتیبانی خودکار RTL/LTR پشتیبانی می‌کند.

## زبان‌های فعلی

- **English** (`en`) — چپ‌به‌راست (LTR)
- **فارسی** (`fa`) — راست‌به‌چپ (RTL)
- **中文** (`zh`) — چپ‌به‌راست (LTR)

## افزودن زبان جدید

فقط **سه مرحله** لازم است. کل سیستم مبتنی بر پیکربندی (config-driven) است.

### مرحله ۱: ساخت فایل ترجمه

فایل `src/app/core/i18n/en.json` را در یک فایل جدید کپی کنید، مثلاً `src/app/core/i18n/de.json` برای زبان آلمانی:

```bash
cp src/app/core/i18n/en.json src/app/core/i18n/de.json
```

تمام مقادیر را ترجمه کنید (کلیدها ثابت می‌مانند):

```json
{
"app": {
"title": "Docker Backup Manager",
"refresh": "Aktualisieren"
}
}
```

> **نکته:** از فایل انگلیسی به‌عنوان مرجع استفاده کنید. هر کلیدی باید در فایل شما وجود داشته باشد.

### مرحله ۲: افزودن زبان به پیکربندی

فایل `src/app/core/lang.service.ts` را ویرایش کنید:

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

همچنین مطمئن شوید که `resolveJsonModule: true` در `tsconfig.json` تنظیم شده است (اگر ایمپورت‌های JSON کار می‌کنند، از
قبل تنظیم شده است).

### مرحله ۳: تست

```bash
npm run tauri dev
```

منوی کشویی زبان را در هدر باز کنید — زبان جدید باید با **نام بومی** خودش در لیست نمایش داده شود.

## پشتیبانی RTL

RTL به‌طور خودکار از روی فیلد `rtl` در `LANGS` تعیین می‌شود:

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

وقتی کاربر عربی را انتخاب می‌کند، متد `LangService.setLang()` مقدار `dir="rtl"` را روی `<html>` تنظیم می‌کند و کل رابط
کاربری به‌طور خودکار از طریق خواص منطقی CSS (CSS logical properties) برمی‌گردد. نیازی به تغییر در هیچ کامپوننتی نیست.

### چک‌لیست تست RTL

- [ ] سایدبار به سمت راست برمی‌گردد
- [ ] متن از راست به چپ خوانده می‌شود
- [ ] فیلدهای ورودی چپ‌به‌راست می‌مانند (برای کد/مسیرها/URLها)
- [ ] بلوک‌های کد چپ‌به‌راست می‌مانند
- [ ] جدول‌ها خوانا هستند
- [ ] مودال‌ها به‌درستی در مرکز قرار می‌گیرند
- [ ] منوهای کشویی به سمت شروع تراز می‌شوند

## چه چیزهایی باید ترجمه شوند

هر کلید در `en.json` باید ترجمه شود. تا نسخه‌ی v1.2.0:

| بخش                                         | تعداد | چه چیزی                         |
|---------------------------------------------|-------|---------------------------------|
| `app`، `tabs`، `toolbar`                    | ~۱۵   | برچسب‌های اصلی رابط کاربری      |
| `settings`                                  | ~۴۵   | همه‌ی ردیف‌ها و توضیحات تنظیمات |
| `volumes`، `registry`، `compare`            | ~۳۰   | برچسب‌های مخصوص تب‌ها           |
| `log`، `status`، `empty`                    | ~۳۰   | پیام‌های وضعیت                  |
| `errors`، `confirm`، `notifications`        | ~۱۵   | متن خطا و تأییدیه               |
| `encryption`                                | ~۱۳   | جریان رمز عبور رمزنگاری         |
| `validation`                                | ~۸    | اعتبارسنجی پشتیبان              |
| `snapshots`                                 | ~۱۶   | مدیریت اسنپ‌شات                 |
| `timeline`، `cleanup`، `report`، `portable` | ~۳۰   | قابلیت‌های v1.2.0               |
| `fileWatcher`، `battery`، `cancel`          | ~۱۲   | قابلیت‌های سیستمی               |
| `common`، `actions`                         | ~۲۵   | برچسب‌های تکراری اقدامات        |

**مجموع:** بیش از ~۲۰۰ کلید. با حوصله انجام دهید — کیفیت ترجمه مهم است.

## قراردادها (Conventions)

- در `nativeName` از **نام بومی** استفاده کنید (مثلاً `Deutsch`، نه `German`)
- `englishName` برای دسترس‌پذیری (accessibility) و جستجو است
- پرچم‌های اموجی اختیاری هستند اما توصیه می‌شوند
- کلیدها **انگلیسی** می‌مانند (فقط مقادیر ترجمه می‌شوند)
- برای درون‌ریزی (interpolation) از `{{variable}}` استفاده کنید
- نگهدارنده‌ها (placeholders) را حفظ کنید: `{{count}}`، `{{name}}`، `{{when}}`، `{{size}}` و غیره
- **شکست خط** (`\n`) را در جایی که متن اصلی دارد حفظ کنید (مثلاً پیام‌های تأییدیه)

## بررسی (Verification)

پس از افزودن یک زبان، برنامه را اجرا کنید و بررسی کنید:

- [ ] زبان در منوی کشویی هدر نمایش داده می‌شود (با نام بومی)
- [ ] همه‌ی تب‌های اصلی متن ترجمه‌شده را نمایش می‌دهند
- [ ] تب تنظیمات هیچ برچسب ترجمه‌نشده‌ای ندارد
- [ ] پیام‌های خطا ترجمه‌شده نمایش داده می‌شوند
- [ ] مودال‌ها (Snapshot، Cleanup، Report، Portable، Encryption) ترجمه شده‌اند
- [ ] پالت دستورات (Ctrl+K) برچسب‌های ترجمه‌شده را نشان می‌دهد
- [ ] آیتم‌های منوی زمینه (context menu) ترجمه شده‌اند
- [ ] Toastها و لاگ‌های فعالیت ترجمه شده‌اند

اگر هر کلیدی همان‌طور که هست نمایش داده شد (مثلاً `common.validate`)، آن کلید در فایل JSON شما وجود ندارد.

## افزودن زبان به مستندات

مستندات (VitePress) به‌طور پیش‌فرض دوزبانه هستند (انگلیسی + فارسی). برای افزودن زبان سوم:

1. یک پوشه‌ی `docs/<lang-code>/` بسازید
2. فایل‌های `.md` را از `docs/` به آن پوشه ترجمه کنید
3. یک ورودی locale جدید به `docs/.vitepress/config.mts` اضافه کنید:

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

4. برچسب‌های sidebar، nav و footer مربوط به VitePress را ترجمه کنید

برای جزئیات به [راهنمای i18n در VitePress](https://vitepress.dev/guide/i18n) مراجعه کنید.

## افزودن زبان RTL

اگر زبان جدید راست‌به‌چپ است (عربی، عبری، اردو، فارسی):

- `rtl: true` را در `LANGS` تنظیم کنید
- نیازی به هیچ تغییر کد دیگری نیست — CSS از خواص منطقی استفاده می‌کند (`margin-inline-start`، `inset-inline-end` و غیره)
- هر دو حالت LTR و RTL را کنار هم تست کنید
- بررسی کنید که بلوک‌های کد و مسیرهای فایل حتی در حالت RTL هم چپ‌به‌راست بمانند