import DefaultTheme from 'vitepress/theme'
import {watchEffect} from 'vue'
import {useRoute} from 'vitepress'
import './custom.css'

export default {
    extends: DefaultTheme,
    setup() {
        const route = useRoute()
        watchEffect(() => {
            const isPersian = route.path.startsWith('/fa/') || route.path === '/fa' || route.path === '/fa/'
            document.documentElement.lang = isPersian ? 'fa' : 'en'
            document.documentElement.dir = isPersian ? 'rtl' : 'ltr'
        })
    },
}