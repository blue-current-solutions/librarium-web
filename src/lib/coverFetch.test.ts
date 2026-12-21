// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 FireBall1725

import { describe, it, expect } from 'vitest'
import type { TFunction } from 'i18next'
import { ApiError } from '../auth/AuthContext'
import { coverFetchError, coverFetchErrorFor, settleCoverFetch } from './coverFetch'

// Fills {{placeholders}} from the options, the way i18next would.
const t = ((key: string, opts?: Record<string, string>) =>
  (opts?.defaultValue ?? key).replace(/\{\{(\w+)\}\}/g, (_, k: string) => opts?.[k] ?? '')) as unknown as TFunction

describe('settleCoverFetch', () => {
  it('captures a fast failure before the next scanned book finishes saving', async () => {
    const failure = new ApiError(502, 'cover provider returned 404')
    const earlyCover = settleCoverFetch(Promise.reject(failure))

    // Give the first rejection an event-loop turn with no aggregate handler,
    // as when the scan sweep is still waiting on another book POST.
    await new Promise<void>(resolve => setTimeout(resolve, 0))
    const laterCover = settleCoverFetch(Promise.resolve(undefined))

    await expect(Promise.all([earlyCover, laterCover])).resolves.toEqual([
      { status: 'rejected', reason: failure },
      { status: 'fulfilled', value: undefined },
    ])
  })
})

describe('coverFetchError', () => {
  it("passes on the API's reason for a 502", () => {
    expect(coverFetchError(new ApiError(502, "couldn't reach cover host covers.example"), t))
      .toBe("Couldn't fetch the cover: couldn't reach cover host covers.example")
  })

  it('reads a 504 as a timeout, whatever the body said', () => {
    // nginx's own 504 page carries no API message.
    expect(coverFetchError(new ApiError(504, 'HTTP 504'), t)).toMatch(/took too long/)
  })

  it('falls back when there is no reason to give', () => {
    expect(coverFetchError(new ApiError(502, 'HTTP 502'), t)).toMatch(/^Couldn't fetch the cover\. /)
    expect(coverFetchError(new ApiError(500, 'internal server error'), t)).toMatch(/^Couldn't fetch the cover\. /)
    expect(coverFetchError(new SyntaxError('Unexpected token <'), t)).toMatch(/^Couldn't fetch the cover\. /)
  })

  it('names the book when asked', () => {
    expect(coverFetchErrorFor('Dune', new ApiError(504, 'HTTP 504'), t)).toMatch(/^Dune: The cover's website/)
  })
})
