import { useState } from 'react'
import type { FormEvent } from 'react'
import { Check, ChevronLeft, ChevronRight, Pause, Play, RotateCcw, Timer } from 'lucide-react'
import type { Commit } from './components'
import type { RestTimer } from './hooks'
import { sessionKey, videoById } from './program'
import type { Exercise, Video, Workout } from './program'
import type { AppState } from './storage'

interface FocusStep {
  title: string
  detail: string
  exercise?: Exercise
  video?: Video
}

export function WorkoutMode({ day, exercises, mainVideo, state, commit, play, timer }: {
  day: Workout
  exercises: Exercise[]
  mainVideo?: Video
  state: AppState
  commit: Commit
  play: (video: Video) => void
  timer: RestTimer
}) {
  const [message, setMessage] = useState('')
  const key = sessionKey(state.startDate, day.day)
  const session = state.sessions[key] ?? { sets: {} }
  const steps: FocusStep[] = exercises.length
    ? exercises.map((exercise) => ({ title: exercise.name, detail: `${exercise.sets} sets x ${exercise.reps} | ${exercise.muscles}`, exercise, video: mainVideo }))
    : day.ids.flatMap((id) => {
      const video = videoById.get(id)
      return video ? [{ title: video.exact_title, detail: `${video.channel} | ${video.video_runtime_mm_ss}`, video }] : []
    })
  const index = Math.min(session.focusIndex ?? 0, steps.length - 1)
  const current = steps[index]
  if (!current) return null
  const next = steps[index + 1]
  function move(to: number) {
    const saved = commit({ ...state, sessions: { ...state.sessions, [key]: { ...session, focusIndex: to } } })
    setMessage(saved ? '' : 'Position not saved. See the storage message at the top.')
  }
  return <section className="panel workout-mode" aria-label="Workout mode">
    <div className="section-heading"><h2>Workout mode</h2><span className="small muted">YOUR PACE, ONE STEP AT A TIME</span></div>
    <p className="section-intro">{exercises.length ? 'Warm up first. Follow this guide alongside the videos, not as extra sets afterward. Log your actual sets below.' : 'Follow your videos in order. Change steps yourself when you are ready.'}</p>
    <div className="workout-mode-grid">
      <div className="focus-card">
        <p className="eyebrow">{exercises.length ? 'EXERCISE' : 'VIDEO'} {index + 1} OF {steps.length}</p>
        <h3>{current.title}</h3><p className="focus-prescription">{current.detail}</p>
        {current.exercise && <><p>{current.exercise.load}</p><p className="exercise-meta">Rest: {current.exercise.rest} &middot; RPE: {current.exercise.rpe}</p></>}
        {current.video && <button className="button secondary" onClick={() => { if (current.video) play(current.video) }}><Play size={16} /> {exercises.length ? 'Watch workout video' : 'Play this video'}</button>}
        <div className="focus-navigation">
          <button className="button secondary" disabled={index === 0} onClick={() => move(index - 1)} aria-label={exercises.length ? 'Previous exercise' : 'Previous video'}><ChevronLeft size={18} /> Back</button>
          <button className="button primary" disabled={!next} onClick={() => move(index + 1)} aria-label={exercises.length ? 'Next exercise' : 'Next video'}>Next <ChevronRight size={18} /></button>
        </div>
        <p className="focus-next">{next ? <>Up next: <strong>{next.title}</strong></> : 'Last step. Review your logs and record the outcome below when ready.'}</p>
        <p className="fine-print">Moving through the guide never marks sets or the workout complete.</p>
        {message && <p className="form-message" role="status">{message}</p>}
      </div>
      <div className="rest-timer" aria-label="Rest timer" role="group">
        <h3><Timer size={18} /> Rest timer</h3>
        <output role="timer" aria-label="Rest remaining" aria-live="off">{timer.display}</output>
        <div className="timer-presets">{[30, 60, 90, 120].map((seconds) => <button key={seconds} onClick={() => timer.select(seconds)} disabled={timer.phase === 'running'} aria-pressed={timer.duration === seconds}>{seconds}s</button>)}</div>
        <div className="timer-actions">
          {timer.phase === 'running'
            ? <button className="button primary" onClick={timer.pause}><Pause size={16} /> Pause rest</button>
            : <button className="button primary" onClick={timer.start}><Play size={16} /> {timer.phase === 'paused' ? 'Resume rest' : timer.phase === 'finished' ? 'Start again' : 'Start rest'}</button>}
          <button className="button secondary" onClick={timer.extend}>+30 sec</button>
          <button className="icon-button" onClick={timer.reset} aria-label="Reset rest timer"><RotateCcw size={18} /></button>
        </div>
        <p role="status" className="timer-status">{timer.phase === 'finished' ? 'Rest complete. Continue only when you feel ready.' : timer.phase === 'paused' ? 'Timer paused.' : timer.phase === 'running' ? 'Recover and breathe. Take longer if needed.' : 'Choose a duration, then start when you finish a set.'}</p>
        <p className="fine-print">Stays running between app tabs. Refreshing resets it. Phone backgrounding may delay the finish notice; no alarm is guaranteed.</p>
      </div>
    </div>
  </section>
}

export function SessionNotes({ day, state, commit }: { day: Workout; state: AppState; commit: Commit }) {
  const [message, setMessage] = useState('')
  const key = sessionKey(state.startDate, day.day)
  const session = state.sessions[key] ?? { sets: {} }
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = new FormData(event.currentTarget).get('sessionNotes')
    if (typeof value !== 'string' || value.length > 2000) { setMessage('Keep session notes within 2,000 characters. Nothing was saved.'); return }
    const saved = commit({ ...state, sessions: { ...state.sessions, [key]: { ...session, notes: value.trim() || undefined } } })
    setMessage(saved ? 'Session notes saved on this device.' : 'Notes not saved. See the storage message at the top.')
  }
  return <section className="panel personal-session-notes">
    <h2>Session notes</h2>
    <form onSubmit={save}>
      <label><span>Notes for this workout</span><textarea name="sessionNotes" rows={3} maxLength={2000} defaultValue={session.notes ?? ''} placeholder="What went well, modifications, equipment or how this session felt..." /></label>
      <p className="fine-print">Private to this device; included in your backup and training journal. Save before leaving this day.</p>
      <button className="button secondary full" type="submit"><Check size={16} /> Save session notes</button>
      {message && <p className="form-message" role="status">{message}</p>}
    </form>
  </section>
}
