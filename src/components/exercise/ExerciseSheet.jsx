// src/components/exercise/ExerciseSheet.jsx
// Everything about one exercise, in a sheet that slides over whatever screen
// asked for it: the movement, the muscles it works, your numbers, what to
// aim for next, and how to do it. Opened from anywhere with
// useAppStore.getState().openExercise(name).

import React, { useEffect, useMemo, useState } from 'react'
import { X, Trophy, Sparkles, TrendingUp } from 'lucide-react'
import { AreaChart, Area, ResponsiveContainer, YAxis } from 'recharts'
import {
  exerciseInfo, loadSteps, equipmentLabel, muscleLabel, formatSet,
  isTimed, GROUP_COLOR, CATEGORY_LABEL,
} from '../../lib/exercises'
import { useSheetData, historyFor, statsFor } from '../../lib/useSheetData'
import { suggestNext } from '../../lib/suggest'
import { relativeDay } from '../../lib/dates'
import useAppStore from '../../store/useAppStore'
import { ExerciseHero } from './ExercisePhoto'
import BodyFigure from './BodyFigure'

export default function ExerciseSheet() {
  const name = useAppStore(s => s.exerciseSheet)
  const close = useAppStore(s => s.closeExercise)
  if (!name) return null
  return <Sheet key={name} name={name} onClose={close} />
}

