import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { ArrowUpRight, Check, Clock3, Play, ShieldCheck, X } from 'lucide-react'
import { category, setRows, sessionKey } from './program'
import type { Exercise, PlaybackVideo, Video, Workout } from './program'
import { dailySchema, optionalNumber, setEntrySchema } from './storage'
import type { AppState, DailyLog, SetEntry } from './storage'
import { savedWorkoutUrl } from './savedWorkouts'
import type { SavedWorkout } from './savedWorkouts'

export type Commit = (state: AppState, replaceInvalid?: boolean) => boolean

export function Modal({ title, children, close, wide = false }: { title: string; children: ReactNode; close: () => void; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => { if (dialog?.open) dialog.close() }
  }, [])
  return <dialog ref={ref} className={`modal ${wide ? 'wide' : ''}`} onCancel={(event) => { event.preventDefault(); close() }}>
    <header className="modal-header"><h2>{title}</h2><button className="icon-button" onClick={close} aria-label="Close dialog"><X /></button></header>
    {children}
  </dialog>
}

export function VideoCard({ video, index, play, compact = false }: { video: Video; index?: number; play: () => void; compact?: boolean }) {
  return <button className={`video-card ${compact ? 'compact' : ''}`} onClick={play} aria-label={`Play ${video.exact_title}`}>
    <span className={`video-art art-${category(video).toLowerCase()}`}>
      <span className="art-line" /><Play size={compact ? 20 : 26} fill="currentColor" />
      {index !== undefined && <span className="sequence">{String(index + 1).padStart(2, '0')}</span>}
    </span>
    <span className="video-info"><span className="eyebrow">{video.channel}</span><strong>{video.exact_title}</strong><span className="meta"><Clock3 size={13} /> {video.video_runtime_mm_ss} <span>&middot;</span> {category(video)}</span></span>
    <ArrowUpRight className="video-arrow" size={18} />
  </button>
}

export function VideoPlayer({ video, online, close }: { video: PlaybackVideo | SavedWorkout; online: boolean; close: () => void }) {
  const [consent, setConsent] = useState(false)
  const personal = 'videoId' in video
  const id = personal ? video.videoId : video.video_id
  const title = personal ? video.title : video.exact_title
  const guidance = personal ? undefined : video.playbackGuidance
  return <Modal title="Workout player" close={close} wide>
    {guidance && <section className="playback-guidance" aria-label="Adapted follow-along instructions"><h3>{guidance.title}</h3><p><strong>{guidance.format === 'tutorial' ? 'This is a technique lesson, not a complete real-time follow-along workout.' : 'This is an adapted follow-along, not an exact video version of your programme.'}</strong></p><ul>{guidance.instructions.map((instruction) => <li key={instruction}>{instruction}</li>)}</ul>{guidance.prescription.length > 0 && <details><summary>Your prescribed sets, reps and rest</summary><ul>{guidance.prescription.map((line) => <li key={line}>{line}</li>)}</ul></details>}<p className="fine-print">Watching does not complete sets or mark your workout done. YouTube needs internet; use Open in YouTube if embedding is unavailable.</p></section>}
    <div className="player-frame">
      {consent && online
        ? <iframe
          src={`https://www.youtube-nocookie.com/embed/${id}?playsinline=1&rel=0`}
          title={title}
          allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
        : <div className="player-placeholder"><Play size={42} /><strong>{online ? 'Ready when you are.' : 'You are offline.'}</strong><p>{online ? 'Load the YouTube player to start. Playback connects to Google/YouTube; your fitness logs are never sent.' : 'Your plan and logs still work. YouTube videos need an internet connection.'}</p>{online && <button className="button primary" onClick={() => setConsent(true)}><Play size={17} /> Load video</button>}</div>}
    </div>
    <div className="player-content"><span className="eyebrow">{personal ? 'YOUR SAVED LINK / NOT VERIFIED' : <>{video.channel} &middot; {video.video_runtime_mm_ss}</>}</span><h3>{title}</h3>
      <a className="button secondary full" href={personal ? savedWorkoutUrl(video.videoId) : video.url} target="_blank" rel="noopener noreferrer">Open in YouTube <ArrowUpRight size={17} /></a>
      <p className="fine-print">If embedding or fullscreen is unavailable, use Open in YouTube. The app does not download videos or bypass YouTube restrictions.</p>
      {personal ? <><p className="callout">Your personal link has not been reviewed. Check the trainer, equipment, intensity and modifications before following it; your prescribed programme has not changed.</p>{video.notes && <p className="journal-note">{video.notes}</p>}</> : <details className="info-details"><summary>Equipment, adaptations &amp; source</summary><p><strong>Equipment:</strong> {video.equipment}</p><p><strong>Targets:</strong> {video.target}</p><p>{video.confirmed_exercises_and_limits}</p><p className="callout">{video.required_adaptations}</p><p className="fine-print">Link/channel/runtime verified {video.verified_date}; descriptions checked, not a frame-by-frame movement audit.</p></details>}
    </div>
  </Modal>
}

