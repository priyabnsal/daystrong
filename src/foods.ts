import { z } from 'zod'
import { nutrientsSchema } from './nutrition'

export const foodSchema = z.object({
  id: z.number().int().positive(),
  name: z.string().min(1).max(300),
  category: z.string(),
  nutrients: nutrientsSchema,
}).strict()
const databaseSchema = z.object({
  source: z.string(), url: z.url(), sha256: z.string().regex(/^[a-f0-9]{64}$/), basis: z.literal('100 g edible portion'),
  foods: z.array(foodSchema).min(1).refine((foods) => new Set(foods.map((food) => food.id)).size === foods.length),
}).strict()
export type Food = z.infer<typeof foodSchema>
export type FoodDatabase = z.infer<typeof databaseSchema>

export async function loadFoodDatabase(): Promise<FoodDatabase> {
  const data = await import('./data/foods.json')
  return databaseSchema.parse(data.default)
}

export function searchFoods(foods: Food[], query: string) {
  const aliases: Record<string, string> = { moong: 'mung', rajma: 'kidney', dahi: 'yogurt' }
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean).map((word) => aliases[word] ?? word)
  if (query.trim().length < 2) return { total: 0, foods: [] }
  const matches = foods.filter((food) => terms.every((term) => `${food.name} ${food.category}`.toLowerCase().includes(term)))
  return { total: matches.length, foods: matches.slice(0, 20) }
}