function Sheet({ name, onClose }) {
  const info = exerciseInfo(name)
  const color = GROUP_COLOR[info.muscleGroup] || GROUP_COLOR.Other
  const { rows } = useSheetData()
  const history = historyFor(rows, name)
  const stats = statsFor(rows, name)
  const suggestion = useMemo(() => (history.length ? suggestNext(info, rows) : null), [info, rows, history.length])
  const [steps, setSteps] = useState(null)

  useEffect(() => {
    let live = true
    loadSteps(name).then(s => { if (live) setSteps(s) })
    return () => { live = false }
  }, [name])

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const timed = isTimed(info)
  const metric = timed || !stats?.bestWeight ? 'reps' : 'weight'
  const points = history.map(s => ({
    iso: s.iso,
    value: Math.max(0, ...s.sets.map(r => Number(metric === 'weight' ? r.weight_kg : r.reps) || 0)),
  }))
  const best = stats && (metric === 'weight'
    ? `${stats.bestWeight}kg`
    : `${stats.bestReps}${timed ? 's' : ' reps'}`)

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-end justify-center" onClick={onClose}>
      <div
        role="dialog"
        aria-label={name}
        className="bg-bg-1 w-full sm:max-w-md rounded-t-3xl border-t border-x border-bg-3 flex flex-col max-h-[92vh] overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        <div className="overflow-y-auto overscroll-contain">
          <ExerciseHero name={name}>
            <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-bg-1 to-transparent" />
            <button
              onClick={onClose}
              className="absolute top-3 left-3 w-9 h-9 rounded-full bg-black/55 backdrop-blur flex items-center justify-center text-white"
              aria-label="Close"
            >
              <X size={18} />
            </button>
          </ExerciseHero>

          <div className="px-5 -mt-7 relative pb-8">
            <h2 className="text-white font-bold text-2xl leading-tight">{name}</h2>
            <div className="flex flex-wrap gap-1.5 mt-2.5">
              <Chip style={{ background: `${color}22`, color }}>{info.muscleGroup}</Chip>
              {info.equipment !== 'other' && <Chip>{equipmentLabel(info.equipment)}</Chip>}
              <Chip>{CATEGORY_LABEL[info.category] || 'Accessory'}</Chip>
            </div>

            {info.note && (
              <p className="text-sm text-txt-secondary mt-4 leading-relaxed">{info.note}</p>
            )}

            {/* Your numbers */}
            <Section title="Your numbers">
              {stats ? (
                <>
                  <div className="grid grid-cols-3 gap-2">
                    <Stat label="Best" value={best} icon={<Trophy size={11} className="text-warn" />} />
                    <Stat label="Sessions" value={stats.sessions} />
                    <Stat label="Last" value={relativeDay(stats.last.iso)} />
                  </div>
                  {points.length > 1 && (
                    <div className="mt-3 bg-bg-2 rounded-xl px-2 pt-3 pb-1">
                      <ResponsiveContainer width="100%" height={72}>
                        <AreaChart data={points} margin={{ top: 4, right: 4, bottom: 0, left: 4 }}>
                          <defs>
                            <linearGradient id="sheet-spark" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor={color} stopOpacity={0.4} />
                              <stop offset="100%" stopColor={color} stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <YAxis hide domain={['dataMin', 'dataMax']} />
                          <Area type="monotone" dataKey="value" stroke={color} strokeWidth={2} fill="url(#sheet-spark)" dot={false} />
                        </AreaChart>
                      </ResponsiveContainer>
                      <div className="text-[10px] text-txt-muted text-center pb-1.5">
                        Top {metric === 'weight' ? 'weight' : timed ? 'hold' : 'reps'} per session
                      </div>
                    </div>
                  )}
                  <div className="mt-3 text-[13px] text-txt-secondary tabular-nums">
                    <span className="text-txt-muted">Last time · </span>
                    {stats.last.sets.map(r => formatSet(info, r.weight_kg, r.reps)).join('  ·  ')}
                  </div>
                </>
              ) : (
                <p className="text-sm text-txt-muted">Not logged yet. Your best lifts and trend show up here after the first session.</p>
              )}
            </Section>

            {suggestion && (
              <div className={`mt-4 flex items-start gap-2 rounded-xl px-3.5 py-3 border ${
                suggestion.plateau ? 'bg-warn/10 border-warn/30 text-warn' : 'bg-accent/10 border-accent/30 text-accent-light'
              }`}>
                {suggestion.plateau ? <TrendingUp size={15} className="mt-0.5 flex-shrink-0" /> : <Sparkles size={15} className="mt-0.5 flex-shrink-0" />}
                <div>
                  <div className="text-sm font-semibold">Next: {suggestion.headline}</div>
                  <div className="text-xs opacity-80 mt-0.5">{suggestion.reason}</div>
                </div>
              </div>
            )}

            {(info.primary.length > 0 || info.secondary.length > 0) && (
              <Section title="Muscles worked">
                <div className="flex items-center gap-4">
                  <BodyFigure primary={info.primary} secondary={info.secondary} color={color} height={148} />
                  <div className="flex-1 min-w-0 space-y-2.5">
                    <MuscleList label="Primary" muscles={info.primary} color={color} />
                    {info.secondary.length > 0 && (
                      <MuscleList label="Secondary" muscles={info.secondary} color={`${color}88`} />
                    )}
                  </div>
                </div>
              </Section>
            )}

            {steps?.length > 0 && (
              <Section title="How to do it">
                <ol className="space-y-3">
                  {steps.map((step, i) => (
                    <li key={i} className="flex gap-3">
                      <span className="w-6 h-6 rounded-full bg-bg-3 text-white text-xs font-bold flex items-center justify-center flex-shrink-0 mt-0.5">
                        {i + 1}
                      </span>
                      <p className="text-sm text-txt-secondary leading-relaxed">{step}</p>
                    </li>
                  ))}
                </ol>
              </Section>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function Section({ title, children }) {
  return (
    <section className="mt-6">
      <h3 className="text-[11px] uppercase tracking-widest text-txt-muted font-bold mb-2.5">{title}</h3>
      {children}
    </section>
  )
}

function Chip({ children, style }) {
  return (
    <span className="text-xs font-semibold rounded-full px-2.5 py-1 bg-bg-3 text-txt-secondary" style={style}>
      {children}
    </span>
  )
}

function Stat({ label, value, icon }) {
  return (
    <div className="bg-bg-2 rounded-xl px-3 py-2.5">
      <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-txt-muted">{icon}{label}</div>
      <div className="text-white font-bold text-base tabular-nums mt-0.5 truncate">{value}</div>
    </div>
  )
}

function MuscleList({ label, muscles, color }) {
  return (
    <div>
      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-txt-muted mb-0.5">
        <span className="w-2 h-2 rounded-sm" style={{ background: color }} />
        {label}
      </div>
      <div className="text-sm text-white leading-snug">{muscles.map(muscleLabel).join(', ')}</div>
    </div>
  )
}
