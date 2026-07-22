import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Tipografía premium self-hosted (variable): Geist para texto, Geist Mono para
// cifras. Se sirve desde el bundle, sin peticiones a Google Fonts.
import '@fontsource-variable/geist'
import '@fontsource-variable/geist-mono'
import './index.css'
import App from './App.tsx'
import { aplicarTema, temaGuardado } from './lib/tema'

const temaCache = temaGuardado()
if (temaCache) aplicarTema(temaCache)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
