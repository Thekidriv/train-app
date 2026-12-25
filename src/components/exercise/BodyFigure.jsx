// src/components/exercise/BodyFigure.jsx
// Front and back body outlines with the muscles an exercise works lit up:
// primary movers at full strength, secondary muscles dimmed.

import React from 'react'
import Model from 'react-body-highlighter'
import { regionsFor } from '../../lib/exercises'

const BODY = '#2A2A2A'

export default function BodyFigure({ primary = [], secondary = [], color = '#4F86F7', height = 150 }) {
  const main = regionsFor(primary)
  const support = regionsFor(secondary).filter(r => !main.includes(r))
  const data = [
    ...(support.length ? [{ name: 'Secondary', muscles: support, frequency: 1 }] : []),
    ...(main.length ? [{ name: 'Primary', muscles: main, frequency: 2 }] : []),
  ]
  const shared = {
    data,
    bodyColor: BODY,
    highlightedColors: [`${color}66`, color],
    style: { height, width: height / 2 },
    svgStyle: { height: '100%', width: '100%' },
  }
  return (
    <div className="flex items-center justify-center gap-3 pointer-events-none" aria-hidden="true">
      <Model {...shared} type="anterior" />
      <Model {...shared} type="posterior" />
    </div>
  )
}
