import { sessionKey, setRows, strengthCard } from './program'
import type { Exercise, Workout } from './program'
import { workoutStatus } from './storage'
import type { AppState, SetEntry } from './storage'
import { proteinForDate } from './nutrition'

export interface PerformanceEntry extends SetEntry {
  day: Workout
  exercise: Exercise
  set: string
  side?: 'L' | 'R'
}

export function exerciseHistory(state: AppState, days: Workout[]): PerformanceEntry[] {
  return days.flatMap((day) => {
    const sets = state.sessions[sessionKey(state.startDate, day.day)]?.sets ?? {}
    return strengthCard(day).flatMap((exercise) => setRows(exercise).flatMap((row) => {
      const entry = sets[row.key]
      if (!entry || (exercise.seconds ? !(entry.seconds && entry.seconds > 0) : !(entry.reps && entry.reps > 0))) return []
      const side = row.key.endsWith('L') ? 'L' : row.key.endsWith('R') ? 'R' : undefined
      return [{ ...entry, day, exercise, set: row.label, side }]
    }))
  })
}

export function recordedBest(entries: PerformanceEntry[], exercise: Exercise, side?: 'L' | 'R'): PerformanceEntry | undefined {
  return entries.filter((entry) => entry.exercise.id === exercise.id && entry.side === side).reduce<PerformanceEntry | undefined>((best, entry) => {
    if (exercise.unit !== 'bodyweight' && entry.kg === undefined) return best
    const score = (value: PerformanceEntry) => exercise.unit !== 'bodyweight' ? value.kg ?? 0 : exercise.seconds ? value.seconds ?? 0 : value.reps ?? 0
    if (!best || score(entry) > score(best) || (score(entry) === score(best) && ((entry.reps ?? 0) > (best.reps ?? 0) || ((entry.reps ?? 0) === (best.reps ?? 0) && entry.day.date >= best.day.date)))) return entry
    return best
  }, undefined)
}

function average(values: (number | undefined)[]): { value: number | null; count: number } {
  const recorded = values.filter((value): value is number => value !== undefined)
  return { value: recorded.length ? recorded.reduce((total, value) => total + value, 0) / recorded.length : null, count: recorded.length }
}

export function weeklyInsights(state: AppState, days: Workout[], entries: PerformanceEntry[], week: number) {
  const block = days.filter((day) => day.training_week === week)
  const required = block.filter((day) => !day.optional && day.ids.length)
  const logged = entries.filter((entry) => entry.day.training_week === week)
  const status = (day: Workout) => workoutStatus(state.sessions[sessionKey(state.startDate, day.day)])
  return {
    required: required.length,
    completed: required.filter((day) => status(day) === 'complete').length,
    optionalCompleted: block.filter((day) => day.optional && status(day) === 'complete').length,
    rest: block.filter((day) => status(day) === 'rest').length,
    notDone: block.filter((day) => status(day) === 'not-done').length,
    entries: logged.length,
    rpe: average(logged.map((entry) => entry.rpe)),
    protein: average(block.map((day) => proteinForDate(state, day.date))),
    sleep: average(block.map((day) => state.daily[day.date]?.sleep)),
  }
}
