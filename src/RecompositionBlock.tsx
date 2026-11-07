import { useState } from 'react'
import type { FormEvent } from 'react'
import { Activity, ArrowDownToLine, Check, CheckCircle2, ChevronLeft, ChevronRight, Dumbbell, Leaf, ShieldCheck } from 'lucide-react'
import { DailyForm, VideoCard } from './components'
import type { Commit } from './components'
import { WeightTracker } from './WeightTracker'
import { blockSetSchema } from './recompositionSchema'
import type { BlockSet } from './recompositionSchema'
import { assessmentWeights, blockCalendar, blockCard, blockExercises, blockExports, blockPerformance, blockReport, blockStage, blockTodayIndex, followAlongFor, followAlongRules, initialBlock, loadProgression, modifications, muscleGroups, overloadTable, proteinGuide, recordedReference, recoveryAllows, weeklyVolume } from './recomposition'
import type { BlockDay, BlockExercise } from './recomposition'
import { formatDate, isISODate, sessionKey, setRows } from './program'
import type { PlaybackVideo } from './program'
import { sourceReferences } from './recomposition'
import { downloadText, optionalNumber, statusLabel, weightAverage } from './storage'
import type { AppState, WorkoutStatus } from './storage'
import { nutritionSummary, proteinForDate } from './nutrition'

function BlockSettings({ state, commit }: { state: AppState; commit: Commit }) {
  const block = state.recomposition ?? initialBlock()
  const [message, setMessage] = useState('')
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const startDate = String(form.get('startDate'))
    if (!isISODate(startDate)) { setMessage('Choose a valid date.'); return }
    if (startDate !== block.startDate && !window.confirm('Use a new 30-day start date? Existing 30-day logs stay under their old start date in backups. The 84-day programme and actual-date check-ins do not move.')) return
    const next = { ...block, startDate, medicalReady: form.get('medicalReady') === 'on', symptomFree: form.get('symptomFree') === 'on' }
    setMessage(commit({ ...state, recomposition: next }) ? 'Block settings saved. Recorded prescriptions and the 84-day programme were preserved.' : 'Block settings not saved. See the storage message at the top.')
  }
  return <section className="panel block-settings" aria-label="30-day setup">
    <h2><ShieldCheck size={20} /> Controlled first, progressive when ready.</h2>
    <p>Past unusual breathlessness and leg fatigue were reported resolved, but medical assessment has not been assumed. Arrange appropriate assessment before increasing intensity. Until assessed/advised, keep the controlled dose or easier comfortable activity. An appointment alone is not medical clearance.</p>
    <form onSubmit={save}>
      <label><span>30-day start date</span><input name="startDate" type="date" defaultValue={block.startDate} required /></label>
      <label className="checkbox"><input name="medicalReady" type="checkbox" defaultChecked={block.medicalReady} /><span>I have had appropriate medical review and advice that permits progression.</span></label>
      <label className="checkbox"><input name="symptomFree" type="checkbox" defaultChecked={block.symptomFree} /><span>I am currently free of unusual breathlessness, leg fatigue and exercise-related pain.</span></label>
      <button className="button secondary" type="submit">Save 30-day setup</button>
    </form>
    <p className="fine-print">Progression also requires a completed, clean, recorded prior session and satisfactory recovery. Recorded session stages stay fixed when these settings change. No automatic weight increase. Symptoms recur: stop; chest pain, fainting or severe breathlessness at rest need urgent care.</p>
    {message && <p role="status" className="form-message">{message}</p>}
  </section>
}

