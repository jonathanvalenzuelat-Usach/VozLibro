import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import MobileApp from './MobileApp.tsx'
import { loadMobileReading } from './lib/mobile-reading'

const root = createRoot(document.getElementById('root')!)

if (!window.audiobook && import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('./sw.js').catch((error: unknown) => {
    console.error('No se pudo activar el modo instalable de VozLibro:', error)
  })
}

if (window.audiobook) {
  root.render(<StrictMode><App /></StrictMode>)
} else {
  void loadMobileReading()
    .then((reading) => root.render(<StrictMode><MobileApp initialReading={reading} /></StrictMode>))
    .catch((error: unknown) => root.render(
      <StrictMode>
        <MobileApp
          initialReading={null}
          initialRestoreError={error instanceof Error ? error.message : 'No se pudo abrir el almacenamiento local.'}
        />
      </StrictMode>,
    ))
}
