import type { Handwriting } from '@/api/leases'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import Pad from './HandwritingPad.vue'

const context = { clearRect: vi.fn(), setStrokeStyle: vi.fn(), setLineWidth: vi.fn(), setLineCap: vi.fn(), setLineJoin: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn(), draw: vi.fn() }
let wrapper: ReturnType<typeof mount> | undefined
beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('uni', {
    createCanvasContext: () => context,
    createSelectorQuery: () => {
      const query = {
        in: () => query,
        select: () => query,
        boundingClientRect: (callback: (rect: object) => void) => {
          callback({ width: 300, left: 0, top: 0 })
          return query
        },
        exec: vi.fn(),
      }
      return query
    },
  })
})
afterEach(() => {
  wrapper?.unmount()
  vi.unstubAllGlobals()
})

it('keeps live strokes in place while saving undistorted PDF coordinates from the taller canvas', async () => {
  let model: Handwriting = { strokes: [] }
  wrapper = mount(Pad, { props: {
    'modelValue': model,
    'onUpdate:modelValue': (value: Handwriting) => {
      model = value
      void wrapper!.setProps({ modelValue: value })
    },
  } })
  await flushPromises()
  const canvas = wrapper.get('canvas')
  expect(canvas.attributes('style')).toContain('height: 220px')
  await canvas.trigger('touchstart', { touches: [{ x: 30, y: 20 }] })
  await canvas.trigger('touchmove', { touches: [{ x: 150, y: 200 }] })
  await canvas.trigger('touchend')
  await flushPromises()
  const saved = model
  const [a, b] = saved.strokes[0]
  expect((b.x - a.x) / (b.y - a.y)).toBeCloseTo(2 / 3)
  expect(saved.strokes.flat().every(p => p.y <= 400 && p.y >= 0)).toBe(true)
  expect(context.moveTo).toHaveBeenLastCalledWith(30, 20.1)
  await canvas.trigger('touchstart', { touches: [{ x: 180, y: 30 }] })
  await canvas.trigger('touchmove', { touches: [{ x: 210, y: 120 }] })
  await canvas.trigger('touchend')
  await flushPromises()
  expect(model.strokes).toHaveLength(2)
  await wrapper.findAll('button').find(b => b.text() === '撤销一笔')!.trigger('tap')
  expect(model.strokes).toHaveLength(1)
})
