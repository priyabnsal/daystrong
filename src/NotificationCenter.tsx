import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Bell, X } from 'lucide-react'
import { Modal } from './components'
import type { Commit } from './components'
import { browserPermission, defaultNotifications, notificationTitle, notificationUpdate, scheduleSignature, showBrowserNotification } from './notifications'
import type { AppNotification } from './notifications'
import { formatDate, localDate } from './program'
import type { AppState } from './storage'

const NO_ALERTS: AppNotification[] = []

export function NotificationPreferences({ state, commit }: { state: AppState; commit: Commit }) {
  const [draft, setDraft] = useState(() => {
    const { workout, schedule, time, workoutMessage, scheduleMessage, browser } = state.notifications ?? defaultNotifications
    return { workout, schedule, time, workoutMessage, scheduleMessage, browser }
  })
  const [permission, setPermission] = useState(browserPermission)
  const [message, setMessage] = useState('')
  async function allowBrowser() {
    try {
      if (browserPermission() === 'unsupported') throw new Error('Browser alerts are unavailable here. In-app alerts still work. On iPhone, browser alerts may require installing the app first.')
      const result = await Notification.requestPermission()
      setPermission(result)
      setDraft((current) => ({ ...current, browser: result === 'granted' }))
      setMessage(result === 'granted' ? 'Permission granted. Save alert preferences to enable browser alerts.' : 'Browser permission was not granted. Use in-app alerts, or change permission in your browser settings.')
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : 'Browser permission could not be requested.') }
  }
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (draft.browser && browserPermission() !== 'granted') { setPermission(browserPermission()); setMessage('Allow browser alerts first, or turn browser alerts off. In-app alerts do not need permission.'); return }
    const inbox = (state.notifications?.inbox ?? []).map((item) => draft.browser ? item : { ...item, browserSent: true })
    const next = { ...state, notifications: { ...state.notifications, ...draft, inbox, lastWorkout: state.notifications?.lastWorkout, lastSchedule: scheduleSignature(state) } }
    setMessage(commit(next) ? "Alert preferences saved. Reminders use this device's local time while DayStrong is open." : 'Alert preferences not saved. Your draft is still here; see the storage message at the top.')
  }
  return <section aria-label="Alert preferences" className="notification-preferences">
    <h3>Custom alerts</h3>
    <p>Free, on this device only. Alerts are checked when the app is open or returns to the foreground, not guaranteed at an exact minute. No closed-app push, emails or paid services.</p>
    <form onSubmit={save}>
      <label className="notification-check"><input type="checkbox" checked={draft.workout} onChange={(event) => setDraft({ ...draft, workout: event.target.checked })} /><span>Workout reminders</span></label>
      <label><span>Workout reminder time</span><input type="time" required value={draft.time} onChange={(event) => setDraft({ ...draft, time: event.target.value })} /></label>
      <label><span>Workout reminder message</span><textarea required maxLength={160} value={draft.workoutMessage} onChange={(event) => setDraft({ ...draft, workoutMessage: event.target.value })} /></label>
      <label className="notification-check"><input type="checkbox" checked={draft.schedule} onChange={(event) => setDraft({ ...draft, schedule: event.target.checked })} /><span>Holiday and rescheduling alerts</span></label>
      <label><span>Schedule alert message</span><textarea required maxLength={160} value={draft.scheduleMessage} onChange={(event) => setDraft({ ...draft, scheduleMessage: event.target.value })} /></label>
      <label className="notification-check"><input type="checkbox" checked={draft.browser} onChange={(event) => setDraft({ ...draft, browser: event.target.checked })} /><span>Also show browser notifications</span></label>
      <p className="fine-print">Browser permission: {permission}. Browser alerts may appear on your lock screen and contain your custom message. Permission alone does not enable alerts.</p>
      <div className="saved-workout-actions"><button type="button" className="button secondary" onClick={() => { void allowBrowser() }}>Allow browser alerts</button><button type="submit" className="button primary">Save alert preferences</button></div>
    </form>
    <p className="fine-print">Only unrecorded required workouts scheduled for today trigger a reminder, once per programme/day. Optional sessions, rest, unavailable gaps and recorded workouts do not. Schedule alerts follow saved date/holiday changes, not preview edits. The bell retains the latest 30 alerts, including dismissed ones, in backups.</p>
    {message && <p className="form-message" role="status">{message}</p>}
  </section>
}

