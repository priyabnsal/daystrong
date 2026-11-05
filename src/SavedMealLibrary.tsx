import { useState } from 'react'
import type { FormEvent } from 'react'
import { BookOpen, Check, Pencil, Trash2 } from 'lucide-react'
import type { Commit } from './components'
import { formatNutrient, mealNutrients, nutrientFields } from './nutrition'
import type { MealEntry } from './nutrition'
import { formatDate, isISODate } from './program'
import { logRecipe, recipeNutrients, removeRecipe, saveRecipe } from './recipes'
import type { Recipe } from './recipes'
import type { AppState } from './storage'

export function SavedMealLibrary({ state, commit, date, today, ingredients, setIngredients }: {
  state: AppState; commit: Commit; date: string; today: string;
  ingredients: MealEntry[]; setIngredients: (entries: MealEntry[]) => void;
}) {
  const [name, setName] = useState('')
  const [servings, setServings] = useState('1')
  const [notes, setNotes] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [message, setMessage] = useState('')
  const recipes = (state.recipes ?? []).filter((recipe) => recipe.name.toLowerCase().includes(query.toLowerCase().trim()))
  function clear() { setIngredients([]); setName(''); setServings('1'); setNotes(''); setEditingId(null) }
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    try {
      if (commit(saveRecipe(state, { id: editingId ?? crypto.randomUUID(), name, servings: Number(servings), ingredients, notes: notes || undefined }, editingId ?? undefined))) {
        setMessage(editingId ? 'Saved recipe updated. Earlier diary entries were not changed.' : 'Recipe saved on this device. It has not been logged as eaten.')
        clear()
      } else setMessage('Recipe not saved. See the storage message at the top.')
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : 'Recipe could not be saved.') }
  }
  function edit(recipe: Recipe) {
    if (ingredients.length && !window.confirm('Replace your unsaved recipe draft with this saved recipe?')) return
    setEditingId(recipe.id); setName(recipe.name); setServings(String(recipe.servings)); setNotes(recipe.notes ?? ''); setIngredients(recipe.ingredients); setMessage('')
  }
  function remove(recipe: Recipe) {
    if (!window.confirm(`Remove saved meal "${recipe.name}"? Foods already logged in your diary will be kept.`)) return
    try {
      if (commit(removeRecipe(state, recipe.id))) {
        if (editingId === recipe.id) clear()
        setMessage('Saved meal removed. Earlier diary entries were kept.')
      } else setMessage('Saved meal not removed. See the storage message at the top.')
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : 'Saved meal could not be removed.') }
  }
  function log(event: FormEvent<HTMLFormElement>, recipe: Recipe) {
    event.preventDefault()
    if (!isISODate(date) || date > today) { setMessage('Choose today or a past food diary date before logging a saved meal.'); return }
    const form = new FormData(event.currentTarget)
    try {
      if (commit(logRecipe(state, date, recipe.id, Number(form.get('servings')), form.get('meal')))) {
        setMessage(`${recipe.name} logged for ${formatDate(date)}. Each press adds a new food entry; remove accidental duplicates in the diary.`)
      } else setMessage('Saved meal not logged. See the storage message at the top.')
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : 'Saved meal could not be logged.') }
  }
  return <section className="panel saved-meals" aria-label="My saved meals and recipes">
    <div className="section-heading"><h2><BookOpen size={20} /> My saved meals &amp; recipes</h2><span className="small muted">{state.recipes?.length ?? 0} saved</span></div>
    <p>Reuse your usual food without retyping. Save a food below as a usual meal, or add ingredients to build a recipe. Nothing counts as eaten until you log it.</p>
    {!!state.recipes?.length && <label className="recipe-search"><span>Find a saved meal</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} /></label>}
    <div className="recipe-list">{recipes.map((recipe) => {
      const nutrients = recipeNutrients(recipe)
      return <article key={recipe.id} className="recipe-card">
        <h3>{recipe.name}</h3>
        <p className="small muted">Per serving / batch makes {recipe.servings}: {nutrientFields.map(({ key, unit }) => `${key}: ${formatNutrient(nutrients[key], unit)}`).join(' / ')}</p>
        {nutrientFields.some(({ key }) => nutrients[key] === undefined) && <p className="fine-print">Some ingredient values are missing. Those recipe nutrients remain unknown, not zero or a complete subtotal.</p>}
        <details><summary>Ingredients and portions</summary><ul>{recipe.ingredients.map((ingredient, index) => <li key={index}>{ingredient.name}: {ingredient.source === 'usda' ? `${ingredient.grams} g` : ingredient.portion}</li>)}</ul>{recipe.notes && <p className="journal-note">{recipe.notes}</p>}</details>
        <form className="recipe-log-form" onSubmit={(event) => log(event, recipe)}>
          <div className="field-grid"><label><span>Servings to eat</span><input aria-label={`Servings for ${recipe.name}`} name="servings" type="number" inputMode="decimal" min="0.1" max="100" step="any" defaultValue="1" required /></label>
            <label><span>Meal to log</span><select aria-label={`Meal for ${recipe.name}`} name="meal" defaultValue={recipe.ingredients[0].meal}>{['breakfast', 'lunch', 'dinner', 'snack'].map((meal) => <option key={meal} value={meal}>{meal[0].toUpperCase() + meal.slice(1)}</option>)}</select></label></div>
          <button className="button primary" aria-label={`Log saved meal ${recipe.name}`}><Check size={16} /> Log meal on selected date</button>
        </form>
        <div className="saved-workout-actions"><button className="text-button" aria-label={`Edit saved meal ${recipe.name}`} onClick={() => edit(recipe)}><Pencil size={16} /> Edit recipe</button><button className="text-button" aria-label={`Remove saved meal ${recipe.name}`} onClick={() => remove(recipe)}><Trash2 size={16} /> Remove</button></div>
      </article>
    })}</div>
    {!recipes.length && !!state.recipes?.length && <p>No saved meals match that name.</p>}
    {(ingredients.length > 0 || editingId !== null) && <form className="recipe-builder" onSubmit={save}>
      <h3>{editingId ? 'Edit your recipe' : 'Your recipe draft'}</h3>
      <p className="fine-print">Add the ingredients for the entire batch, including oils and sauces. Set how many servings that batch makes; logging then scales nutrition by servings eaten. Cooking-water changes are not guessed.</p>
      <label><span>Saved meal or recipe name</span><input value={name} onChange={(event) => setName(event.target.value)} maxLength={300} required /></label>
      <label><span>Servings in the whole batch</span><input type="number" inputMode="numeric" min="1" max="100" step="1" value={servings} onChange={(event) => setServings(event.target.value)} required /></label>
      <ul className="recipe-ingredients">{ingredients.map((ingredient, index) => <li key={index}>
        <span><strong>{ingredient.name}</strong><small>{ingredient.source === 'usda' ? `${ingredient.grams} g` : ingredient.portion} / {formatNutrient(mealNutrients(ingredient).calories, 'kcal')}</small></span>
        <button className="icon-button" type="button" aria-label={`Remove recipe ingredient ${index + 1} ${ingredient.name}`} onClick={() => setIngredients(ingredients.filter((_, position) => position !== index))}><Trash2 size={17} /></button>
      </li>)}</ul>
      <label><span>Recipe notes (optional)</span><textarea rows={2} maxLength={2000} value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
      <div className="saved-workout-actions"><button className="button primary" type="submit">{editingId ? 'Update saved recipe' : 'Save recipe'}</button><button className="button secondary" type="button" onClick={() => { clear(); setMessage('Recipe draft cancelled. Your saved meals and diary were not changed.') }}>Cancel recipe draft</button></div>
    </form>}
    <p className="fine-print">Saved meals, recipe ingredients and logged nutrition snapshots stay on-device and are included in backups. Editing or deleting a recipe never rewrites earlier diary entries. Use the food-entry editor below to add or replace ingredients.</p>
    {message && <p className="form-message" role="status">{message}</p>}
  </section>
}
