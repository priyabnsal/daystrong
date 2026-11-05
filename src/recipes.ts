import { z } from 'zod'
import { mealSchema, nutrientFields, saveMeal, summarizeMeals } from './nutrition'
import type { Nutrients } from './nutrition'
import type { AppState } from './storage'

export const recipeSchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1, 'Enter a saved meal or recipe name.').max(300),
  servings: z.number().int().min(1).max(100),
  ingredients: z.array(mealSchema).min(1, 'Add at least one ingredient.').max(50),
  notes: z.string().max(2000).optional(),
}).strict()
export const recipesSchema = z.array(recipeSchema).max(100, 'You can save up to 100 meals and recipes.')
  .refine((recipes) => new Set(recipes.map((recipe) => recipe.id)).size === recipes.length, 'Saved meal IDs must be unique.')
  .refine((recipes) => new Set(recipes.map((recipe) => recipe.name.toLowerCase())).size === recipes.length, 'A saved meal with that name already exists. Edit it or choose another name.')
export type Recipe = z.infer<typeof recipeSchema>

export function recipeNutrients(recipe: Recipe, servings = 1): Nutrients {
  if (!Number.isFinite(servings) || servings < 0.1 || servings > 100) throw new Error('Choose between 0.1 and 100 servings to log.')
  const summary = summarizeMeals(recipe.ingredients)
  return Object.fromEntries(nutrientFields.map(({ key }) => [
    key, summary[key].missing || summary[key].value === null ? undefined : summary[key].value * servings / recipe.servings,
  ]))
}

export function saveRecipe(state: AppState, input: unknown, originalId?: string): AppState {
  const parsed = recipeSchema.safeParse(input)
  if (!parsed.success) throw new Error(`Check the saved meal: ${parsed.error.issues[0].message}`)
  const recipes = [...(state.recipes ?? [])]
  const index = originalId === undefined ? -1 : recipes.findIndex((recipe) => recipe.id === originalId)
  if (originalId !== undefined && index < 0) throw new Error('This saved meal no longer exists. Reopen it before editing.')
  if (index < 0) recipes.push(parsed.data)
  else recipes[index] = parsed.data
  const checked = recipesSchema.safeParse(recipes)
  if (!checked.success) throw new Error(checked.error.issues[0].message)
  return { ...state, recipes: checked.data }
}

export function removeRecipe(state: AppState, id: string): AppState {
  if (!state.recipes?.some((recipe) => recipe.id === id)) throw new Error('This saved meal no longer exists.')
  const remaining = state.recipes.filter((recipe) => recipe.id !== id)
  return { ...state, recipes: remaining.length ? remaining : undefined }
}

export function logRecipe(state: AppState, date: string, id: string, servings: number, meal: unknown): AppState {
  const recipe = state.recipes?.find((entry) => entry.id === id)
  if (!recipe) throw new Error('This saved meal no longer exists. Reopen the library.')
  return saveMeal(state, date, {
    id: crypto.randomUUID(), source: 'manual', name: recipe.name, meal,
    portion: `${servings} ${servings === 1 ? 'serving' : 'servings'} (batch makes ${recipe.servings})`,
    nutrients: recipeNutrients(recipe, servings),
    notes: recipe.notes || undefined,
  })
}
