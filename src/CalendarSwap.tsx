import { useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowLeftRight, RotateCcw } from 'lucide-react'
import { applySwap, previewSwap, restoreCalendar } from './calendar'
import type { Commit } from './components'
import { addDays, formatDate, scheduleIndex, shortSession } from './program'
import type { Workout } from './program'
import type { AppState } from './storage'

export function CalendarSwap({ days, state, commit, today }: { days: Workout[]; state: AppState; commit: Commit; today: string }) {
  const [session, setSession] = useState(days[scheduleIndex(days, today)].day)
  const [date, setDate] = useState('')
  const [preview, setPreview] = useState<ReturnType<typeof previewSwap> | null>(null)
  const [message, setMessage] = useState('')
  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    try { setPreview(previewSwap(state, session, date)); setMessage('') }
    catch (reason) { setPreview(null); setMessage(reason instanceof Error ? reason.message : 'Swap could not be reviewed.') }
  }
  function save() {
    if (!preview) return
    try {
      const current = previewSwap(state, session, date)
      if (JSON.stringify(current) !== JSON.stringify(preview)) { setPreview(current); setMessage('Calendar or logs changed. Review the updated preview before confirming.'); return }
      if (!window.confirm(`Swap ${shortSession(current.source)} (${formatDate(current.source.date)}) with ${shortSession(current.target)} (${formatDate(current.target.date)})?\n\n${current.warnings.join('\n\n')}\n\nWorkout notes and logs move with their sessions. Daily check-ins do not move.`)) { setMessage('Swap cancelled. Nothing changed.'); return }
      if (commit(applySwap(state, current.order, current.dates))) { setMessage('Dates swapped. Workout logs were preserved; daily check-ins stayed on their dates.'); setPreview(null) }
      else setMessage('Swap not saved. See the storage message at the top.')
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : 'Swap could not be saved.') }
  }
  function restore() {
    if (!window.confirm('Restore all original session dates for this schedule? Recorded workout/history dates will return to their original dates. No logs or daily check-ins are deleted.')) return
    if (commit(restoreCalendar(state))) { setPreview(null); setMessage('Original calendar restored. Logs were kept.') }
    else setMessage('Calendar not restored. See the storage message at the top.')
  }
  return <section className="panel calendar-swap" aria-label="Reschedule workouts">
    <details><summary><ArrowLeftRight size={18} /> Move or swap workout dates</summary>
      <p className="section-intro">{state.flexible?.[state.startDate] ? 'Swap two scheduled dates in your flexible plan. Recorded dates, unavailable days, Sunday rest and recovery spacing stay protected.' : 'Swap two days within your 84-day plan. One session remains on each date; no workout is deleted or doubled up. Review recovery and history warnings first.'}</p>
      <form className="calendar-swap-form" onSubmit={review}>
        <label><span>Session to move</span><select value={session} onChange={(event) => { setSession(Number(event.target.value)); setPreview(null); setMessage('') }}>{days.map((day) => <option key={day.day} value={day.day}>{formatDate(day.date)} - {shortSession(day)} (session {day.day})</option>)}</select></label>
        <label><span>Destination date</span><input type="date" min={state.startDate} max={days.at(-1)?.date ?? addDays(state.startDate, 83)} value={date} onChange={(event) => { setDate(event.target.value); setPreview(null); setMessage('') }} required /></label>
        <button className="button secondary" type="submit">Review swap</button>
      </form>
      {preview && <div className="swap-preview"><h3>Review before saving</h3><p>{shortSession(preview.source)}: {formatDate(preview.source.date)} &rarr; {formatDate(preview.target.date)}</p><p>{shortSession(preview.target)}: {formatDate(preview.target.date)} &rarr; {formatDate(preview.source.date)}</p>{preview.warnings.length ? <ul aria-label="Swap warnings">{preview.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul> : <p>No adjacent hard upper/lower-body conflict detected. This is a basic check, not a guarantee of adequate recovery.</p>}<button className="button primary" onClick={save}>Confirm swap</button></div>}
      <button className="text-button restore-calendar" disabled={!state.calendar?.[state.startDate] || Boolean(state.flexible?.[state.startDate])} onClick={restore}><RotateCcw size={15} /> Restore original dates</button>
      {state.flexible?.[state.startDate] && <p className="fine-print">To remove holidays or replan again, use Holiday Mode. Original-date resets are disabled here to protect recorded history.</p>}
      <p className="fine-print">Original session IDs, training weeks and prescriptions are preserved. {state.flexible?.[state.startDate] ? 'Recorded sessions cannot move in Holiday Mode.' : 'Moving a logged session changes its displayed history date only after you confirm.'} Start-date changes use a separate calendar.</p>
      {message && <p className="form-message" role="status">{message}</p>}
    </details>
  </section>
}
