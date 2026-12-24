// Plan tab: plan the week, get one shopping list, and track what food costs.
import React, { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, CalendarDays, ShoppingCart, Wallet } from 'lucide-react'
import { todayISO, weekOf, addDays } from '../../../lib/nutrition/macros'
import { formatWeekRange } from '../../../lib/nutrition/shopping'
import { Segmented } from './PlanUi'
import WeekSection from './WeekSection'
import ShoppingSection from './ShoppingSection'
import CostsSection from './CostsSection'

const SECTIONS = [
  { id: 'week', label: 'Week', Icon: CalendarDays },
  { id: 'shopping', label: 'Shopping', Icon: ShoppingCart },
  { id: 'costs', label: 'Costs', Icon: Wallet },
]

export default function PlanView() {
  const [section, setSection] = useState('week')
  const [anchor, setAnchor] = useState(() => todayISO())

  const weekDates = useMemo(() => weekOf(anchor), [anchor])
  const thisWeekStart = weekOf(todayISO())[0]
  const offset = Math.round(
    (new Date(`${weekDates[0]}T12:00:00`) - new Date(`${thisWeekStart}T12:00:00`)) / (7 * 86400000)
  )
  const weekLabel =
    offset === 0 ? 'This week' : offset === 1 ? 'Next week' : offset === -1 ? 'Last week' : formatWeekRange(weekDates)

  return (
    <div className="p-4 space-y-4 max-w-2xl mx-auto w-full">
      <Segmented options={SECTIONS} value={section} onChange={setSection} label="Plan sections" />

      {section !== 'costs' && (
        <div className="flex items-center justify-between">
          <button
            onClick={() => setAnchor(addDays(weekDates[0], -7))}
            aria-label="Previous week"
            className="w-11 h-11 -ml-2 flex items-center justify-center text-txt-secondary hover:text-white"
          >
            <ChevronLeft size={22} />
          </button>
          <button
            onClick={() => setAnchor(todayISO())}
            className="flex-1 min-h-[44px] text-center"
            aria-label={`${weekLabel}, ${formatWeekRange(weekDates)}. Go to this week`}
          >
            <span className="block text-white font-bold text-base">{weekLabel}</span>
            {Math.abs(offset) <= 1 && (
              <span className="block text-xs text-txt-secondary">{formatWeekRange(weekDates)}</span>
            )}
          </button>
          <button
            onClick={() => setAnchor(addDays(weekDates[0], 7))}
            aria-label="Next week"
            className="w-11 h-11 -mr-2 flex items-center justify-center text-txt-secondary hover:text-white"
          >
            <ChevronRight size={22} />
          </button>
        </div>
      )}

      {section === 'week' && <WeekSection weekDates={weekDates} onGoShopping={() => setSection('shopping')} />}
      {section === 'shopping' && <ShoppingSection weekDates={weekDates} onGoWeek={() => setSection('week')} />}
      {section === 'costs' && <CostsSection />}
    </div>
  )
}
