import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { formatAge, formatDayLabel, formatDistance, formatDuration } from '../data/format'
import { tripCountText, tripRoute } from '../screens/shared/tripText'
import { renderApp } from '../test/render'
import { getLang, setLang } from './lang'
import { en, id } from './strings'

/** Every key path in a dictionary, so the two languages can be compared shape for shape. */
function keyPaths(o: object, prefix = ''): string[] {
  return Object.entries(o).flatMap(([k, v]) =>
    v && typeof v === 'object' && !Array.isArray(v) ? keyPaths(v, `${prefix}${k}.`) : [`${prefix}${k}`],
  )
}

// Node's own localStorage stub (no backing file) shadows jsdom's, so give each test a plain in-memory one.
beforeEach(() => {
  const data = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, String(v)),
    removeItem: (k: string) => void data.delete(k),
    clear: () => data.clear(),
  })
})

afterEach(() => {
  act(() => setLang('en', false))
  vi.unstubAllGlobals()
})

describe('language', () => {
  it('starts in English for an English browser', () => {
    expect(getLang()).toBe('en')
    expect(document.documentElement.lang).toBe('en')
  })

  it('has the same keys in Indonesian as in English', () => {
    // modelLabels only lists the models whose name is translated.
    const skip = (p: string) => p.startsWith('truck.modelLabels.')
    expect(keyPaths(id).filter((p) => !skip(p))).toEqual(keyPaths(en).filter((p) => !skip(p)))
  })

  it('words durations, ages, days, distances and trips in Indonesian', () => {
    setLang('id', false)
    expect(formatDuration(4_320_000)).toBe('1 jam 12 mnt')
    expect(formatDuration(20_000)).toBe('20 dtk')
    expect(formatAge(120_000)).toBe('2 mnt lalu')
    expect(formatAge(3 * 86_400_000)).toBe('3 hari lalu')
    // 2026-10-08 is a Thursday (Kamis), in October (Oktober).
    expect(formatDayLabel(Date.UTC(2026, 9, 8, 6, 0), 'Asia/Makassar')).toBe('Kam 8 Okt 2026')
    expect(formatDistance(6_400)).toBe('6,4 km')
    expect(tripCountText(1)).toBe('1 perjalanan')
    expect(tripRoute(null, 'Area 2')).toBe('Luar zona → Area 2')
    expect(document.documentElement.lang).toBe('id')
  })

  it('switches the app from the rail and remembers the choice', async () => {
    renderApp('/history')
    expect(screen.getByRole('link', { name: 'Route history' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Bahasa Indonesia' }))
    expect(screen.getByRole('link', { name: 'Riwayat rute' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('heading', { level: 1, name: 'Riwayat rute' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Bahasa' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Bahasa Indonesia' })).toHaveAttribute('aria-pressed', 'true')
    expect(localStorage.getItem('lang')).toBe('id')

    await userEvent.click(screen.getByRole('button', { name: 'English' }))
    expect(screen.getByRole('link', { name: 'Route history' })).toBeInTheDocument()
    expect(localStorage.getItem('lang')).toBe('en')
  })
})
