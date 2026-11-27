// The UI language: English or Indonesian. One value for the whole page, kept in this module so plain text helpers
// (format.ts, tripText.ts, ...) can read it without a React hook. Components subscribe with useLang/useStrings so a
// switch re-renders them.
import { useSyncExternalStore } from 'react'
import { en, id, type Strings } from './strings'

export type Lang = 'en' | 'id'

export const LANGS: Lang[] = ['en', 'id']
const STORAGE_KEY = 'lang'
const DICTS: Record<Lang, Strings> = { en, id }

/** A saved choice wins; otherwise Indonesian for a browser set to Indonesian, else English. */
function initialLang(): Lang {
  try {
    const saved = globalThis.localStorage?.getItem(STORAGE_KEY)
    if (saved === 'en' || saved === 'id') return saved
  } catch {
    // Storage blocked (private window, site data off): fall back to the browser language.
  }
  const nav = typeof navigator === 'undefined' ? '' : (navigator.language ?? '')
  return nav.toLowerCase().startsWith('id') ? 'id' : 'en'
}

let current: Lang = initialLang()
const listeners = new Set<() => void>()
syncDocument()

/** `<html lang>` (screen readers, hyphenation) and the tab title follow the UI language. */
function syncDocument() {
  if (typeof document === 'undefined') return
  document.documentElement.lang = current
  document.title = DICTS[current].shell.appName
}

export function getLang(): Lang {
  return current
}

export function setLang(next: Lang, remember = true): void {
  if (remember) {
    try {
      globalThis.localStorage?.setItem(STORAGE_KEY, next)
    } catch {
      // Not remembered; the switch still applies to this page.
    }
  }
  if (next === current) return
  current = next
  syncDocument()
  listeners.forEach((l) => l())
}

/** The words for the current language, for code outside React (text helpers, map DOM). */
export function strings(): Strings {
  return DICTS[current]
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The current language; the component re-renders when it changes. */
export function useLang(): Lang {
  return useSyncExternalStore(subscribe, getLang, getLang)
}

/** The words for the current language; the component re-renders when it changes. */
export function useStrings(): Strings {
  return DICTS[useLang()]
}