function BlockExerciseLog({ day, exercise, state, commit, today }: { day: BlockDay; exercise: BlockExercise; state: AppState; commit: Commit; today: string }) {
  const block = state.recomposition ?? initialBlock()
  const key = sessionKey(block.startDate, day.day)
  const session = block.sessions[key] ?? { sets: {} }
  const [message, setMessage] = useState('')
  const reference = recordedReference(state, day, exercise)
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (day.date > today) { setMessage('Actual set logs can be saved on today or a past workout date, not a future preview.'); return }
    const form = new FormData(event.currentTarget)
    const updates: Record<string, BlockSet> = {}
    for (const row of setRows(exercise)) {
      const parsed = blockSetSchema.safeParse({ kg: optionalNumber(form, `${row.key}-kg`), reps: exercise.seconds ? undefined : optionalNumber(form, `${row.key}-reps`), seconds: exercise.seconds ? optionalNumber(form, `${row.key}-reps`) : undefined, rpe: optionalNumber(form, `${row.key}-rpe`), rir: optionalNumber(form, `${row.key}-rir`) })
      if (!parsed.success) { setMessage('Check set values: whole reps, nonnegative kg/time and RPE/RIR from 0 to 10. Nothing saved.'); return }
      updates[row.key] = parsed.data
    }
    const variation = String(form.get('variation') ?? '').trim()
    if (!variation || variation.length > 200) { setMessage('Name the actual exercise variation, up to 200 characters.'); return }
    const next = { ...block, sessions: { ...block.sessions, [key]: { ...session, stage: session.stage ?? blockStage(state, day), variations: { ...session.variations, [exercise.id]: variation }, sets: { ...session.sets, ...updates } } } }
    setMessage(commit({ ...state, recomposition: next }) ? '30-day sets saved separately. No 84-day logs changed.' : 'Sets not saved. See the storage message at the top.')
  }
  return <details className="exercise">
    <summary><span><strong>{exercise.name}</strong><small>{exercise.muscles}</small></span><span className="set-pill">{exercise.sets} &times; {exercise.reps}</span></summary>
    <div className="exercise-body"><p>{exercise.load}</p><div className="exercise-meta"><span>Rest: {exercise.rest}</span><span>RPE: {exercise.rpe}</span><span>RIR: {exercise.rir}</span><span>Tempo: {exercise.tempo}</span></div>
      <p><strong>Easier option:</strong> {exercise.substitution}</p><p className="callout">{loadProgression(state, day, exercise)}</p>
      {reference ? <p className="fine-print">{reference.source}, {formatDate(reference.date)}: {reference.value.kg ?? 'unrecorded load'} {exercise.unit}, {reference.value.reps ?? reference.value.seconds ?? 'unrecorded reps/time'}. Reference only; starting inputs remain blank unless this session was actually logged.</p> : <p className="fine-print">No usable actual history is available. Do not copy weights from the old prescription, video trainer or test data.</p>}
      <form onSubmit={save}>
        <label><span>Actual variation for {exercise.name}</span><input name="variation" maxLength={200} required defaultValue={session.variations?.[exercise.id] ?? exercise.name} /></label>
        <p className="fine-print">Change the variation name when substituting. Different variations are not automatically treated as comparable load-progression exposures.</p>
        <div className={`block-set-grid set-header ${exercise.unit === 'bodyweight' ? 'bodyweight' : ''}`}><span>Set</span>{exercise.unit !== 'bodyweight' && <span>{exercise.unit}</span>}<span>{exercise.seconds ? 'Seconds' : 'Reps'}</span><span>RPE</span><span>RIR</span></div>
        {setRows(exercise).map((row) => {
          const value = session.sets[row.key]
          return <div className={`block-set-grid ${exercise.unit === 'bodyweight' ? 'bodyweight' : ''}`} key={row.key}><span>{row.label}</span>
            {exercise.unit !== 'bodyweight' && <input type="number" name={`${row.key}-kg`} aria-label={`${exercise.name} set ${row.label} ${exercise.unit}`} min="0" max="1000" step="0.25" defaultValue={value?.kg ?? ''} />}
            <input type="number" name={`${row.key}-reps`} aria-label={`${exercise.name} set ${row.label} ${exercise.seconds ? 'seconds' : 'reps'}`} min="0" max={exercise.seconds ? 3600 : 1000} step="1" defaultValue={(exercise.seconds ? value?.seconds : value?.reps) ?? ''} />
            <input type="number" name={`${row.key}-rpe`} aria-label={`${exercise.name} set ${row.label} RPE`} min="0" max="10" step="0.5" defaultValue={value?.rpe ?? ''} />
            <input type="number" name={`${row.key}-rir`} aria-label={`${exercise.name} set ${row.label} RIR`} min="0" max="10" step="0.5" defaultValue={value?.rir ?? ''} />
          </div>
        })}
        <button className="button secondary full" disabled={day.date > today} type="submit"><Check size={16} /> Save {exercise.name.toLowerCase()} sets</button>
        {message && <p role="status" className="form-message">{message}</p>}
      </form>
    </div>
  </details>
}

