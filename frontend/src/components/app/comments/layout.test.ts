import { describe, expect, it } from 'vitest'
import { layoutMargin } from './layout'

describe('layoutMargin', () => {
  it('keeps cards at their passage when they fit', () => {
    const t = layoutMargin(
      [
        { id: 'a', want: 0, height: 50 },
        { id: 'b', want: 200, height: 50 },
      ],
      null,
      8,
    )
    expect([t.get('a'), t.get('b')]).toEqual([0, 200])
  })

  it('pushes overlapping cards down', () => {
    const t = layoutMargin(
      [
        { id: 'a', want: 100, height: 80 },
        { id: 'b', want: 120, height: 50 },
      ],
      null,
      8,
    )
    expect(t.get('b')).toBe(188)
  })

  it('aligns the active card exactly and moves earlier ones up', () => {
    const t = layoutMargin(
      [
        { id: 'a', want: 100, height: 80 },
        { id: 'b', want: 120, height: 50 },
      ],
      'b',
      8,
    )
    expect(t.get('b')).toBe(120)
    expect(t.get('a')).toBe(32)
  })

  it('keeps the selected card at its passage even when earlier ones must go above the top', () => {
    const t = layoutMargin(
      [
        { id: 'a', want: 0, height: 80 },
        { id: 'b', want: 10, height: 50 },
      ],
      'b',
      8,
    )
    expect(t.get('b')).toBe(10)
    expect(t.get('a')).toBe(-78)
  })

  it('without a selection, never places a card above the rail', () => {
    const t = layoutMargin(
      [
        { id: 'a', want: -20, height: 80 },
        { id: 'b', want: 10, height: 50 },
      ],
      null,
      8,
    )
    expect(Math.min(...t.values())).toBe(0)
  })
})
