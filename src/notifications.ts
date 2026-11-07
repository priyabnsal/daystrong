import { isRequired, localDate, plannedSchedule, sessionKey } from './program'
import { hasRecordedWorkout } from './storage'
import type { AppState } from './storage'
import { blockCalendar, blockRecorded, initialBlock } from './recomposition'
import { calisthenicsCalendar, calisthenicsRecorded, initialCalisthenics } from './calisthenics'

export type NotificationSettings = NonNullable<AppState['notifications']>
export type AppNotification = NotificationSettings['inbox'][number]
export const defaultNotifications = {
  workout: false,
  schedule: false,
  time: '18:00',
  workoutMessage: 'Your planned workout is ready when you are. Open Today to see it.',
  scheduleMessage: 'Your workout plan or unavailable dates changed. Review Plan before training.',
  browser: false,
}

export function scheduleSignature(state: AppState): string {
  if (state.activeProgramme === 'calisthenics') {
    const programme = state.calisthenics ?? initialCalisthenics()
    return JSON.stringify(['calisthenics', programme.startDate, calisthenicsCalendar(programme.startDate).map((day) => [day.day, day.date])])
  }
  if (state.activeProgramme === '30') {
    const block = state.recomposition ?? initialBlock()
    return JSON.stringify(['30', block.startDate, blockCalendar(block.startDate).map((day) => [day.day, day.date])])
  }
  return JSON.stringify([state.startDate, plannedSchedule(state).map((day) => [day.day, day.date]), [...(state.flexible?.[state.startDate]?.unavailable ?? [])].sort()])
}

export function notificationUpdate(state: AppState, now: Date): NotificationSettings | null {
  const saved = state.notifications
  if (!saved) return null
  const next = { ...saved, inbox: [...saved.inbox] }
  const date = localDate(now)
  let changed = false
  function add(id: string, type: AppNotification['type'], message: string) {
    if (!next.inbox.some((item) => item.id === id)) next.inbox = [...next.inbox, { id, type, date, message, dismissed: false, browserSent: !next.browser }].slice(-30)
    changed = true
  }
  const signature = scheduleSignature(state)
  if (signature !== saved.lastSchedule) {
    next.lastSchedule = signature; changed = true
    if (saved.schedule) {
      next.sequence = (saved.sequence ?? 0) + 1
      add(`schedule/${next.sequence}`, 'schedule', saved.scheduleMessage)
    }
  }
  const [hours, minutes] = saved.time.split(':').map(Number)
  const workout = plannedSchedule(state).find((day) => day.date === date && isRequired(day))
  const block = state.recomposition ?? initialBlock()
  const blockDay = blockCalendar(block.startDate).find((day) => day.date === date && !['rest', 'recovery', 'assessment'].includes(day.kind))
  const active30 = state.activeProgramme === '30'
  const activeSkills = state.activeProgramme === 'calisthenics'
  const skills = state.calisthenics ?? initialCalisthenics(date)
  const skillsDay = calisthenicsCalendar(skills.startDate).find((day) => day.date === date)
  const skillsWorkout = skillsDay && !['rest', 'recovery', 'assessment'].includes(skillsDay.kind) ? skillsDay : undefined
  const skillsRecorded = Boolean(skillsDay && calisthenicsRecorded(state, skillsDay))
  const originalRecorded = Boolean(workout && hasRecordedWorkout(state.sessions[sessionKey(state.startDate, workout.day)]))
  const thirtyRecorded = Boolean(state.recomposition && blockDay && blockRecorded(state, blockDay))
  const id = activeSkills ? `workout/calisthenics/${skills.startDate}/${date}` : active30 ? `workout/30/${block.startDate}/${date}` : `workout/${state.startDate}/${date}`
  if (saved.workout && (activeSkills ? skillsWorkout : active30 ? blockDay : workout) && now.getHours() * 60 + now.getMinutes() >= hours * 60 + minutes && !originalRecorded && !thirtyRecorded && !skillsRecorded && saved.lastWorkout !== id) {
    next.lastWorkout = id
    add(id, 'workout', saved.workoutMessage)
  }
  return changed ? next : null
}

export function notificationTitle(item: AppNotification): string {
  return item.type === 'workout' ? 'Workout reminder' : 'Schedule updated'
}

export function browserPermission(): NotificationPermission | 'unsupported' {
  return window.isSecureContext && 'Notification' in window ? Notification.permission : 'unsupported'
}

export async function showBrowserNotification(item: AppNotification): Promise<void> {
  if (browserPermission() !== 'granted') throw new Error('Browser notification permission is not granted.')
  const options = { body: item.message, tag: item.id }
  const registration = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined
  if (registration?.showNotification) await registration.showNotification(`DayStrong: ${notificationTitle(item)}`, options)
  else new Notification(`DayStrong: ${notificationTitle(item)}`, options)
}
