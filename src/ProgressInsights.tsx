import { useState } from 'react'
import { Dumbbell, TrendingUp } from 'lucide-react'
import { exerciseHistory, recordedBest, weeklyInsights } from './insights'
import type { PerformanceEntry } from './insights'
import { formatDate, scheduleIndex, strengthCard } from './program'
import type { Workout } from './program'
import type { AppState } from './storage'

function performance(entry: PerformanceEntry): string {
  const load = entry.exercise.unit === 'bodyweight' ? 'Bodyweight' : entry.kg === undefined ? 'Load not recorded' : `${entry.kg} ${entry.exercise.unit}`
  return `${load} / ${entry.exercise.seconds ? `${entry.seconds} sec` : `${entry.reps} reps`}`
}

export function ProgressInsights({ state, days, today }: { state: AppState; days: Workout[]; today: string }) {
  const exercises = [...new Map(days.flatMap(strengthCard).map((exercise) => [exercise.id, exercise])).values()]
  const [exerciseId, setExerciseId] = useState(exercises[0]?.id ?? '')
  const [week, setWeek] = useState(days[scheduleIndex(days, today)].training_week)
  const entries = exerciseHistory(state, days)
  const selected = exercises.find((exercise) => exercise.id === exerciseId)
  const history = entries.filter((entry) => entry.exercise.id === exerciseId)
  const recent = [...history].reverse().slice(0, 30)
  const summary = weeklyInsights(state, days, entries, week)
  const block = days.filter((day) => day.training_week === week)
  return <>
    <section className="panel weekly-insights" aria-label="Weekly insights">
      <div className="section-heading"><h2><TrendingUp size={19} /> Your week, in context.</h2><label><span>Summary week</span><select value={week} onChange={(event) => setWeek(Number(event.target.value))}>{Array.from({ length: 12 }, (_, index) => <option key={index} value={index + 1}>Week {index + 1}</option>)}</select></label></div>
      <p className="section-intro">{formatDate(block[0].date)} - {formatDate(block[block.length - 1].date)} &middot; {block[0].weekly_focus}</p>
      {(state.calendar?.[state.startDate] || state.flexible?.[state.startDate]) && <p className="fine-print">Training-week groups follow the original sessions; custom dates may not be consecutive. Protein and sleep use those sessions&apos; assigned calendar dates.</p>}
      <dl className="insight-metrics">
        <div><dt>Required complete</dt><dd>{summary.completed} / {summary.required}</dd></div>
        <div><dt>Logged set/side entries</dt><dd>{summary.entries}</dd></div>
        <div><dt>Average logged RPE</dt><dd>{summary.rpe.value?.toFixed(1) ?? '--'}<small>{summary.rpe.count} entries</small></dd></div>
        <div><dt>Average protein</dt><dd>{summary.protein.value?.toFixed(0) ?? '--'} g<small>{summary.protein.count} recorded days</small></dd></div>
        <div><dt>Average sleep</dt><dd>{summary.sleep.value?.toFixed(1) ?? '--'} h<small>{summary.sleep.count} recorded days</small></dd></div>
      </dl>
      <p className="small muted">{summary.rest} rest recorded &middot; {summary.notDone} not done &middot; {summary.optionalCompleted} optional complete</p>
      <p className="fine-print">Only entered data is averaged. Each side is a separate log entry. Planned deloads are not setbacks; these numbers are not targets to beat.</p>
      <p className="fine-print">On food-diary dates, protein uses meal totals, not an earlier protein-only check-in. A date with missing meal protein is excluded from this average until those values are entered.</p>
    </section>
    <section className="panel exercise-history" aria-label="Exercise history">
      <div className="section-heading"><h2><Dumbbell size={19} /> Exercise history &amp; bests</h2></div>
      <label><span>Exercise history selection</span><select value={exerciseId} onChange={(event) => setExerciseId(event.target.value)}>{exercises.map((exercise) => <option key={exercise.id} value={exercise.id}>{exercise.name}</option>)}</select></label>
      {selected && <div className={`recorded-bests ${selected.side ? 'two-sides' : ''}`}>{(selected.side ? ['L', 'R'] as const : [undefined]).map((side) => {
        const best = recordedBest(entries, selected, side)
        return <div key={side ?? 'both'}><span className="eyebrow">{side === 'L' ? 'LEFT' : side === 'R' ? 'RIGHT' : 'YOUR'} RECORDED BEST</span><strong>{best ? performance(best) : 'No comparable entry yet'}</strong><small>{best ? formatDate(best.day.date, { day: 'numeric', month: 'short', year: 'numeric' }) : selected.unit === 'bodyweight' ? 'Log positive reps or time.' : 'Log both load and positive reps.'}</small></div>
      })}</div>}
      <p className="fine-print">Strength best = heaviest recorded load, then reps at that load; bodyweight best = most reps or longest hold. Left/right and kg per hand/total kg stay separate. This is not a max-lift test or an instruction to increase weight.</p>
      {recent.length ? <div className="history-table-wrap" role="region" aria-label="Recent exercise entries" tabIndex={0}><table>
        <caption>Latest {recent.length} of {history.length} set/side entries &middot; scheduled workout dates</caption>
        <thead><tr><th scope="col">Date</th><th scope="col">Set/side</th><th scope="col">Performance</th><th scope="col">RPE</th></tr></thead>
        <tbody>{recent.map((entry) => <tr key={`${entry.day.day}-${entry.set}`}><td>{formatDate(entry.day.date)}</td><td>{entry.set}</td><td>{performance(entry)}</td><td>{entry.rpe ?? '--'}</td></tr>)}</tbody>
      </table></div> : <p className="empty-history">Save reps or hold time in Today&apos;s exercise cards to start this history. You do not need to mark the workout complete.</p>}
      <p className="fine-print">Current dated schedule only; prescribed strength-card exercises with positive reps/time. Partial load-only logs remain in the journal but do not count as performed sets here. Compare technique, range of motion and effort, not just numbers.</p>
    </section>
  </>
}
