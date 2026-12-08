import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { toast } from './components/toast'
import '@fontsource/nunito/latin-400.css'
import '@fontsource/nunito/latin-600.css'
import '@fontsource/nunito/latin-700.css'
import '@fontsource/nunito/latin-800.css'
import '@fontsource/nunito/latin-900.css'
import './index.css'
import { initPlatform } from './platform/native'
import { notifications } from './platform/notifications'
import { storage } from './platform/storage'
import { widget } from './platform/widget'

initPlatform()
// Ask the browser not to evict IndexedDB under storage pressure (no prompt; installed PWAs usually get it).
navigator.storage?.persist?.().catch(() => {})
storage.ensureDropSeed()
storage.migrateGoal().then((moved) => moved && toast('Your weekly goal is now Chill (2 a week) from Monday.', 3500))
notifications.init(() => { window.location.hash = '/' })
widget.init()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
