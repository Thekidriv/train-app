// src/components/progress/MuscleMap.jsx
// Front and back of the body, each muscle group in its own colour. Tap a
// muscle to open that group's exercises. Built on react-body-highlighter,
// which draws the regions; each group gets a distinct `frequency` so the
// library colours it from our palette.

import React from 'react'
import Model from 'react-body-highlighter'
import { GROUP_REGIONS, GROUP_COLOR } from '../../lib/exercises'

const GROUPS = Object.entries(GROUP_REGIONS).map(([name, muscles]) => ({
  name, muscles, color: GROUP_COLOR[name],
}))
const DATA = GROUPS.map((g, i) => ({ name: g.name, muscles: g.muscles, frequency: i + 1 }))
const COLORS = GROUPS.map(g => g.color)
const GROUP_OF = Object.fromEntries(GROUPS.flatMap(g => g.muscles.map(m => [m, g.name])))

const STYLE = `
.muscle-map svg.rbh polygon { cursor: pointer; transition: filter 160ms ease-out; }
.muscle-map svg.rbh polygon:active { filter: brightness(1.35); }
`

export default function MuscleMap({ onSelectGroup }) {
  const pick = ({ muscle }) => {
    const group = GROUP_OF[muscle]
    if (group) onSelectGroup?.(group)
  }
  const shared = {
    data: DATA,
    highlightedColors: COLORS,
    bodyColor: '#2A2A2A',
    onClick: pick,
    style: { width: 104, height: 208 },
    svgStyle: { width: '100%', height: '100%' },
  }

  return (
    <div className="muscle-map bg-bg-1 border border-bg-3 rounded-2xl p-4">
      <style>{STYLE}</style>
      <div className="flex items-center gap-4">
        <div className="flex gap-1 flex-shrink-0">
          <Model {...shared} type="anterior" />
          <Model {...shared} type="posterior" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[10px] uppercase tracking-widest text-txt-muted font-bold mb-2">Browse by muscle</p>
          <div className="space-y-0.5">
            {GROUPS.map(g => (
              <button
                key={g.name}
                onClick={() => onSelectGroup?.(g.name)}
                className="w-full flex items-center gap-2 text-xs text-txt-secondary hover:text-white py-1 text-left"
              >
                <span className="w-2.5 h-2.5 rounded-sm flex-shrink-0" style={{ background: g.color }} />
                {g.name}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