function BlockToday({ state, commit, today, play }: { state: AppState; commit: Commit; today: string; play: (video: PlaybackVideo) => void }) {
  const block = state.recomposition ?? initialBlock()
  const days = blockCalendar(block.startDate)
  const [selected, setSelected] = useState<number | null>(null)
  const [message, setMessage] = useState('')
  const day = days[selected ?? blockTodayIndex(block.startDate, today)]
  const key = sessionKey(block.startDate, day.day)
  const session = block.sessions[key] ?? { sets: {} }
  const stage = blockStage(state, day)
  const exercises = blockCard(day, stage)
  const follow = followAlongFor(day)
  const measurement = [1, 15, 30].includes(day.day)
  function saveStatus(status: WorkoutStatus) {
    if (day.date > today) { setMessage('Record outcomes on today or a past day, not a future preview.'); return }
    const next = { ...block, sessions: { ...block.sessions, [key]: { ...session, status, stage: session.stage ?? stage } } }
    setMessage(commit({ ...state, recomposition: next }) ? '30-day outcome saved. The 84-day tracker was not changed.' : 'Outcome not saved. See the storage message at the top.')
  }
  function saveNotes(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const next = { ...block, sessions: { ...block.sessions, [key]: { ...session, stage: session.stage ?? stage, notes: String(form.get('notes') ?? '').trim() || undefined, technique: form.get('technique') === 'on' } } }
    setMessage(commit({ ...state, recomposition: next }) ? '30-day session notes saved.' : 'Notes not saved. See the storage message at the top.')
  }
  return <>
    <div className="page-heading"><div><p className="eyebrow">30-DAY BLOCK / {formatDate(day.date, { weekday: 'long', day: 'numeric', month: 'long' })}</p><h1>{day.name}</h1><p className="subtitle">Day {day.day} / 30 &middot; {day.day > 28 ? 'Assessment' : `Training week ${day.week}`} &middot; {stage === 'controlled' ? 'Controlled dose' : 'Conditional progression'}</p></div><Dumbbell className="page-icon" /></div>
    <p className="callout">One programme at a time: the preserved 84-day plan is not extra training. {stage === 'controlled' ? 'No progression is assumed. RPE 6-7 means about 3-4 clean reps left; use easier effort if needed.' : 'Readiness permits consideration of progress, not a compulsory load increase. RPE 7-8 means about 2-3 clean reps left.'}</p>
    {(!block.medicalReady || !block.symptomFree || !recoveryAllows(state, day.date)) && <p className="callout">Arrange appropriate medical assessment before increasing intensity. Stop affected exercise for pain or unusual breathlessness/leg fatigue. No HIIT, max tests or training through symptoms.</p>}
    <div className="day-navigation"><button className="icon-button" aria-label="Previous 30-day session" disabled={day.day === 1} onClick={() => setSelected(day.day - 2)}><ChevronLeft size={20} /></button><span><strong>Day {day.day}</strong><small>{formatDate(day.date)}</small></span><button className="text-button" onClick={() => setSelected(null)}>Today</button><button className="icon-button" aria-label="Next 30-day session" disabled={day.day === 30} onClick={() => setSelected(day.day)}><ChevronRight size={20} /></button></div>
    <WeightTracker state={state} commit={commit} today={today} />
    {measurement && <p className="callout">Measurement day: morning waist and hips at the same landmark, relaxed normal exhale, same conditions. {[1, 30].includes(day.day) && 'Progress photo: same pose, distance and lighting; keep it in your own photo library.'} Stated starting measurements are not automatically entered as new observations.</p>}
    {day.kind === 'performance' && <p className="callout">Repeat the first weekday session at the controlled dose. Compare clean equal-load reps, RPE/RIR and recovery, not a 1RM, AMRAP or exhaustion test.</p>}
    {follow && <section className="panel follow-along-panel" aria-label="Session follow-along video"><p className="eyebrow">{follow.portion}</p><h2>Follow along, at your prescribed dose.</h2><p>{follow.coverage}</p><VideoCard video={follow.video} play={() => play({ ...follow.video, playbackGuidance: { title: `Day ${day.day}: ${day.name}`, instructions: [...followAlongRules, ...follow.instructions], prescription: exercises.map((exercise) => `${exercise.name}: ${exercise.sets} x ${exercise.reps}; rest ${exercise.rest}; RPE ${exercise.rpe}; RIR ${exercise.rir}.`) } })} /><p className="callout">Adapted full-session video, not an exact match. Video runtime is not your target duration. Do not complete the video and then repeat all the card sets.</p><ul>{follow.instructions.map((instruction) => <li key={instruction}>{instruction}</li>)}</ul><p className="fine-print">Public availability, title/channel/runtime, embed flag and official description checked 6 November 2026. Not a frame-by-frame audit or a guarantee of future availability. Playback opens only after consent and needs internet.</p></section>}
    {day.kind === 'conditioning' && <section className="panel"><h2><Activity size={20} /> Conditioning that leaves room for strength.</h2><p>Start with 10-15 minutes easy walking or marching at conversational RPE 3-4. Pause sooner if breathing or legs feel unusual. No weighted cardio, jumping or HIIT. After assessment and good recovery, 15-25 minutes can be considered; duration never overrides symptoms.</p></section>}
    {day.kind === 'recovery' && <section className="panel"><h2><Leaf size={20} /> Optional means optional.</h2><p>Gentle yoga, mobility or comfortable walking at RPE 2-3. No compulsory duration and no catch-up lifting.</p></section>}
    {day.kind === 'rest' && <section className="panel"><h2><Leaf size={20} /> Complete rest.</h2><p>No workout, core requirement, step quota or make-up session.</p></section>}
    {day.kind === 'assessment' && <section className="panel"><h2>Review, not a fatigue test.</h2><p>Record measurements/photo, compare weight averages and actually logged performance, and review sleep, energy, pain and nutrition. There is no promised waist or weight change in 30 days.</p></section>}
    {exercises.length > 0 && <><p className="section-intro">5-8 minutes easy preparation, then 1-2 light rehearsal sets for the first lift. Rehearsals are not working volume. Use full rest; cap lifting at about 45-60 minutes and stop sooner if needed.</p><section aria-label="30-day exercise prescriptions">{exercises.map((exercise) => <BlockExerciseLog key={`${key}/${exercise.id}/${stage}`} day={day} exercise={exercise} state={state} commit={commit} today={today} />)}</section></>}
    <section className="panel" aria-label="30-day workout tracker"><h2>30-day outcome</h2><p>{statusLabel(session.status)}. Record what happened; missed sessions are not doubled up.</p><div className="status-choices">{([{ value: 'complete', label: 'Complete', Icon: CheckCircle2 }, { value: 'rest', label: 'Rest day', Icon: Leaf }, { value: 'not-done', label: 'Not done', Icon: Activity }] as const).map(({ value, label, Icon }) => <button key={value} disabled={day.date > today} className={session.status === value ? `selected ${value}` : ''} aria-pressed={session.status === value} onClick={() => saveStatus(value)}><Icon size={19} />{label}</button>)}</div></section>
    <section className="panel"><h2>Session technique and modifications</h2><form key={key} onSubmit={saveNotes}><label><span>30-day session notes</span><textarea name="notes" maxLength={2000} defaultValue={session.notes ?? ''} /></label><label className="checkbox"><input name="technique" type="checkbox" defaultChecked={session.technique ?? false} /><span>All actually performed sets had clean, pain-free technique and normal breathing.</span></label><button className="button secondary" disabled={day.date > today} type="submit">Save 30-day session notes</button></form></section>
    <section className="panel"><h2>Daily workout and nutrition check-in</h2><p className="fine-print">{formatDate(day.date)}. Health and nutrition measurements stay on their actual date and are shared across programme views; workout logs remain separate.</p><fieldset disabled={day.date > today}><DailyForm key={key} recovery date={day.date} value={state.daily[day.date] ?? {}} mealProtein={state.nutrition?.[day.date]?.length ? nutritionSummary(state, day.date).protein : undefined} save={(value) => commit({ ...state, daily: { ...state.daily, [day.date]: value }, recomposition: value.unusualSymptoms ? { ...block, medicalReady: false, symptomFree: false } : (value.pain ?? 0) > 0 ? { ...block, symptomFree: false } : block })} /></fieldset></section>
    {message && <p role="status" className="form-message">{message}</p>}
    <details className="panel info-details"><summary>Other original video references</summary><p>These retain their original 4 November 2026 source checks unless separately listed as a checked follow-along above. They are alternatives/reference aids, not extra workouts. Some cardio references use intervals: do not use interval drills instead of the steady walking prescription.</p><div className="video-stack">{sourceReferences(day).filter((video) => video.video_id !== follow?.id).map((video) => <VideoCard key={video.video_id} video={video} play={() => play(video)} />)}</div></details>
  </>
}

