import { z } from 'zod'
import { addDays, isISODate } from './program'

const date = z.string().refine(isISODate, 'Choose a valid block start date.')
export const blockSetSchema = z.object({
  kg: z.number().finite().min(0).max(1000).optional(),
  reps: z.number().int().min(0).max(1000).optional(),
  seconds: z.number().finite().min(0).max(3600).optional(),
  rpe: z.number().finite().min(0).max(10).optional(),
  rir: z.number().finite().min(0).max(10).optional(),
}).strict()
export const recompositionSchema = z.object({
  startDate: date.refine((value) => !isISODate(value) || isISODate(addDays(value, 29)), 'Choose a start that keeps all 30 days within supported calendar dates.'),
  medicalReady: z.boolean(),
  symptomFree: z.boolean(),
  sessions: z.record(z.string().regex(/^\d{4}-\d{2}-\d{2}\/(?:[1-9]|[12]\d|30)$/).refine((key) => isISODate(key.slice(0, 10))), z.object({
    status: z.enum(['complete', 'rest', 'not-done']).optional(),
    notes: z.string().max(2000).optional(),
    technique: z.boolean().optional(),
    stage: z.enum(['controlled', 'progressive']).optional(),
    variations: z.record(z.string().regex(/^[a-z]+$/), z.string().trim().min(1).max(200)).optional(),
    sets: z.record(z.string().regex(/^[a-z]+-[1-9][LR]?$/), blockSetSchema).refine((sets) => Object.keys(sets).length <= 200),
  }).strict()).refine((sessions) => Object.keys(sessions).length <= 5000),
}).strict()
export type RecompositionState = z.infer<typeof recompositionSchema>
export type BlockSet = z.infer<typeof blockSetSchema>
