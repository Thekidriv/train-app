import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'
import { CATALOG, exerciseInfo, thumbUrl, photoUrl } from './lib/exercises'
import { workoutTypesInPhase, exercisesFor } from './lib/program'
import { activePhase } from './lib/settings'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)

// Offline support. Production only, so the dev server never serves stale code.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', async () => {
    try {
      await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`)
      const reg = await navigator.serviceWorker.ready
      reg.active?.postMessage({ type: 'precache', urls: offlinePhotos() })
    } catch {}
  })
}

/** Every thumbnail, plus full photos for the exercises in the active phase's workouts. */
function offlinePhotos() {
  const abs = (u) => new URL(u, location.href).href
  const urls = new Set()
  for (const ex of CATALOG) {
    const { img } = exerciseInfo(ex.name)
    if (img) urls.add(abs(thumbUrl(img)))
  }
  for (const type of workoutTypesInPhase(activePhase())) {
    for (const ex of exercisesFor(type)) {
      const { img, frames } = exerciseInfo(ex.name)
      if (img) frames.forEach(f => urls.add(abs(photoUrl(img, f))))
    }
  }
  return [...urls]
}
