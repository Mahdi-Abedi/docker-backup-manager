import {defineConfig} from 'vitepress'

export default defineConfig({
    title: 'Docker Backup Manager',
    description: 'Backup and restore Docker images and volumes with ease',
    base: '/docker-backup-manager/',
    cleanUrls: true,
    lastUpdated: true,

    head: [
        ['link', {rel: 'icon', type: 'image/svg+xml', href: '/docker-backup-manager/logo.svg'}],
        ['link', {rel: 'preconnect', href: 'https://fonts.googleapis.com'}],
        ['link', {rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: ''}],
        ['link', {
            href: 'https://fonts.googleapis.com/css2?family=Vazirmatn:wght@400;500;600;700&display=swap',
            rel: 'stylesheet',
        }],
    ],

    locales: {
        root: {
            label: 'English',
            lang: 'en',
            themeConfig: {
                nav: [
                    {text: 'Guide', link: '/getting-started'},
                    {text: 'Development', link: '/development-setup'},
                    {
                        text: 'v1.4.0',
                        items: [
                            {
                                text: 'Changelog',
                                link: 'https://github.com/Mahdi-Abedi/docker-backup-manager/blob/main/CHANGELOG.md'
                            },
                            {text: 'Releases', link: 'https://github.com/Mahdi-Abedi/docker-backup-manager/releases'},
                        ],
                    },
                ],
                sidebar: [
                    {
                        text: 'Guide',
                        items: [
                            {text: 'Getting Started', link: '/getting-started'},
                            {text: 'Images', link: '/images'},
                            {text: 'Backups', link: '/backups'},
                            {text: 'Volumes', link: '/volumes'},
                            {text: 'Settings', link: '/settings'},
                            {text: 'Keyboard Shortcuts', link: '/shortcuts'},
                        ],
                    },
                    {
                        text: 'Help',
                        items: [
                            {text: 'Troubleshooting', link: '/troubleshooting'},
                        ],
                    },
                    {
                        text: 'Advanced',
                        items: [
                            {text: 'Advanced Features', link: '/advanced-features'},
                        ],
                    },
                    {
                        text: 'Development',
                        items: [
                            {text: 'Development Setup', link: '/development-setup'},
                            {text: 'Adding a Language', link: '/adding-language'},
                        ],
                    },
                ],
                footer: {
                    message: 'Released under the MIT License.',
                    copyright: 'Copyright © 2026 Mahdi Abedi',
                },
                docFooter: {prev: 'Previous page', next: 'Next page'},
                outline: {label: 'On this page'},
                returnToTopLabel: 'Return to top',
                sidebarMenuLabel: 'Menu',
                darkModeSwitchLabel: 'Appearance',
                lightModeSwitchTitle: 'Switch to light theme',
                darkModeSwitchTitle: 'Switch to dark theme',
                langMenuLabel: 'Change language',
            },
        },

        fa: {
            label: 'فارسی',
            lang: 'fa-IR',
            link: '/fa/',
            themeConfig: {
                nav: [
                    {text: 'راهنما', link: '/fa/getting-started'},
                    {text: 'توسعه', link: '/fa/development-setup'},
                    {
                        text: 'نسخه 1.4.0',
                        items: [
                            {
                                text: 'تاریخچه تغییرات',
                                link: 'https://github.com/Mahdi-Abedi/docker-backup-manager/blob/main/CHANGELOG.md'
                            },
                            {text: 'انتشارها', link: 'https://github.com/Mahdi-Abedi/docker-backup-manager/releases'},
                        ],
                    },
                ],
                sidebar: [
                    {
                        text: 'راهنما',
                        items: [
                            {text: 'شروع', link: '/fa/getting-started'},
                            {text: 'ایمیج‌ها', link: '/fa/images'},
                            {text: 'بک‌آپ‌ها', link: '/fa/backups'},
                            {text: 'والیوم‌ها', link: '/fa/volumes'},
                            {text: 'تنظیمات', link: '/fa/settings'},
                            {text: 'میانبرهای کیبورد', link: '/fa/shortcuts'},
                        ],
                    },
                    {
                        text: 'کمک',
                        items: [
                            {text: 'عیب‌یابی', link: '/fa/troubleshooting'},
                        ],
                    },
                    {
                        text: 'پیشرفته',
                        items: [
                            {text: 'امکانات پیشرفته', link: '/fa/advanced-features'},
                        ],
                    },
                    {
                        text: 'توسعه',
                        items: [
                            {text: 'راه‌اندازی توسعه', link: '/fa/development-setup'},
                            {text: 'افزودن زبان جدید', link: '/fa/adding-language'},
                        ],
                    },
                ],
                footer: {
                    message: 'منتشر شده تحت لایسنس MIT.',
                    copyright: 'کپی‌رایت © ۲۰۲۶ مهدی عابدی',
                },
                docFooter: {prev: 'صفحه قبل', next: 'صفحه بعد'},
                outline: {label: 'در این صفحه'},
                returnToTopLabel: 'بازگشت به بالا',
                sidebarMenuLabel: 'منو',
                darkModeSwitchLabel: 'ظاهر',
                lightModeSwitchTitle: 'تغییر به تم روشن',
                darkModeSwitchTitle: 'تغییر به تم تاریک',
                langMenuLabel: 'تغییر زبان',
            },
        },
    },

    themeConfig: {
        logo: '/logo.svg',
        socialLinks: [
            {icon: 'github', link: 'https://github.com/Mahdi-Abedi/docker-backup-manager'},
        ],
    },
})