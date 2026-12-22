// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 FireBall1725

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import common from '../../../public/locales/en-CA/common.json'
import type { MergedBookResult } from '../../types'
import { ToastProvider } from '../Toast'

// Every request the dialog makes, answered from this table.
type Call = { path: string; method: string; body: unknown }
let calls: Call[] = []
let routes: Record<string, (body: unknown) => unknown> = {}

class ApiError extends Error {
  status: number
  code?: string
  data?: unknown
  constructor(status: number, message: string, code?: string, data?: unknown) {
    super(message); this.status = status; this.code = code; this.data = data
  }
}

vi.mock('../../auth/AuthContext', () => ({
  ApiError,
  useAuth: () => ({
    callApi: async (path: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      const body = init?.body ? JSON.parse(String(init.body)) : undefined
      calls.push({ path, method, body })
      // The longest matching route, so /libraries doesn't answer /libraries/x/books.
      const key = Object.keys(routes).filter(k => `${method} ${path}`.startsWith(k)).sort((a, b) => b.length - a.length)[0]
      if (!key) throw new ApiError(404, `no route for ${method} ${path}`)
      return routes[key](body)
    },
  }),
}))

// The real English strings, so interpolated labels read as they do in the app.
await i18n.use(initReactI18next).init({
  lng: 'en-CA', ns: ['common'], defaultNS: 'common',
  resources: { 'en-CA': { common } },
  interpolation: { escapeValue: false },
})

const { default: AddBooksDialog } = await import('./AddBooksDialog')
const { default: BookSeries } = await import('../BookSeries')

const hybrids: MergedBookResult = {
  title: { value: 'Hybrids', source: 'hardcover', source_display: 'Hardcover', alternatives: [] },
  authors: { value: 'Robert J. Sawyer', values: ['Robert J. Sawyer'], source: 'hardcover', source_display: 'Hardcover', alternatives: [] },
  publish_date: {
    value: '2003-09-01', source: 'hardcover', source_display: 'Hardcover',
    alternatives: [{ value: '2003', source: 'openlibrary', source_display: 'Open Library' }],
  },
  isbn_13: { value: '9780765349064', source: 'hardcover', source_display: 'Hardcover', alternatives: [] },
  categories: [],
  covers: [],
}

const libraries = [
  { id: 'lib-a', name: 'Test Library' },
  { id: 'lib-b', name: 'Book Collection' },
]
const places = [
  { id: 'case', library_id: 'lib-b', name: 'Bookcase 1', parent_id: null, copy_count: 0, created_at: '', shelf_count: 4 },
  { id: 's3', library_id: 'lib-b', name: 'Shelf 3', parent_id: 'case', copy_count: 0, created_at: '' },
]

// Node's own localStorage shadows jsdom's and is empty without a file, so the
// dialog's remembered mode and queue get a plain in-memory one.
const memory = new Map<string, string>()
Object.defineProperty(window, 'localStorage', {
  configurable: true,
  value: {
    getItem: (k: string) => memory.get(k) ?? null,
    setItem: (k: string, v: string) => { memory.set(k, String(v)) },
    removeItem: (k: string) => { memory.delete(k) },
    clear: () => memory.clear(),
  },
})

beforeEach(() => {
  calls = []
  window.localStorage.clear()
  routes = {
    'GET /api/v1/libraries/lib-b/locations': () => ({ items: places }),
    'GET /api/v1/libraries/lib-a/locations': () => ({ items: [] }),
    'GET /api/v1/libraries': () => libraries,
    'GET /api/v1/auth/me/preferences': () => ({
      prefs: { add_books: { last_library_id: 'lib-b', by_library: { 'lib-b': { location_id: 's3', read_status: 'read' } } } },
    }),
    'PATCH /api/v1/auth/me/preferences': () => ({}),
    'GET /api/v1/me/lists': () => [],
    'GET /api/v1/lookup/isbn/9780765349064/merged': () => hybrids,
    'GET /api/v1/lookup/isbn/9780000000002/merged': () => ({ categories: [], covers: [] }),
    'GET /api/v1/libraries/lib-b/book-by-isbn/': () => null,
    'POST /api/v1/libraries/lib-b/books': () => ({ id: 'book-1', title: 'Hybrids' }),
    'PUT /api/v1/books/book-1/me': () => ({}),
    'GET /api/v1/books/book-1/copies': () => ({ items: [{ id: 'copy-1', library_id: 'lib-b', created_at: '2026-09-19' }] }),
    'DELETE /api/v1/copies/copy-1': () => null,
  }
})
afterEach(() => { vi.restoreAllMocks() })

