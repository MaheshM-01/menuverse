import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@google/model-viewer'
import './index.css'
import App from './App.tsx'
import { registerPWA, setupInstallPrompt } from './lib/pwa-register'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// PWA Registration
registerPWA()
setupInstallPrompt()