export function ExerciseLog({ exercise, day, state, commit }: { exercise: Exercise; day: Workout; state: AppState; commit: Commit }) {
  const [message, setMessage] = useState('')
  const key = sessionKey(state.startDate, day.day)
  const session = state.sessions[key] ?? { sets: {} }
  const rows = setRows(exercise)
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const updates: Record<string, SetEntry> = {}
    for (const row of rows) {
      const parsed = setEntrySchema.safeParse({
        kg: optionalNumber(form, `${row.key}-kg`),
        reps: exercise.seconds ? undefined : optionalNumber(form, `${row.key}-reps`),
        seconds: exercise.seconds ? optionalNumber(form, `${row.key}-reps`) : undefined,
        rpe: optionalNumber(form, `${row.key}-rpe`),
      })
      if (!parsed.success) { setMessage('Check the values: reps must be whole numbers and RPE must be 0-10. Nothing was saved.'); return }
      updates[row.key] = parsed.data
    }
    const next = { ...state, sessions: { ...state.sessions, [key]: { ...session, sets: { ...session.sets, ...updates } } } }
    setMessage(commit(next) ? 'Sets saved on this device.' : 'Not saved. See the storage message at the top.')
  }
  return <details className="exercise">
    <summary><span><strong>{exercise.name}</strong><small>{exercise.muscles}</small></span><span className="set-pill">{exercise.sets} &times; {exercise.reps}</span></summary>
    <div className="exercise-body"><p>{exercise.load}</p><div className="exercise-meta"><span>Rest: {exercise.rest}</span><span>RPE: {exercise.rpe}</span></div>
      <form onSubmit={save} key={`${key}-${exercise.id}`}>
        <div className={`set-grid set-header ${exercise.unit === 'bodyweight' ? 'bodyweight' : ''}`}><span>Set</span>{exercise.unit !== 'bodyweight' && <span>{exercise.unit}</span>}<span>{exercise.seconds ? 'Seconds' : 'Reps'}</span><span>RPE / 10</span></div>
        {rows.map((row) => {
          const entry = session.sets[row.key]
          return <div key={row.key} className={`set-grid ${exercise.unit === 'bodyweight' ? 'bodyweight' : ''}`}>
            <span className="set-number">{row.label}</span>
            {exercise.unit !== 'bodyweight' && <input aria-label={`${exercise.name} set ${row.label} ${exercise.unit}`} name={`${row.key}-kg`} type="number" inputMode="decimal" min="0" max="1000" step="0.25" placeholder="kg" defaultValue={entry?.kg ?? ''} />}
            <input aria-label={`${exercise.name} set ${row.label} ${exercise.seconds ? 'seconds' : 'reps'}`} name={`${row.key}-reps`} type="number" inputMode="numeric" min="0" max={exercise.seconds ? 3600 : 1000} step="1" placeholder={exercise.seconds ? 'sec' : 'reps'} defaultValue={(exercise.seconds ? entry?.seconds : entry?.reps) ?? ''} />
            <input aria-label={`${exercise.name} set ${row.label} RPE`} name={`${row.key}-rpe`} type="number" inputMode="decimal" min="0" max="10" step="0.5" placeholder="RPE" defaultValue={entry?.rpe ?? ''} />
          </div>
        })}
        <button className="button secondary full" type="submit"><Check size={16} /> Save {exercise.name.toLowerCase()} sets</button>
        {message && <p className="form-message" role="status">{message}</p>}
      </form>
    </div>
  </details>
}

