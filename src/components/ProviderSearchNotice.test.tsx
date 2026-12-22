// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 FireBall1725

/// <reference types="node" />

import { readFileSync } from 'node:fs'
import { render, within } from '@testing-library/react'
import { createInstance } from 'i18next'
import { I18nextProvider } from 'react-i18next'
import { it, expect } from 'vitest'
import type { LookupProviderStatus } from '../types'
import ProviderSearchNotice from './ProviderSearchNotice'

function provider(name: string, status: LookupProviderStatus['status']): LookupProviderStatus {
  return { name, display_name: name, status, millis: 0 }
}

it.each([
  ['de-DE', 'Hardcover war nicht erreichbar.', 'MangaDex und Open Library haben nicht rechtzeitig geantwortet.'],
  ['es-ES', 'No se pudo conectar con Hardcover.', 'MangaDex y Open Library no respondieron a tiempo.'],
  ['ja-JP', 'Hardcoverに接続できませんでした。', 'MangaDex、Open Libraryから時間内に応答がありませんでした。'],
  ['pt-BR', 'Não foi possível conectar a Hardcover.', 'MangaDex e Open Library não responderam a tempo.'],
])('renders the provider notice in %s', async (locale, unreachable, missed) => {
  const common = JSON.parse(readFileSync(`public/locales/${locale}/common.json`, 'utf8'))
  const i18n = createInstance()
  await i18n.init({
    lng: locale,
    fallbackLng: false,
    defaultNS: 'common',
    resources: { [locale]: { common } },
    interpolation: { escapeValue: false },
  })

  const { getByRole } = render(
    <I18nextProvider i18n={i18n}>
      <ProviderSearchNotice providers={[
        provider('Hardcover', 'error'),
        provider('MangaDex', 'missed'),
        provider('Open Library', 'missed'),
      ]} />
    </I18nextProvider>,
  )
  const notice = within(getByRole('status'))
  expect(notice.getByText(unreachable)).toBeVisible()
  expect(notice.getByText(missed)).toBeVisible()
})
