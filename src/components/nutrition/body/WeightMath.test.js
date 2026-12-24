import { describe, it, expect } from 'vitest'
import { LB_PER_KG, addDays } from '../../../lib/nutrition/macros'
import {
  cleanWeights, daysBetween, lbToUnit, unitToLb, formatWeight, formatDelta,
  parseWeightInput, movingAverage, trailingAverage, filterRange, currentRate,
  paceStatus, goalProgress, projectGoalDate, dayNumber, dayNumberToISO, yDomain,
} from './WeightMath'

const series = (start, values) => values.map((lb, i) => ({ date: addDays(start, i), lb }))

describe('cleanWeights', () => {
  it('drops bad rows, sorts ascending and does not mutate', () => {
    const input = [
      { date: '2026-03-02', lb: 151 },
      null,
      { date: 'nope', lb: 150 },
      { date: '2026-03-01', lb: '150.5' },
      { date: '2026-03-03', lb: 0 },
    ]
    const copy = JSON.stringify(input)
    expect(cleanWeights(input)).toEqual([
      { date: '2026-03-01', lb: 150.5 },
      { date: '2026-03-02', lb: 151 },
    ])
    expect(JSON.stringify(input)).toBe(copy)
    expect(cleanWeights(undefined)).toEqual([])
  })
})

describe('daysBetween', () => {
  it('counts whole calendar days, across DST and month ends', () => {
    expect(daysBetween('2026-03-01', '2026-03-08')).toBe(7)
    expect(daysBetween('2026-03-07', '2026-03-09')).toBe(2) // US DST change
    expect(daysBetween('2026-02-27', '2026-03-01')).toBe(2)
    expect(daysBetween('2026-03-08', '2026-03-01')).toBe(-7)
  })
})

describe('units', () => {
  it('converts both ways', () => {
    expect(lbToUnit(150, 'lb')).toBe(150)
    expect(lbToUnit(LB_PER_KG * 70, 'kg')).toBeCloseTo(70, 9)
    expect(unitToLb(70, 'kg')).toBeCloseTo(154.32, 2)
  })
  it('formats values and deltas', () => {
    expect(formatWeight(150.26, 'lb')).toBe('150.3')
    expect(formatWeight(154.3236, 'kg')).toBe('70.0')
    expect(formatDelta(1.24, 'lb')).toBe('+1.2')
    expect(formatDelta(-0.44, 'lb')).toBe('-0.4')
    expect(formatDelta(0.01, 'lb')).toBe('0.0')
    expect(formatDelta(-0.01, 'lb')).toBe('0.0')
  })
  it('parses input, with comma decimals, and rejects nonsense', () => {
    expect(parseWeightInput('152.4', 'lb')).toBe(152.4)
    expect(parseWeightInput('70,5', 'kg')).toBeCloseTo(155.43, 2)
    expect(parseWeightInput('', 'lb')).toBeNull()
    expect(parseWeightInput('abc', 'lb')).toBeNull()
    expect(parseWeightInput('5', 'lb')).toBeNull()
    expect(parseWeightInput('1500', 'lb')).toBeNull()
    expect(parseWeightInput('-150', 'lb')).toBeNull()
  })
})

describe('movingAverage', () => {
  it('returns nothing for no data', () => {
    expect(movingAverage([])).toEqual([])
  })
  it('averages a trailing 7-day window', () => {
    const out = movingAverage(series('2026-03-01', [150, 151, 152, 153, 154, 155, 156, 157]))
    expect(out[0].avg).toBe(150)
    expect(out[1].avg).toBe(150.5)
    expect(out[6].avg).toBe(153) // 150..156
    expect(out[7].avg).toBe(154) // 151..157, first day dropped
    expect(out[7].lb).toBe(157)
  })
  it('uses calendar days, so gaps shrink the window instead of stretching it', () => {
    const out = movingAverage([
      { date: '2026-03-01', lb: 150 },
      { date: '2026-03-02', lb: 152 },
      { date: '2026-03-20', lb: 160 },
    ])
    expect(out[2].avg).toBe(160)
  })
  it('handles unsorted input', () => {
    const out = movingAverage([{ date: '2026-03-02', lb: 152 }, { date: '2026-03-01', lb: 150 }])
    expect(out.map((p) => p.date)).toEqual(['2026-03-01', '2026-03-02'])
    expect(out[1].avg).toBe(151)
  })
})

describe('trailingAverage', () => {
  it('is null with no data', () => {
    expect(trailingAverage([])).toBeNull()
  })
  it('averages the 7 days ending on the latest weigh-in', () => {
    const w = series('2026-03-01', [150, 151, 152, 153, 154, 155, 156, 157])
    expect(trailingAverage(w)).toBe(154)
  })
  it('can end on a given day and returns null for an empty window', () => {
    const w = series('2026-03-01', [150, 152])
    expect(trailingAverage(w, 7, '2026-03-01')).toBe(150)
    expect(trailingAverage(w, 7, '2026-04-01')).toBeNull()
  })
})

describe('filterRange', () => {
  const rows = [
    { date: '2026-01-01' }, { date: '2026-04-15' }, { date: '2026-05-20' }, { date: '2026-06-01' },
  ]
  it('keeps the last 30 or 90 days, or everything', () => {
    expect(filterRange(rows, '1M', '2026-06-01').map((r) => r.date)).toEqual(['2026-05-20', '2026-06-01'])
    expect(filterRange(rows, '3M', '2026-06-01').map((r) => r.date)).toEqual(['2026-04-15', '2026-05-20', '2026-06-01'])
    expect(filterRange(rows, 'ALL', '2026-06-01')).toHaveLength(4)
    expect(filterRange(rows, 'bogus', '2026-06-01')).toHaveLength(4)
  })
  it('returns a copy', () => {
    expect(filterRange(rows, 'ALL', '2026-06-01')).not.toBe(rows)
  })
})

