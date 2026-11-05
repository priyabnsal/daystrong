import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Check, Pencil, Scale, TrendingUp, Trash2 } from 'lucide-react'
import type { Commit } from './components'
import { addDays, dayDifference, formatDate, isISODate } from './program'
import type { AppState } from './storage'
import { updateWeight, weightReadings } from './weight'
import type { WeightRange } from './weight'

export function WeightTracker({ state, commit, today, graph = false }: { state: AppState; commit: Commit; today: string; graph?: boolean }) {
  const [date, setDate] = useState(today)
  const [range, setRange] = useState<WeightRange>(30)
  const [message, setMessage] = useState('')
  const formRef = useRef<HTMLFormElement>(null)
  const value = state.daily[date]?.weight
  const readings = graph ? weightReadings(state.daily, today, range) : []
  const latest = readings[readings.length - 1]
  const first = readings[0]
  const low = readings.length ? Math.min(...readings.flatMap((entry) => [entry.weight, entry.average])) : 0
  const high = readings.length ? Math.max(...readings.flatMap((entry) => [entry.weight, entry.average])) : 0
  const padding = Math.max(0.5, (high - low) * 0.1)
  const bottom = Math.max(0, low - padding)
  const top = high + padding
  const start = range === 'all' ? first?.date ?? today : addDays(today, 1 - range)
  const span = dayDifference(start, today)
  const x = (entryDate: string) => span ? 55 + dayDifference(start, entryDate) / span * 525 : 317.5
  const y = (weight: number) => 195 - (weight - bottom) / (top - bottom) * 175
  const future = Object.entries(state.daily).filter(([entryDate, log]) => entryDate > today && log.weight !== undefined).length
  function chooseDate(next: string) { setDate(next); setMessage('') }
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!isISODate(date) || date > today) { setMessage('Choose today or a past measurement date.'); return }
    const raw = new FormData(event.currentTarget).get('weight')
    if (typeof raw !== 'string' || !raw.trim()) { setMessage('Enter your measured weight first.'); return }
    try {
      setMessage(commit(updateWeight(state, date, Number(raw))) ? 'Weight saved on this device.' : 'Weight not saved. See the storage message at the top.')
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : 'Weight could not be saved.') }
  }
  function remove() {
    if (!window.confirm(`Delete only the weight for ${formatDate(date)}? Other check-in details will be kept.`)) return
    try {
      setMessage(commit(updateWeight(state, date, undefined)) ? 'Weight deleted. Other check-in details were kept.' : 'Weight not deleted. See the storage message at the top.')
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : 'Weight could not be deleted.') }
  }
  return <section className={`panel weight-tracker ${graph ? 'with-graph' : 'quick-weight'}`} aria-label={graph ? 'Weight progress' : 'Daily weight'}>
    <div className="section-heading"><h2><Scale size={19} /> {graph ? 'Your weight progress' : 'Daily weight'}</h2><span className="small muted">OPTIONAL &amp; PRIVATE</span></div>
    <form className="weight-entry-form" ref={formRef} onSubmit={save}>
      <label><span>Measurement date</span><input type="date" value={date} onChange={(event) => chooseDate(event.target.value)} required /></label>
      <label><span>Weight (kg)</span><input key={`${date}/${value ?? ''}`} name="weight" type="number" inputMode="decimal" min="1" max="500" step="0.1" placeholder="Enter weight" defaultValue={value ?? ''} required /></label>
      <button className="button primary" type="submit"><Check size={16} /> {value === undefined ? 'Save weight' : 'Update weight'}</button>
    </form>
    <div className="weight-entry-actions"><button className="text-button" onClick={() => chooseDate(today)}>Use today&apos;s date</button>{value !== undefined && <button className="text-button" onClick={remove}><Trash2 size={14} /> Delete this weight</button>}</div>
    {message && <p className="form-message" role="status">{message}</p>}
    <p className="fine-print">Record the day you measured, independently of the workout you are browsing. One reading per date; saving again updates it. Other check-in details are kept.</p>
    {graph && <>
      <div className="filter-tabs weight-ranges" aria-label="Weight graph range">{([7, 30, 84, 'all'] as const).map((item) => <button key={item} onClick={() => setRange(item)} aria-pressed={range === item} className={range === item ? 'active' : ''}>{item === 'all' ? 'All time' : `${item} days`}</button>)}</div>
      {latest && first ? <>
        <dl className="weight-summary"><div><dt>Latest in range</dt><dd>{latest.weight.toFixed(1)} kg<small>{formatDate(latest.date)}</small></dd></div><div><dt>7-day trend at latest reading</dt><dd>{latest.average.toFixed(1)} kg</dd></div><div><dt>Change in shown readings</dt><dd>{readings.length < 2 ? '--' : `${latest.weight - first.weight > 0 ? '+' : ''}${(latest.weight - first.weight).toFixed(1)} kg`}</dd></div></dl>
        <svg className="weight-chart detailed-weight-chart" viewBox="0 0 600 240" role="img" aria-label="Daily weight and seven-day moving average in kilograms, plotted by measurement date">
          {[0, 1, 2, 3, 4].map((tick) => {
            const weight = bottom + (top - bottom) * tick / 4
            return <g key={tick}><path d={`M55 ${y(weight)}H580`} stroke="var(--line)" /><text x="47" y={y(weight) + 4} textAnchor="end">{weight.toFixed(1)}</text></g>
          })}
          <text x="14" y="12">kg</text>
          <polyline points={readings.map((entry) => `${x(entry.date)},${y(entry.weight)}`).join(' ')} fill="none" stroke="var(--chart)" strokeWidth="2.5" />
          <polyline points={readings.map((entry) => `${x(entry.date)},${y(entry.average)}`).join(' ')} fill="none" stroke="var(--chart-trend)" strokeWidth="2.5" strokeDasharray="7 5" />
          {readings.length <= 100 && readings.map((entry) => <circle key={entry.date} cx={x(entry.date)} cy={y(entry.weight)} r="4" fill="var(--chart)"><title>{formatDate(entry.date)}: {entry.weight} kg; seven-day trend {entry.average.toFixed(1)} kg</title></circle>)}
          <text x="55" y="224">{formatDate(start)}</text><text x="580" y="224" textAnchor="end">{formatDate(today)}</text>
        </svg>
        <div className="chart-legend"><span>Solid green: daily reading</span><span>Dashed brown: seven-day trend</span></div>
        <details className="info-details"><summary>Recent weight entries: edit or delete</summary><p className="fine-print">Latest {Math.min(30, readings.length)} of {readings.length} readings in this range.</p>{[...readings].reverse().slice(0, 30).map((entry) => <div className="weight-history-row" key={entry.date}><span>{formatDate(entry.date, { day: 'numeric', month: 'short', year: 'numeric' })}</span><strong>{entry.weight.toFixed(1)} kg</strong><button className="icon-button" aria-label={`Edit weight for ${entry.date}`} onClick={() => { chooseDate(entry.date); formRef.current?.scrollIntoView({ block: 'center', behavior: 'instant' }) }}><Pencil size={16} /></button></div>)}</details>
      </> : <div className="empty-chart"><TrendingUp size={30} /><p>No weight readings in this range.<br />Add a reading above or choose All time.</p></div>}
      {future > 0 && <p className="callout">{future} future-dated weight {future === 1 ? 'entry is' : 'entries are'} excluded from this trend. Select the affected date above to delete or correct it.</p>}
      <p className="fine-print">Trend = available readings in each seven-calendar-day window, not the last seven entries. Missing days are not zero or filled in; lines connect recorded days. The kg axis auto-scales. Normal fluid/cycle changes affect weight, and recomposition can happen without weight loss.</p>
    </>}
  </section>
}
