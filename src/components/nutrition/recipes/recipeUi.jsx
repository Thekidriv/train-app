// src/components/nutrition/recipes/recipeUi.jsx
// Small pieces shared by the recipe screens: formatting, a bottom sheet,
// macro tiles, meal chips and a stepper.

import React, { useEffect } from 'react'
import { X, Minus, Plus } from 'lucide-react'
import { MEALS } from '../../../lib/nutrition/macros'

export const MACRO = { kcal: '#FFFFFF', protein: '#4F86F7', carbs: '#34C759', fat: '#FF9F0A' }

export const inputCls =
  'w-full bg-bg-2 border border-bg-3 rounded-xl px-3 min-h-[44px] text-base text-white placeholder:text-txt-muted focus:outline-none focus:border-accent'

export const labelCls = 'block text-xs font-semibold text-txt-secondary mb-1.5'

/** Parse a typed number ('' and junk become 0, comma decimals accepted). */
export function parseNum(v) {
  const n = parseFloat(String(v ?? '').replace(',', '.'))
  return Number.isFinite(n) ? n : 0
}

export function fmtMoney(v) {
  return `$${(Number(v) || 0).toFixed(2)}`
}

/** Grams or a count: whole numbers, one decimal only below 10. */
export function fmtAmount(v) {
  const n = Number(v) || 0
  if (n > 0 && n < 10) return String(Math.round(n * 10) / 10)
  return String(Math.round(n))
}

/** 1, 1.5, 2.25: never a trailing zero. */
export function fmtCount(v) {
  return String(Math.round((Number(v) || 0) * 100) / 100)
}

export function newId(prefix = 'id') {
  const rand =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().slice(0, 12)
      : Math.random().toString(36).slice(2, 12) + Date.now().toString(36)
  return `${prefix}:${rand}`
}

/** Only http(s) links are ever rendered. Returns '' for anything else. */
export function safeUrl(raw) {
  const s = String(raw || '').trim()
  if (!s) return ''
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`
  try {
    const u = new URL(withScheme)
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : ''
  } catch {
    return ''
  }
}

export function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

/** Steps are stored as one string, one step per line. */
export function splitSteps(steps) {
  return String(steps || '')
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/^(\d+[.)]|[-*•])\s+/, ''))
    .filter(Boolean)
}

/** Bottom sheet: closes on backdrop tap, Escape, or the close button. */
export function Sheet({ open, onClose, title, children, footer }) {
  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null
  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.()
      }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="bg-bg-1 w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between pl-4 pr-2 py-2 border-b border-bg-3 flex-shrink-0">
          <h3 className="text-base font-bold text-white truncate">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-11 h-11 flex items-center justify-center text-txt-secondary hover:text-white"
          >
            <X size={20} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-4">{children}</div>
        {footer && (
          <div
            className="flex-shrink-0 p-4 border-t border-bg-3 pb-safe"
            style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}

/** Four tiles: calories, protein, carbs, fat. */
export function MacroTiles({ nutrients }) {
  const n = nutrients || {}
  const tiles = [
    { key: 'kcal', label: 'Calories', value: Math.round(n.kcal || 0), unit: '' },
    { key: 'protein', label: 'Protein', value: Math.round(n.protein || 0), unit: 'g' },
    { key: 'carbs', label: 'Carbs', value: Math.round(n.carbs || 0), unit: 'g' },
    { key: 'fat', label: 'Fat', value: Math.round(n.fat || 0), unit: 'g' },
  ]
  return (
    <div className="grid grid-cols-4 gap-2">
      {tiles.map((t) => (
        <div key={t.key} className="bg-bg-2 rounded-xl py-2 px-1 text-center min-w-0">
          <div className="text-base font-bold tabular-nums" style={{ color: MACRO[t.key] }}>
            {t.value}
            {t.unit}
          </div>
          <div className="text-[11px] text-txt-muted">{t.label}</div>
        </div>
      ))}
    </div>
  )
}

/** One-line macro summary used on cards and in previews. */
export function MacroLine({ nutrients, className = '' }) {
  const n = nutrients || {}
  return (
    <div className={`flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs tabular-nums ${className}`}>
      <span className="font-semibold text-white">{Math.round(n.kcal || 0)} kcal</span>
      <span style={{ color: MACRO.protein }}>P {Math.round(n.protein || 0)}g</span>
      <span style={{ color: MACRO.carbs }}>C {Math.round(n.carbs || 0)}g</span>
      <span style={{ color: MACRO.fat }}>F {Math.round(n.fat || 0)}g</span>
    </div>
  )
}

export function Chip({ active, onClick, children, className = '', ...rest }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={!!active}
      className={`flex-shrink-0 px-3.5 min-h-[44px] rounded-full text-sm font-semibold border transition-colors ${
        active ? 'bg-accent border-accent text-white' : 'bg-bg-2 border-bg-3 text-txt-secondary'
      } ${className}`}
      {...rest}
    >
      {children}
    </button>
  )
}

export function MealChips({ value, onChange }) {
  return (
    <div className="grid grid-cols-4 gap-2">
      {MEALS.map((m) => (
        <button
          key={m.id}
          type="button"
          onClick={() => onChange(m.id)}
          aria-pressed={value === m.id}
          className={`min-h-[44px] rounded-xl text-xs font-semibold border transition-colors ${
            value === m.id ? 'bg-accent border-accent text-white' : 'bg-bg-2 border-bg-3 text-txt-secondary'
          }`}
        >
          {m.label}
        </button>
      ))}
    </div>
  )
}

export function Stepper({ value, onChange, step = 0.5, min = 0.5, label }) {
  const v = parseNum(value)
  const set = (next) => onChange(Math.max(min, Math.round(next * 100) / 100))
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => set(v - step)}
        disabled={v <= min}
        aria-label={`Less ${label || ''}`.trim()}
        className="w-11 h-11 rounded-xl bg-bg-2 border border-bg-3 flex items-center justify-center text-white disabled:opacity-40"
      >
        <Minus size={18} />
      </button>
      <input
        inputMode="decimal"
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => set(parseNum(value) || min)}
        className={`${inputCls} text-center tabular-nums flex-1`}
      />
      <button
        type="button"
        onClick={() => set(v + step)}
        aria-label={`More ${label || ''}`.trim()}
        className="w-11 h-11 rounded-xl bg-bg-2 border border-bg-3 flex items-center justify-center text-white"
      >
        <Plus size={18} />
      </button>
    </div>
  )
}

export function PrimaryButton({ children, className = '', ...rest }) {
  return (
    <button
      type="button"
      className={`w-full min-h-[48px] rounded-xl bg-accent text-white font-semibold text-base flex items-center justify-center gap-2 disabled:opacity-40 active:bg-accent-dark ${className}`}
      {...rest}
    >
      {children}
    </button>
  )
}