function BlockPlan({ state, commit, today }: { state: AppState; commit: Commit; today: string }) {
  const block = state.recomposition ?? initialBlock()
  const days = blockCalendar(block.startDate)
  return <>
    <div className="page-heading"><div><p className="eyebrow">A NEW BLOCK, NOT A REPLACEMENT HISTORY</p><h1>Your 30-day roadmap.</h1><p className="subtitle">{formatDate(block.startDate)} - {formatDate(days[29].date)}. Starting weekday is preserved; four seven-day blocks, then assessment.</p></div></div>
    <BlockSettings key={block.startDate} state={state} commit={commit} />
    <section className="panel"><h2>Your weekly follow-along lineup</h2><p>Repeat the same useful sessions through the block; progress your clean reps/load, not video intensity. Sunday and measurement-only days have no required video. Each is adapted to your card, not an exact programme recording.</p><div className="video-stack">{days.slice(0, 7).flatMap((day) => { const follow = followAlongFor(day); return follow ? [<article key={day.kind}><h3>{day.name}</h3><a href={follow.video.url} target="_blank" rel="noopener noreferrer">{follow.video.channel}: {follow.video.exact_title}</a><p className="fine-print">Full video {follow.runtime}; {follow.portion.toLowerCase()}. Open Today for required substitutions, rest and set caps.</p></article>] : [] })}</div></section>
    <div className="block-calendar" aria-label="Complete 30-day calendar">{days.map((day) => <div className={day.date === today ? 'is-today' : ''} key={day.day}><span className="eyebrow">DAY {day.day} / {formatDate(day.date, { weekday: 'short', day: 'numeric', month: 'short' })}</span><strong>{day.name}</strong><small>{day.day > 28 ? 'Assessment' : `Week ${day.week}`} &middot; {[1, 15, 30].includes(day.day) ? `Measure waist/hips${[1, 30].includes(day.day) ? ' + photo' : ''}` : blockStage(state, day)}</small></div>)}</div>
    <section className="panel"><h2>Progressive overload, not automatic escalation.</h2><div className="history-table-wrap"><table><thead><tr><th>Week</th><th>Goal</th><th>Effort / guardrails</th></tr></thead><tbody>
      <tr><td>1 / days 1-7</td><td>Calibrate manageable loads, clean reps, controlled tempo; baseline sets.</td><td>RPE 6-7 / 3-4 RIR; easier if needed. No load test.</td></tr>
      <tr><td>2 / days 8-14</td><td>Add reps first. Third bridge/row set only when medical, technique and recovery gates permit.</td><td>Conditional RPE 7 / ~3 RIR. Never sets and load together.</td></tr>
      <tr><td>3 / days 15-21</td><td>Same sets; small qualified load increase or more reps within range.</td><td>Conditional RPE 7-8 / 2-3 RIR; no forced jumps.</td></tr>
      <tr><td>4 / days 22-28</td><td>Continue reps/load. A third squat (A) or RDL (B) set is conditional, not compulsory.</td><td>Hold or cut volume 30-50% if recovery worsens; symptoms mean stop/assessment.</td></tr>
      <tr><td>29-30</td><td>Controlled same-weekday performance repeat, measurements, photos and review.</td><td>No max, AMRAP or failure test.</td></tr>
    </tbody></table></div><p className="fine-print">Without the gates, repeat the controlled dose in every week. Calendar time alone never qualifies a load increase.</p></section>
    <section className="panel"><h2>Major lift double-progression table</h2><div className="history-table-wrap"><table><thead><tr><th>Lift</th><th>Reps</th><th>W1 sets/session</th><th>W2 conditional</th><th>W3 conditional</th><th>W4 conditional</th></tr></thead><tbody>{overloadTable(block.startDate).map((row) => <tr key={row.id}><td>{row.exercise.name}</td><td>{row.exercise.reps}</td>{row.weeks.map((sets, index) => <td key={index}>{sets}</td>)}</tr>)}</tbody></table></div><p>For each lift: all prescribed sets at the top on two clean comparable exposures at the same load and at least 2 RIR; then a small available increment and reset to the bottom. Do not increase sets and load together. No starting kg assumed. Large dumbbell increments are not a reason to double the weight; hold and refine control if needed. Tube colours do not equal kg. Inspect tubes and use only manufacturer-rated handles/anchors; no improvised door anchors.</p></section>
    <section className="panel" aria-label="Weekly muscle volume"><h2>Weekly muscle-group working sets</h2><div className="history-table-wrap"><table><thead><tr><th>Muscle</th><th>Controlled baseline</th><th>W2 conditional</th><th>W3 conditional</th><th>W4 conditional</th></tr></thead><tbody>{muscleGroups.map((muscle) => <tr key={muscle}><td>{muscle}</td><td>{weeklyVolume(1, block.startDate, 'controlled')[muscle]}</td>{[2, 3, 4].map((week) => <td key={week}>{weeklyVolume(week, block.startDate, 'progressive')[muscle]}</td>)}</tr>)}</tbody></table></div><p className="fine-print">Counts are planned work sets, not warm-ups or promises of equal stimulus. Each unilateral pair counts once per muscle. Compounds can count toward multiple intended primary targets, so do not sum the columns into unique session sets. Presses also train triceps/front delts indirectly; rows also train biceps/rear delts. Substituting/omitting changes actual volume.</p></section>
    <section className="panel"><h2>Vegetarian protein and recovery</h2><div className="history-table-wrap"><table><thead><tr><th>Meal</th><th>Example and label assumptions</th><th>Protein</th></tr></thead><tbody>{proteinGuide.map(([meal, food, protein]) => <tr key={meal}><td>{meal}</td><td>{food}</td><td>{protein} g</td></tr>)}</tbody></table></div><p>Example total: 106.5 g, within the 105-110 g/day target. These are explicit illustrative assumptions, not a measured diet: check your own labels/USDA diary. Paneer, tofu and curd vary. Soy chunks can replace another protein source using its dry-weight label; do not confuse dry and cooked weight. Include suitable vegetables, fruit, grains and fats. No eggs, onion, cabbage, crash dieting or fasting.</p><p>Reported walking baseline: 5,000-6,000/day. Start near your comfortable actual baseline; split short walks around recovery. After assessment and a recovered week, consider 250-500 extra daily steps, or hold. Sunday has no quota. Sleep 7-9 hours. Core exercise cannot spot-reduce the waist; 30 days cannot promise a particular measurement change.</p></section>
    <section className="panel"><h2>Download the complete block</h2><p className="fine-print">Downloads include your recorded tracker values when present; keep them private. The HTML includes all eight requested deliverables plus adapted follow-along links and can be printed to PDF.</p><div className="saved-workout-actions"><button className="button secondary" onClick={() => downloadText(blockReport(state), `daystrong-30-day-${block.startDate}.html`, 'text/html')}><ArrowDownToLine size={17} /> Download complete 30-day plan</button>{(['calendar', 'prescriptions', 'daily', 'sets', 'videos'] as const).map((name) => <button className="button secondary" key={name} onClick={() => downloadText(blockExports(state)[name], `daystrong-30-day-${name}-${block.startDate}.csv`, 'text/csv')}>Download {name} CSV</button>)}</div></section>
    <section className="panel"><h2>What changed, and why</h2><ul>{modifications.map((item) => <li key={item}>{item}</li>)}</ul></section>
  </>
}

