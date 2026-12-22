// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 FireBall1725
//
// Title and series search across the metadata providers, with what each
// provider did. The bare list the API answered before could not tell "nothing
// matched" from "the provider couldn't be reached", so an outage read as an
// empty search.

import { ApiError } from '../auth/AuthContext'
import type { LookupProviderStatus } from '../types'

export interface ProviderSearch<T> {
  results: T[]
  // One entry per enabled provider. Empty from a server older than the
  // report, which only sends the list.
  providers: LookupProviderStatus[]
  // Every provider asked errored or missed the deadline, so an empty list
  // says nothing about whether the title exists.
  unavailable: boolean
}

type CallApi = <T>(path: string, options?: RequestInit) => Promise<T>

/** Asks the providers to search for a title (books) or a series by name. */
export async function searchProviders<T>(callApi: CallApi, kind: 'books' | 'series', query: string): Promise<ProviderSearch<T>> {
  const path = `/api/v1/lookup/${kind}?q=${encodeURIComponent(query)}&include_providers=true`
  try {
    const body = await callApi<T[] | { results?: T[] | null; providers?: LookupProviderStatus[] | null }>(path)
    // A server older than the report ignores include_providers.
    if (Array.isArray(body)) return { results: body, providers: [], unavailable: false }
    return { results: body?.results ?? [], providers: body?.providers ?? [], unavailable: false }
  } catch (err) {
    // The server answers 502 when it asked providers and reached none of them,
    // with the report in data, so the page can say which ones in the reader's
    // language rather than show the server's English message.
    if (err instanceof ApiError && err.code === 'providers_unavailable') {
      const data = err.data as { providers?: LookupProviderStatus[] | null } | undefined
      return { results: [], providers: data?.providers ?? [], unavailable: true }
    }
    throw err
  }
}

export interface ProviderProblems {
  // Display names of the providers that errored.
  failed: string[]
  // Display names of the providers that didn't answer before the deadline.
  missed: string[]
}

export function providerProblems(providers: LookupProviderStatus[] | undefined): ProviderProblems {
  const names = (status: LookupProviderStatus['status']) =>
    (providers ?? []).filter(p => p.status === status).map(p => p.display_name || p.name)
  return { failed: names('error'), missed: names('missed') }
}
