# افزودن زبان جدید

Docker Backup Manager از چندین زبان با RTL/LTR خودکار پشتیبانی می‌کند.

## زبان‌های فعلی

- **English** (`en`) — LTR
- **فارسی** (`fa`) — RTL
- **中文** (`zh`) — LTR

## افزودن زبان جدید

فقط **سه گام** لازم است. کل سیستم مبتنی بر config است.

### گام ۱: فایل ترجمه را بساز

`src/i18n/locales/en.json` را به یک فایل جدید کپی کن، مثلاً `src/i18n/locales/de.json` برای آلمانی:

```bash
cp src/i18n/locales/en.json src/i18n/locales/de.json
```

همه‌ی مقادیر را ترجمه کن (کلیدها یکسان می‌مانند):

```json
{
"app": {
"title": "Docker Backup Manager",
"refresh": "Aktualisieren"
}
}
```

> **توصیه:** فایل انگلیسی را مرجع قرار بده. هر کلید باید در فایل تو موجود باشد.

### گام ۲: زبان را به config اضافه کن

`src/i18n/index.ts` را ویرایش کن:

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

### گام ۳: تست

```bash
npm run tauri dev
```

dropdown زبان در هدر را باز کن — زبان جدید باید با **نام بومی** نمایش داده شود.

## پشتیبانی RTL

RTL **خودکار** از فیلد `rtl` در `LANGS`:

```ts
{ code: "ar", nativeName: "العربية", englishName: "Arabic", rtl: true, flag: "🇸🇦" }
```

وقتی کاربر عربی را انتخاب کند، برنامه `dir="rtl"` را روی `<html>` تنظیم می‌کند و کل UI به‌طور خودکار برمی‌گردد. نیازی به
تغییر هر کامپوننت نیست.

### چک‌لیست تست RTL

- [ ] Sidebar به راست برمی‌گردد
- [ ] متن راست به چپ خوانده می‌شود
- [ ] فیلدهای input جهت LTR خود را حفظ می‌کنند (برای کد/مسیر/URL)
- [ ] بلوک‌های کد LTR می‌مانند
- [ ] جدول‌ها خوانا هستند

## چه چیزی باید ترجمه شود

هر کلید در `en.json` باید ترجمه شود:

| بخش                                  | تعداد | چه                              |
|--------------------------------------|-------|---------------------------------|
| `app`, `tabs`, `toolbar`             | ~۱۰   | برچسب‌های اصلی UI               |
| `settings`                           | ~۴۰   | همه‌ی ردیف‌ها و توضیحات تنظیمات |
| `volumes`, `registry`, `compare`     | ~۳۰   | برچسب‌های تب‌های خاص            |
| `log`, `status`, `empty`             | ~۲۵   | پیام‌های وضعیت                  |
| `errors`, `confirm`, `notifications` | ~۱۵   | متن خطا و تأیید                 |
| `common`                             | ~۱۵   | برچسب‌های اقدامات تکراری        |

**جمع:** ~۱۵۰ کلید. وقت بگذار — کیفیت ترجمه مهم است.

## قراردادها

- در `nativeName` از **نام بومی** استفاده کن (مثلاً `Deutsch`، نه `German`)
- `englishName` برای دسترسی‌پذیری و جستجو
- پرچم‌های emoji اختیاری ولی توصیه‌شده
- کلیدها **انگلیسی** می‌مانند (فقط مقادیر ترجمه می‌شوند)
- از `{{variable}}` برای درج متغیر استفاده کن
- placeholderها را حفظ کن: `{{count}}`, `{{name}}`, و غیره

## افزودن زبان به مستندات

مستندات (VitePress) به‌طور پیش‌فرض دوزبانه هستند (English + فارسی). برای افزودن زبان
سوم، [راهنمای i18n](https://vitepress.dev/guide/i18n) VitePress را ببین.