import { createApp } from 'vue'
import '@fontsource/nunito/latin-400.css'
import '@fontsource/nunito/latin-700.css'
import '@fontsource/nunito/latin-800.css'
import './assets/styles.css'
import App from './App.vue'

import { initUpdates } from './lib/appUpdate.js'

createApp(App).mount('#app')
initUpdates()
