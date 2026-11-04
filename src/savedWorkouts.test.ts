import { describe, expect, it } from 'vitest'
import { removeSavedWorkout, savedWorkoutUrl, saveSavedWorkout, youtubeVideoId } from './savedWorkouts'
import { createBackup, initialState, parseBackup, stateSchema } from './storage'

describe('personal YouTube library', () => {
  it('normalizes supported links and strips tracking, playlist and timestamp parameters', () => {
    const id = '2Qd-LJNJYWA'
    for (const url of [
      `https://www.youtube.com/watch?v=${id}&list=PLexample&t=60`,
      `youtu.be/${id}?si=tracking`,
      `http://m.youtube.com/watch?v=${id}`,
      `https://music.youtube.com/watch?v=${id}`,
      `https://youtube.com/shorts/${id}`,
      `https://youtube.com/live/${id}`,
      `https://www.youtube-nocookie.com/embed/${id}`,
    ]) expect(youtubeVideoId(url)).toBe(id)
    expect(savedWorkoutUrl(youtubeVideoId(`youtu.be/${id}?si=tracking`))).toBe(`https://www.youtube.com/watch?v=${id}`)
  })

  it('rejects non-video links, misleading hosts, credentials and ambiguous IDs', () => {
    for (const url of [
      '', 'not a video', 'javascript:alert(1)', 'https://youtube.com/playlist?list=PLexample',
      'https://youtube.com/@trainer', 'https://youtube.com/watch?v=short',
      'https://youtube.com/watch?v=2Qd-LJNJYWA&v=BLKZwvObX_U',
      'https://youtube.com.evil.example/watch?v=2Qd-LJNJYWA',
      'https://youtube.com@evil.example/watch?v=2Qd-LJNJYWA',
      'https://user:password@youtube.com/watch?v=2Qd-LJNJYWA',
      'https://youtube.com:8443/watch?v=2Qd-LJNJYWA',
      'https://youtu.be/2Qd-LJNJYWA/extra',
    ]) expect(() => youtubeVideoId(url)).toThrow()
  })

  it('adds, edits and removes links without changing the programme, health entries or logs', () => {
    const state = initialState()
    state.daily['2026-11-05'] = { protein: 108, weight: 64 }
    state.sessions['2026-11-05/1'] = { status: 'rest', notes: 'Kept my rest day', sets: {} }
    state.calendar = { [state.startDate]: Array.from({ length: 84 }, (_, i) => 84 - i) }
    const saved = saveSavedWorkout(state, { videoId: '2Qd-LJNJYWA', title: '  My workout  ', notes: 'My reminder' })
    expect(saved.savedWorkouts?.[0].title).toBe('My workout')
    expect(saved.sessions).toBe(state.sessions)
    expect(saved.daily).toBe(state.daily)
    expect(saved.calendar).toBe(state.calendar)
    expect(saved.startDate).toBe(state.startDate)
    expect(state.savedWorkouts).toBeUndefined()
    const edited = saveSavedWorkout(saved, { videoId: 'BLKZwvObX_U', title: 'Core', notes: '' }, '2Qd-LJNJYWA')
    expect(edited.savedWorkouts).toEqual([{ videoId: 'BLKZwvObX_U', title: 'Core', notes: '' }])
    expect(() => saveSavedWorkout(edited, { videoId: 'BLKZwvObX_U', title: 'Duplicate' })).toThrow('already')
    expect(() => saveSavedWorkout(edited, { videoId: '2Qd-LJNJYWA', title: 'Missing edit' }, 'missing')).toThrow('no longer exists')
    expect(removeSavedWorkout(edited, 'BLKZwvObX_U').savedWorkouts).toBeUndefined()
    expect(() => removeSavedWorkout(edited, 'missing')).toThrow('no longer exists')
  })

  it('round-trips saved links in backups, accepts old backups and rejects invalid library entries', () => {
    const saved = saveSavedWorkout(initialState(), { videoId: '2Qd-LJNJYWA', title: 'My workout', notes: 'Go at my pace' })
    expect(parseBackup(createBackup(saved))).toEqual(saved)
    expect(parseBackup(createBackup(initialState()))).toEqual(initialState())
    const item = saved.savedWorkouts![0]
    for (const savedWorkouts of [
      [{ ...item, title: ' ' }], [{ ...item, videoId: 'bad' }],
      [{ ...item, url: 'https://example.com' }], [item, item],
    ]) expect(stateSchema.safeParse({ ...saved, savedWorkouts }).success).toBe(false)
  })
})
