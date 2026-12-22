// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 FireBall1725

import { describe, expect, it } from 'vitest'
import { ApiError } from '../auth/AuthContext'
import type { LookupProviderStatus } from '../types'
import { providerProblems, searchProviders } from './providerSearch'

const down: LookupProviderStatus[] = [
  { name: 'mangadex', display_name: 'MangaDex', status: 'error', millis: 9 },
  { name: 'hardcover', display_name: 'Hardcover', status: 'missed', millis: 0 },
]

const answering = (body: unknown) => {
  const asked: string[] = []
  const callApi = async <T,>(path: string): Promise<T> => { asked.push(path); return body as T }
  return { callApi, asked }
}

const failing = (err: Error) => async <T,>(): Promise<T> => { throw err }

describe('searchProviders', () => {
  it('opts in to the report and returns it', async () => {
    const { callApi, asked } = answering({ results: [{ name: 'Naruto' }], providers: down.slice(0, 1) })
    const found = await searchProviders<{ name: string }>(callApi, 'series', 'naruto & co')
    expect(asked[0]).toBe('/api/v1/lookup/series?q=naruto%20%26%20co&include_providers=true')
    expect(found).toEqual({ results: [{ name: 'Naruto' }], providers: down.slice(0, 1), unavailable: false })
  })

  it('takes the bare list from a server older than the report', async () => {
    const { callApi } = answering([{ title: 'Dune' }])
    expect(await searchProviders(callApi, 'books', 'dune')).toEqual({ results: [{ title: 'Dune' }], providers: [], unavailable: false })
  })

  it('turns null lists into empty ones', async () => {
    const { callApi } = answering({ results: null, providers: null })
    expect(await searchProviders(callApi, 'books', 'dune')).toEqual({ results: [], providers: [], unavailable: false })
  })

  it('reports every provider down from the 502 the server sends for it', async () => {
    const err = new ApiError(502, "Couldn't reach MangaDex or Hardcover", 'providers_unavailable', { results: [], providers: down })
    expect(await searchProviders(failing(err), 'series', 'naruto')).toEqual({ results: [], providers: down, unavailable: true })
  })

  it('lets any other failure through, so the page shows an error', async () => {
    const err = new ApiError(502, 'HTTP 502')
    await expect(searchProviders(failing(err), 'books', 'dune')).rejects.toBe(err)
  })
})

describe('providerProblems', () => {
  it('splits the providers that errored from the ones that ran out of time', () => {
    expect(providerProblems([
      ...down,
      { name: 'openlibrary', display_name: 'Open Library', status: 'answered', millis: 400 },
      { name: 'isfdb', display_name: '', status: 'error', millis: 3 },
    ])).toEqual({ failed: ['MangaDex', 'isfdb'], missed: ['Hardcover'] })
  })

  it('is empty without a report', () => {
    expect(providerProblems(undefined)).toEqual({ failed: [], missed: [] })
  })
})
