// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 FireBall1725

import { useTranslation } from 'react-i18next'
import type { LookupProviderStatus } from '../types'
import { providerProblems } from '../lib/providerSearch'

/**
 * Says which metadata providers a search couldn't reach or that didn't answer
 * in time, so an empty or short list isn't mistaken for "nothing matched".
 * Renders nothing when every provider answered.
 */
export default function ProviderSearchNotice({ providers, className = '' }: {
  providers: LookupProviderStatus[] | undefined
  className?: string
}) {
  const { t, i18n } = useTranslation()
  const { failed, missed } = providerProblems(providers)
  if (failed.length === 0 && missed.length === 0) return null

  const list = (names: string[]) => {
    try {
      return new Intl.ListFormat(i18n.language, { type: 'conjunction' }).format(names)
    } catch {
      return names.join(', ')
    }
  }

  return (
    <div role="status" className={`rounded-lg border border-warning-line bg-warning-surface px-3 py-2 text-[12.5px] text-warning-strong ${className}`}>
      {failed.length > 0 && (
        <p>{t('provider_search.unreachable', { count: failed.length, names: list(failed), defaultValue: "{{names}} couldn't be reached." })}</p>
      )}
      {missed.length > 0 && (
        <p>{t('provider_search.missed', { count: missed.length, names: list(missed), defaultValue: "{{names}} didn't answer in time." })}</p>
      )}
    </div>
  )
}