export function NotificationCenter({ state, commit, blocked, openToday, openPlan, openSettings }: { state: AppState; commit: Commit; blocked: boolean; openToday: () => void; openPlan: () => void; openSettings: () => void }) {
  const [open, setOpen] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const [error, setError] = useState('')
  const [failedId, setFailedId] = useState<string | null>(null)
  const attempted = useRef('')
  const items = state.notifications?.inbox ?? NO_ALERTS
  const unread = items.filter((item) => !item.dismissed)
  const latest = unread.filter((item) => item.date === localDate(new Date(now))).at(-1)
  useEffect(() => {
    const refresh = () => setNow(Date.now())
    const interval = window.setInterval(refresh, 60_000)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => { window.clearInterval(interval); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh) }
  }, [])
  useEffect(() => {
    let cancelled = false
    async function check() {
      await Promise.resolve()
      if (cancelled || blocked || !state.notifications) return
      const update = notificationUpdate(state, new Date(now))
      if (update) {
        const key = JSON.stringify(update)
        if (attempted.current === key) return
        attempted.current = key
        if (!commit({ ...state, notifications: update })) setError('Alerts could not be saved. Existing data was not replaced. Check storage, then retry alerts.')
        return
      }
      const item = items.find((entry) => !entry.dismissed && !entry.browserSent && entry.date === localDate(new Date(now)))
      if (!state.notifications.browser || !item || browserPermission() !== 'granted') return
      const next = { ...state.notifications, inbox: items.map((entry) => entry.id === item.id ? { ...entry, browserSent: true } : entry) }
      const key = JSON.stringify(next)
      if (attempted.current === key) return
      attempted.current = key
      if (!commit({ ...state, notifications: next })) { setError('Browser alert was not sent because its delivery record could not be saved. Check storage, then retry alerts.'); return }
      try { await showBrowserNotification(item) }
      catch (reason) {
        setFailedId(item.id)
        setError(`Browser alert could not be shown. Its in-app alert is still available. ${reason instanceof Error ? reason.message : 'Notification delivery failed.'}`)
      }
    }
    void check()
    return () => { cancelled = true }
  }, [state, now, blocked, items, commit])
  function dismiss(id: string): boolean {
    if (!state.notifications) return false
    const saved = commit({ ...state, notifications: { ...state.notifications, inbox: items.map((item) => item.id === id ? { ...item, dismissed: true } : item) } })
    if (!saved) setError('Alert not dismissed. See the storage message at the top.')
    return saved
  }
  function retry() {
    if (failedId && state.notifications) {
      if (!commit({ ...state, notifications: { ...state.notifications, inbox: items.map((item) => item.id === failedId ? { ...item, browserSent: false } : item) } })) { setError('Could not retry the browser alert. Check storage first.'); return }
    }
    attempted.current = ''; setFailedId(null); setError(''); setNow(Date.now())
  }
  return <>
    <button className="icon-button notification-button" aria-label={`Notifications${unread.length ? ` (${unread.length} unread)` : ''}`} onClick={() => setOpen(true)}><Bell size={20} />{unread.length > 0 && <span aria-hidden="true">{unread.length}</span>}</button>
    {!open && latest && !error && <div className="notification-toast panel" role="status"><h3><Bell size={17} /> {notificationTitle(latest)}</h3><p>{latest.message}</p><div className="saved-workout-actions"><button className="text-button" onClick={() => setOpen(true)}>Open alerts</button><button className="text-button" onClick={() => dismiss(latest.id)}>Dismiss latest alert</button></div></div>}
    {error && <div className="notification-error panel" role="alert"><p>{error}</p><button className="text-button" onClick={retry}>Retry alerts</button><button className="icon-button" aria-label="Dismiss notification error" onClick={() => setError('')}><X size={17} /></button></div>}
    {open && <Modal title="Your alerts" close={() => setOpen(false)}>
      <div className="settings-content notification-inbox"><p className="fine-print" role="status">{unread.length} unread. Latest 30 on this device. These are reminders, not missed-workout debts.</p>
        {!items.length && <p>No alerts yet. Enable workout reminders or holiday/rescheduling alerts in Settings.</p>}
        {[...items].reverse().map((item) => <article key={item.id} className={item.dismissed ? 'dismissed' : ''}><h3>{notificationTitle(item)}</h3><p className="fine-print">{formatDate(item.date, { day: 'numeric', month: 'short', year: 'numeric' })}{item.dismissed ? ' / dismissed' : ' / unread'}</p><p>{item.message}</p><div className="saved-workout-actions"><button className="button secondary" onClick={() => { if (item.dismissed || dismiss(item.id)) { setOpen(false); if (item.type === 'workout') openToday(); else openPlan() } }}>{item.type === 'workout' ? 'Open Today' : 'Review Plan'}</button>{!item.dismissed && <button className="text-button" onClick={() => dismiss(item.id)}>Dismiss alert</button>}</div></article>)}
        <button className="button secondary full" onClick={() => { setOpen(false); openSettings() }}>Manage alert preferences</button>
      </div>
    </Modal>}
  </>
}
