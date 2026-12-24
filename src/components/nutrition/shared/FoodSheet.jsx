// src/components/nutrition/shared/FoodSheet.jsx
// Bottom-sheet shell plus the small form controls used by the food picker
// and the diary sheets. Slides up from the bottom on phones, centred on
// wider screens. Closes on backdrop tap and on Escape.

import React, { useEffect } from 'react'
import { X, ChevronLeft, Minus, Plus } from 'lucide-react'

export default function FoodSheet({ open, onClose, title, onBack, children, footer, zClass = 'z-50' }) {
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
      className={`fixed inset-0 ${zClass} bg-black/60 flex items-end sm:items-center justify-center sm:p-4`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="bg-bg-1 w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl border border-bg-3 flex flex-col max-h-[90vh] pb-safe"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="flex items-center gap-1 pl-2 pr-2 py-1.5 border-b border-bg-3 flex-shrink-0">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              aria-label="Back"
              className="w-11 h-11 flex items-center justify-center text-txt-secondary hover:text-white"
            >
              <ChevronLeft size={22} />
            </button>
          ) : (
            <span className="w-2" />
          )}
          <h2 className="flex-1 min-w-0 truncate text-base font-bold text-white">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-11 h-11 flex items-center justify-center text-txt-secondary hover:text-white"
          >
            <X size={20} />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">{children}</div>
        {footer ? <div className="flex-shrink-0 border-t border-bg-3 p-3">{footer}</div> : null}
      </div>
    </div>
  )
}

/** Labelled input. 16px text so iOS does not zoom; 48px tall. */
export function FoodField({ label, suffix, prefix, className = '', inputClassName = '', numeric = true, ...rest }) {
  return (
    <label className={`block min-w-0 ${className}`}>
      {label ? <span className="block text-[11px] font-semibold text-txt-secondary mb-1">{label}</span> : null}
      <span className="flex items-center h-12 bg-bg-2 border border-bg-3 rounded-xl px-3 focus-within:border-accent">
        {prefix ? <span className="text-txt-muted text-base mr-1">{prefix}</span> : null}
        <input
          {...(numeric ? { inputMode: 'decimal', autoComplete: 'off' } : {})}
          {...rest}
          className={`flex-1 min-w-0 w-full bg-transparent text-white text-base outline-none placeholder:text-txt-muted ${inputClassName}`}
        />
        {suffix ? <span className="text-txt-muted text-sm ml-1 flex-shrink-0">{suffix}</span> : null}
      </span>
    </label>
  )
}

/** Minus / value / plus. Buttons are 48px square. */
export function FoodStepper({ value, onChange, step = 0.5, min = 0.5, label, format }) {
  const v = Number(value) || 0
  const dec = () => onChange(Math.max(min, Math.round((v - step) * 100) / 100))
  const inc = () => onChange(Math.round((v + step) * 100) / 100)
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={dec}
        disabled={v <= min}
        aria-label={`Less ${label || ''}`.trim()}
        className="w-12 h-12 rounded-xl bg-bg-2 border border-bg-3 flex items-center justify-center text-white disabled:opacity-30"
      >
        <Minus size={18} />
      </button>
      <div className="flex-1 text-center min-w-0">
        <div className="text-lg font-bold text-white tabular-nums">{format ? format(v) : v}</div>
        {label ? <div className="text-[11px] text-txt-muted">{label}</div> : null}
      </div>
      <button
        type="button"
        onClick={inc}
        aria-label={`More ${label || ''}`.trim()}
        className="w-12 h-12 rounded-xl bg-bg-2 border border-bg-3 flex items-center justify-center text-white"
      >
        <Plus size={18} />
      </button>
    </div>
  )
}

/** Full-width primary action for sheet footers. */
export function FoodPrimaryButton({ children, className = '', ...rest }) {
  return (
    <button
      type="button"
      {...rest}
      className={`w-full h-12 rounded-xl bg-accent hover:bg-accent-dark text-white text-base font-semibold flex items-center justify-center gap-2 disabled:opacity-40 ${className}`}
    >
      {children}
    </button>
  )
}
