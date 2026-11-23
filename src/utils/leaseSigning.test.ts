import { describe, expect, it } from 'vitest'
import { fitHandwriting, hasHandwriting } from './leaseSigning'

describe('signature validation', () => {
  it('fits a tall writing surface into the PDF bounds without stretching either axis', () => {
    const original = { strokes: [[{ x: 100, y: 0 }, { x: 300, y: 300 }, { x: 500, y: 600 }]] }
    const fitted = fitHandwriting(original)
    const [a, , b] = fitted.strokes[0]
    expect((b.x - a.x) / (b.y - a.y)).toBeCloseTo(2 / 3)
    expect(fitted.strokes.flat().every(p => p.x >= 0 && p.x <= 1000 && p.y >= 0 && p.y <= 400)).toBe(true)
    expect(original.strokes[0][2].y).toBe(600)
    expect(fitHandwriting({ strokes: [] })).toEqual({ strokes: [] })
  })
  it('rejects a blank pad, taps and straight accidental marks', () => {
    expect(hasHandwriting({ strokes: [] })).toBe(false)
    expect(hasHandwriting({ strokes: [[{ x: 100, y: 100 }]] })).toBe(false)
    expect(hasHandwriting({ strokes: [Array.from({ length: 10 }, (_, i) => ({ x: i * 50, y: 100 }))] })).toBe(false)
  })
  it('requires finite points inside the signature canvas', () => {
    expect(hasHandwriting({ strokes: [Array.from({ length: 10 }, (_, i) => ({ x: i * 100, y: i * 50 }))] })).toBe(false)
    expect(hasHandwriting({ strokes: [Array.from({ length: 10 }, () => ({ x: Number.NaN, y: 100 }))] })).toBe(false)
  })
})
