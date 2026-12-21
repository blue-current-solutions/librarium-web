// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 FireBall1725

import type { CallApi } from './lists'
import { parseSpanEnd } from './seriesSpan'
import type { BookSeriesRef } from '../types'

/**
 * One series row in a book form, as typed: the positions are still strings.
 * positionEnd is the last volume an omnibus covers, blank for one volume.
 */
export interface SeriesRowDraft { seriesId: string; position: string; positionEnd: string }

/** A book's memberships as form rows, for an edit form to start from. */
export const seriesRowsFrom = (refs: ReadonlyArray<BookSeriesRef>): SeriesRowDraft[] =>
  refs.map(r => ({
    seriesId: r.series_id,
    position: String(r.position),
    positionEnd: r.position_end != null ? String(r.position_end) : '',
  }))

// Writes the rows as a diff against what the book was in before; a new book
// passes an empty map. A row whose position did not move is still posted
// because the endpoint upserts, and skipping it would mean tracking which
// change came from where for no gain.
export async function saveSeriesRows(
  callApi: CallApi,
  libraryId: string,
  bookId: string,
  rows: SeriesRowDraft[],
  initial: ReadonlyMap<string, number>,
) {
  const kept = new Set(rows.map(r => r.seriesId))
  for (const [seriesId] of initial) {
    if (!kept.has(seriesId))
      await callApi(`/api/v1/libraries/${libraryId}/series/${seriesId}/books/${bookId}`,
        { method: 'DELETE' }).catch(() => {})
  }
  for (const row of rows) {
    if (!row.seriesId) continue
    await callApi(`/api/v1/libraries/${libraryId}/series/${row.seriesId}/books`, {
      method: 'POST',
      // position_end always goes, null when blank: the row is the whole state
      // of the membership, so emptying the box has to clear a saved span.
      body: JSON.stringify({
        book_id: bookId,
        position: row.position.trim() !== '' ? Number(row.position) : 1,
        position_end: parseSpanEnd(row.positionEnd),
      }),
    }).catch(() => {})
  }
}
