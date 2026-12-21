// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 FireBall1725

import { describe, expect, it } from 'vitest'
import { coveredPositions, formatSpan, lastPosition, parseSpanEnd, spanEndsBeforeStart } from './seriesSpan'

describe('coveredPositions', () => {
  it('counts every volume an omnibus prints', () => {
    // The reported case: a six-volume run holding "Vols. 1-3", a single vol. 1
    // and vol. 4. Two and three were drawn as missing.
    const covered = coveredPositions([
      { position: 1, position_end: 3 },
      { position: 1, position_end: null },
      { position: 4 },
    ])
    expect([...covered].sort()).toEqual([1, 2, 3, 4])
  })

  it('covers a half-position end but not half positions inside the span', () => {
    const covered = coveredPositions([{ position: 1, position_end: 2.5 }])
    expect([...covered].sort()).toEqual([1, 2, 2.5])
    expect(covered.has(1.5)).toBe(false)
  })

  it('ignores an end that does not come after the start', () => {
    expect([...coveredPositions([{ position: 3, position_end: 3 }])]).toEqual([3])
  })
})

describe('formatSpan', () => {
  it('draws a range with an en dash', () => {
    expect(formatSpan(1, 3)).toBe('1–3')
    expect(formatSpan(1, 2.5)).toBe('1–2.5')
  })

  it('draws an ordinary volume as its number', () => {
    expect(formatSpan(4, null)).toBe('4')
    expect(formatSpan(4)).toBe('4')
    expect(formatSpan(4, 4)).toBe('4')
  })
})

describe('lastPosition', () => {
  it('is the end of a span, or the position', () => {
    expect(lastPosition({ position: 1, position_end: 3 })).toBe(3)
    expect(lastPosition({ position: 5, position_end: null })).toBe(5)
  })
})

describe('parseSpanEnd', () => {
  it('reads blank as no span, so an emptied box clears it', () => {
    expect(parseSpanEnd('')).toBeNull()
    expect(parseSpanEnd('  ')).toBeNull()
    expect(parseSpanEnd('3')).toBe(3)
    expect(parseSpanEnd('2.5')).toBe(2.5)
  })
})

describe('spanEndsBeforeStart', () => {
  it('flags only an end before the start', () => {
    expect(spanEndsBeforeStart('3', '1')).toBe(true)
    expect(spanEndsBeforeStart('1', '3')).toBe(false)
    expect(spanEndsBeforeStart('2', '2')).toBe(false)
    expect(spanEndsBeforeStart('2', '')).toBe(false)
    expect(spanEndsBeforeStart('', '1')).toBe(false)
  })
})
