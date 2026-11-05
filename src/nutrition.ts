import { z } from 'zod'
import { isISODate } from './program'
import type { AppState } from './storage'

export const nutrientFields = [
  { key: 'calories', label: 'Calories', unit: 'kcal' },
  { key: 'protein', label: 'Protein', unit: 'g' },
  { key: 'carbs', label: 'Carbs', unit: 'g' },
  { key: 'fat', label: 'Fat', unit: 'g' },
] as const
export const nutrientsSchema = z.object({
  calories: z.number().finite().min(0).max(20000).optional(),
  protein: z.number().finite().min(0).max(2000).optional(),
  carbs: z.number().finite().min(0).max(2000).optional(),
  fat: z.number().finite().min(0).max(2000).optional(),
}).strict()
const mealBase = {
  id: z.uuid(),
  meal: z.enum(['breakfast', 'lunch', 'dinner', 'snack']),
  name: z.string().trim().min(1, 'Enter a food or meal name.').max(300),
  notes: z.string().max(2000).optional(),
}
export const mealSchema = z.discriminatedUnion('source', [
  z.object({ ...mealBase, source: z.literal('usda'), foodId: z.number().int().positive(), grams: z.number().finite().min(0.1).max(10000), per100g: nutrientsSchema }).strict(),
  z.object({ ...mealBase, source: z.literal('manual'), portion: z.string().trim().min(1, 'Describe the portion you ate.').max(200), nutrients: nutrientsSchema }).strict(),
])
const mealsSchema = z.array(mealSchema).max(50, 'A date can hold up to 50 food entries.')
  .refine((meals) => new Set(meals.map((meal) => meal.id)).size === meals.length, 'Food entry IDs must be unique.')
export const nutritionSchema = z.record(z.string().refine(isISODate), mealsSchema).refine((dates) => Object.keys(dates).length <= 10000)
export type MealEntry = z.infer<typeof mealSchema>
export type Nutrients = z.infer<typeof nutrientsSchema>

export function formatNutrient(value: number | null | undefined, unit: string) {
  return value === undefined || value === null ? '--' : `${value.toFixed(unit === 'kcal' ? 0 : 1)} ${unit}`
}

export function mealNutrients(entry: MealEntry): Nutrients {
  if (entry.source === 'manual') return entry.nutrients
  return Object.fromEntries(nutrientFields.map(({ key }) => [key, entry.per100g[key] === undefined ? undefined : entry.per100g[key] * entry.grams / 100]))
}

export function nutritionSummary(state: AppState, date: string) {
  return summarizeMeals(state.nutrition?.[date] ?? [])
}

export function summarizeMeals(meals: MealEntry[]) {
  const values = meals.map(mealNutrients)
  function total(key: keyof Nutrients) {
    const recorded = values.flatMap((entry) => entry[key] === undefined ? [] : [entry[key]])
    return { value: recorded.length ? recorded.reduce((sum, value) => sum + value, 0) : null, missing: meals.length - recorded.length }
  }
  return { count: meals.length, calories: total('calories'), protein: total('protein'), carbs: total('carbs'), fat: total('fat') }
}

export function proteinForDate(state: AppState, date: string): number | undefined {
  const summary = nutritionSummary(state, date)
  if (!summary.count) return state.daily[date]?.protein
  return summary.protein.missing ? undefined : summary.protein.value ?? undefined
}

export function saveMeal(state: AppState, date: string, input: unknown, originalId?: string): AppState {
  if (!isISODate(date)) throw new Error('Choose a valid food diary date.')
  const parsed = mealSchema.safeParse(input)
  if (!parsed.success) throw new Error(`Check the food entry: ${parsed.error.issues[0].message}`)
  const meals = [...(state.nutrition?.[date] ?? [])]
  const index = originalId === undefined ? -1 : meals.findIndex((meal) => meal.id === originalId)
  if (originalId !== undefined && index < 0) throw new Error('This food entry no longer exists. Reopen the diary before editing.')
  if (index < 0) meals.push(parsed.data)
  else meals[index] = parsed.data
  const checked = mealsSchema.safeParse(meals)
  if (!checked.success) throw new Error(checked.error.issues[0].message)
  return { ...state, nutrition: { ...state.nutrition, [date]: checked.data } }
}

export function removeMeal(state: AppState, date: string, id: string): AppState {
  const meals = state.nutrition?.[date] ?? []
  if (!meals.some((meal) => meal.id === id)) throw new Error('This food entry no longer exists.')
  const nutrition = { ...state.nutrition }
  const remaining = meals.filter((meal) => meal.id !== id)
  if (remaining.length) nutrition[date] = remaining
  else delete nutrition[date]
  return { ...state, nutrition: Object.keys(nutrition).length ? nutrition : undefined }
}
