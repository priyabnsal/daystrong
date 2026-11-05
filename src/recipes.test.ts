import { describe, expect, it } from 'vitest'
import type { MealEntry } from './nutrition'
import { logRecipe, recipeNutrients, removeRecipe, saveRecipe } from './recipes'
import { createBackup, initialState, parseBackup, stateSchema } from './storage'

const manual: MealEntry = { id: '11111111-1111-4111-8111-111111111111', source: 'manual', meal: 'lunch', name: 'Label ingredients', portion: 'Whole batch', nutrients: { calories: 300, protein: 20, carbs: 40, fat: 8 } }
const mung: MealEntry = { id: '22222222-2222-4222-8222-222222222222', source: 'usda', meal: 'lunch', name: 'Cooked mung beans', foodId: 174257, grams: 200, per100g: { calories: 105, protein: 7.02, carbs: 19.2, fat: 0.38 } }
const recipe = { id: '33333333-3333-4333-8333-333333333333', name: 'My batch', servings: 4, ingredients: [manual, mung] }

describe('reusable meals and recipe snapshots', () => {
  it('scales whole-batch ingredient portions by yield and eaten servings without logging the recipe on save', () => {
    const state = initialState()
    state.daily['2026-11-05'] = { protein: 108, weight: 64 }
    state.sessions['2026-11-05/1'] = { status: 'rest', sets: {} }
    const saved = saveRecipe(state, recipe)
    expect(saved.nutrition).toBeUndefined()
    expect(recipeNutrients(recipe)).toEqual({ calories: 127.5, protein: 8.51, carbs: 19.6, fat: 2.19 })
    const logged = logRecipe(saved, '2026-11-04', recipe.id, 2, 'dinner')
    expect(logged.nutrition?.['2026-11-04'][0]).toMatchObject({ meal: 'dinner', source: 'manual', nutrients: { calories: 255, protein: 17.02, carbs: 39.2, fat: 4.38 } })
    expect(logged.daily).toBe(state.daily)
    expect(logged.sessions).toBe(state.sessions)
    expect(logged.nutrition?.['2026-11-05']).toBeUndefined()
    const edited = saveRecipe(logged, { ...recipe, servings: 2 }, recipe.id)
    const editedRecipe = edited.recipes?.[0]
    if (!editedRecipe) throw new Error('Edited recipe was not retained.')
    expect(recipeNutrients(editedRecipe).protein).toBe(17.02)
    expect(edited.nutrition).toBe(logged.nutrition)
    expect(removeRecipe(edited, recipe.id).nutrition).toBe(logged.nutrition)
    expect(logRecipe(logged, '2026-11-04', recipe.id, 1, 'lunch').nutrition?.['2026-11-04']).toHaveLength(2)
  })

  it('keeps incomplete ingredient nutrients unknown and explicit zeros known', () => {
    const partial = { ...recipe, ingredients: [manual, { ...mung, per100g: { calories: 0, fat: 0 } }] }
    expect(recipeNutrients(partial)).toEqual({ calories: 75, protein: undefined, carbs: undefined, fat: 2 })
    const logged = logRecipe(saveRecipe(initialState(), partial), '2026-11-05', recipe.id, 0.5, 'snack')
    expect(logged.nutrition?.['2026-11-05'][0]).toMatchObject({ nutrients: { calories: 37.5, fat: 1 } })
    expect(recipeNutrients({ ...recipe, ingredients: [{ ...manual, nutrients: { protein: 0 } }] }).protein).toBe(0)
  })

  it('round-trips themes and ingredient snapshots while accepting old backups and rejecting invalid recipes', () => {
    const state = { ...saveRecipe(initialState(), recipe), theme: 'dark' as const }
    expect(parseBackup(createBackup(state))).toEqual(state)
    expect(parseBackup(createBackup(initialState())).recipes).toBeUndefined()
    for (const change of [{ servings: 0 }, { servings: 1.5 }, { ingredients: [] }, { name: ' ' }]) {
      expect(() => saveRecipe(state, { ...recipe, ...change }, recipe.id)).toThrow()
    }
    expect(() => saveRecipe(state, { ...recipe, id: crypto.randomUUID(), name: 'MY BATCH' })).toThrow('already exists')
    expect(stateSchema.safeParse({ ...state, recipes: [recipe, recipe] }).success).toBe(false)
    expect(stateSchema.safeParse({ ...state, theme: 'unexpected' }).success).toBe(false)
  })

  it('rejects stale recipes and invalid portions, without changing the diary on failed logging', () => {
    const state = saveRecipe(initialState(), recipe)
    for (const portions of [0, -1, Infinity, NaN, 101]) expect(() => logRecipe(state, '2026-11-05', recipe.id, portions, 'lunch')).toThrow('servings')
    expect(() => logRecipe(state, '2026-02-30', recipe.id, 1, 'lunch')).toThrow('valid food diary date')
    expect(() => logRecipe(state, '2026-11-05', recipe.id, 1, 'invalid')).toThrow('Check the food entry')
    expect(() => logRecipe(initialState(), '2026-11-05', recipe.id, 1, 'lunch')).toThrow('no longer exists')
    expect(() => saveRecipe(initialState(), recipe, recipe.id)).toThrow('no longer exists')
    expect(state.nutrition).toBeUndefined()
  })
})
