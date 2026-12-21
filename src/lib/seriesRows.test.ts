// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 FireBall1725

import { describe, expect, it, vi } from 'vitest'
import { saveSeriesRows, seriesRowsFrom } from './seriesRows'
import type { CallApi } from './lists'

describe('seriesRowsFrom', () => {
  it('loads only editable stored ends, never ends inferred from the contents', () => {
    expect(seriesRowsFrom([
      { series_id: 's1', series_name: 'A', position: 1, position_end: 5, stored_position_end: 3 },
      { series_id: 's2', series_name: 'B', position: 4, position_end: 7, stored_position_end: null },
      { series_id: 's3', series_name: 'C', position: 2 },
    ])).toEqual([
      { seriesId: 's1', position: '1', positionEnd: '3' },
      { seriesId: 's2', position: '4', positionEnd: '' },
      { seriesId: 's3', position: '2', positionEnd: '' },
    ])
  })
})

describe('saveSeriesRows', () => {
  it('sends the end, and null for a blank one so a saved span can be cleared', async () => {
    const callApi = vi.fn().mockResolvedValue(undefined)
    await saveSeriesRows(callApi as unknown as CallApi, 'lib', 'book', [
      { seriesId: 's1', position: '1', positionEnd: '3' },
      { seriesId: 's2', position: '4', positionEnd: '' },
    ], new Map())
    const bodies = callApi.mock.calls.map(([, init]) => JSON.parse((init as RequestInit).body as string))
    expect(bodies).toEqual([
      { book_id: 'book', position: 1, position_end: 3 },
      { book_id: 'book', position: 4, position_end: null },
    ])
  })
})
