import source from './data/program.json'
import type { AppState } from './storage'

export type Workout = (typeof source.days)[number]
export type Video = (typeof source.catalogue)[number]
export type PlaybackVideo = Video & {
  playbackGuidance?: { title: string; instructions: readonly string[]; prescription: string[]; format?: 'tutorial' | 'follow-along' }
}
export const videos = source.catalogue
export const videoById = new Map(videos.map((video) => [video.video_id, video]))
export const DEFAULT_START = source.start
export const PLAYLIST_URL = 'https://www.youtube.com/playlist?list=PLAzK_ziXSz5g'
const DAY_MS = 86_400_000

export function isISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T12:00:00Z`)
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

export function localDate(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

export function addDays(value: string, count: number): string {
  if (!isISODate(value)) throw new Error('Choose a valid calendar date.')
  return new Date(Date.parse(`${value}T12:00:00Z`) + count * DAY_MS).toISOString().slice(0, 10)
}

export function dayDifference(first: string, second: string): number {
  if (!isISODate(first) || !isISODate(second)) throw new Error('Invalid calendar date.')
  return Math.round((Date.parse(`${second}T12:00:00Z`) - Date.parse(`${first}T12:00:00Z`)) / DAY_MS)
}

export function formatDate(value: string, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }): string {
  return new Intl.DateTimeFormat(undefined, { ...options, timeZone: 'UTC' }).format(new Date(`${value}T12:00:00Z`))
}

export function isCalendarOrder(order: number[]): boolean {
  return order.length === 84 && new Set(order).size === 84 && order.every((day) => Number.isInteger(day) && day >= 1 && day <= 84)
}

export function isSessionDates(dates: (string | null)[]): boolean {
  const assigned = dates.filter((date) => date !== null)
  return dates.length === 84 && assigned.every(isISODate) && new Set(assigned).size === assigned.length
}

export function schedule(start: string, order?: number[], dates?: (string | null)[]): Workout[] {
  if (!isISODate(start)) throw new Error('Choose a valid start date.')
  if (order && !isCalendarOrder(order)) throw new Error('Calendar must contain each of the 84 sessions exactly once.')
  const days = Array.from({ length: 84 }, (_, index) => {
    const date = addDays(start, index)
    const original = order ? order[index] - 1 : index
    const originalDate = addDays(start, original)
    // The template weekday controls prescriptions; moving dates must not change the workout.
    const weekday = new Date(`${originalDate}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })
    const week = Math.floor(original / 7) + 1
    const template = source.days.find((day) => day.training_week === week && day.weekday === weekday)
    if (!template) throw new Error(`Missing workout for week ${week}, ${weekday}.`)
    return { ...template, day: original + 1, date }
  })
  if (!dates) return days
  if (!validSessionDates(start, dates)) throw new Error('Flexible dates must keep every required session once, on unique dates on or after the programme start.')
  return days.flatMap((day) => {
    const date = dates[day.day - 1]
    return date === null ? [] : [{ ...day, date }]
  }).sort((a, b) => a.date.localeCompare(b.date))
}

export function validSessionDates(start: string, dates: (string | null)[]): boolean {
  if (!isISODate(start) || !isSessionDates(dates)) return false
  return schedule(start).every((day) => {
    const date = dates[day.day - 1]
    return date === null ? !isRequired(day) : date >= start
  })
}

export function plannedSchedule(state: AppState): Workout[] {
  return schedule(state.startDate, state.calendar?.[state.startDate], state.flexible?.[state.startDate]?.dates)
}

export function scheduleIndex(days: Workout[], date: string): number {
  const index = days.findIndex((day) => day.date >= date)
  return index < 0 ? days.length - 1 : index
}

export function isRequired(day: Workout): boolean {
  return !day.optional && day.ids.length > 0
}

export function hardGroup(day: Workout): 'lower' | 'upper' | undefined {
  if (day.weekday === 'Monday' || day.weekday === 'Wednesday') return 'lower'
  if (day.weekday === 'Tuesday') return 'upper'
}

export function todayIndex(start: string, today: string): number {
  return Math.min(83, Math.max(0, dayDifference(start, today)))
}

export function sessionKey(start: string, day: number): string {
  return `${start}/${day}`
}

export function category(video: Video): 'Strength' | 'Yoga' | 'Cardio' | 'Core' | 'Warm-up' {
  if (video.video_id === 'c0VxUFHdYzs') return 'Warm-up'
  if (video.video_id === 'BLKZwvObX_U') return 'Core'
  if (video.channel === 'Yoga With Adriene') return 'Yoga'
  if (['Body Project', 'growwithjo'].includes(video.channel)) return 'Cardio'
  return 'Strength'
}

export function shortSession(day: Workout): string {
  const titles: Record<string, string> = {
    Monday: 'Full body strength',
    Tuesday: 'Upper body strength',
    Wednesday: 'Legs & glutes',
    Thursday: 'Mobility & core',
    Friday: 'Cardio & conditioning',
    Saturday: 'Optional recovery',
    Sunday: 'Rest & recharge',
  }
  return titles[day.weekday]
}

export function colorFor(day: Workout): string {
  if (day.weekday === 'Sunday') return 'rest'
  if (day.optional) return 'recovery'
  if (day.weekday === 'Thursday') return 'mobility'
  if (day.weekday === 'Friday') return 'cardio'
  return 'strength'
}

export interface Exercise {
  id: string
  name: string
  muscles: string
  reps: string
  rest: string
  load: string
  unit: 'total kg' | 'kg / hand' | 'bodyweight'
  side: boolean
  seconds?: boolean
  sets: number
  rpe: string
}

