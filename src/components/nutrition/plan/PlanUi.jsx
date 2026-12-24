// Small shared building blocks for the Plan tab (week, shopping, costs).
import React, { useEffect } from 'react'
import { X, Minus, Plus } from 'lucide-react'

export const INPUT =
  'w-full bg-bg-2 border border-bg-3 rounded-xl px-3 h-11 text-white text-base placeholder:text-txt-muted focus:outline-none focus:border-accent'

/** Bottom sheet: backdrop tap or the close button dismisses it. */
export function Sheet({ open, onClose, title, children, footer }) {
  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => { if (e.key === 'Escape') onClose?.() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null
  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="bg-bg-1 w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl max-h-[90vh] flex flex-col pb-safe"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 pt-4 pb-2 flex-shrink-0">
          <h2 className="text-white font-bold text-lg truncate pr-2">{title}</h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="w-11 h-11 -mr-2 flex items-center justify-center text-txt-secondary hover:text-white"
          >
            <X size={22} />
          </button>
        </div>
        <div className="overflow-y-auto px-4 pb-4 flex-1 min-h-0">{children}</div>
        {footer && <div className="px-4 pt-3 pb-4 border-t border-bg-3 flex-shrink-0">{footer}</div>}
      </div>
    </div>
  )
}

/** Segmented control. options: [{ id, label, Icon? }] */
export function Segmented({ options, value, onChange, label, size = 'md' }) {
  return (
    <div className="flex bg-bg-2 rounded-xl p-1 gap-1" role="tablist" aria-label={label}>
      {options.map(({ id, label: text, Icon }) => {
        const active = id === value
        return (
          <button
            key={id}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(id)}
            className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg font-semibold transition-colors ${
              size === 'sm' ? 'h-9 text-xs' : 'h-10 text-sm'
            } ${active ? 'bg-bg-4 text-white' : 'text-txt-secondary'}`}
          >
            {Icon && <Icon size={15} />}
            {text}
          </button>
        )
      })}
    </div>
  )
}

/** Number with minus / plus buttons. Value is a number. */
export function Stepper({ value, onChange, step = 0.5, min = 0.5, max = 20, label }) {
  const clamp = (v) => Math.max(min, Math.min(max, Math.round(v * 100) / 100))
  return (
    <div className="flex items-center gap-2" aria-label={label}>
      <button
        type="button"
        onClick={() => onChange(clamp(value - step))}
        disabled={value <= min}
        aria-label="Less"
        className="w-11 h-11 rounded-xl bg-bg-2 border border-bg-3 flex items-center justify-center text-white disabled:opacity-40"
      >
        <Minus size={18} />
      </button>
      <div className="min-w-[3.5rem] text-center text-white font-bold text-lg tabular-nums">{value}</div>
      <button
        type="button"
        onClick={() => onChange(clamp(value + step))}
        disabled={value >= max}
        aria-label="More"
        className="w-11 h-11 rounded-xl bg-bg-2 border border-bg-3 flex items-center justify-center text-white disabled:opacity-40"
      >
        <Plus size={18} />
      </button>
    </div>
  )
}

/** Empty state card with an icon, a line of guidance and an optional action. */
export function EmptyState({ Icon, title, children, action, onAction }) {
  return (
    <div className="bg-bg-1 border border-bg-3 rounded-2xl p-6 text-center">
      {Icon && (
        <div className="w-12 h-12 rounded-full bg-bg-2 mx-auto mb-3 flex items-center justify-center text-txt-secondary">
          <Icon size={22} />
        </div>
      )}
      <div className="text-white font-semibold">{title}</div>
      {children && <p className="text-sm text-txt-secondary mt-1">{children}</p>}
      {action && (
        <button
          onClick={onAction}
          className="mt-4 h-11 px-5 rounded-xl bg-accent text-white text-sm font-semibold active:bg-accent-dark"
        >
          {action}
        </button>
      )}
    </div>
  )
}

/** Thin progress bar; turns warn near the limit and danger past it. */
export function BudgetBar({ value, max }) {
  const ratio = max > 0 ? value / max : 0
  const color = ratio > 1 ? 'bg-danger' : ratio > 0.85 ? 'bg-warn' : 'bg-accent'
  return (
    <div
      className="h-2 rounded-full bg-bg-3 overflow-hidden"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={Math.round(max) || 0}
      aria-valuenow={Math.round(value) || 0}
    >
      <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.min(100, Math.max(0, ratio * 100))}%` }} />
    </div>
  )
}

/** Parse a money or number field; returns 0 for anything unusable. */
export function parseNum(v) {
  const n = parseFloat(String(v ?? '').replace(',', '.').replace(/[^0-9.\-]/g, ''))
  return Number.isFinite(n) ? n : 0
}