const open = (props: Partial<Parameters<typeof AddBooksDialog>[0]> = {}) => render(
  <MemoryRouter>
    <ToastProvider>
      <AddBooksDialog mediaTypes={[]} onClose={() => {}} onSaved={() => {}} {...props} />
    </ToastProvider>
  </MemoryRouter>,
)

const scanInto = (box: HTMLElement, code: string) => {
  fireEvent.change(box, { target: { value: code } })
  fireEvent.keyDown(box, { key: 'Enter' })
}

describe('One book', () => {
  it('opens on the remembered library and shelf, and says where the book goes', async () => {
    open()
    await waitFor(() => expect(screen.getByLabelText('Place')).toHaveValue('s3'))
    expect(screen.getByLabelText('Library')).toHaveValue('lib-b')
    scanInto(screen.getByLabelText('Scan, or type an ISBN, UPC or title'), '9780765349064')
    expect(await screen.findByRole('button', { name: /Add to Book Collection › Shelf 3/ })).toBeInTheDocument()
    // The field the providers disagreed on says so, and nothing is added yet.
    expect(screen.getByRole('button', { name: '2 answers' })).toBeInTheDocument()
    expect(calls.some(c => c.method === 'POST' && c.path.endsWith('/books'))).toBe(false)
  })

  it('adds on the button: filed on the shelf, authors by name, read status set', async () => {
    open()
    await waitFor(() => expect(screen.getByLabelText('Place')).toHaveValue('s3'))
    scanInto(screen.getByLabelText('Scan, or type an ISBN, UPC or title'), '9780765349064')
    fireEvent.click(await screen.findByRole('button', { name: /Add to Book Collection/ }))
    await screen.findByText('Added Hybrids')
    const post = calls.find(c => c.method === 'POST' && c.path === '/api/v1/libraries/lib-b/books')!
    expect(post.body).toMatchObject({
      title: 'Hybrids',
      location_id: 's3',
      contributors: [{ name: 'Robert J. Sawyer', role: 'author', display_order: 0 }],
    })
    expect(calls.find(c => c.method === 'PUT' && c.path === '/api/v1/books/book-1/me')?.body).toEqual({ read_status: 'read' })
  })

  it('takes the newest copy back out on Undo', async () => {
    open()
    await waitFor(() => expect(screen.getByLabelText('Place')).toHaveValue('s3'))
    scanInto(screen.getByLabelText('Scan, or type an ISBN, UPC or title'), '9780765349064')
    fireEvent.click(await screen.findByRole('button', { name: /Add to Book Collection/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(calls.some(c => c.method === 'DELETE' && c.path === '/api/v1/copies/copy-1')).toBe(true))
  })

  it('remembers a new place for next time', async () => {
    open()
    await waitFor(() => expect(screen.getByLabelText('Place')).toHaveValue('s3'))
    fireEvent.change(screen.getByLabelText('Place'), { target: { value: 'case' } })
    const patch = calls.find(c => c.method === 'PATCH')!
    expect(patch.body).toMatchObject({ add_books: { last_library_id: 'lib-b', by_library: { 'lib-b': { location_id: 'case' } } } })
  })
})

describe('Edit details first', () => {
  const editFirst = async () => {
    routes['GET /api/v1/libraries/lib-b/series'] = () => [{ id: 'hgttg', name: "The Hitchhiker's Guide" }]
    open()
    await waitFor(() => expect(screen.getByLabelText('Place')).toHaveValue('s3'))
    scanInto(screen.getByLabelText('Scan, or type an ISBN, UPC or title'), '9780765349064')
    fireEvent.click(await screen.findByRole('button', { name: 'Edit details first' }))
    await screen.findByRole('heading', { name: 'Add a book by hand' })
  }
  // The title lands once the form has its genres, so wait for it.
  const save = async () => fireEvent.submit((await screen.findByDisplayValue('Hybrids')).closest('form')!)

  it('starts over after the form adds the book, like the Add button does', async () => {
    await editFirst()
    await save()
    await screen.findByText('Added Hybrids')
    // The card the form came from is gone, so there is nothing to add twice.
    expect(screen.queryByRole('button', { name: /Add to Book Collection/ })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Scan, or type an ISBN, UPC or title')).toHaveValue('')
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByText('Close without adding this book?')).not.toBeInTheDocument()
  })

  const fillOmnibus = async (end: string) => {
    fireEvent.click(await screen.findByRole('button', { name: '+ Add to a series' }))
    const series = screen.getByLabelText('Series')
    await waitFor(() => expect(series.querySelectorAll('option')).toHaveLength(2))
    fireEvent.change(series, { target: { value: 'hgttg' } })
    fireEvent.change(screen.getByLabelText('Volume number'), { target: { value: '2' } })
    fireEvent.change(screen.getByLabelText('Last volume it covers'), { target: { value: end } })
  }

  it('does not create a book with an invalid omnibus span', async () => {
    await editFirst()
    await fillOmnibus('1')
    expect(screen.getByText(common.book_series.end_before_start)).toBeInTheDocument()
    await save() // Even a programmatic submit bypassing the disabled button.
    expect(calls.filter(c => c.method === 'POST' && c.path.endsWith('/books'))).toHaveLength(0)
  })

  it('shows partial success after a series 400 without leaving a duplicate create action', async () => {
    await editFirst()
    await fillOmnibus('3')
    routes['POST /api/v1/libraries/lib-b/series/hgttg/books'] = () => { throw new ApiError(400, 'invalid span') }
    await save()
    expect(await screen.findByText(/not all series memberships could be saved/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: common.book_series.view_saved_book })).toHaveAttribute('href', '/libraries/lib-b/books/book-1')
    expect(screen.queryByRole('button', { name: /Add to Book Collection/ })).not.toBeInTheDocument()
    expect(screen.queryByText('Added Hybrids')).not.toBeInTheDocument()
    expect(calls.filter(c => c.method === 'POST' && c.path === '/api/v1/libraries/lib-b/books')).toHaveLength(1)
  })

  it('puts the book in a series at a tenth position', async () => {
    await editFirst()
    fireEvent.click(await screen.findByRole('button', { name: '+ Add to a series' }))
    const series = screen.getByLabelText('Series')
    await waitFor(() => expect(series.querySelectorAll('option')).toHaveLength(2))
    fireEvent.change(series, { target: { value: 'hgttg' } })
    const position = screen.getByLabelText('Volume number')
    expect(position).toHaveAttribute('step', '0.1')
    fireEvent.change(position, { target: { value: '0.1' } })
    routes['POST /api/v1/libraries/lib-b/series/hgttg/books'] = () => ({})
    await save()
    await screen.findByText('Added Hybrids')
    expect(calls.find(c => c.method === 'POST' && c.path === '/api/v1/libraries/lib-b/series/hgttg/books')?.body)
      // A blank end box goes as null: the row is the whole membership, and an
      // omnibus span saved before has to be clearable from it.
      .toEqual({ book_id: 'book-1', position: 0.1, position_end: null })
  })
})

describe('New series from an existing book', () => {
  it('retries only the membership when series creation succeeded', async () => {
    const seriesPath = '/api/v1/libraries/lib-b/series'
    const membershipPath = `${seriesPath}/new-series/books`
    routes[`GET ${seriesPath}`] = () => []
    routes[`POST ${seriesPath}`] = () => ({ id: 'new-series' })
    routes[`POST ${membershipPath}`] = () => { throw new ApiError(400, 'invalid span') }
    const onChanged = vi.fn()
    render(<MemoryRouter><BookSeries libraryId="lib-b" bookId="book-1" refs={[]} onChanged={onChanged} /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: '+ Add to a series' }))
    fireEvent.change(screen.getByRole('combobox', { name: 'Series' }), { target: { value: '__new__' } })
    fireEvent.change(screen.getByRole('textbox', { name: /New series/ }), { target: { value: 'Test series' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText(common.book_series.create_partial)).toBeInTheDocument()
    expect(onChanged).not.toHaveBeenCalled()

    routes[`POST ${membershipPath}`] = () => null
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1))
    expect(calls.filter(c => c.method === 'POST').map(c => c.path)).toEqual([seriesPath, membershipPath, membershipPath])
  })
})

