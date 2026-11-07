import { useState } from 'react'
import type { FormEvent } from 'react'
import { DailyForm, VideoCard } from './components'
import type { Commit } from './components'
import { addDays, formatDate, isISODate, sessionKey, setRows } from './program'
import type { PlaybackVideo } from './program'
import { blockSetSchema } from './recompositionSchema'
import type { BlockSet } from './recompositionSchema'
import { calisthenicsAdvice, calisthenicsCalendar, calisthenicsCard, calisthenicsExports, calisthenicsGoals, calisthenicsObservations, calisthenicsPlayback, calisthenicsSequence, calisthenicsTodayIndex, calisthenicsVolume, initialCalisthenics, muscleGroups } from './calisthenics'
import type { CalisthenicsDay, CalisthenicsExercise } from './calisthenics'
import { downloadText, optionalNumber, statusLabel } from './storage'
import type { AppState, WorkoutStatus } from './storage'
import { nutritionSummary } from './nutrition'
import { WeightTracker } from './WeightTracker'
import { useRestTimer } from './hooks'
import { recoveryAllows } from './recomposition'

function CalisthenicsLog({ day, exercise, state, commit, today }: { day: CalisthenicsDay; exercise: CalisthenicsExercise; state: AppState; commit: Commit; today: string }) {
  const programme = state.calisthenics ?? initialCalisthenics(today)
  const key = sessionKey(programme.startDate, day.day)
  const session = programme.sessions[key] ?? { sets: {} }
  const [message, setMessage] = useState('')
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (day.date > today) { setMessage('Actual logs belong to today or a past date, not a future preview.'); return }
    const form = new FormData(event.currentTarget)
    const variation = String(form.get('variation') ?? '').trim()
    const setup = String(form.get('setup') ?? '').trim()
    if (!variation || variation.length > 200 || (exercise.setupRequired && !setup) || setup.length > 200) { setMessage('Record the actual variation and required setup, each up to 200 characters. Nothing saved.'); return }
    const sets: Record<string, BlockSet> = {}
    for (const row of setRows(exercise)) {
      const result = blockSetSchema.safeParse({
        kg: exercise.unit === 'bodyweight' ? undefined : optionalNumber(form, `${row.key}-kg`),
        reps: exercise.seconds ? undefined : optionalNumber(form, `${row.key}-amount`),
        seconds: exercise.seconds ? optionalNumber(form, `${row.key}-amount`) : undefined,
        rpe: optionalNumber(form, `${row.key}-rpe`), rir: optionalNumber(form, `${row.key}-rir`),
      })
      if (!result.success) { setMessage('Check whole reps, nonnegative load/time and RPE/RIR from 0 to 10. Nothing saved.'); return }
      sets[row.key] = result.data
    }
    const next = { ...programme, sessions: { ...programme.sessions, [key]: { ...session, variations: { ...session.variations, [exercise.id]: variation }, setups: { ...session.setups, ...(setup ? { [exercise.id]: setup } : {}) }, sets: { ...session.sets, ...sets } } } }
    setMessage(commit({ ...state, calisthenics: next }) ? 'Calisthenics sets saved separately.' : 'Sets not saved. See the storage error above.')
  }
  return <details className="exercise">
    <summary><span><strong>{exercise.name}</strong><small>{exercise.role} / {exercise.muscles}</small></span><span className="set-pill">{exercise.sets} x {exercise.reps}</span></summary>
    <div className="exercise-body"><p>{exercise.load}</p><div className="exercise-meta"><span>Rest: {exercise.rest}</span><span>RPE: {exercise.rpe}</span><span>RIR: {exercise.rir}</span><span>Tempo: {exercise.tempo}</span></div><p><strong>Easier / pain-free option:</strong> {exercise.substitution}</p><p className="callout">{calisthenicsAdvice(state, day, exercise, today)}</p>
      <form onSubmit={save}><label><span>Actual variation for {exercise.name}</span><input name="variation" maxLength={200} required defaultValue={session.variations?.[exercise.id] ?? exercise.name} /></label>
        <label><span>Actual setup for {exercise.name}{exercise.setupRequired ? ' (required)' : ' (optional)'}</span><input name="setup" maxLength={200} required={exercise.setupRequired} defaultValue={session.setups?.[exercise.id] ?? ''} placeholder={exercise.setupRequired ? 'Support, ring height, foot mark, knee position / controlled exit' : 'Load equipment / range notes'} /></label>
        <p className="fine-print">No historical performance is prefilled. Assistance is not a measured force. Change variation/setup when substituting; unlike setups are not equivalent progress records. For crow record controlled entries/exits here; RIR can remain blank.</p>
        <div className={`block-set-grid set-header ${exercise.unit === 'bodyweight' ? 'bodyweight' : ''}`}><span>Set</span>{exercise.unit !== 'bodyweight' && <span>{exercise.unit}</span>}<span>{exercise.seconds ? 'Seconds' : 'Reps'}</span><span>RPE</span><span>RIR</span></div>
        {setRows(exercise).map((row) => {
          const value = session.sets[row.key]
          return <div className={`block-set-grid ${exercise.unit === 'bodyweight' ? 'bodyweight' : ''}`} key={row.key}><span>{row.label}</span>
            {exercise.unit !== 'bodyweight' && <input aria-label={`${exercise.name} set ${row.label} ${exercise.unit}`} type="number" name={`${row.key}-kg`} min="0" max="1000" step="0.25" defaultValue={value?.kg ?? ''} />}
            <input aria-label={`${exercise.name} set ${row.label} ${exercise.seconds ? 'seconds' : 'reps'}`} type="number" name={`${row.key}-amount`} min="0" max={exercise.seconds ? 3600 : 1000} step="1" defaultValue={(exercise.seconds ? value?.seconds : value?.reps) ?? ''} />
            <input aria-label={`${exercise.name} set ${row.label} RPE`} type="number" name={`${row.key}-rpe`} min="0" max="10" step="0.5" defaultValue={value?.rpe ?? ''} />
            <input aria-label={`${exercise.name} set ${row.label} RIR`} type="number" name={`${row.key}-rir`} min="0" max="10" step="0.5" defaultValue={value?.rir ?? ''} />
          </div>
        })}
        <button className="button secondary full" disabled={day.date > today} type="submit">Save {exercise.name.toLowerCase()} sets</button>
        {message && <p className="form-message" role="status">{message}</p>}
      </form>
    </div>
  </details>
}

