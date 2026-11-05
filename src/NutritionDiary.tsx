import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Check, Pencil, Search, Trash2, Utensils } from 'lucide-react'
import type { Commit } from './components'
import { loadFoodDatabase, searchFoods } from './foods'
import type { Food, FoodDatabase } from './foods'
import { formatNutrient as display, mealNutrients, mealSchema, nutrientFields, nutritionSummary, proteinForDate, removeMeal, saveMeal } from './nutrition'
import type { MealEntry, Nutrients } from './nutrition'
import { addDays, formatDate, isISODate } from './program'
import type { AppState } from './storage'
import { saveRecipe } from './recipes'
import { SavedMealLibrary } from './SavedMealLibrary'

const meals = [
  { value: 'breakfast', label: 'Breakfast' }, { value: 'lunch', label: 'Lunch' },
  { value: 'dinner', label: 'Dinner' }, { value: 'snack', label: 'Snack' },
] as const

function NutritionTrend({ state, date }: { state: AppState; date: string }) {
  const rows = Array.from({ length: 7 }, (_, index) => {
    const day = addDays(date, index - 6)
    const summary = nutritionSummary(state, day)
    return {
      date: day, protein: proteinForDate(state, day),
      calories: summary.calories.missing ? undefined : summary.calories.value ?? undefined,
      carbs: summary.carbs.missing ? undefined : summary.carbs.value ?? undefined,
      fat: summary.fat.missing ? undefined : summary.fat.value ?? undefined,
    }
  })
  const recorded = rows.flatMap((row) => row.protein === undefined ? [] : [row.protein])
  const average = recorded.length ? recorded.reduce((sum, value) => sum + value, 0) / recorded.length : undefined
  const max = Math.max(110, ...recorded)
  return <section className="panel nutrition-trend" aria-label="Nutrition trends">
    <div className="section-heading"><h2>Your last seven days</h2><span className="small muted">ENDING {formatDate(date)}</span></div>
    <p className="section-intro">Average logged protein: <strong>{display(average, 'g')}</strong> from {recorded.length} recorded {recorded.length === 1 ? 'day' : 'days'}. Your usual protein aim is 105-110 g; no calorie-restriction target is set.</p>
    <svg viewBox="0 0 600 220" className="nutrition-chart" role="img" aria-label="Seven-day logged protein in grams; missing or incomplete values are not zero">
      <text x="14" y="16">g protein</text>
      {[0, max / 2, max].map((tick) => <g key={tick}><path d={`M48 ${175 - tick / max * 145}H590`} stroke="var(--line)" /><text x="40" y={179 - tick / max * 145} textAnchor="end">{tick.toFixed(0)}</text></g>)}
      {rows.map((row, index) => <g key={row.date}>
        {row.protein === undefined ? <text x={78 + index * 78} y="166" textAnchor="middle">--</text> : <rect x={58 + index * 78} y={175 - row.protein / max * 145} width="40" height={row.protein / max * 145} rx="3" fill="var(--chart)"><title>{formatDate(row.date)}: {row.protein.toFixed(1)} g protein</title></rect>}
        <text x={78 + index * 78} y="200" textAnchor="middle">{formatDate(row.date, { day: 'numeric', month: 'short' })}</text>
      </g>)}
    </svg>
    <div className="history-table-wrap" role="region" aria-label="Seven-day nutrition totals" tabIndex={0}><table>
      <thead><tr><th scope="col">Date</th>{nutrientFields.map(({ key, label }) => <th scope="col" key={key}>Logged {label.toLowerCase()}</th>)}</tr></thead>
      <tbody>{rows.map((row) => <tr key={row.date}><td>{formatDate(row.date)}</td>{nutrientFields.map(({ key, unit }) => <td key={key}>{display(row[key], unit)}</td>)}</tr>)}</tbody>
    </table></div>
    <p className="fine-print">These are logged totals, not a guarantee that the full day was recorded. A nutrient missing from any food entry makes that day&apos;s corresponding trend value incomplete and excluded, not zero. Protein-only check-ins are used on days without food entries.</p>
  </section>
}

