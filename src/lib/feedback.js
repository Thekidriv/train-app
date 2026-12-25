// src/lib/feedback.js
// Physical feedback: a tick when a set is logged, a chime when rest is over.

let ctx = null
function audio() {
  if (ctx) return ctx
  try {
    const AC = window.AudioContext || window.webkitAudioContext
    ctx = AC ? new AC() : null
  } catch { ctx = null }
  return ctx
}

/**
 * Browsers only allow sound after a tap. Call this from a tap handler so the
 * chime that fires minutes later, with no tap behind it, is allowed to play.
 */
export function primeAudio() {
  const c = audio()
  if (c?.state === 'suspended') c.resume().catch(() => {})
}

export function vibrate(pattern) {
  try { navigator.vibrate?.(pattern) } catch {}
}

/** Three rising notes. */
export function restOverChime() {
  vibrate([120, 60, 120])
  const c = audio()
  if (!c) return
  if (c.state === 'suspended') c.resume().catch(() => {})
  ;[660, 880, 1100].forEach((freq, i) => {
    const osc = c.createOscillator()
    const gain = c.createGain()
    osc.connect(gain)
    gain.connect(c.destination)
    osc.type = 'sine'
    osc.frequency.value = freq
    const start = c.currentTime + i * 0.22
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(0.25, start + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.22)
    osc.start(start)
    osc.stop(start + 0.25)
  })
}
