// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 FireBall1725

import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import RemoteCoverThumb from './RemoteCoverThumb'

describe('RemoteCoverThumb', () => {
  it('shows a no-cover card when the image fails', () => {
    const { container } = render(<RemoteCoverThumb src="https://covers.example/a.jpg" />)
    fireEvent.error(container.querySelector('img')!)
    expect(container.querySelector('img')).toBeNull()
    expect(screen.getByRole('img', { name: 'No cover' })).toBeTruthy()
  })

  it('tries again for a different URL', () => {
    // Search results are keyed by index, so the next search hands a failed
    // thumbnail a new cover.
    const { container, rerender } = render(<RemoteCoverThumb src="https://covers.example/a.jpg" />)
    fireEvent.error(container.querySelector('img')!)
    rerender(<RemoteCoverThumb src="https://covers.example/b.jpg" />)
    expect(container.querySelector('img')?.getAttribute('src')).toBe('https://covers.example/b.jpg')
  })
})
