import { z } from 'zod'
import { DEFAULT_START, isCalendarOrder, isISODate, isSessionDates, validSessionDates } from './program'
import { savedWorkoutsSchema } from './savedWorkouts'
import { nutritionSchema } from './nutrition'
import { recipesSchema } from './recipes'
import { recompositionSchema } from './recompositionSchema'
import { calisthenicsSchema } from './calisthenicsSchema'

export const STORAGE_KEY = 'daystrong.state.v1'
export const BACKUP_LIMIT = 5 * 1024 * 1024
const dateSchema = z.string().refine(isISODate, 'Invalid calendar date')
const sessionKeySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}\/(?:[1-9]|[1-7]\d|8[0-4])$/).refine((value) => isISODate(value.slice(0, 10)))
const setKey = z.string().regex(/^[a-z]+-[1-9][LR]?$/)
export const setEntrySchema = z.object({
  kg: z.number().finite().min(0).max(1000).optional(),
  reps: z.number().int().min(0).max(1000).optional(),
  seconds: z.number().finite().min(0).max(3600).optional(),
  rpe: z.number().finite().min(0).max(10).optional(),
}).strict()
export const dailySchema = z.object({
  weight: z.number().finite().min(1).max(500).optional(),
  steps: z.number().int().min(0).max(200000).optional(),
  protein: z.number().finite().min(0).max(500).optional(),
  sleep: z.number().finite().min(0).max(24).optional(),
  energy: z.number().int().min(1).max(5).optional(),
  waist: z.number().finite().min(1).max(150).optional(),
  hips: z.number().finite().min(1).max(150).optional(),
  photoTaken: z.boolean().optional(),
  soreness: z.number().finite().min(0).max(10).optional(),
  pain: z.number().finite().min(0).max(10).optional(),
  unusualSymptoms: z.boolean().optional(),
  notes: z.string().max(2000).optional(),
}).strict()
const sessionSchema = z.object({
  status: z.enum(['complete', 'rest', 'not-done']).optional(),
  completedAt: z.iso.datetime().optional(),
  notes: z.string().max(2000).optional(),
  focusIndex: z.number().int().min(0).max(39).optional(),
  sets: z.record(setKey, setEntrySchema).refine((value) => Object.keys(value).length <= 200),
}).strict()
export const unavailableSchema = z.array(dateSchema).max(3650, 'Save no more than 3,650 unavailable dates per programme.')
  .refine((dates) => new Set(dates).size === dates.length, 'Unavailable dates must be unique.')
const flexibleSchema = z.object({
  dates: z.array(dateSchema.nullable()).length(84).refine(isSessionDates, 'Each assigned session needs a unique date; keep all 84 session positions.'),
  unavailable: unavailableSchema,
}).strict()
export const stateSchema = z.object({
  schemaVersion: z.literal(1),
  startDate: dateSchema,
  activeProgramme: z.enum(['84', '30', 'calisthenics']).optional(),
  recomposition: recompositionSchema.optional(),
  calisthenics: calisthenicsSchema.optional(),
  savedWorkouts: savedWorkoutsSchema.optional(),
  nutrition: nutritionSchema.optional(),
  recipes: recipesSchema.optional(),
  theme: z.enum(['system', 'light', 'dark']).optional(),
  notifications: z.object({
    workout: z.boolean(),
    schedule: z.boolean(),
    time: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, 'Choose a valid reminder time.'),
    workoutMessage: z.string().trim().min(1).max(160),
    scheduleMessage: z.string().trim().min(1).max(160),
    browser: z.boolean(),
    lastWorkout: z.string().max(100).optional(),
    lastSchedule: z.string().max(60000),
    sequence: z.number().int().min(0).optional(),
    inbox: z.array(z.object({
      id: z.string().min(1).max(100),
      type: z.enum(['workout', 'schedule']),
      date: dateSchema,
      message: z.string().min(1).max(160),
      dismissed: z.boolean(),
      browserSent: z.boolean(),
    }).strict()).max(30).refine((items) => new Set(items.map((item) => item.id)).size === items.length, 'Alert IDs must be unique.'),
  }).strict().optional(),
  calendar: z.record(dateSchema, z.array(z.number()).refine(isCalendarOrder, 'Each session must appear exactly once')).refine((value) => Object.keys(value).length <= 1000).optional(),
  flexible: z.record(dateSchema, flexibleSchema).refine((value) => Object.keys(value).length <= 1000).optional(),
  sessions: z.record(sessionKeySchema, sessionSchema).refine((value) => Object.keys(value).length <= 5000),
  daily: z.record(dateSchema, dailySchema).refine((value) => Object.keys(value).length <= 10000),
}).strict().refine((state) => Object.entries(state.flexible ?? {}).every(([start, plan]) => validSessionDates(start, plan.dates) && plan.unavailable.every((date) => date >= start)), 'Holiday plans must retain every required session on or after their programme start.')