describe('Many books', () => {
  it('holds found books for one Add button, and a miss in Needs you', async () => {
    open()
    await waitFor(() => expect(screen.getByLabelText('Place')).toHaveValue('s3'))
    fireEvent.click(screen.getByRole('tab', { name: 'Many books' }))
    const box = screen.getByLabelText('Scan, or type an ISBN or UPC')
    await act(async () => { scanInto(box, '9780765349064') })
    await act(async () => { scanInto(box, '9780000000002') })
    expect(await screen.findByText('No provider knew this barcode.')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('tab', { name: /Ready/ })).toHaveTextContent('1'))
    expect(screen.getByRole('tab', { name: /Needs you/ })).toHaveTextContent('1')
    // Nothing is added until the button says so.
    expect(calls.some(c => c.method === 'POST' && c.path === '/api/v1/libraries/lib-b/books')).toBe(false)

    fireEvent.click(screen.getByRole('button', { name: 'Add 1 book' }))
    await waitFor(() => expect(screen.getByRole('tab', { name: /Added/ })).toHaveTextContent('1'))
    expect(calls.find(c => c.method === 'POST' && c.path === '/api/v1/libraries/lib-b/books')?.body).toMatchObject({ location_id: 's3' })
  })

  it('skips a ready row, so Add all leaves it alone', async () => {
    open()
    await waitFor(() => expect(screen.getByLabelText('Place')).toHaveValue('s3'))
    fireEvent.click(screen.getByRole('tab', { name: 'Many books' }))
    await act(async () => { scanInto(screen.getByLabelText('Scan, or type an ISBN or UPC'), '9780765349064') })
    await waitFor(() => expect(screen.getByRole('tab', { name: /Ready/ })).toHaveTextContent('1'))

    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    await waitFor(() => expect(screen.getByRole('tab', { name: /Ready/ })).toHaveTextContent('0'))
    expect(screen.getByRole('button', { name: /Add \d+ books?/ })).toBeDisabled()
    expect(calls.some(c => c.method === 'POST' && c.path === '/api/v1/libraries/lib-b/books')).toBe(false)
  })

  it('says when a book is in the queue already, and still lets it add', async () => {
    open()
    await waitFor(() => expect(screen.getByLabelText('Place')).toHaveValue('s3'))
    fireEvent.click(screen.getByRole('tab', { name: 'Many books' }))
    const box = screen.getByLabelText('Scan, or type an ISBN or UPC')
    await act(async () => { scanInto(box, '9780765349064') })
    // Another book between them: a rescan inside 4 seconds is one scan, not two.
    await act(async () => { scanInto(box, '9780000000002') })
    await act(async () => { scanInto(box, '9780765349064') })
    expect(await screen.findByText('Scanned already · second copy')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('tab', { name: /Ready/ })).toHaveTextContent('2'))
  })

  // Reported against 26.11.0: with the providers unreachable, a title search
  // said "Nothing found for that title."
  describe('title search', () => {
    const search = async (title: string) => {
      open()
      await waitFor(() => expect(screen.getByLabelText('Library')).toHaveValue('lib-b'))
      scanInto(screen.getByLabelText('Scan, or type an ISBN, UPC or title'), title)
    }

    it('names the providers it could not reach instead of saying nothing was found', async () => {
      routes['GET /api/v1/lookup/books'] = () => {
        throw new ApiError(502, "Couldn't reach Open Library or Google Books, so the search didn't run.", 'providers_unavailable', {
          results: [],
          providers: [
            { name: 'openlibrary', display_name: 'Open Library', status: 'error', millis: 12 },
            { name: 'googlebooks', display_name: 'Google Books', status: 'missed', millis: 0 },
          ],
        })
      }
      await search('Dune')
      expect(await screen.findByText("Open Library couldn't be reached.")).toBeInTheDocument()
      expect(screen.getByText("Google Books didn't answer in time.")).toBeInTheDocument()
      expect(screen.queryByText('Nothing found for that title.')).not.toBeInTheDocument()
      expect(calls.find(c => c.path.startsWith('/api/v1/lookup/books'))?.path).toContain('include_providers=true')
    })

    it('says nothing was found, and which provider failed, when the others had nothing', async () => {
      routes['GET /api/v1/lookup/books'] = () => ({
        results: [],
        providers: [
          { name: 'openlibrary', display_name: 'Open Library', status: 'no_record', millis: 300 },
          { name: 'hardcover', display_name: 'Hardcover', status: 'error', millis: 40 },
        ],
      })
      await search('Dune')
      expect(await screen.findByText('Nothing found for that title.')).toBeInTheDocument()
      expect(screen.getByText("Hardcover couldn't be reached.")).toBeInTheDocument()
    })

    it('says only that nothing was found when every provider answered', async () => {
      routes['GET /api/v1/lookup/books'] = () => ({
        results: [],
        providers: [{ name: 'openlibrary', display_name: 'Open Library', status: 'no_record', millis: 300 }],
      })
      await search('Dune')
      expect(await screen.findByText('Nothing found for that title.')).toBeInTheDocument()
      expect(screen.queryByRole('status')).not.toBeInTheDocument()
    })

    it('shows an error, not "nothing found", when the request itself fails', async () => {
      routes['GET /api/v1/lookup/books'] = () => { throw new ApiError(502, 'HTTP 502') }
      await search('Dune')
      expect(await screen.findByText('HTTP 502')).toBeInTheDocument()
      expect(screen.queryByText('Nothing found for that title.')).not.toBeInTheDocument()
    })

    it('still reads the bare list from a server older than the report', async () => {
      routes['GET /api/v1/lookup/books'] = () => [
        { provider: 'openlibrary', provider_display: 'Open Library', title: 'Dune', authors: ['Frank Herbert'], isbn_13: '', isbn_10: '' },
      ]
      await search('Dune')
      expect(await screen.findByText('Frank Herbert')).toBeInTheDocument()
    })
  })

  it('opens on One book', async () => {
    open()
    expect(await screen.findByRole('tab', { name: 'One book' })).toHaveAttribute('aria-selected', 'true')
  })

  it('keeps the queue when the dialog is opened again', async () => {
    const first = open()
    await waitFor(() => expect(screen.getByLabelText('Place')).toHaveValue('s3'))
    fireEvent.click(screen.getByRole('tab', { name: 'Many books' }))
    await act(async () => { scanInto(screen.getByLabelText('Scan, or type an ISBN or UPC'), '9780000000002') })
    await screen.findByText('No provider knew this barcode.')
    first.unmount()
    open()
    fireEvent.click(await screen.findByRole('tab', { name: 'Many books' }))
    expect(await screen.findByText('No provider knew this barcode.')).toBeInTheDocument()
  })

  it('asks before closing on books still waiting, and starts clean after', async () => {
    const onClose = vi.fn()
    const first = open({ onClose })
    await waitFor(() => expect(screen.getByLabelText('Place')).toHaveValue('s3'))
    fireEvent.click(screen.getByRole('tab', { name: 'Many books' }))
    await act(async () => { scanInto(screen.getByLabelText('Scan, or type an ISBN or UPC'), '9780000000002') })
    await screen.findByText('No provider knew this barcode.')

    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(await screen.findByText('Close with 1 book still waiting?')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByText('No provider knew this barcode.')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Close anyway' }))
    expect(onClose).toHaveBeenCalled()
    first.unmount()
    open()
    fireEvent.click(await screen.findByRole('tab', { name: 'Many books' }))
    expect(await screen.findByText('Nothing scanned yet')).toBeInTheDocument()
  })
})

