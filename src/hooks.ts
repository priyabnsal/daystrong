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