export type AppState = z.infer<typeof stateSchema>
export type DailyLog = z.infer<typeof dailySchema>
export type SetEntry = z.infer<typeof setEntrySchema>
export type WorkoutStatus = 'complete' | 'rest' | 'not-done'

export function optionalNumber(data: FormData, key: string): number | undefined {
  const value = data.get(key)
  return typeof value === 'string' && value.trim() !== '' ? Number(value) : undefined
}

export function workoutStatus(session: AppState['sessions'][string] | undefined): WorkoutStatus | undefined {
  return session?.status ?? (session?.completedAt ? 'complete' : undefined)
}

export function hasRecordedWorkout(session: AppState['sessions'][string] | undefined): boolean {
  return Boolean(session && (workoutStatus(session) || session.notes || Object.values(session.sets).some((set) => Object.values(set).some((value) => value !== undefined))))
}

export function statusLabel(status: WorkoutStatus | undefined): string {
  return status === 'complete' ? 'Complete' : status === 'rest' ? 'Rest day' : status === 'not-done' ? 'Not done' : 'Not recorded'
}

export function initialState(): AppState {
  return { schemaVersion: 1, startDate: DEFAULT_START, sessions: {}, daily: {} }
}

export function loadState(storage: Pick<Storage, 'getItem'>): { state: AppState; error: string; raw: string | null } {
  let raw: string | null = null
  try {
    raw = storage.getItem(STORAGE_KEY)
    if (raw === null) return { state: initialState(), error: '', raw }
    if (raw.length > BACKUP_LIMIT) throw new Error('Stored data is too large.')
    const result = stateSchema.safeParse(JSON.parse(raw))
    if (!result.success) throw new Error('The saved data format is invalid or from an unsupported version.')
    return { state: result.data, error: '', raw }
  } catch (error) {
    return {
      state: initialState(),
      error: `Saved progress could not be loaded. Nothing was overwritten. Export the recovery file, then import a valid backup or reset this app. ${error instanceof Error ? error.message : 'Storage access failed.'}`,
      raw,
    }
  }
}

export function parseBackup(text: string): AppState {
  if (text.length > BACKUP_LIMIT) throw new Error('Backup exceeds the 5 MB limit.')
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('This file is not valid JSON. Your existing data was not changed.')
  }
  const result = z.object({
    app: z.literal('DayStrong'),
    exportedAt: z.iso.datetime(),
    state: stateSchema,
  }).strict().safeParse(data)
  if (!result.success) throw new Error('Not a valid DayStrong v1 backup. Your existing data was not changed.')
  return result.data.state
}

export function createBackup(state: AppState): string {
  return JSON.stringify({ app: 'DayStrong', exportedAt: new Date().toISOString(), state: stateSchema.parse(state) }, null, 2)
}

export function downloadText(text: string, name: string, type = 'application/json'): void {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const element = document.createElement('a')
  element.href = url
  element.download = name
  element.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function weightAverage(daily: AppState['daily'], dates: string[]): number | null {
  const weights = dates.flatMap((date) => daily[date]?.weight === undefined ? [] : [daily[date].weight])
  return weights.length ? weights.reduce((sum, weight) => sum + weight, 0) / weights.length : null
}
