// src/components/nutrition/shared/MacroBits.jsx
// Small display helpers shared by the diary and the food picker:
// number formatting, macro colours, progress bars and a nutrient preview row.

import React from 'react'

export const MACRO_COLORS = {
  kcal: '#FFFFFF',
  protein: '#4F86F7',
  carbs: '#34C759',
  fat: '#FF9F0A',
}

function n(v) {
  const x = typeof v === 'string' ? parseFloat(v) : v
  return Number.isFinite(x) ? x : 0
}

/** Parse what a user typed into a number field ('' and junk become 0). */
export function parseNum(v) {
  return n(String(v ?? '').replace(',', '.'))
}

/** Whole calories. */
export function fmtKcal(v) {
  return String(Math.round(n(v)))
}

/** Grams of a macro, one decimal. */
export function fmtG(v) {
  return (Math.round(n(v) * 10) / 10).toFixed(1)
}

/** An amount of food: whole numbers, one decimal only when it is small. */
export function fmtAmount(v) {
  const x = n(v)
  if (x > 0 && x < 10 && Math.round(x) !== x) return (Math.round(x * 10) / 10).toString()
  return String(Math.round(x))
}

/** Servings: 1, 1.5, 0.25 (never a trailing zero). */
export function fmtServings(v) {
  return (Math.round(n(v) * 100) / 100).toString()
}

export function fmtMoney(v) {
  return `$${n(v).toFixed(2)}`
}

/** Value a number input should show for a stored number. */
export function inputNum(v, decimals = 1) {
  const x = n(v)
  if (!(x > 0)) return ''
  const f = Math.pow(10, decimals)
  return (Math.round(x * f) / f).toString()
}

/** A labelled progress bar: "Protein  82.5 / 130 g". */
export function MacroBar({ label, value, target, color, unit = 'g' }) {
  const t = n(target)
  const ratio = t > 0 ? Math.max(0, Math.min(1, n(value) / t)) : 0
  const over = t > 0 && n(value) > t
  return (
    <div className="min-w-0">
      {/* Stacked, not side by side: at phone width "102.2 / 130 g" does not fit next to the label. */}
      <div>
        <span className="block text-[11px] font-semibold text-txt-secondary">{label}</span>
        <span className="block text-[11px] tabular-nums text-txt-muted truncate">
          <span className={over ? 'text-white font-semibold' : 'text-white'}>
            {unit === 'g' ? fmtG(value) : fmtKcal(value)}
          </span>
          {t > 0 ? ` / ${fmtKcal(t)}` : ''} {unit}
        </span>
      </div>
      <div
        className="mt-1 h-2 rounded-full bg-bg-3 overflow-hidden"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={Math.round(t)}
        aria-valuenow={Math.round(n(value))}
      >
        <div
          className="h-full rounded-full transition-[width] duration-300"
          style={{ width: `${ratio * 100}%`, backgroundColor: color }}
        />
      </div>
    </div>
  )
}

/** Calorie ring with a centred label. Fixed size, so nothing shifts. */
export function MacroRing({ value, target, size = 112, stroke = 10, children }) {
  const t = n(target)
  const ratio = t > 0 ? Math.max(0, Math.min(1, n(value) / t)) : 0
  const over = t > 0 && n(value) > t
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  return (
    <div className="relative flex-shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#272727" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={over ? '#FF9F0A' : '#FFFFFF'}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - ratio)}
          style={{ transition: 'stroke-dashoffset 300ms' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  )
}

/** Four fixed-width cells: kcal, protein, carbs, fat (plus fiber if asked). */
export function MacroPreview({ nutrients, showFiber = false, className = '' }) {
  const cells = [
    { key: 'kcal', label: 'kcal', value: fmtKcal(nutrients?.kcal), color: MACRO_COLORS.kcal },
    { key: 'protein', label: 'Protein', value: `${fmtG(nutrients?.protein)} g`, color: MACRO_COLORS.protein },
    { key: 'carbs', label: 'Carbs', value: `${fmtG(nutrients?.carbs)} g`, color: MACRO_COLORS.carbs },
    { key: 'fat', label: 'Fat', value: `${fmtG(nutrients?.fat)} g`, color: MACRO_COLORS.fat },
  ]
  if (showFiber) cells.push({ key: 'fiber', label: 'Fiber', value: `${fmtG(nutrients?.fiber)} g`, color: '#9B9B9B' })
  return (
    <div
      className={`grid gap-2 ${className}`}
      style={{ gridTemplateColumns: `repeat(${cells.length}, minmax(0, 1fr))` }}
      aria-live="polite"
    >
      {cells.map((c) => (
        <div key={c.key} className="bg-bg-2 rounded-xl px-1 py-2 text-center min-w-0">
          <div className="text-sm font-bold tabular-nums truncate" style={{ color: c.color }}>
            {c.value}
          </div>
          <div className="text-[10px] text-txt-muted mt-0.5">{c.label}</div>
        </div>
      ))}
    </div>
  )
}
