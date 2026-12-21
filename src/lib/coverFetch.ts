// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 FireBall1725

import type { TFunction } from 'i18next'
import { ApiError } from '../auth/AuthContext'

/** Observe a cover rejection now so a sweep can report it after later adds. */
export function settleCoverFetch(request: Promise<unknown>): Promise<PromiseSettledResult<unknown>> {
  return request.then<PromiseFulfilledResult<unknown>, PromiseRejectedResult>(
    value => ({ status: 'fulfilled', value }),
    reason => ({ status: 'rejected', reason }),
  )
}

/**
 * Why fetching a cover from a URL failed, in words.
 *
 * The add flows used to drop this failure on the floor, so a book saved without
 * its cover looked like a book whose provider had none. The API now says which
 * host it couldn't reach or which one sent something other than an image, so
 * that detail is passed on. A timeout is read from the status alone: a proxy
 * that gives up first answers with its own page, not the API's message.
 */
export function coverFetchError(err: unknown, t: TFunction): string {
  const status = err instanceof ApiError ? err.status : 0
  if (status === 504) {
    return t('covers.fetch_timeout', { defaultValue: "The cover's website took too long to answer, so the book has no cover yet." })
  }
  // callApi falls back to "HTTP 502" when the body had no message of its own.
  const reason = err instanceof ApiError && err.message && !/^HTTP \d+$/.test(err.message) ? err.message : ''
  if ((status === 502 || status === 400) && reason) {
    return t('covers.fetch_failed_reason', { reason, defaultValue: "Couldn't fetch the cover: {{reason}}" })
  }
  return t('covers.fetch_failed', { defaultValue: "Couldn't fetch the cover. You can add one from the book's page." })
}

/** The same, naming the book, for flows that add several in a row. */
export function coverFetchErrorFor(title: string, err: unknown, t: TFunction): string {
  return t('covers.fetch_failed_for_book', { title, message: coverFetchError(err, t), defaultValue: '{{title}}: {{message}}' })
}
