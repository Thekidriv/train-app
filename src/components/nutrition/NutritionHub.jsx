import React, { useEffect } from 'react'
import { BookOpen, ChefHat, CalendarRange, Bookmark, Activity } from 'lucide-react'
import useNutritionStore from '../../store/useNutritionStore'
import { STARTER_RECIPES } from '../../lib/nutrition/starterRecipes'
import { consumeSharedPayload } from '../../lib/nutrition/shareTarget'
import { startAutoSync } from '../../lib/nutrition/sync'
import DiaryView from './diary/DiaryView'
import RecipesView from './recipes/RecipesView'
import PlanView from './plan/PlanView'
import InboxView from './inbox/InboxView'
import BodyView from './body/BodyView'

const TABS = [
  { id: 'diary', label: 'Diary', Icon: BookOpen },
  { id: 'recipes', label: 'Recipes', Icon: ChefHat },
  { id: 'plan', label: 'Plan', Icon: CalendarRange },
  { id: 'inbox', label: 'Saved', Icon: Bookmark },
  { id: 'body', label: 'Body', Icon: Activity },
]

export default function NutritionHub() {
  const tab = useNutritionStore((s) => s.tab)
  const setTab = useNutritionStore((s) => s.setTab)
  const seedRecipes = useNutritionStore((s) => s.seedRecipes)
  const addInboxItem = useNutritionStore((s) => s.addInboxItem)

  // First run: add the starter recipes (no-op afterwards).
  useEffect(() => {
    seedRecipes(STARTER_RECIPES)
  }, [seedRecipes])

  // Background sync, only when the user has switched it on. Never throws.
  useEffect(() => {
    startAutoSync()
  }, [])

  // Something was shared into the app (e.g. an Instagram reel): save it.
  useEffect(() => {
    const shared = consumeSharedPayload()
    if (shared && (shared.url || shared.title || shared.note)) {
      addInboxItem(shared)
      setTab('inbox')
    }
  }, [addInboxItem, setTab])

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="flex-shrink-0 bg-bg-1 border-b border-bg-3 px-2 flex" role="tablist">
        {TABS.map(({ id, label, Icon }) => {
          const active = tab === id
          return (
            <button
              key={id}
              role="tab"
              aria-selected={active}
              onClick={() => setTab(id)}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
                active ? 'text-accent border-accent' : 'text-txt-muted border-transparent'
              }`}
            >
              <Icon size={15} />
              {label}
            </button>
          )
        })}
      </div>
      <div className="flex-1 overflow-y-auto">
        {tab === 'diary' && <DiaryView />}
        {tab === 'recipes' && <RecipesView />}
        {tab === 'plan' && <PlanView />}
        {tab === 'inbox' && <InboxView />}
        {tab === 'body' && <BodyView />}
      </div>
    </div>
  )
}
