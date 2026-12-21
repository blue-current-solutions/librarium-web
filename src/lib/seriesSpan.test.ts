// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 FireBall1725

import { describe, expect, it } from 'vitest'
import { coveredPositions, formatSpan, lastPosition, parseSpanEnd, seriesPositionError } from './seriesSpan'

describe('coveredPositions', () => {
  it('counts every volume an omnibus prints', () => {
    // The reported case: a six-volume run holding "Vols. 1-3", a single vol. 1
    // and vol. 4. Two and three were drawn as missing.
    const covered = coveredPositions([
      { position: 1, stored_position_end: 3 },
      { position: 1, stored_position_end: null },
      { position: 4 },
    ])
    expect([...covered].sort()).toEqual([1, 2, 3, 4])
  })

  it('covers a half-position end but not half positions inside the span', () => {
    const covered = coveredPositions([{ position: 1, stored_position_end: 2.5 }])
    expect([...covered].sort()).toEqual([1, 2, 2.5])
    expect(covered.has(1.5)).toBe(false)
  })

  it('uses exact contents for a non-contiguous container', () => {
    expect([...coveredPositions([{ position: 1, stored_position_end: null, contained_positions: [2.5, 4] }])]).toEqual([1, 2.5, 4])
  })

  it('does not hide unheld omnibus gaps', () => {
    expect([...coveredPositions([{ position: 1, stored_position_end: 3, held: false }])]).toEqual([1])
  })

  it('ignores an end that does not come after the start', () => {
    expect([...coveredPositions([{ position: 3, stored_position_end: 3 }])]).toEqual([3])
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

describe('seriesPositionError', () => {
  it('compares an end to the entered or default start', () => {
    expect(seriesPositionError('3', '1')).toBe('book_series.end_before_start')
    expect(seriesPositionError('', '0.5')).toBe('book_series.end_before_start')
    expect(seriesPositionError('', '1.5', 2)).toBe('book_series.end_before_start')
  })
  it.each([['1', '3'], ['2', '2'], ['2', ''], ['', '1'], ['0', '0.1'], ['99999.9', '']])(
    'accepts stored positions %s through %s', (start, end) => {
      expect(seriesPositionError(start, end)).toBeNull()
    },
  )
  it.each([['1.25', '2'], ['1', '1.25'], ['-1', '3'], ['100000', ''], ['1', '100000'], ['1', 'Infinity']])(
    'rejects non-storable positions %s through %s', (start, end) => {
      expect(seriesPositionError(start, end)).toBe('book_series.position_invalid')
    },
  )
})