export default function Nutrition({ state, commit, today }: { state: AppState; commit: Commit; today: string }) {
  const [date, setDate] = useState(today)
  const [mode, setMode] = useState<'usda' | 'manual'>('usda')
  const [database, setDatabase] = useState<FoodDatabase | null>(null)
  const [databaseError, setDatabaseError] = useState('')
  const [retry, setRetry] = useState(0)
  const [query, setQuery] = useState('')
  const [draft, setDraft] = useState<MealEntry | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [grams, setGrams] = useState('100')
  const [revision, setRevision] = useState(0)
  const [message, setMessage] = useState('')
  const [ingredients, setIngredients] = useState<MealEntry[]>([])
  const recipesRef = useRef<HTMLDivElement>(null)
  const editorRef = useRef<HTMLElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  useEffect(() => {
    let active = true
    void loadFoodDatabase().then((loaded) => { if (active) setDatabase(loaded) })
      .catch((reason) => { if (active) setDatabaseError(`Offline food database could not be loaded. ${reason instanceof Error ? reason.message : 'Try again or use manual entry.'}`) })
    return () => { active = false }
  }, [retry])
  const validDate = isISODate(date)
  const entries = validDate ? state.nutrition?.[date] ?? [] : []
  const summary = validDate ? nutritionSummary(state, date) : null
  const results = database ? searchFoods(database.foods, query) : { foods: [], total: 0 }
  const amount = Number(grams)
  const preview = draft?.source === 'usda' && grams.trim() && Number.isFinite(amount) && amount >= 0.1 && amount <= 10000 ? mealNutrients({ ...draft, grams: amount }) : null
  function clearEditor() { setDraft(null); setEditingId(null); setGrams('100'); setRevision((value) => value + 1) }
  function changeDate(next: string) { setDate(next); clearEditor(); setMessage('') }
  function choose(food: Food) {
    setDraft({ id: crypto.randomUUID(), source: 'usda', meal: 'snack', name: food.name, foodId: food.id, grams: 100, per100g: food.nutrients })
    setEditingId(null); setGrams('100'); setMessage('')
    window.requestAnimationFrame(() => formRef.current?.scrollIntoView({ block: 'start', behavior: 'instant' }))
  }
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const submitter = event.nativeEvent instanceof SubmitEvent ? event.nativeEvent.submitter : null
    const action = submitter instanceof HTMLButtonElement ? submitter.value : ''
    if (action !== 'ingredient' && action !== 'template' && (!validDate || date > today)) { setMessage('Choose today or a past food diary date.'); return }
    const form = new FormData(event.currentTarget)
    const common = { id: editingId ?? draft?.id ?? crypto.randomUUID(), meal: form.get('meal'), notes: form.get('notes') || undefined }
    let entry: unknown
    if (mode === 'usda') {
      if (draft?.source !== 'usda') { setMessage('Select a food from the database first.'); return }
      entry = { ...draft, ...common, grams: amount }
    } else {
      const nutrients = Object.fromEntries(nutrientFields.map(({ key }) => {
        const raw = form.get(key)
        return [key, typeof raw === 'string' && raw.trim() ? Number(raw) : undefined]
      }))
      entry = { ...common, source: 'manual', name: form.get('name'), portion: form.get('portion'), nutrients }
    }
    try {
      if (action === 'ingredient' || action === 'template') {
        const parsed = mealSchema.safeParse(entry)
        if (!parsed.success) throw new Error(`Check the ingredient: ${parsed.error.issues[0].message}`)
        if (action === 'ingredient') {
          if (ingredients.length >= 50) throw new Error('A recipe can hold up to 50 ingredients.')
          setIngredients([...ingredients, parsed.data])
          setMessage('Ingredient added to your recipe draft, not logged as eaten.')
        } else {
          if (!commit(saveRecipe(state, { id: crypto.randomUUID(), name: parsed.data.name, servings: 1, ingredients: [parsed.data] }))) {
            setMessage('Usual meal not saved. See the storage message at the top.')
            return
          }
          setMessage('Usual meal saved on this device, not logged as eaten.')
        }
        clearEditor()
        window.requestAnimationFrame(() => recipesRef.current?.scrollIntoView({ block: 'start', behavior: 'instant' }))
        return
      }
      if (commit(saveMeal(state, date, entry, editingId ?? undefined))) {
        setMessage(editingId ? 'Food entry updated on this device.' : 'Food entry saved on this device.')
        clearEditor()
      } else setMessage('Food entry not saved. See the storage message at the top.')
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : 'Food entry could not be saved.') }
  }
  function edit(entry: MealEntry) {
    setMode(entry.source); setDraft(entry); setEditingId(entry.id); setGrams(entry.source === 'usda' ? String(entry.grams) : '100'); setMessage('')
    editorRef.current?.scrollIntoView({ block: 'start', behavior: 'instant' })
  }
  function remove(entry: MealEntry) {
    if (!window.confirm(`Remove "${entry.name}" from ${formatDate(date)}? Your workout and daily check-in logs will be kept.`)) return
    try {
      if (commit(removeMeal(state, date, entry.id))) {
        setMessage('Food entry removed. Earlier protein-only check-ins were kept.')
        if (editingId === entry.id) clearEditor()
      } else setMessage('Food entry not removed. See the storage message at the top.')
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : 'Food entry could not be removed.') }
  }
  return <>
    <div className="page-heading"><div><p className="eyebrow">FUEL, NOT PUNISHMENT</p><h1>Your food, in context.</h1><p className="subtitle">Log meals and portions. Estimates are useful, not exact prescriptions.</p></div><Utensils className="page-icon" /></div>
    <section className="panel nutrition-date"><label><span>Food diary date</span><input type="date" max={today} value={date} onChange={(event) => changeDate(event.target.value)} required /></label><button className="button secondary" onClick={() => changeDate(today)}>Use today&apos;s date</button></section>
    {summary && <section className="panel" aria-label="Daily nutrition totals"><div className="section-heading"><h2>What you&apos;ve logged</h2><span className="small muted">{entries.length} food entries &middot; {formatDate(date)}</span></div>
      <dl className="nutrition-totals">{nutrientFields.map(({ key, label, unit }) => {
        const total = key === 'protein' && !summary.count ? { value: proteinForDate(state, date) ?? null, missing: 0 } : summary[key]
        return <div key={key}><dt>{label}</dt><dd>{display(total.value, unit)}</dd>{total.missing > 0 && <small>Partial: {total.missing} {total.missing === 1 ? 'entry is' : 'entries are'} missing this value</small>}</div>
      })}</dl>
      <p className="fine-print">Totals cover recorded food only. Blank nutrients are unknown, not zero. Your usual protein aim is 105-110 g; calories are information, not a restriction or exercise-compensation target.</p>
      {state.daily[date]?.protein !== undefined && <p className="callout">Earlier protein-only check-in: {state.daily[date].protein} g. It is preserved and {entries.length ? 'not added to these food totals; it becomes the daily protein value again if all food entries are removed.' : 'used until you log food for this date.'}</p>}
    </section>}
    <div ref={recipesRef}><SavedMealLibrary state={state} commit={commit} date={date} today={today} ingredients={ingredients} setIngredients={setIngredients} /></div>
    <section className="panel food-editor" ref={editorRef} aria-label="Add or edit food">
      <div className="section-heading"><h2>{editingId ? 'Edit food entry' : 'Add what you ate'}</h2></div>
      <div className="filter-tabs">{(['usda', 'manual'] as const).map((source) => <button key={source} aria-pressed={mode === source} className={mode === source ? 'active' : ''} onClick={() => { setMode(source); clearEditor(); setMessage('') }}>{source === 'usda' ? 'Search USDA foods' : 'Manual recipe or label'}</button>)}</div>
      {mode === 'usda' && !editingId && <>
        {databaseError ? <div role="alert" className="callout"><p>{databaseError}</p><button className="button secondary" onClick={() => { setDatabaseError(''); setRetry((value) => value + 1) }}>Retry food database</button></div> : !database ? <p role="status">Loading the offline food database...</p> : <p className="small muted">{database.foods.length.toLocaleString()} USDA SR Legacy foods &middot; reference release April 2018</p>}
        <label className="search-field"><Search size={18} /><input type="search" aria-label="Search food database" placeholder="Try mung beans cooked, milk, yogurt..." value={query} onChange={(event) => setQuery(event.target.value)} disabled={!database} /></label>
        <p className="fine-print">Search stays on this device. Choose the right raw/cooked preparation and edible weight; cooking water changes nutrients per gram. Moong, rajma and dahi also search mung, kidney and yogurt. The database covers all food types, not only vegetarian foods.</p>
        {database && query.trim().length >= 2 && <><p className="small muted">Showing {results.foods.length} of {results.total} matches. Refine the name or preparation if needed.</p><div className="food-search-results">{results.foods.map((food) => <button key={food.id} className="food-result" onClick={() => choose(food)} aria-label={`Select food ${food.name}`}><strong>{food.name}</strong><small>{food.category} &middot; per 100 g: {display(food.nutrients.calories, 'kcal')} / {display(food.nutrients.protein, 'g')} protein</small></button>)}</div>{!results.total && <p>No matching food. Use Manual recipe or label for your own dish; do not substitute an unrelated food.</p>}</>}
      </>}
      <form className="food-entry-form" ref={formRef} key={`${draft?.id ?? 'new'}/${revision}`} onSubmit={save}>
        {mode === 'usda' ? draft?.source === 'usda' && <><h3>{draft.name}</h3><p className="fine-print">USDA food ID {draft.foodId}; saved per-100 g reference values. Not a calculation of your homemade recipe.</p><label><span>Edible portion (g)</span><input name="grams" type="number" inputMode="decimal" min="0.1" max="10000" step="0.1" value={grams} onChange={(event) => setGrams(event.target.value)} required /></label><p className="callout">{nutrientFields.map(({ key, unit }) => `${key}: ${display(preview?.[key], unit)}`).join(' / ')}</p></> : <>
          <label><span>Food or meal name</span><input name="name" maxLength={300} defaultValue={draft?.source === 'manual' ? draft.name : ''} placeholder="Your dish or packaged food" required /></label>
          <label><span>Portion eaten</span><input name="portion" maxLength={200} defaultValue={draft?.source === 'manual' ? draft.portion : ''} placeholder="e.g. 1 bowl, 150 g, or one labelled serving" required /></label>
          <p className="fine-print">Enter nutrition for this entire logged portion, not per 100 g unless you ate 100 g. For recipes, divide ingredient totals by servings and account for oils/sauces. Leave unknown values blank.</p>
          <div className="field-grid">{nutrientFields.map(({ key, label, unit }) => <label key={key}><span>{label} for portion ({unit})</span><input name={key} type="number" inputMode="decimal" min="0" max={key === 'calories' ? 20000 : 2000} step="any" placeholder="Unknown" defaultValue={draft?.source === 'manual' ? draft.nutrients[key] ?? '' : ''} /></label>)}</div>
        </>}
        {(mode === 'manual' || draft?.source === 'usda') && <>
          <label><span>Meal</span><select name="meal" defaultValue={draft?.meal ?? 'snack'}>{meals.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label><span>Food notes (optional)</span><textarea name="notes" maxLength={2000} rows={2} defaultValue={draft?.notes ?? ''} /></label>
          <div className="saved-workout-actions"><button className="button primary" type="submit"><Check size={16} /> {editingId ? 'Update food entry' : 'Save food entry'}</button>{!editingId && <><button className="button secondary" type="submit" value="template">Save as usual meal</button><button className="button secondary" type="submit" value="ingredient">Add to recipe</button></>}{editingId && <button className="button secondary" type="button" onClick={() => { clearEditor(); setMessage('Food edit cancelled. Nothing changed.') }}>Cancel food edit</button>}</div>
        </>}
      </form>
    </section>
    {message && <p className="form-message nutrition-message" role="status">{message}</p>}
    {validDate && <section className="panel" aria-label="Food diary entries"><div className="section-heading"><h2>Your recorded meals</h2><span className="small muted">{formatDate(date)}</span></div>
      {entries.length ? <div className="food-diary-list">{entries.map((entry) => {
        const totals: Nutrients = mealNutrients(entry)
        return <article key={entry.id} className="food-diary-entry"><span className="eyebrow">{entry.meal}</span><h3>{entry.name}</h3><p className="small muted">{entry.source === 'usda' ? `${entry.grams} g / USDA reference estimate` : `${entry.portion} / your recipe or label values`}</p><p>{nutrientFields.map(({ key, unit }) => `${key}: ${display(totals[key], unit)}`).join(' / ')}</p>{entry.notes && <p className="journal-note">{entry.notes}</p>}<div className="saved-workout-actions"><button className="text-button" aria-label={`Edit food entry ${entry.name}`} onClick={() => edit(entry)}><Pencil size={15} /> Edit</button><button className="text-button" aria-label={`Remove food entry ${entry.name}`} onClick={() => remove(entry)}><Trash2 size={15} /> Remove</button></div></article>
      })}</div> : <p>No food entries for this date. Recording food is optional; nothing here is counted as a zero-intake day.</p>}
    </section>}
    {validDate && <NutritionTrend state={state} date={date} />}
    <section className="panel quiet-note"><Utensils /><p>USDA FoodData Central SR Legacy: final reference release April 2018 (published in FoodData Central April 2019), not a live or current brand database. <a href="https://fdc.nal.usda.gov/data-documentation/" target="_blank" rel="noopener noreferrer">Source documentation</a>. Values are estimates; check current labels and your own recipes. No food searches or nutrition logs are sent to USDA or a cloud service.</p></section>
  </>
}