function BlockAssessment({ state, commit, today }: { state: AppState; commit: Commit; today: string }) {
  const block = state.recomposition ?? initialBlock()
  const days = blockCalendar(block.startDate)
  const outcomes = days.filter((day) => day.day <= 28 && !['rest', 'recovery'].includes(day.kind))
  const completed = outcomes.filter((day) => block.sessions[sessionKey(block.startDate, day.day)]?.status === 'complete').length
  const measures = assessmentWeights(state, block.startDate)
  const value = (number: number | undefined | null, unit = '') => number === undefined || number === null ? '--' : `${number.toFixed(1)}${unit}`
  const comparable = blockPerformance(state, today)
  return <>
    <div className="page-heading"><div><p className="eyebrow">MEASURED, NOT ASSUMED</p><h1>Day 1 versus Day 30.</h1><p className="subtitle">Performance, measurements and recovery together. No guaranteed fat-loss or hypertrophy claim.</p></div></div>
    <div className="stats-grid"><div className="stat-card"><CheckCircle2 /><span>Training sessions, days 1-28</span><strong>{completed}<small> / {outcomes.length}</small></strong></div><div className="stat-card"><Activity /><span>Assessment dates</span><strong className="block-small-stat">{formatDate(days[28].date)} / {formatDate(days[29].date)}</strong><small>Controlled performance / measurements</small></div></div>
    <section className="panel" aria-label="Day 1 versus Day 30 assessment"><div className="history-table-wrap"><table><thead><tr><th>Metric</th><th>Day 1 / {formatDate(measures[0].date)}</th><th>Day 30 / {formatDate(measures[1].date)}</th></tr></thead><tbody>
      <tr><td>Morning weight</td>{measures.map((entry) => <td key={entry.date}>{entry.date <= today ? value(entry.log?.weight, ' kg') : 'Not due'}</td>)}</tr>
      <tr><td>Trailing 7-day weight average</td>{measures.map((entry) => <td key={entry.date}>{entry.date <= today ? `${value(entry.average, ' kg')} / ${entry.count} readings` : 'Not due'}</td>)}</tr>
      <tr><td>Waist</td>{measures.map((entry) => <td key={entry.date}>{entry.date <= today ? value(entry.log?.waist, ' in') : 'Not due'}</td>)}</tr>
      <tr><td>Hips</td>{measures.map((entry) => <td key={entry.date}>{entry.date <= today ? value(entry.log?.hips, ' in') : 'Not due'}</td>)}</tr>
      <tr><td>Progress photo</td>{measures.map((entry) => <td key={entry.date}>{entry.date > today ? 'Not due' : entry.log?.photoTaken ? 'Recorded; photo stays in your library' : 'Not recorded'}</td>)}</tr>
    </tbody></table></div><p className="fine-print">Measure waist/hips on Days 1, 15 and 30 at the same landmark, normal exhale and consistent conditions. Photos on Days 1 and 30: same lighting, pose and distance. No photos uploaded. Reported starting values are not silently saved as Day 1 observations.</p></section>
    <section className="panel" aria-label="Comparable 30-day performance"><h2>Actually logged comparable performance</h2><div className="history-table-wrap"><table><thead><tr><th>Lift</th><th>First observed exposure</th><th>Last equal-load exposure</th></tr></thead><tbody>{comparable.map(({ id, first, last }) => <tr key={id}><td>{blockExercises[id].name}</td>{[first, last].map((entry, index) => <td key={index}>{entry ? `Day ${entry.day.day}, ${entry.row}: ${entry.set.kg} ${blockExercises[id].unit}, ${entry.set.reps} reps, RPE ${entry.set.rpe ?? '--'}, RIR ${entry.set.rir ?? '--'}` : 'No comparable record yet'}</td>)}</tr>)}</tbody></table></div><p className="fine-print">First/last logged sets at equal load, same set/side and same named variation, not estimated 1RM or max testing. Inspect the full set log before judging improvement. Lower-body baseline is its first actual exposure, not an invented Day 1 record. No 84-day weight is copied into this comparison.</p></section>
    <section className="panel"><h2>Four weeks of actual recovery and fuel</h2><div className="history-table-wrap"><table><thead><tr><th>Week</th><th>Weight average</th><th>Protein average</th><th>Logged recovery concerns</th></tr></thead><tbody>{[1, 2, 3, 4].map((week) => {
      const dates = days.filter((day) => day.week === week && day.day <= 28 && day.date <= today).map((day) => day.date)
      const protein = dates.flatMap((date) => { const grams = proteinForDate(state, date); return grams === undefined ? [] : [grams] })
      const issues = dates.filter((date) => !recoveryAllows(state, date)).length
      return <tr key={week}><td>{week}</td><td>{value(weightAverage(state.daily, dates), ' kg')}</td><td>{value(protein.length ? protein.reduce((total, grams) => total + grams, 0) / protein.length : null, ' g')} / {protein.length} days</td><td>{issues} days with entered concerns; blanks are unknown, not proof of recovery.</td></tr>
    })}</tbody></table></div></section>
    <WeightTracker state={state} commit={commit} today={today} graph />
  </>
}

export function RecompositionBlock({ view, state, commit, today, play }: { view: 'Today' | 'Plan' | 'Progress'; state: AppState; commit: Commit; today: string; play: (video: PlaybackVideo) => void }) {
  const block = state.recomposition ?? initialBlock()
  return <div className="recomposition-block">{view === 'Today' ? <BlockToday key={block.startDate} state={state} commit={commit} today={today} play={play} /> : view === 'Plan' ? <BlockPlan state={state} commit={commit} today={today} /> : <BlockAssessment state={state} commit={commit} today={today} />}</div>
}