const exerciseDefinitions: Record<string, Omit<Exercise, 'sets' | 'rpe'>> = {
  squat: { id: 'squat', name: 'Goblet / suitcase squat', muscles: 'Quads & glutes', reps: '8-12', rest: '90-120 sec', load: 'Try 5 kg total, or bodyweight. Choose load by clean reps and effort, not the trainer.', unit: 'total kg', side: false },
  rdl: { id: 'rdl', name: 'Romanian deadlift', muscles: 'Hamstrings & glutes', reps: '8-12', rest: '90-120 sec', load: 'Start with 2 x 2.5 kg for technique. Progress to a safely loaded bar; include the rod in total weight.', unit: 'total kg', side: false },
  split: { id: 'split', name: 'Supported split squat', muscles: 'Glutes & quads', reps: '8-12 / side', rest: '60-90 sec after each side', load: 'Bodyweight first, then 2.5-5 kg total when balanced. Rear foot stays on the floor.', unit: 'total kg', side: true },
  bridge: { id: 'bridge', name: 'Floor glute bridge', muscles: 'Glutes', reps: '10-15', rest: '90 sec', load: 'Try a securely held, padded 5 kg plate. Use a safely manageable bar only if appropriate.', unit: 'total kg', side: false },
  row: { id: 'row', name: 'Supported one-arm row', muscles: 'Back & biceps', reps: '8-12 / side', rest: '60-90 sec after each side', load: 'Try 2.5 kg in one hand; support the other hand on your thigh or a stable surface. Progress resistance when earned.', unit: 'kg / hand', side: true },
  press: { id: 'press', name: 'Dumbbell floor press', muscles: 'Chest & triceps', reps: '8-12', rest: '90 sec', load: 'Try 2.5 kg per hand. Keep shoulders comfortable and lower with control.', unit: 'kg / hand', side: false },
  ohp: { id: 'ohp', name: 'Neutral-grip shoulder press', muscles: 'Shoulders & triceps', reps: '8-12', rest: '90 sec', load: 'Up to 2.5 kg per hand to start, only pain-free. Replace with floor press if uncomfortable.', unit: 'kg / hand', side: false },
  raise: { id: 'raise', name: 'Rear-delt fly', muscles: 'Shoulders & upper back', reps: '12-20', rest: '60 sec', load: 'Use 0-2.5 kg per hand; 2.5 kg may already be too heavy for a strict raise.', unit: 'kg / hand', side: false },
  curl: { id: 'curl', name: 'Biceps curl', muscles: 'Biceps', reps: '10-15', rest: '60 sec', load: 'Try 2.5 kg per hand. Keep elbows still; do not swing.', unit: 'kg / hand', side: false },
  triceps: { id: 'triceps', name: 'Close-grip floor press', muscles: 'Triceps & chest', reps: '10-15', rest: '60-90 sec', load: 'Try 2.5 kg per hand. This replaces overhead triceps extensions and chair dips.', unit: 'kg / hand', side: false },
  abduct: { id: 'abduct', name: 'Side-lying hip abduction', muscles: 'Side glutes', reps: '12-20 / side', rest: '45-60 sec', load: 'Bodyweight. A purpose-made mini-band is optional; do not improvise with heavy tubes.', unit: 'bodyweight', side: true },
  deadbug: { id: 'deadbug', name: 'Dead bug', muscles: 'Core stability', reps: '6-10 / side', rest: '30-45 sec', load: 'Bodyweight. Keep a comfortable trunk position and breathe normally.', unit: 'bodyweight', side: true },
  sideplank: { id: 'sideplank', name: 'Side plank', muscles: 'Lateral core stability', reps: '15-30 sec / side', rest: '30-45 sec', load: 'Bodyweight. Use a bent-knee version if needed.', unit: 'bodyweight', side: true, seconds: true },
}

export function strengthCard(day: Workout): Exercise[] {
  const week = day.training_week
  let entries: [string, number][] = []
  if (day.weekday === 'Monday') {
    entries = [['squat', 2], ['rdl', 2], ['split', 2], ['bridge', 2], ['row', 1], ['press', 1], ['deadbug', 2], ['sideplank', 2]]
  } else if (day.weekday === 'Tuesday') {
    const main = week <= 4 ? 2 : 3
    const accessory = week === 1 ? 1 : 2
    entries = [['press', main], ['row', main], ['ohp', accessory], ['raise', accessory], ['curl', accessory], ['triceps', accessory]]
  } else if (day.weekday === 'Wednesday') {
    const hinge = week <= 4 ? 2 : 3
    const accessory = week === 1 ? 1 : 2
    entries = [['squat', 2], ['rdl', hinge], ['bridge', hinge], ['split', accessory], ['abduct', accessory]]
  }
  return entries.map(([id, count]) => {
    const exercise = exerciseDefinitions[id]
    return {
      ...exercise,
      id: id === 'raise' ? (week % 2 === 0 ? 'lateral' : 'reardelt') : exercise.id,
      name: id === 'raise' && week % 2 === 0 ? 'Lateral raise' : exercise.name,
      sets: [4, 8].includes(week) ? Math.max(1, Math.floor(count / 2)) : count,
      rpe: day.weekday === 'Monday' && ['row', 'press'].includes(id) ? 'At most 5 (technique only)' : ['deadbug', 'sideplank'].includes(id) ? '5-6' : day.rpe,
    }
  })
}

export function setRows(exercise: Exercise): { key: string; label: string }[] {
  return Array.from({ length: exercise.sets }, (_, index) =>
    (exercise.side ? ['L', 'R'] : ['']).map((side) => ({
      key: `${exercise.id}-${index + 1}${side}`,
      label: `${index + 1}${side ? ` ${side}` : ''}`,
    })),
  ).flat()
}
