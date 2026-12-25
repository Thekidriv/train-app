import React from 'react'
import { Dumbbell, CloudOff, Check, RefreshCw, AlertCircle } from 'lucide-react'
import { useSyncStatus } from '../../lib/useSheetData'
import { flush } from '../../lib/outbox'

export default function Header() {
  return (
    <header className="h-12 bg-bg-1 border-b border-bg-3 flex items-center justify-between px-4 flex-shrink-0 z-20 pt-safe">
      <div className="flex items-center gap-2">
        <Dumbbell size={18} className="text-accent" />
        <span className="font-bold text-base tracking-tight text-white">Grind</span>
      </div>
      <SyncChip />
    </header>
  )
}

// Says where your sets are: on the sheet, on their way, or waiting on this
// phone for a connection. Tap to retry now.
function SyncChip() {
  const { pending, state, error } = useSyncStatus()
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false
  if (!pending && state !== 'error') return null

  let icon, label, tone
  if (state === 'syncing') {
    icon = <RefreshCw size={11} className="animate-spin" />; label = `Saving ${pending}`; tone = 'text-txt-secondary'
  } else if (offline) {
    icon = <CloudOff size={11} />; label = `${pending} saved on phone`; tone = 'text-warn'
  } else if (state === 'error') {
    icon = <AlertCircle size={11} />; label = `${pending} waiting · retry`; tone = 'text-warn'
  } else {
    icon = <Check size={11} />; label = `${pending} saved`; tone = 'text-txt-secondary'
  }
  return (
    <button
      onClick={() => flush()}
      title={error || 'Sets are stored on this device and sync to your sheet automatically.'}
      className={`flex items-center gap-1.5 text-[11px] font-semibold ${tone}`}
    >
      {icon}{label}
    </button>
  )
}
