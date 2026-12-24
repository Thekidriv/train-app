import { describe, it, expect } from 'vitest'
import { fitWithin, imageProblem, MAX_EDGE, MAX_INPUT_BYTES } from './imageStore'

describe('fitWithin', () => {
  it('leaves small images alone', () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600, scale: 1 })
    expect(fitWithin(1280, 720)).toEqual({ width: 1280, height: 720, scale: 1 })
  })

  it('shrinks landscape images to the max long edge', () => {
    const r = fitWithin(4032, 3024)
    expect(r.width).toBe(MAX_EDGE)
    expect(r.height).toBe(960)
  })

  it('shrinks portrait screenshots by height', () => {
    const r = fitWithin(1170, 2532)
    expect(r.height).toBe(MAX_EDGE)
    expect(r.width).toBe(591)
    expect(r.scale).toBeCloseTo(1280 / 2532)
  })

  it('respects a custom max edge and never upscales', () => {
    expect(fitWithin(1000, 500, 100)).toEqual({ width: 100, height: 50, scale: 0.1 })
    expect(fitWithin(50, 20, 100)).toEqual({ width: 50, height: 20, scale: 1 })
  })

  it('never returns a zero dimension for extreme ratios', () => {
    const r = fitWithin(20000, 2)
    expect(r.width).toBe(MAX_EDGE)
    expect(r.height).toBe(1)
  })

  it('returns zeros for bad input', () => {
    expect(fitWithin(0, 100)).toEqual({ width: 0, height: 0, scale: 0 })
    expect(fitWithin(undefined, NaN)).toEqual({ width: 0, height: 0, scale: 0 })
  })
})

describe('imageProblem', () => {
  it('accepts normal images and untyped blobs', () => {
    expect(imageProblem({ type: 'image/png', size: 1000 })).toBe('')
    expect(imageProblem({ type: 'IMAGE/JPEG', size: 1000 })).toBe('')
    expect(imageProblem({ type: '', size: 1000 })).toBe('')
  })

  it('rejects missing, empty, non-image and oversized files with a message', () => {
    expect(imageProblem(null)).toMatch(/No image/)
    expect(imageProblem({ type: 'image/png', size: 0 })).toMatch(/empty/)
    expect(imageProblem({ type: 'video/mp4', size: 1000 })).toMatch(/not an image/)
    expect(imageProblem({ type: 'image/png', size: MAX_INPUT_BYTES + 1 })).toMatch(/too large/)
    expect(imageProblem({ type: 'image/png', size: 11 }, 10)).toMatch(/too large/)
  })
})
