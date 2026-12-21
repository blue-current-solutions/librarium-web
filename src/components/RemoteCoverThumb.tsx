// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 FireBall1725

import { useState } from 'react'
import { useTranslation } from 'react-i18next'

/**
 * A provider's cover thumbnail in a search result, with a "no cover" card when
 * it fails to load.
 *
 * These URLs point at the provider, not at Librarium, so they go stale, get
 * hotlink-blocked or 404. A failed image used to leave an empty grey box that
 * read as still loading. BookCover isn't used because it fetches through the
 * API with the user's token, which a third-party URL must not get.
 */
export default function RemoteCoverThumb({ src, className = 'w-10 h-14' }: { src: string; className?: string }) {
  const { t } = useTranslation()
  // Keyed on the URL rather than a flag: search results are keyed by index,
  // so the next search reuses this component for a different cover.
  const [failedSrc, setFailedSrc] = useState<string | null>(null)

  if (failedSrc === src) {
    return (
      <div
        role="img"
        aria-label={t('covers.no_cover', { defaultValue: 'No cover' })}
        className={`${className} flex-shrink-0 rounded border border-line bg-surface-inset text-content-subtle flex flex-col items-center justify-center gap-0.5`}
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
            d="M12 6.25v13m0-13C10.83 5.48 9.25 5 7.5 5S4.17 5.48 3 6.25v13C4.17 18.48 5.75 18 7.5 18s3.33.48 4.5 1.25m0-13C13.17 5.48 14.75 5 16.5 5c1.75 0 3.33.48 4.5 1.25v13C19.83 18.48 18.25 18 16.5 18c-1.75 0-3.33.48-4.5 1.25" />
        </svg>
        <span className="text-[9px] leading-tight text-center px-0.5" aria-hidden="true">
          {t('covers.no_cover', { defaultValue: 'No cover' })}
        </span>
      </div>
    )
  }
  return (
    <img
      src={src}
      alt=""
      referrerPolicy="no-referrer"
      onError={() => setFailedSrc(src)}
      className={`${className} object-cover rounded flex-shrink-0 bg-surface-inset`}
    />
  )
}