function CalisthenicsToday({ state, commit, today, play }: { state: AppState; commit: Commit; today: string; play: (video: PlaybackVideo) => void }) {
  const programme = state.calisthenics ?? initialCalisthenics(today)
  const [selected, setSelected] = useState<number | null>(null)
  const [message, setMessage] = useState('')
  const timer = useRestTimer()
  const day = calisthenicsCalendar(programme.startDate)[selected ?? calisthenicsTodayIndex(programme.startDate, today)]
  const key = sessionKey(programme.startDate, day.day)
  const session = programme.sessions[key] ?? { sets: {} }
  const exercises = calisthenicsCard(day)
  const sequence = calisthenicsSequence(day)
  function choose(next: number | null) { timer.reset(); setSelected(next); setMessage('') }
  function outcome(status: WorkoutStatus) {
    if (day.date > today) { setMessage('Future previews cannot be marked as actual workouts.'); return }
    setMessage(commit({ ...state, calisthenics: { ...programme, sessions: { ...programme.sessions, [key]: { ...session, status } } } }) ? 'Calisthenics outcome saved.' : 'Outcome not saved. See the storage error above.')
  }
  function notes(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (day.date > today) { setMessage('Future previews cannot be logged.'); return }
    const form = new FormData(event.currentTarget)
    setMessage(commit({ ...state, calisthenics: { ...programme, sessions: { ...programme.sessions, [key]: { ...session, notes: String(form.get('notes') ?? '').trim() || undefined, technique: form.get('technique') === 'on' } } } }) ? 'Calisthenics technique and notes saved.' : 'Notes not saved. See the storage error above.')
  }
  return <>
    <div className="page-heading"><div><p className="eyebrow">CALISTHENICS / PHYSIQUE FIRST, SKILLS ALONGSIDE</p><h1>{day.name}</h1><p className="subtitle">Day {day.day} / 60 / {formatDate(day.date)} / {day.reduced ? 'Reduced dose / consolidation' : `Week ${day.week}`}</p></div></div>
    <p className="callout">Your seven physique goals remain primary. Push-ups, pulling and crow are achievement milestones, not replacements for glute/leg/shoulder/arm work. Choose one programme, never all three.</p>
    <div className="day-navigation"><button className="button secondary" aria-label="Previous Calisthenics day" disabled={day.day === 1} onClick={() => choose(day.day - 2)}>Previous</button><button className="text-button" onClick={() => choose(null)}>Today</button><button className="button secondary" aria-label="Next Calisthenics day" disabled={day.day === 60} onClick={() => choose(day.day)}>Next</button></div>
    {(!programme.symptomFree || !recoveryAllows(state, day.date) || !recoveryAllows(state, addDays(day.date, -1))) && <p className="callout">Progression is on hold until current pain-free readiness is confirmed in Plan and recovery permits. Stop painful loading; a readiness checkbox is not shoulder clearance. Advanced inversions require appropriate assessment.</p>}
    {day.assessment && <p className="callout">Comparison day: record actual controlled reps, setup and effort instead of adding max tests. Days 1/30/60: waist/hips in inches and optional private photos under consistent conditions. Days 2/30/58: full-push-up comparison replaces singles and three crow attempts replace practice. Days 57-60 consolidate, not exhaust.</p>}
    {day.day === 60 && <p className="callout">Final review: use Progress to compare actual records, measurements and recovery. No workout or new difficult pose is required. Record one achieved ability, one better-quality movement and the next realistic prerequisite.</p>}
    {day.kind === 'conditioning' && <p className="callout">Today has one route: easy walking, controlled core, compression and standing-split practice. No HIIT, jumping, weighted cardio or extra yoga workout.</p>}
    {day.kind === 'recovery' && <p className="callout">Optional easy walking or mobility, RPE 2-3. Rest is equally valid. No extra hard skill attempts or catch-up lifting.</p>}
    {day.kind === 'rest' && <p className="callout">Complete rest. No prescribed video, core session, step quota or make-up workout.</p>}
    <section aria-label="Calisthenics session videos" className="calisthenics-route"><h2>Today's workout, in order</h2><p>Start at step 1 and follow downward. Only today's videos are listed; exercises missing from a video are included in their exact place. Open an exercise to see its dose and save actual sets before moving on.</p>
      {!!exercises.length && <p className="fine-print">Aim for about 45-60 minutes including rest, not the sum of full video runtimes. Tutorials teach a cue: learn it once, then practise the displayed sets. Reduced weeks can finish sooner. Do not add sets to fill the time.</p>}
      <ol className="calisthenics-sequence">{sequence.map((step, index) => <li key={`${key}/${step.id}`} id={`calisthenics-${day.day}-${step.id}`} className="panel calisthenics-step">
        <div className="calisthenics-step-heading"><span className="calisthenics-step-number" aria-hidden="true">{index + 1}</span><div><h3>{step.title}</h3><p className="small muted">{step.time}</p></div></div>
        <p>{step.instructions}</p>
        {step.video && <><p className="eyebrow">{step.video.format === 'tutorial' ? 'TECHNIQUE LESSON / THEN YOUR PRACTICE SETS' : 'ADAPTED FOLLOW-ALONG / YOUR DOSE TAKES PRIORITY'}</p><VideoCard video={step.video.video} play={() => { if (step.video) play(calisthenicsPlayback(day, step.video, step)) }} /></>}
        {exercises.filter((exercise) => step.exerciseIds.includes(exercise.id)).map((exercise) => <CalisthenicsLog key={`${key}/${exercise.id}`} day={day} exercise={exercise} state={state} commit={commit} today={today} />)}
        {sequence[index + 1] && <a className="button secondary calisthenics-next" href={`#calisthenics-${day.day}-${sequence[index + 1].id}`} onClick={timer.reset}>Next: {sequence[index + 1].title}</a>}
      </li>)}</ol>
      <details className="info-details"><summary>Video checks and coaching boundaries</summary><p>Sources have dated public title/channel/runtime/playability checks, not frame-by-frame audits; see each player's source details. The preserved warm-up retains its original source check. Strength videos are adapted, not exact recordings of this programme. Watching or moving to the next step never completes your workout.</p><p>Learn only your assigned tutorial variation. Pause for full rests, skip extra rounds and finishers, and keep training near 60 minutes. If new teaching needs more time, omit a final accessory set instead of rushing. Stop painful loading or unusual symptoms.</p></details>
    </section>
    {!!exercises.length && <section className="panel" aria-label="Calisthenics rest timer"><h2>Rest, then continue when ready</h2><div className="tools calisthenics-actions"><select aria-label="Calisthenics rest duration" value={timer.duration} onChange={(event) => timer.select(Number(event.target.value))}>{[45, 60, 90, 120].map((value) => <option key={value} value={value}>{value} seconds</option>)}</select><button className="button secondary" onClick={timer.start}>Start / resume rest</button><button className="button secondary" onClick={timer.pause}>Pause</button><button className="button secondary" onClick={timer.reset}>Reset</button></div><p role="status">{timer.phase === 'finished' ? 'Rest complete. Continue only when ready.' : timer.display}</p></section>}
    <section className="panel" aria-label="Calisthenics workout tracker"><h2>Workout outcome</h2><p>{statusLabel(session.status)}</p><div className="status-choices">{(['complete', 'rest', 'not-done'] as const).map((status) => <button key={status} disabled={day.date > today} aria-pressed={session.status === status} className={session.status === status ? `selected ${status}` : ''} onClick={() => outcome(status)}>{statusLabel(status)}</button>)}</div></section>
    <section className="panel"><h2>Technique and skill consistency</h2><form key={key} onSubmit={notes}><label><span>Calisthenics session notes</span><textarea name="notes" maxLength={2000} defaultValue={session.notes ?? ''} placeholder="Controlled exits, modifications, assistance and next-day response" /></label><label className="checkbox"><input type="checkbox" name="technique" defaultChecked={session.technique ?? false} /><span>Actually performed movements were controlled, pain-free and had normal breathing.</span></label><button className="button secondary" disabled={day.date > today} type="submit">Save Calisthenics notes</button></form></section>
    <section className="panel"><h2>Shared daily nutrition and recovery</h2><p>Measurements stay on their actual date; workout sets stay separate from the other programmes. Protein target: 105-110 g/day.</p><fieldset disabled={day.date > today}><DailyForm key={key} recovery date={day.date} value={state.daily[day.date] ?? {}} mealProtein={state.nutrition?.[day.date]?.length ? nutritionSummary(state, day.date).protein : undefined} save={(value) => commit({ ...state, daily: { ...state.daily, [day.date]: value }, calisthenics: value.unusualSymptoms || (value.pain ?? 0) > 0 ? { ...programme, symptomFree: false } : programme })} /></fieldset></section>
    {message && <p className="form-message" role="status">{message}</p>}
  </>
}

