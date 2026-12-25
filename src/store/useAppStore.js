// src/store/useAppStore.js
// Navigation state: which screen is showing and what it was opened against.
// Training data lives in the sheet (lib/useSheetData) and configuration in
// lib/settings — nothing here needs to outlive the page except the tab.

import { create } from 'zustand'
import { persist } from 'zustand/middleware'

const TABS = ['calendar', 'splits', 'history', 'progress']

const useAppStore = create(
  persist(
    (set) => ({
      // 'calendar' | 'quicklog' | 'splits' | 'workout' | 'history' | 'progress'
      view: 'calendar',
      quickLogISO: null,     // day Quick Log is editing
      sessionISO: null,      // day the Guided Session is logging
      exerciseSheet: null,   // exercise name shown in the detail sheet

      setView: (view) => set({ view }),
      openQuickLog: (iso) => set({ quickLogISO: iso, view: 'quicklog' }),
      startGuidedSession: (iso) => set({ sessionISO: iso, view: 'workout' }),
      endGuidedSession: () => set({ sessionISO: null, view: 'calendar' }),
      openExercise: (name) => set({ exerciseSheet: name }),
      closeExercise: () => set({ exerciseSheet: null }),
    }),
    {
      name: 'workout-app-storage',
      version: 2,
      // Reopen on the tab you left; a half-finished session is resumed from
      // the calendar rather than by dropping you back into it.
      partialize: (s) => ({ view: TABS.includes(s.view) ? s.view : 'calendar' }),
      migrate: (old) => {
        // Earlier versions kept splits and sessions here. Nothing reads them
        // any more, but they are the user's data — park a copy, don't drop it.
        if (old?.splits?.length || old?.sessions?.length) {
          try {
            localStorage.setItem('workout-app-storage:legacy', JSON.stringify({ splits: old.splits, sessions: old.sessions }))
          } catch {}
        }
        return { view: TABS.includes(old?.view) ? old.view : 'calendar' }
      },
    }
  )
)

export default useAppStore
