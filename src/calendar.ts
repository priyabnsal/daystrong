import { formatDate, schedule, sessionKey, shortSession } from './program'
import type { Workout } from './program'
import { workoutStatus } from './storage'
import type { AppState } from './storage'

function hardGroup(day: Workout): 'lower' | 'upper' | undefined {
  if (day.weekday === 'Monday' || day.weekday === 'Wednesday') return 'lower'
  if (day.weekday === 'Tuesday') return 'upper'
}

export function previewSwap(state: AppState, session: number, date: string) {
  const current = schedule(state.startDate, state.calendar?.[state.startDate])
  const from = current.findIndex((day) => day.day === session)
  const to = current.findIndex((day) => day.date === date)
  if (from < 0 || to < 0) throw new Error('Choose a session and a destination within this 84-day calendar.')
  if (from === to) throw new Error('Choose a different destination date.')
  const source = current[from]
  const target = current[to]
  const order = current.map((day) => day.day)
  ;[order[from], order[to]] = [order[to], order[from]]
  const proposed = schedule(state.startDate, order)
  const changed = new Set([source.day, target.day])
  const warnings: string[] = []
  for (let index = 1; index < proposed.length; index++) {
    const previous = proposed[index - 1]
    const next = proposed[index]
    const group = hardGroup(previous)
    if (group && group === hardGroup(next) && (changed.has(previous.day) || changed.has(next.day))) {
      warnings.push(`${group === 'lower' ? 'Lower' : 'Upper'}-body strength on ${formatDate(previous.date)} and ${formatDate(next.date)} leaves no recovery day between. Choose another date or adjust the plan before training.`)
    }
  }
  if (source.training_week !== target.training_week) warnings.push('This crosses training weeks. Original phase, sets, RPE and deload prescriptions move with each session, not with the destination date.')
  const logged = [source, target].filter((day) => {
    const entry = state.sessions[sessionKey(state.startDate, day.day)]
    return entry && (workoutStatus(entry) || entry.notes || Object.values(entry.sets).some((set) => Object.values(set).some((value) => value !== undefined)))
  })
  if (logged.length) warnings.push(`Recorded history dates will change for ${logged.map((day) => shortSession(day)).join(' and ')}. Statuses and set logs remain attached to their workouts; daily weight and habit check-ins stay on their actual dates.`)
  return { source, target, order, warnings }
}

export function applySwap(state: AppState, order: number[]): AppState {
  schedule(state.startDate, order)
  return { ...state, calendar: { ...state.calendar, [state.startDate]: order } }
}

export function restoreCalendar(state: AppState): AppState {
  const calendar = { ...state.calendar }
  delete calendar[state.startDate]
  return { ...state, calendar: Object.keys(calendar).length ? calendar : undefined }
}
