import { describe, expect, it } from 'vitest'
import { loadFoodDatabase, searchFoods } from './foods'
import { mealNutrients, nutritionSummary, proteinForDate, removeMeal, saveMeal } from './nutrition'
import type { MealEntry } from './nutrition'
import { weeklyInsights } from './insights'
import { schedule } from './program'
import { createBackup, initialState, parseBackup, stateSchema } from './storage'

const firstId = '11111111-1111-4111-8111-111111111111'
const secondId = '22222222-2222-4222-8222-222222222222'
const manual: MealEntry = { id: firstId, source: 'manual', meal: 'lunch', name: 'My recipe', portion: '1 bowl', nutrients: { calories: 300, protein: 20, carbs: 40, fat: 8 } }

describe('dated meals and nutrition', () => {
  it('loads searchable, source-verified USDA food values and scales edible grams, not servings', async () => {
    const database = await loadFoodDatabase()
    const matches = searchFoods(database.foods, 'moong cooked without salt')
    const food = matches.foods.find((entry) => entry.id === 174257)
    expect(food).toBeDefined()
    if (!food) throw new Error('Verified cooked mung bean reference is missing.')
    const entry: MealEntry = { id: firstId, source: 'usda', meal: 'lunch', name: food.name, foodId: food.id, grams: 200, per100g: food.nutrients }
    expect(mealNutrients(entry)).toEqual({ calories: 210, protein: 14.04, carbs: 38.4, fat: 0.76 })
    expect(searchFoods(database.foods, 'rajma').foods.some((entry) => entry.name.toLowerCase().includes('kidney'))).toBe(true)
    expect(searchFoods(database.foods, 'dahi').total).toBeGreaterThan(0)
    expect(searchFoods(database.foods, 'food that does not exist xyz').total).toBe(0)
    expect(mealNutrients(manual)).toEqual(manual.nutrients)
  })

  it('keeps old protein totals and all other logs, uses meals without double counting, and restores the fallback on removal', () => {
    const state = initialState()
    state.daily['2026-11-05'] = { weight: 64, protein: 108, sleep: 8 }
    state.sessions['2026-11-05/1'] = { status: 'rest', sets: {} }
    state.savedWorkouts = [{ videoId: '2Qd-LJNJYWA', title: 'My saved link' }]
    const added = saveMeal(state, '2026-11-05', manual)
    expect(proteinForDate(added, '2026-11-05')).toBe(20)
    expect(added.daily).toBe(state.daily)
    expect(added.sessions).toBe(state.sessions)
    expect(added.savedWorkouts).toBe(state.savedWorkouts)
    expect(added.daily['2026-11-05'].protein).toBe(108)
    expect(weeklyInsights(added, schedule(state.startDate), [], 1).protein).toEqual({ value: 20, count: 1 })
    const edited = saveMeal(added, '2026-11-05', { ...manual, nutrients: { ...manual.nutrients, protein: 30 } }, firstId)
    expect(proteinForDate(edited, '2026-11-05')).toBe(30)
    const removed = removeMeal(edited, '2026-11-05', firstId)
    expect(proteinForDate(removed, '2026-11-05')).toBe(108)
    expect(removed.nutrition).toBeUndefined()
    expect(state.nutrition).toBeUndefined()
  })

  it('shows known subtotals but excludes incomplete nutrients from averages; explicit zero is recorded', () => {
    const state = saveMeal(initialState(), '2026-11-05', manual)
    const partial = saveMeal(state, '2026-11-05', { ...manual, id: secondId, name: 'Unknown protein snack', nutrients: { calories: 0 } })
    expect(nutritionSummary(partial, '2026-11-05')).toMatchObject({ count: 2, calories: { value: 300, missing: 0 }, protein: { value: 20, missing: 1 } })
    expect(proteinForDate(partial, '2026-11-05')).toBeUndefined()
    expect(weeklyInsights(partial, schedule(state.startDate), [], 1).protein).toEqual({ value: null, count: 0 })
    const zero = saveMeal(initialState(), '2026-11-05', { ...manual, nutrients: { protein: 0 } })
    expect(proteinForDate(zero, '2026-11-05')).toBe(0)
    expect(nutritionSummary(initialState(), '2026-11-05').calories.value).toBeNull()
  })

  it('round-trips food snapshots and rejects invalid imports, dates, quantities and duplicate entries', () => {
    const state = saveMeal(initialState(), '2026-11-05', manual)
    expect(parseBackup(createBackup(state))).toEqual(state)
    expect(parseBackup(createBackup(initialState()))).toEqual(initialState())
    expect(stateSchema.safeParse({ ...state, nutrition: { '2026-02-30': [manual] } }).success).toBe(false)
    expect(stateSchema.safeParse({ ...state, nutrition: { '2026-11-05': [manual, manual] } }).success).toBe(false)
    expect(() => saveMeal(state, '2026-02-30', manual)).toThrow('valid food diary')
    expect(() => saveMeal(state, '2026-11-05', { ...manual, nutrients: { calories: -1 } }, firstId)).toThrow()
    expect(() => saveMeal(state, '2026-11-05', { ...manual, nutrients: { protein: NaN } }, firstId)).toThrow()
    expect(() => saveMeal(state, '2026-11-05', manual, secondId)).toThrow('no longer exists')
    expect(() => saveMeal(initialState(), '2026-11-05', { id: firstId, meal: 'lunch', name: 'Mung beans', source: 'usda', grams: 0, foodId: 174257, per100g: { protein: 7.02 } })).toThrow('0.1')
  })
})
