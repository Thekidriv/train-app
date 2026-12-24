// src/components/nutrition/body/WeightChart.jsx
// Weigh-ins as dots, 7-day moving average as a line, goal as a dashed line.
// Loaded lazily by WeightCard so recharts stays out of the first paint.

import React, { useMemo } from 'react'
import {
  ComposedChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine,
} from 'recharts'
import { fromISO } from '../../../lib/nutrition/macros'
import { dayNumber, dayNumberToISO, lbToUnit, yDomain } from './WeightMath'

const COLOR_AVG = '#4F86F7'
const COLOR_POINT = '#9B9B9B'
const COLOR_GOAL = '#34C759'

function shortDate(iso) {
  return fromISO(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function ChartTooltip({ active, payload, unit }) {
  if (!active || !payload || !payload.length) return null
  const row = payload[0].payload
  return (
    <div className="bg-bg-2 border border-bg-4 rounded-lg px-2.5 py-1.5 text-xs shadow-lg">
      <div className="text-txt-secondary mb-0.5">{shortDate(row.date)}</div>
      <div className="text-white font-semibold">{row.lb.toFixed(1)} {unit}</div>
      <div style={{ color: COLOR_AVG }}>7-day avg {row.avg.toFixed(1)}</div>
    </div>
  )
}

/**
 * props: rows [{ date, lb, avg }] in lb (already range-filtered, ascending),
 *        unit 'lb' | 'kg', goalLb number.
 */
export default function WeightChart({ rows, unit, goalLb }) {
  const data = useMemo(
    () => rows.map((r) => ({
      date: r.date,
      t: dayNumber(r.date),
      lb: lbToUnit(r.lb, unit),
      avg: lbToUnit(r.avg, unit),
    })),
    [rows, unit],
  )

  const goal = goalLb > 0 ? lbToUnit(goalLb, unit) : null
  const domain = useMemo(
    () => yDomain(data.flatMap((d) => [d.lb, d.avg]), goal),
    [data, goal],
  )

  if (!data.length) return null

  // Give a lone point (or a single day) some room on the time axis.
  const t0 = data[0].t
  const t1 = data[data.length - 1].t
  const xDomain = t1 - t0 < 2 ? [t0 - 1, t1 + 1] : [t0, t1]
  const manyPoints = data.length > 45

  return (
    <div>
      <div className="h-52 -ml-1">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid stroke="#272727" vertical={false} />
            <XAxis
              dataKey="t"
              type="number"
              domain={xDomain}
              tickFormatter={(t) => shortDate(dayNumberToISO(t))}
              tick={{ fill: '#9B9B9B', fontSize: 11 }}
              tickLine={false}
              axisLine={{ stroke: '#272727' }}
              tickCount={4}
              minTickGap={28}
              allowDecimals={false}
            />
            <YAxis
              domain={[domain.min, domain.max]}
              tick={{ fill: '#9B9B9B', fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              width={38}
              tickCount={5}
              allowDecimals={false}
            />
            <Tooltip
              content={<ChartTooltip unit={unit} />}
              cursor={{ stroke: '#3A3A3A', strokeWidth: 1 }}
            />
            {goal !== null && domain.goalInView && (
              <ReferenceLine
                y={goal}
                stroke={COLOR_GOAL}
                strokeDasharray="5 4"
                strokeWidth={1.5}
                ifOverflow="extendDomain"
              />
            )}
            <Line
              dataKey="lb"
              stroke="none"
              strokeWidth={0}
              dot={{ r: manyPoints ? 1.75 : 3, fill: COLOR_POINT, stroke: 'none' }}
              activeDot={{ r: 5, fill: '#FFFFFF', stroke: 'none' }}
              isAnimationActive={false}
            />
            <Line
              dataKey="avg"
              type="monotone"
              stroke={COLOR_AVG}
              strokeWidth={2.5}
              dot={false}
              activeDot={false}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-[11px] text-txt-secondary">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full" style={{ background: COLOR_POINT }} />
          Weigh-in
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-4 h-0.5 rounded" style={{ background: COLOR_AVG }} />
          7-day average
        </span>
        {goal !== null && (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 border-t border-dashed" style={{ borderColor: COLOR_GOAL }} />
            {domain.goalInView
              ? `Goal ${goal.toFixed(1)} ${unit}`
              : `Goal ${goal.toFixed(1)} ${unit} (off chart)`}
          </span>
        )}
      </div>
    </div>
  )
}
