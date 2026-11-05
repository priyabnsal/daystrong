import { useState } from 'react'
import type { FormEvent } from 'react'
import { CalendarOff, Trash2 } from 'lucide-react'
import type { Commit } from './components'
import { applyHolidays, holidayRange, holidayRanges, previewHolidays } from './holidays'
import type { HolidayPreview } from './holidays'
import { formatDate } from './program'
import type { AppState } from './storage'

export function HolidayPlanner({ state, commit, today, initialDate }: { state: AppState; commit: Commit; today: string; initialDate?: string }) {
  const saved = state.flexible?.[state.startDate]
  const [unavailable, setUnavailable] = useState(saved?.unavailable ?? [])
  const [base, setBase] = useState(JSON.stringify(saved ?? null))
  const [from, setFrom] = useState(initialDate ?? today)
  const [to, setTo] = useState(initialDate ?? today)
  const [preview, setPreview] = useState<HolidayPreview | null>(null)
  const [message, setMessage] = useState('')
  const stale = base !== JSON.stringify(saved ?? null)
  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    try {
      if (from < state.startDate) throw new Error('Choose dates on or after this programme start date.')
      const next = [...new Set([...unavailable, ...holidayRange(from, to)])].sort()
      if (next.length > 3650) throw new Error('Save no more than 3,650 unavailable dates per programme.')
      setUnavailable(next); setPreview(null); setMessage('Unavailable dates added to the draft. Review and confirm to save them.')
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : 'Unavailable dates could not be added.') }
  }
  function review() {
    try {
      if (stale) throw new Error('Saved holiday dates changed. Reload saved holidays before making another plan.')
      setPreview(previewHolidays(state, unavailable, today)); setMessage('')
    } catch (reason) { setPreview(null); setMessage(reason instanceof Error ? reason.message : 'The plan could not be reviewed.') }
  }
  function apply() {
    if (!preview) return
    try {
      if (stale) throw new Error('Saved holiday dates changed. Reload saved holidays before confirming.')
      const latest = previewHolidays(state, unavailable, today)
      if (JSON.stringify(latest) !== JSON.stringify(preview)) { setPreview(latest); setMessage('Workout history changed. Review the updated proposal and confirm again.'); return }
      if (!window.confirm(`Apply this flexible plan?\n\n${latest.changes.filter((change) => change.required).length} unrecorded required workouts change date. ${latest.recorded} recorded sessions stay fixed.\n${latest.overdue} earlier unrecorded workouts remain pending.\nPlanned finish: ${formatDate(latest.end, { day: 'numeric', month: 'short', year: 'numeric' })}.\n\nSunday stays rest, with at most five required sessions per calendar week. Weight, nutrition and other logs will not move.`)) { setMessage('Replan cancelled. Nothing changed.'); return }
      const next = applyHolidays(state, latest, today)
      if (commit(next)) {
        setBase(JSON.stringify(next.flexible?.[state.startDate] ?? null)); setPreview(null)
        setMessage('Flexible plan saved. Recorded workouts and daily logs stayed on their dates.')
      } else setMessage('Flexible plan not saved. See the storage message at the top.')
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : 'The flexible plan could not be saved.') }
  }
  return <section className="panel holiday-planner" aria-label="Holiday Mode">
    <div className="section-heading"><h2><CalendarOff size={20} /> Holiday Mode</h2><span className="small muted">{saved ? 'FLEXIBLE PLAN ACTIVE' : 'PLAN AROUND LIFE'}</span></div>
    <p>Unavailable for Diwali, travel or a busy day? Keep unrecorded workouts pending instead of losing them. You can also review a catch-up plan without adding holiday dates.</p>
    <p className="fine-print">Monday-Saturday availability; Sunday rest; at most five required sessions in each Monday-Sunday calendar week. Saturday is a catch-up option, not a compulsory sixth session. A missed workout is not a failure.</p>
    {stale && <div className="callout" role="alert">Saved holidays changed in another edit. Your draft has not overwritten them.</div>}
    <form className="holiday-date-form" onSubmit={add}>
      <label><span>Unavailable from</span><input type="date" min={state.startDate} value={from} onChange={(event) => setFrom(event.target.value)} required /></label>
      <label><span>Unavailable through</span><input type="date" min={from || state.startDate} value={to} onChange={(event) => setTo(event.target.value)} required /></label>
      <button className="button secondary" type="submit">Add unavailable dates</button>
    </form>
    <div className="holiday-ranges" aria-label="Draft unavailable dates">{holidayRanges(unavailable).map((range) => <div key={range.from}><span>{formatDate(range.from, { day: 'numeric', month: 'short', year: 'numeric' })}{range.to !== range.from && <> - {formatDate(range.to, { day: 'numeric', month: 'short', year: 'numeric' })}</>}</span><button className="icon-button" aria-label={`Remove unavailable dates ${range.from} through ${range.to}`} onClick={() => { setUnavailable(unavailable.filter((date) => date < range.from || date > range.to)); setPreview(null); setMessage('Dates removed from the draft. Review and confirm to save.') }}><Trash2 size={17} /></button></div>)}</div>
    <div className="saved-workout-actions"><button className="button primary" onClick={review}>Review flexible plan</button><button className="button secondary" onClick={() => { setUnavailable(saved?.unavailable ?? []); setBase(JSON.stringify(saved ?? null)); setPreview(null); setMessage('Saved holidays reloaded. Unsaved holiday changes were discarded.') }}>Reload saved holidays</button></div>
    {saved && <p className="fine-print">Current saved finish: {formatDate([...saved.dates].filter((date): date is string => date !== null).sort().at(-1) ?? state.startDate, { day: 'numeric', month: 'short', year: 'numeric' })}. Dates below are a draft until confirmed. Removing a holiday does not rewrite recorded history.</p>}
    {preview && <div className="holiday-preview" aria-label="Flexible plan preview">
      <h3>Review your proposed plan</h3>
      <p>Previous finish: {formatDate(preview.previousEnd, { day: 'numeric', month: 'short', year: 'numeric' })}. Proposed finish: <strong>{formatDate(preview.end, { day: 'numeric', month: 'short', year: 'numeric' })}</strong>.</p>
      <p>{preview.changes.filter((change) => change.required).length} required workouts move; {preview.recorded} recorded sessions stay fixed. All 60 required programme sessions are retained, including any with a recorded outcome.</p>
      {preview.overdue > 0 && <p className="callout">{preview.overdue} earlier unrecorded workouts are included as pending. The app cannot know whether you trained without logging it. If needed, cancel and record what actually happened before reviewing again.</p>}
      {preview.recordedUnavailable > 0 && <p className="callout">{preview.recordedUnavailable} recorded sessions fall on unavailable dates. Their existing dates and outcomes are kept; they are not retried or erased.</p>}
      <div className="history-table-wrap" role="region" aria-label="Proposed workout changes" tabIndex={0}><table><thead><tr><th>Session</th><th>Previous date</th><th>Proposed date</th></tr></thead><tbody>{preview.changes.map((change) => <tr key={change.session}><td>{change.name} (session {change.session})</td><td>{change.from ? formatDate(change.from, { day: 'numeric', month: 'short', year: 'numeric' }) : 'Not scheduled'}</td><td>{change.to ? formatDate(change.to, { day: 'numeric', month: 'short', year: 'numeric' }) : 'Optional/rest slot released'}</td></tr>)}</tbody></table></div>
      {!preview.changes.length && <p>No workout dates need to change. You can still confirm the unavailable dates.</p>}
      <p className="fine-print">Only unrecorded required sessions are queued. Original training blocks, videos, sets, RPE and deloads stay attached to each workout. Optional sessions may release their date for catch-up; their videos remain in the Library. Extra dates without a workout are recovery, not a debt.</p>
      <button className="button primary" onClick={apply}>Confirm flexible plan</button>
    </div>}
    <p className="fine-print">The planner leaves a calendar day between demanding sessions for the same hard upper/lower group. This basic date check is not a guarantee of recovery. After a longer break, ease back according to readiness; do not increase weight just because calendar time passed. Recorded outcomes (including Not done and Rest day), notes and set logs are never moved by this planner.</p>
    {message && <p className="form-message" role="status">{message}</p>}
  </section>
}
