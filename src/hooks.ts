import { useEffect, useState, useSyncExternalStore } from 'react'
import { localDate } from './program'
import { BACKUP_LIMIT, STORAGE_KEY, initialState, loadState, stateSchema } from './storage'
import type { AppState } from './storage'

function subscribeDate(onChange: () => void): () => void {
  const id = window.setInterval(onChange, 60_000)
  window.addEventListener('focus', onChange)
  return () => { window.clearInterval(id); window.removeEventListener('focus', onChange) }
}
const dateSnapshot = () => localDate()
export function useLocalDate(): string {
  return useSyncExternalStore(subscribeDate, dateSnapshot)
}

function subscribeOnline(onChange: () => void): () => void {
  window.addEventListener('online', onChange)
  window.addEventListener('offline', onChange)
  return () => { window.removeEventListener('online', onChange); window.removeEventListener('offline', onChange) }
}
const onlineSnapshot = () => navigator.onLine
export function useOnline(): boolean {
  return useSyncExternalStore(subscribeOnline, onlineSnapshot)
}

const darkQuery = '(prefers-color-scheme: dark)'
function subscribeAppearance(onChange: () => void): () => void {
  const media = window.matchMedia(darkQuery)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}
const appearanceSnapshot = () => window.matchMedia(darkQuery).matches
export function useSystemDark(): boolean {
  return useSyncExternalStore(subscribeAppearance, appearanceSnapshot)
}

interface RestClock {
  duration: number
  remaining: number
  deadline: number | null
  phase: 'idle' | 'running' | 'paused' | 'finished'
}

export function useRestTimer() {
  const [clock, setClock] = useState<RestClock>({ duration: 60_000, remaining: 60_000, deadline: null, phase: 'idle' })
  useEffect(() => {
    const deadline = clock.deadline
    if (deadline === null) return
    const update = () => {
      const remaining = Math.max(0, deadline - Date.now())
      setClock((current) => current.deadline !== deadline ? current : {
        ...current, remaining, deadline: remaining ? deadline : null, phase: remaining ? 'running' : 'finished',
      })
    }
    const id = window.setInterval(update, 1000)
    window.addEventListener('focus', update)
    document.addEventListener('visibilitychange', update)
    return () => {
      window.clearInterval(id)
      window.removeEventListener('focus', update)
      document.removeEventListener('visibilitychange', update)
    }
  }, [clock.deadline])
  const seconds = Math.ceil(clock.remaining / 1000)
  return {
    phase: clock.phase,
    duration: clock.duration / 1000,
    display: `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`,
    select: (duration: number) => setClock({ duration: duration * 1000, remaining: duration * 1000, deadline: null, phase: 'idle' }),
    start: () => setClock((current) => {
      const remaining = current.remaining || current.duration
      return { ...current, remaining, deadline: Date.now() + remaining, phase: 'running' }
    }),
    pause: () => setClock((current) => {
      if (current.deadline === null) return current
      const remaining = Math.max(0, current.deadline - Date.now())
      return { ...current, remaining, deadline: null, phase: remaining ? 'paused' : 'finished' }
    }),
    extend: () => setClock((current) => {
      const now = Date.now()
      const remaining = (current.deadline === null ? current.remaining : Math.max(0, current.deadline - now)) + 30_000
      return { ...current, remaining, deadline: current.deadline === null ? null : now + remaining, phase: current.deadline === null ? 'paused' : 'running' }
    }),
    reset: () => setClock((current) => ({ ...current, remaining: current.duration, deadline: null, phase: 'idle' })),
  }
}

export type RestTimer = ReturnType<typeof useRestTimer>

export function useAppStorage() {
  function readBrowserState() {
    try {
      return loadState(window.localStorage)
    } catch (reason) {
      return { state: initialState(), raw: null, error: `Browser storage is unavailable. Progress cannot be saved until storage is allowed. ${reason instanceof Error ? reason.message : ''}` }
    }
  }
  const [loaded, setLoaded] = useState(readBrowserState)
  const [writeError, setWriteError] = useState('')
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY || event.key === null) setLoaded(readBrowserState())
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  function commit(next: AppState, replaceInvalid = false): boolean {
    if (loaded.error && !replaceInvalid) {
      setWriteError('Saving is blocked to protect the unreadable data. Export a recovery file or import a valid backup in Settings first.')
      return false
    }
    try {
      const validated = stateSchema.parse(next)
      const text = JSON.stringify(validated)
      if (text.length > BACKUP_LIMIT) throw new Error('App data exceeds the 5 MB limit. Export and archive an older schedule first.')
      window.localStorage.setItem(STORAGE_KEY, text)
      setLoaded({ state: validated, error: '', raw: text })
      setWriteError('')
      return true
    } catch (error) {
      setWriteError(`Could not save your change. Export a backup and check browser storage. ${error instanceof Error ? error.message : 'Storage unavailable.'}`)
      return false
    }
  }

  function reset(): boolean {
    try {
      window.localStorage.removeItem(STORAGE_KEY)
      setLoaded({ state: initialState(), error: '', raw: null })
      setWriteError('')
      return true
    } catch (error) {
      setWriteError(`Could not reset app data: ${error instanceof Error ? error.message : 'Storage unavailable.'}`)
      return false
    }
  }

  return { state: loaded.state, error: loaded.error || writeError, blocked: Boolean(loaded.error), raw: loaded.raw, commit, reset }
}