const dailyFields = [
  { key: 'protein', label: 'Protein (g)', placeholder: '105-110 goal', min: 0, max: 500, step: '1' },
  { key: 'steps', label: 'Steps', placeholder: 'Your baseline', min: 0, max: 200000, step: '1' },
  { key: 'sleep', label: 'Sleep (hours)', placeholder: '7-9 goal', min: 0, max: 24, step: '0.25' },
  { key: 'waist', label: 'Waist, widest (in)', placeholder: 'Weekly, optional', min: 1, max: 150, step: '0.1' },
  { key: 'hips', label: 'Hips, widest (in)', placeholder: 'Weekly, optional', min: 1, max: 150, step: '0.1' },
] as const

export function DailyForm({ value, date, save, mealProtein, recovery = false }: { value: DailyLog; date: string; save: (value: DailyLog) => boolean; mealProtein?: { value: number | null; missing: number }; recovery?: boolean }) {
  const [message, setMessage] = useState('')
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const numbers = Object.fromEntries(dailyFields.map((field) => [field.key, field.key === 'protein' && mealProtein ? value.protein : optionalNumber(data, field.key)]))
    const recovered = recovery ? { soreness: optionalNumber(data, 'soreness'), pain: optionalNumber(data, 'pain'), unusualSymptoms: data.get('unusualSymptoms') === 'on' } : {}
    const parsed = dailySchema.safeParse({ ...value, ...numbers, ...recovered, energy: optionalNumber(data, 'energy'), notes: data.get('notes') || undefined, photoTaken: data.get('photoTaken') === 'on' })
    if (!parsed.success) { setMessage('Check the entered values. Nothing was saved.'); return }
    setMessage(save(parsed.data) ? 'Check-in saved on this device.' : 'Not saved. See the storage message at the top.')
  }
  return <form className="daily-form" onSubmit={submit} key={date}>
    <div className="field-grid">{dailyFields.map((field) => <label key={field.key}><span>{field.label}</span><input name={field.key} type="number" inputMode={field.key === 'steps' ? 'numeric' : 'decimal'} min={field.min} max={field.max} step={field.step} placeholder={field.placeholder} readOnly={field.key === 'protein' && !!mealProtein} defaultValue={field.key === 'protein' && mealProtein ? mealProtein.value ?? '' : value[field.key] ?? ''} /></label>)}</div>
    {recovery && <><div className="field-grid"><label><span>Muscle soreness (0-10)</span><input name="soreness" type="number" min="0" max="10" step="1" defaultValue={value.soreness ?? ''} /></label><label><span>Pain (0-10)</span><input name="pain" type="number" min="0" max="10" step="1" defaultValue={value.pain ?? ''} /></label></div><label className="checkbox"><input name="unusualSymptoms" type="checkbox" defaultChecked={value.unusualSymptoms ?? false} /><span>Unusual breathlessness, leg fatigue or other unusual symptoms occurred.</span></label><p className="fine-print">Describe symptoms or painful movements below. These are not a diagnosis: stop affected exercise and seek appropriate assessment. Chest pain, fainting or severe breathlessness at rest need urgent care.</p></>}
    {mealProtein && <p className="fine-print">Protein is supplied by this date&apos;s food diary; edit it in Nutrition. {mealProtein.missing ? 'Some entries lack protein values, so this date is excluded from protein averages until completed.' : 'Your earlier protein-only check-in is kept separately, not added to meal totals.'}</p>}
    <label><span>Energy</span><select name="energy" defaultValue={value.energy ?? ''}><option value="">Not recorded</option><option value="1">1 - Very low</option><option value="2">2 - Low</option><option value="3">3 - Okay</option><option value="4">4 - Good</option><option value="5">5 - Excellent</option></select></label>
    <label><span>How did you feel?</span><textarea name="notes" maxLength={2000} rows={2} placeholder="Energy, symptoms, modifications or a small win..." defaultValue={value.notes ?? ''} /></label>
    <label className="checkbox"><input type="checkbox" name="photoTaken" defaultChecked={value.photoTaken ?? false} /><span>I took a progress photo (kept in my own photo library).</span></label>
    <button className="button primary full" type="submit"><ShieldCheck size={17} /> Save private check-in</button>
    {message && <p role="status" className="form-message">{message}</p>}
    <p className="fine-print">Optional metrics, not daily obligations. No photos are uploaded. Keep measurement location and conditions consistent.</p>
  </form>
}
