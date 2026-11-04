import { addDays, isISODate } from './program'
import { dailySchema, weightAverage } from './storage'
import type { AppState } from './storage'

export type WeightRange = 7 | 30 | 84 | 'all'

export function weightReadings(daily: AppState['daily'], today: string, range: WeightRange) {
  const start = range === 'all' ? '0000-01-01' : addDays(today, 1 - range)
  return Object.entries(daily)
    .filter((entry): entry is [string, { weight: number }] => entry[1].weight !== undefined && entry[0] >= start && entry[0] <= today)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, log]) => {
      const dates = Array.from({ length: 7 }, (_, index) => addDays(date, index - 6))
      return { date, weight: log.weight, average: weightAverage(daily, dates) ?? log.weight }
    })
}

export function updateWeight(state: AppState, date: string, weight: number | undefined): AppState {
  if (!isISODate(date)) throw new Error('Choose a valid measurement date.')
  const parsed = dailySchema.shape.weight.safeParse(weight)
  if (!parsed.success) throw new Error('Enter a weight from 1 to 500 kg.')
  const log = { ...state.daily[date] }
  if (weight === undefined) delete log.weight
  else log.weight = weight
  return { ...state, daily: { ...state.daily, [date]: log } }
}
