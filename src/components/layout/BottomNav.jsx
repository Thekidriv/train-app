import React from 'react'
import { CalendarDays, LayoutGrid, Clock, BarChart2 } from 'lucide-react'
import useAppStore from '../../store/useAppStore'

const TABS = [
  ['calendar', 'Home', CalendarDays],
  ['splits', 'Routines', LayoutGrid],
  ['history', 'History', Clock],
  ['progress', 'Progress', BarChart2],
]

export default function BottomNav() {
  const view = useAppStore(s => s.view)
  const setView = useAppStore(s => s.setView)
  // Logging screens are full-height; the tab bar would only get in the way.
  if (view === 'workout' || view === 'quicklog') return null

  return (
    <nav className="bg-bg-1 border-t border-bg-3 flex items-stretch justify-around px-2 flex-shrink-0 z-20 pb-safe">
      {TABS.map(([key, label, Icon]) => (
        <button
          key={key}
          onClick={() => setView(key)}
          aria-current={view === key ? 'page' : undefined}
          className={`flex-1 flex flex-col items-center justify-center gap-0.5 h-16 transition-colors ${
            view === key ? 'text-accent' : 'text-txt-muted'
          }`}
        >
          <Icon size={22} />
          <span className="text-[10px] font-medium">{label}</span>
        </button>
      ))}
    </nav>
  )
}
