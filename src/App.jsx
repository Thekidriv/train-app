import React, { Suspense, lazy, useEffect } from 'react'
import Header from './components/layout/Header'
import BottomNav from './components/layout/BottomNav'
import CalendarHome from './components/calendar/CalendarHome'
import QuickLog from './components/quicklog/QuickLog'
import RoutinesList from './components/routines/RoutinesList'
import GuidedSession from './components/session/GuidedSession'
import HistoryView from './components/history/HistoryView'
import ProgressView from './components/progress/ProgressView'
import useAppStore from './store/useAppStore'
import { SHARE_PARAMS } from './lib/nutrition/shareTarget'

// The Food tab is loaded on first open so the workout screens stay fast.
const NutritionHub = lazy(() => import('./components/nutrition/NutritionHub'))

export default function App() {
  const { view, setView } = useAppStore()

  // Opened from another app's share menu: the Food tab is what saves the
  // shared link, so go there even if the app was last left on another screen.
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search)
      if (Object.values(SHARE_PARAMS).some((k) => params.has(k))) setView('nutrition')
    } catch {
      // No usable address: nothing was shared.
    }
  }, [setView])

  return (
    <div className="flex flex-col h-screen max-h-screen bg-bg overflow-hidden">
      <Header />
      <main className="flex-1 overflow-hidden flex flex-col">
        {view === 'calendar' && <CalendarHome />}
        {view === 'quicklog' && <QuickLog />}
        {view === 'splits' && <RoutinesList />}
        {view === 'workout' && <GuidedSession />}
        {view === 'history' && <HistoryView />}
        {view === 'progress' && <ProgressView />}
        {view === 'nutrition' && (
          <Suspense fallback={<div className="p-6 text-sm text-txt-secondary">Loading Food…</div>}>
            <NutritionHub />
          </Suspense>
        )}
      </main>
      <BottomNav />
    </div>
  )
}