function CalisthenicsPlan({ state, commit, today }: { state: AppState; commit: Commit; today: string }) {
  const programme = state.calisthenics ?? initialCalisthenics(today)
  const [message, setMessage] = useState('')
  const days = calisthenicsCalendar(programme.startDate)
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const startDate = String(form.get('startDate'))
    if (!isISODate(startDate) || new Date(`${startDate}T12:00:00Z`).getUTCDay() !== 1 || !isISODate(addDays(startDate, 59))) { setMessage('Choose a valid Monday that keeps all 60 days within supported dates.'); return }
    if (startDate !== programme.startDate && !window.confirm('Change only the Calisthenics start? Existing logs remain under the old start in backups. Other programmes and dated health check-ins stay unchanged.')) return
    setMessage(commit({ ...state, calisthenics: { ...programme, startDate, symptomFree: form.get('symptomFree') === 'on' } }) ? 'Calisthenics setup saved.' : 'Setup not saved. See the storage error above.')
  }
  return <>
    <div className="page-heading"><div><p className="eyebrow">60 DAYS / BODY RECOMPOSITION + SKILLS</p><h1>Your balanced Calisthenics plan.</h1><p className="subtitle">Two lower, two upper, one conditioning/core day. Skills show achievement; muscle-building and recovery stay central.</p></div></div>
    <section className="panel"><h2>Your primary goals remain unchanged</h2><ul>{calisthenicsGoals.map((goal) => <li key={goal}>{goal}</li>)}</ul><p>Skill projects: clean push-ups, improved assisted pulling and consistent crow. L-sit compression and standing-split mobility are secondary. No promise of a pull-up, advanced inversion or visible physique transformation in 60 days.</p></section>
    <section className="panel"><h2>Start date and readiness</h2><form key={programme.startDate} onSubmit={save}><label><span>Calisthenics start date (Monday)</span><input name="startDate" type="date" required defaultValue={programme.startDate} /></label><label className="checkbox"><input type="checkbox" name="symptomFree" defaultChecked={programme.symptomFree} /><span>I am currently pain-free during these movements, without unusual breathlessness or leg fatigue.</span></label><button className="button secondary" type="submit">Save Calisthenics setup</button></form>{message && <p role="status">{message}</p>}<p className="fine-print">The default proposes the next Monday, not a changed date in either existing programme. Earlier medical review was reported, but current shoulder symptoms still need appropriate assessment before demanding inversions. No overhead triceps extensions, overhead presses, ring dips or human flag in this block. Stop loading that hurts; new unusual symptoms mean stop and seek advice.</p></section>
    <section className="panel"><h2>Progress without sacrificing recovery</h2><p>Weeks 1-3: calibrate then add reps only when technique, effort and next-day recovery permit. Weeks 4 and 8: reduce sets and attempts. Weeks 5-7: continue an earned small load/support change, not a mandatory harder skill. Days 57-60: comparisons and review at reduced dose.</p><p>Start RPE 6-7, around 3-4 RIR. Progress toward 7-8 only with at least 2 RIR. Two comparable clean exposures at top-range reps precede difficulty increases; do not increase sets and load together. For full push-ups, stay with clean singles until controlled doubles retain 2 RIR. Crow: earn at least 2 of 3 repeatable controlled attempts before adding 1-2 seconds; old holds are not current baselines. Compression: increase clean reps, then straighten knees without leaning back. Standing split: pelvis stays level; height is not earned by twisting.</p><p>Manufacturer-rated bar/ring anchors only, suitable for intended loading direction. No improvised stool, swinging or jumping negatives. A free-hanging position is optional; floor-assisted pulling must keep feet securely on the floor.</p><p>Missed a session? No doubling up. Use an available week or repeat a missed training week, preserving 48-72 hours between hard same-muscle sessions. Automated Holiday Mode still belongs to the 84-day programme; this tab does not silently reschedule dates.</p></section>
    <section className="panel"><h2>Weekly working-set balance</h2><p>These are prescribed primary-target strength/core sets, not measured outcomes. Compound overlap exists; indirect biceps/triceps/shoulder work is not counted twice. Crow, hangs, full-rep technique practice and mobility are not hypertrophy sets. Arms also receive indirect pulling/pushing work. Progress exercise difficulty rather than continually adding sets.</p><div className="history-table-wrap"><table><thead><tr><th>Primary target</th>{[1, 3, 4, 7, 8].map((week) => <th key={week}>Week {week}</th>)}</tr></thead><tbody>{muscleGroups.map((muscle) => <tr key={muscle}><th>{muscle}</th>{[1, 3, 4, 7, 8].map((week) => <td key={week}>{calisthenicsVolume(week, programme.startDate)[muscle]}</td>)}</tr>)}</tbody></table></div><p>Starting lower-body work includes 6 bridge sets, 5 RDL sets, 3 squat sets and 4 split-squat/lunge sets across two days. Use manageable dumbbells for legs and accessories if still available; bodyweight alternatives are provided. No starting kg assumed and no barbell/bench required. Stretching alone is not counted as hamstring strengthening.</p></section>
    <div className="block-calendar" aria-label="Complete Calisthenics calendar">{days.map((day) => <div key={day.day} className={day.date === today ? 'is-today' : ''}><span className="eyebrow">DAY {day.day} / {formatDate(day.date)}</span><strong>{day.name}</strong><small>{day.reduced ? 'Reduced dose' : `Week ${day.week}`}{day.assessment ? ' / controlled comparison' : ''}</small></div>)}</div>
    <section className="panel"><h2>Food, waist progress and conditioning</h2><p>105-110 g protein/day from paneer, tofu, soy chunks, dal, high-protein curd, milk, isolate and roasted chana. No eggs, onion or cabbage. Use the shared Nutrition tab for actual intake. No crash dieting or forced fasting; sustainable waist changes depend on overall energy balance, not spot reduction.</p><p>Start near the existing 5,000-6,000-step baseline; increase by about 500 daily steps after a comfortable week or two if recovery permits. Wednesday supplies steady conditioning, not a strength-compromising HIIT workout. Sleep 7-9 hours where practical.</p><div className="calisthenics-actions">{(['calendar', 'sequence', 'prescriptions', 'sets'] as const).map((name) => <button className="button secondary" key={name} onClick={() => downloadText(calisthenicsExports(state)[name], `calisthenics-${name}.csv`, 'text/csv')}>Download Calisthenics {name}</button>)}</div></section>
  </>
}

