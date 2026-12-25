// src/lib/useWakeLock.js
// Keeps the screen on while `active` — a phone that locks between sets is
// the fastest way to make logging feel slow. The system drops the lock when
// the app is backgrounded, so it is re-requested on return.

import { useEffect } from 'react'

export function useWakeLock(active) {
  useEffect(() => {
    if (!active || typeof navigator === 'undefined' || !('wakeLock' in navigator)) return
    let lock = null
    let cancelled = false

    const acquire = async () => {
      try {
        const l = await navigator.wakeLock.request('screen')
        if (cancelled) { l.release().catch(() => {}); return }
        lock = l
        l.addEventListener('release', () => { if (lock === l) lock = null })
      } catch {
        // Unsupported or denied — nothing to do.
      }
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible' && !lock) acquire()
    }

    acquire()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisible)
      lock?.release().catch(() => {})
    }
  }, [active])
}
