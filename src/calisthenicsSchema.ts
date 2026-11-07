import { z } from 'zod'
import { addDays, isISODate } from './program'
import { blockSetSchema } from './recompositionSchema'

const exerciseId = z.string().regex(/^[a-z]+$/)
const exerciseText = z.record(exerciseId, z.string().trim().min(1).max(200)).refine((entries) => Object.keys(entries).length <= 40)
export const calisthenicsSchema = z.object({
  startDate: z.string().refine(isISODate, 'Choose a valid start date.')
    .refine((date) => !isISODate(date) || new Date(`${date}T12:00:00Z`).getUTCDay() === 1, 'Choose a Monday to preserve recovery and the weekly split.')
    .refine((date) => !isISODate(date) || isISODate(addDays(date, 59)), 'Keep all 60 days within supported calendar dates.'),
  symptomFree: z.boolean(),
  sessions: z.record(z.string().regex(/^\d{4}-\d{2}-\d{2}\/(?:[1-9]|[1-5]\d|60)$/).refine((key) => isISODate(key.slice(0, 10))), z.object({
    status: z.enum(['complete', 'rest', 'not-done']).optional(),
    notes: z.string().max(2000).optional(),
    technique: z.boolean().optional(),
    variations: exerciseText.optional(),
    setups: exerciseText.optional(),
    sets: z.record(z.string().regex(/^[a-z]+-[1-9][LR]?$/), blockSetSchema).refine((sets) => Object.keys(sets).length <= 200),
  }).strict()).refine((sessions) => Object.keys(sessions).length <= 5000),
}).strict()

export type CalisthenicsState = z.infer<typeof calisthenicsSchema>