describe('Closing', () => {
  it('closes straight away when nothing is waiting', async () => {
    const onClose = vi.fn()
    open({ onClose })
    await waitFor(() => expect(screen.getByLabelText('Place')).toHaveValue('s3'))
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('asks before dropping a found book that was never added', async () => {
    const onClose = vi.fn()
    open({ onClose })
    await waitFor(() => expect(screen.getByLabelText('Place')).toHaveValue('s3'))
    scanInto(screen.getByLabelText('Scan, or type an ISBN, UPC or title'), '9780765349064')
    await screen.findByRole('button', { name: /Add to Book Collection/ })
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(await screen.findByText('Close without adding this book?')).toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
  })
})

// Opened from the Dashboard: no library given, so the dialog needs the list.
describe('Opening without a library', () => {
  it('shows Loading only while the library list is on its way', async () => {
    let answer!: (ls: unknown) => void
    routes['GET /api/v1/libraries'] = () => new Promise(resolve => { answer = resolve })
    open()
    expect(screen.getByText('Loading…')).toBeInTheDocument()
    await act(async () => { answer(libraries) })
    await waitFor(() => expect(screen.getByLabelText('Library')).toHaveValue('lib-b'))
    expect(screen.queryByText('Loading…')).not.toBeInTheDocument()
  })

  it('says when the list fails, and loads it again on Retry', async () => {
    routes['GET /api/v1/libraries'] = () => { throw new ApiError(503, 'unavailable') }
    open()
    expect(await screen.findByText("Couldn't load your libraries.")).toBeInTheDocument()
    expect(screen.queryByText('Loading…')).not.toBeInTheDocument()

    routes['GET /api/v1/libraries'] = () => libraries
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(screen.getByLabelText('Place')).toHaveValue('s3'))
    expect(screen.queryByText("Couldn't load your libraries.")).not.toBeInTheDocument()
    expect(calls.filter(c => c.path === '/api/v1/libraries')).toHaveLength(2)
  })

  it('offers to create a library when there are none', async () => {
    routes['GET /api/v1/libraries'] = () => []
    const onClose = vi.fn()
    open({ onClose })
    expect(await screen.findByText("You don't have a library yet")).toBeInTheDocument()
    expect(screen.queryByText('Loading…')).not.toBeInTheDocument()
    expect(screen.queryByText("Couldn't load your libraries.")).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Create a library' }))
    expect(onClose).toHaveBeenCalled()
  })
})
