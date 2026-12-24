import React, { Suspense, lazy } from 'react'
import Header from './components/layout/Header'
import BottomNav from './components/layout/BottomNav'
import CalendarHome from './components/calendar/CalendarHome'
import QuickLog from './components/quicklog/QuickLog'
import RoutinesList from './components/routines/RoutinesList'
import GuidedSession from './components/session/GuidedSession'
import HistoryView from './components/history/HistoryView'
import useAppStore from './store/useAppStore'

// Charts are the heaviest code in the app and aren't needed to log a set,
// so the two screens that draw them load on demand.
const ProgressView = lazy(() => import('./components/progress/ProgressView'))
const ExerciseSheet = lazy(() => import('./components/exercise/ExerciseSheet'))

export default function App() {
  const view = useAppStore(s => s.view)
  const sessionISO = useAppStore(s => s.sessionISO)
  const quickLogISO = useAppStore(s => s.quickLogISO)
  const exerciseSheet = useAppStore(s => s.exerciseSheet)

  return (
    <div className="flex flex-col h-[100dvh] bg-bg overflow-hidden">
      <Header />
      <main className="flex-1 overflow-hidden flex flex-col">
        {view === 'calendar' && <CalendarHome />}
        {view === 'quicklog' && <QuickLog key={quickLogISO} />}
        {view === 'splits' && <RoutinesList />}
        {view === 'workout' && <GuidedSession key={sessionISO} />}
        {view === 'history' && <HistoryView />}
        {view === 'progress' && <Suspense fallback={null}><ProgressView /></Suspense>}
      </main>
      <BottomNav />
      {exerciseSheet && <Suspense fallback={null}><ExerciseSheet /></Suspense>}
    </div>
  )
}