function CalisthenicsProgress({ state, commit, today }: { state: AppState; commit: Commit; today: string }) {
  const programme = state.calisthenics ?? initialCalisthenics(today)
  const days = calisthenicsCalendar(programme.startDate)
  const completed = days.filter((day) => day.date <= today && !['rest', 'recovery', 'assessment'].includes(day.kind) && programme.sessions[sessionKey(programme.startDate, day.day)]?.status === 'complete').length
  const measuredDays = [1, 30, 60]
  return <>
    <div className="page-heading"><div><p className="eyebrow">PHYSIQUE + ABILITIES / ACTUAL RECORDS ONLY</p><h1>Your Calisthenics progress.</h1><p className="subtitle">{completed} training days recorded complete. Missing data is not zero performance.</p></div></div>
    <section className="panel" aria-label="Calisthenics skill progress"><h2>Your skill scoreboard</h2><p>Clean, pain-free recorded observations only. Crow shows the median logged attempt, not a lucky best. Rep metrics show the largest clean logged set, not a claimed max or unassisted pull-up. Compare only matching variation/setup and similar effort; different support, depth or assistance is not equivalent progress.</p>{(['fullpush', 'crow', 'ringrow', 'compression'] as const).map((id) => {
      const entries = calisthenicsObservations(state, id, today)
      const first = entries[0]
      const last = [...entries].reverse().find((entry) => entry.setup === first?.setup && entry.setup !== 'Setup not recorded')
      return <article key={id} className="calisthenics-metric"><h3>{{ fullpush: 'Clean full push-ups', crow: 'Crow typical hold', ringrow: 'Ring rows', compression: 'L-sit compression' }[id]}</h3><p>{first ? `First: ${first.value} ${id === 'crow' ? 'seconds' : 'reps'} / Day ${first.day}` : 'No actual clean observations yet.'}{last && last.day !== first?.day ? ` | Latest at matching setup: ${last.value} / Day ${last.day}` : ''}</p>{first && <p className="fine-print">Setup: {first.setup}. This is a recorded observation, not guaranteed improvement.</p>}</article>
    })}<p>Standing-split control and assisted pulling use your actual setup/notes and private photos: record both sides, assistance, controlled range and next-day response. A first pull-up, human flag or advanced pose is not a required 60-day outcome.</p></section>
    <section className="panel" aria-label="Calisthenics physique assessment"><h2>Day 1 / 30 / 60 measurements</h2><div className="history-table-wrap"><table><thead><tr><th>Observation</th>{measuredDays.map((number) => <th key={number}>Day {number}</th>)}</tr></thead><tbody>{(['waist', 'hips', 'photoTaken'] as const).map((metric) => <tr key={metric}><th>{metric === 'photoTaken' ? 'Private photo taken' : `${metric} (inches)`}</th>{measuredDays.map((number) => {
      const date = days[number - 1].date
      const value = date <= today ? state.daily[date]?.[metric] : undefined
      return <td key={number}>{date > today ? 'Not due' : value === undefined ? 'Not recorded' : typeof value === 'boolean' ? value ? 'Yes' : 'No' : value.toFixed(1)}</td>
    })}</tr>)}</tbody></table></div><p>Use consistent conditions. Weight trends are optional; changes are not a promise of fat loss. Photos stay in your own library, without uploads or paid analysis.</p></section>
    <WeightTracker state={state} commit={commit} today={today} graph />
    <section className="panel"><h2>Recent Calisthenics journal</h2>{days.filter((day) => day.date <= today && programme.sessions[sessionKey(programme.startDate, day.day)]).slice(-14).reverse().map((day) => {
      const session = programme.sessions[sessionKey(programme.startDate, day.day)]
      return <details key={day.day}><summary>Day {day.day}: {day.name} / {statusLabel(session.status)}</summary><p>{session.notes || 'No session notes recorded.'}</p><div className="history-table-wrap"><table><thead><tr><th>Actual variation / setup</th><th>Set</th><th>Actual result</th></tr></thead><tbody>{Object.entries(session.sets).filter(([, value]) => Object.values(value).some((entry) => entry !== undefined)).map(([key, value]) => {
        const id = key.split('-')[0]
        return <tr key={key}><td>{session.variations?.[id] ?? 'Variation not recorded'} / {session.setups?.[id] ?? 'Setup not recorded'}</td><td>{key}</td><td>{value.kg !== undefined ? `${value.kg} kg; ` : ''}{value.reps !== undefined ? `${value.reps} reps; ` : ''}{value.seconds !== undefined ? `${value.seconds} seconds; ` : ''}RPE {value.rpe ?? '--'} / RIR {value.rir ?? '--'}</td></tr>
      })}</tbody></table></div></details>
    })}</section>
  </>
}

export function CalisthenicsBlock({ view, state, commit, today, play }: { view: 'Today' | 'Plan' | 'Progress'; state: AppState; commit: Commit; today: string; play: (video: PlaybackVideo) => void }) {
  return view === 'Today' ? <CalisthenicsToday key={state.calisthenics?.startDate} state={state} commit={commit} today={today} play={play} /> : view === 'Plan' ? <CalisthenicsPlan state={state} commit={commit} today={today} /> : <CalisthenicsProgress state={state} commit={commit} today={today} />
}
