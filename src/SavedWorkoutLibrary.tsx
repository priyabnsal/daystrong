import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowUpRight, BookmarkPlus, Check, Pencil, Play, Trash2 } from 'lucide-react'
import type { Commit } from './components'
import { removeSavedWorkout, savedWorkoutUrl, saveSavedWorkout, youtubeVideoId } from './savedWorkouts'
import type { SavedWorkout } from './savedWorkouts'
import type { AppState } from './storage'

export function SavedWorkoutLibrary({ state, commit, search, play }: { state: AppState; commit: Commit; search: string; play: (video: SavedWorkout) => void }) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [revision, setRevision] = useState(0)
  const [message, setMessage] = useState('')
  const detailsRef = useRef<HTMLDetailsElement>(null)
  const editing = state.savedWorkouts?.find((item) => item.videoId === editingId)
  const items = state.savedWorkouts ?? []
  const matches = items.filter((item) => `${item.title} ${item.notes ?? ''} ${savedWorkoutUrl(item.videoId)}`.toLowerCase().includes(search.toLowerCase()))
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const url = form.get('url')
    if (typeof url !== 'string') { setMessage('Paste a YouTube video link first.'); return }
    try {
      const next = saveSavedWorkout(state, { videoId: youtubeVideoId(url), title: form.get('title'), notes: form.get('notes') || undefined }, editingId ?? undefined)
      if (commit(next)) {
        setMessage(editingId ? 'Saved workout updated on this device.' : 'Workout link saved on this device.')
        setEditingId(null)
        setRevision((value) => value + 1)
      } else setMessage('Workout not saved. See the storage message at the top.')
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : 'Workout could not be saved.') }
  }
  function edit(item: SavedWorkout) {
    setEditingId(item.videoId)
    setMessage('')
    if (detailsRef.current) { detailsRef.current.open = true; detailsRef.current.scrollIntoView({ block: 'center', behavior: 'instant' }) }
  }
  function remove(item: SavedWorkout) {
    if (!window.confirm(`Remove "${item.title}" from your saved library? Your programme, logs and YouTube account will not change.`)) return
    try {
      if (commit(removeSavedWorkout(state, item.videoId))) {
        setMessage('Saved link removed. Your programme and logs were kept.')
        if (editingId === item.videoId) { setEditingId(null); setRevision((value) => value + 1) }
      } else setMessage('Workout not removed. See the storage message at the top.')
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : 'Workout could not be removed.') }
  }
  return <section className="panel saved-workouts" aria-label="My saved workouts">
    <div className="section-heading"><h2><BookmarkPlus size={19} /> My saved workouts</h2><span className="small muted">{matches.length} of {items.length} saved</span></div>
    <p className="section-intro">Keep your own YouTube links here without changing the 84-day plan. These links and your labels are not reviewed or verified; duration, trainer and exercise suitability are not checked.</p>
    <details className="info-details saved-workout-editor" ref={detailsRef}>
      <summary>Add or edit a YouTube workout</summary>
      <form className="saved-workout-form" key={`${editingId ?? 'new'}/${revision}`} onSubmit={save}>
        <label><span>YouTube video link</span><input name="url" type="text" inputMode="url" autoCapitalize="none" autoCorrect="off" maxLength={2048} placeholder="https://www.youtube.com/watch?v=..." defaultValue={editing ? savedWorkoutUrl(editing.videoId) : ''} required /></label>
        <label><span>Workout name</span><input name="title" type="text" maxLength={200} placeholder="Your own label for this workout" defaultValue={editing?.title ?? ''} required /></label>
        <label><span>Saved workout notes (optional)</span><textarea name="notes" maxLength={2000} rows={2} placeholder="Equipment, reminders or why you saved it" defaultValue={editing?.notes ?? ''} /></label>
        <div className="saved-workout-actions"><button className="button primary" type="submit"><Check size={16} /> {editingId ? 'Update saved workout' : 'Save workout link'}</button>{editingId && <button className="button secondary" type="button" onClick={() => { setEditingId(null); setMessage('Edit cancelled. Nothing changed.'); setRevision((value) => value + 1) }}>Cancel edit</button>}</div>
      </form>
    </details>
    {message && <p className="form-message" role="status">{message}</p>}
    {matches.length ? <div className="saved-workout-grid">{matches.map((item) => <article className="saved-workout-item" key={item.videoId}>
      <button className="video-card" onClick={() => play(item)} aria-label={`Play saved workout ${item.title}`}>
        <span className="video-art art-personal"><Play size={24} fill="currentColor" /></span>
        <span className="video-info"><span className="eyebrow">PERSONAL LINK / NOT VERIFIED</span><strong>{item.title}</strong><span className="meta">YouTube &middot; duration not checked</span></span><ArrowUpRight size={18} />
      </button>
      {item.notes && <p className="saved-workout-note">{item.notes}</p>}
      <div className="saved-workout-actions"><button className="text-button" aria-label={`Edit saved workout ${item.title}`} onClick={() => edit(item)}><Pencil size={15} /> Edit</button><button className="text-button" aria-label={`Remove saved workout ${item.title}`} onClick={() => remove(item)}><Trash2 size={15} /> Remove</button></div>
    </article>)}</div> : <p className="small muted">{items.length ? 'No saved links match your search.' : 'No personal links yet. Add your first workout above.'}</p>}
    <p className="fine-print">Saved locally and included in your JSON backup. Videos still need internet and may be removed, private or unavailable for embedding. This does not add videos to your YouTube account or mark workouts complete.</p>
  </section>
}
