import { dayDifference, formatDate, hardGroup, isRequired, plannedSchedule, schedule, sessionKey, shortSession } from './program'
import { hasRecordedWorkout } from './storage'
import type { AppState } from './storage'
import { calendarWeek } from './holidays'

function checkFlexibleSwap(state: AppState, dates: (string | null)[]) {
  const plan = state.flexible?.[state.startDate]
  if (!plan) throw new Error('Review this swap again after activating Holiday Mode.')
  const before = plannedSchedule(state)
  const after = schedule(state.startDate, state.calendar?.[state.startDate], dates)
  const changed = after.filter((day) => before.find((old) => old.day === day.day)?.date !== day.date)
  for (const day of changed) {
    if (hasRecordedWorkout(state.sessions[sessionKey(state.startDate, day.day)])) throw new Error('Recorded workouts stay on their dates in Holiday Mode.')
    if (plan.unavailable.includes(day.date)) throw new Error('Choose a date that is not marked unavailable.')
    if (isRequired(day) && new Date(`${day.date}T12:00:00Z`).getUTCDay() === 0) throw new Error('Sunday stays a rest day in Holiday Mode.')
    const week = calendarWeek(day.date)
    const count = after.filter((entry) => isRequired(entry) && calendarWeek(entry.date) === week).length
    const oldCount = before.filter((entry) => isRequired(entry) && calendarWeek(entry.date) === week).length
    if (count > 5 && count > oldCount) throw new Error('Keep at most five required sessions per calendar week.')
    const group = hardGroup(day)
    if (group && after.some((entry) => entry.day !== day.day && hardGroup(entry) === group && Math.abs(dayDifference(entry.date, day.date)) < 2)) throw new Error('Leave a recovery day between demanding sessions for the same muscle group.')
  }
}

export function previewSwap(state: AppState, session: number, date: string) {
  const current = plannedSchedule(state)
  const from = current.findIndex((day) => day.day === session)
  const to = current.findIndex((day) => day.date === date)
  if (from < 0 || to < 0) throw new Error(state.flexible?.[state.startDate] ? 'Choose a session and the date of another scheduled session. Use Holiday Mode to replan into free days.' : 'Choose a session and a destination within this 84-day calendar.')
  if (from === to) throw new Error('Choose a different destination date.')
  const source = current[from]
  const target = current[to]
  const order = current.map((day) => day.day)
  ;[order[from], order[to]] = [order[to], order[from]]
  const flexible = state.flexible?.[state.startDate]
  const dates = flexible ? [...flexible.dates] : undefined
  if (dates) {
    dates[source.day - 1] = target.date; dates[target.day - 1] = source.date
    checkFlexibleSwap(state, dates)
  }
  const proposed = dates ? schedule(state.startDate, state.calendar?.[state.startDate], dates) : schedule(state.startDate, order)
  const changed = new Set([source.day, target.day])
  const warnings: string[] = []
  for (let index = 1; index < proposed.length; index++) {
    const previous = proposed[index - 1]
    const next = proposed[index]
    const group = hardGroup(previous)
    if (group && group === hardGroup(next) && dayDifference(previous.date, next.date) < 2 && (changed.has(previous.day) || changed.has(next.day))) {
      warnings.push(`${group === 'lower' ? 'Lower' : 'Upper'}-body strength on ${formatDate(previous.date)} and ${formatDate(next.date)} leaves no recovery day between. Choose another date or adjust the plan before training.`)
    }
  }
  if (source.training_week !== target.training_week) warnings.push('This crosses training weeks. Original phase, sets, RPE and deload prescriptions move with each session, not with the destination date.')
  const logged = [source, target].filter((day) => {
    return hasRecordedWorkout(state.sessions[sessionKey(state.startDate, day.day)])
  })
  if (logged.length) warnings.push(`Recorded history dates will change for ${logged.map((day) => shortSession(day)).join(' and ')}. Statuses and set logs remain attached to their workouts; daily weight and habit check-ins stay on their actual dates.`)
  return { source, target, order, warnings, dates }
}

export function applySwap(state: AppState, order: number[], dates?: (string | null)[]): AppState {
  if (state.flexible?.[state.startDate]) {
    if (!dates) throw new Error('Review a dated swap for this flexible plan first.')
    checkFlexibleSwap(state, dates)
    return { ...state, flexible: { ...state.flexible, [state.startDate]: { ...state.flexible[state.startDate], dates } } }
  }
  schedule(state.startDate, order)
  return { ...state, calendar: { ...state.calendar, [state.startDate]: order } }
}

export function restoreCalendar(state: AppState): AppState {
  if (state.flexible?.[state.startDate]) throw new Error('Use Holiday Mode to review a new plan without rewriting recorded dates.')
  const calendar = { ...state.calendar }
  delete calendar[state.startDate]
  return { ...state, calendar: Object.keys(calendar).length ? calendar : undefined }
}