describe('currentRate', () => {
  it('is null under a week of data', () => {
    expect(currentRate(series('2026-03-01', [150, 150.2, 150.4]), 28, '2026-03-03')).toEqual({ rate: null, window: null })
  })
  it('measures a steady gain', () => {
    const w = series('2026-03-01', Array.from({ length: 15 }, (_, i) => 150 + i * 0.1))
    const r = currentRate(w, 28, '2026-03-15')
    expect(r.rate).toBeCloseTo(0.7, 1) // macros.js uses real elapsed time, so a DST day nudges it
    expect(r.window).toBe('all')
  })
  it('prefers the recent window when older data tells a different story', () => {
    const old = series('2026-01-01', Array.from({ length: 30 }, () => 150))
    const recent = series('2026-03-01', Array.from({ length: 20 }, (_, i) => 150 + i * 0.2))
    const r = currentRate([...old, ...recent], 28, '2026-03-20')
    expect(r.window).toBe('recent')
    expect(r.rate).toBeCloseTo(1.4, 1)
  })
  it('falls back to all data when recent entries are sparse', () => {
    const w = [
      { date: '2026-01-01', lb: 150 }, { date: '2026-01-15', lb: 152 }, { date: '2026-03-19', lb: 158 },
    ]
    const r = currentRate(w, 28, '2026-03-20')
    expect(r.window).toBe('all')
    expect(r.rate).toBeGreaterThan(0)
  })
})

describe('paceStatus', () => {
  it('classifies against a 0.75 lb target', () => {
    expect(paceStatus(null, 0.75)).toBe('none')
    expect(paceStatus(NaN, 0.75)).toBe('none')
    expect(paceStatus(-0.5, 0.75)).toBe('losing')
    expect(paceStatus(0, 0.75)).toBe('slow')
    expect(paceStatus(0.4, 0.75)).toBe('slow')
    expect(paceStatus(0.6, 0.75)).toBe('on')
    expect(paceStatus(0.75, 0.75)).toBe('on')
    expect(paceStatus(0.9, 0.75)).toBe('on')
    expect(paceStatus(1.2, 0.75)).toBe('fast')
  })
})

describe('goalProgress', () => {
  it('is the share of the way from start to goal', () => {
    expect(goalProgress(150, 160, 170)).toBe(0.5)
    expect(goalProgress(150, 150, 170)).toBe(0)
    expect(goalProgress(150, 145, 170)).toBe(0)
    expect(goalProgress(150, 175, 170)).toBe(1)
  })
  it('handles missing values and a goal equal to the start', () => {
    expect(goalProgress(0, 150, 170)).toBe(0)
    expect(goalProgress(150, 150, 150)).toBe(1)
    expect(goalProgress(150, 149, 150)).toBe(0)
  })
})

describe('projectGoalDate', () => {
  it('projects forward at a steady rate', () => {
    const p = projectGoalDate({ currentLb: 160, goalLb: 170, ratePerWeek: 1, from: '2026-03-01' })
    expect(p.weeks).toBe(10)
    expect(p.date).toBe('2026-05-10')
  })
  it('gives nothing when the rate cannot reach the goal', () => {
    expect(projectGoalDate({ currentLb: 160, goalLb: 170, ratePerWeek: 0, from: '2026-03-01' })).toBeNull()
    expect(projectGoalDate({ currentLb: 160, goalLb: 170, ratePerWeek: -0.5, from: '2026-03-01' })).toBeNull()
    expect(projectGoalDate({ currentLb: 170, goalLb: 170, ratePerWeek: 1, from: '2026-03-01' })).toBeNull()
    expect(projectGoalDate({ currentLb: 172, goalLb: 170, ratePerWeek: 1, from: '2026-03-01' })).toBeNull()
    expect(projectGoalDate({ currentLb: 160, goalLb: 170, ratePerWeek: 0.01, from: '2026-03-01' })).toBeNull()
    expect(projectGoalDate({ currentLb: 0, goalLb: 170, ratePerWeek: 1, from: '2026-03-01' })).toBeNull()
  })
})

describe('chart helpers', () => {
  it('round-trips day numbers', () => {
    for (const iso of ['2026-01-01', '2026-03-08', '2026-11-01', '2026-12-31']) {
      expect(dayNumberToISO(dayNumber(iso))).toBe(iso)
    }
    expect(dayNumber('2026-03-09') - dayNumber('2026-03-07')).toBe(2)
  })
  it('pads the y axis and includes a nearby goal', () => {
    const d = yDomain([150, 152, 154], 160)
    expect(d.goalInView).toBe(true)
    expect(d.min).toBeLessThan(150)
    expect(d.max).toBeGreaterThan(160)
  })
  it('leaves a far-away goal out so the data stays readable', () => {
    const d = yDomain([150, 151], 190)
    expect(d.goalInView).toBe(false)
    expect(d.max).toBeLessThan(160)
    expect(d.min).toBeLessThan(150)
  })
  it('copes with one point and with none', () => {
    const one = yDomain([150], null)
    expect(one.min).toBeLessThan(150)
    expect(one.max).toBeGreaterThan(150)
    expect(yDomain([])).toEqual({ min: 0, max: 1, goalInView: false })
  })
})
