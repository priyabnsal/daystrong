import { describe, expect, it } from 'vitest'
import { calisthenicsAdvice, calisthenicsCalendar, calisthenicsCard, calisthenicsExports, calisthenicsLibrary, calisthenicsObservations, calisthenicsPlayback, calisthenicsSequence, calisthenicsVideos, calisthenicsVolume, initialCalisthenics } from './calisthenics'
import { createBackup, initialState, parseBackup, stateSchema } from './storage'
import type { AppState } from './storage'
import { defaultNotifications, notificationUpdate, scheduleSignature } from './notifications'

function state(): AppState {
  return { ...initialState(), activeProgramme: 'calisthenics', calisthenics: { ...initialCalisthenics('2026-11-07'), symptomFree: true } }
}
describe('physique-first Calisthenics programme', () => {
  it('preserves weekday recovery and meaningful lower/upper volume through reduced weeks', () => {
    const days = calisthenicsCalendar('2026-11-09')
    expect(days).toHaveLength(60)
    expect(days[0].kind).toBe('lower-a')
    expect(days[59].date).toBe('2027-01-07')
    expect(days.slice(0, 7).map((day) => day.kind)).toEqual(['lower-a', 'upper-a', 'conditioning', 'lower-b', 'upper-b', 'recovery', 'rest'])
    const volume = calisthenicsVolume(1, '2026-11-09')
    expect(volume).toMatchObject({ 'Glute max': 18, Quadriceps: 7, Hamstrings: 7, Back: 10, Shoulders: 5, Biceps: 3, Triceps: 3 })
    expect(calisthenicsVolume(4, '2026-11-09')['Glute max']).toBeLessThan(volume['Glute max'])
    expect(calisthenicsCard(days[1]).find((exercise) => exercise.id === 'fullpush')?.sets).toBe(1)
    expect(calisthenicsCard(days[4]).find((exercise) => exercise.id === 'fullpush')?.reps).toContain('1-2')
    expect(calisthenicsCard(days[6])).toEqual([])
  })
  it('round-trips separate logs while accepting old backups and rejecting invalid dates/results', () => {
    const data = state()
    data.sessions['2026-11-05/1'] = { status: 'complete', sets: {} }
    data.calisthenics!.sessions['2026-11-09/2'] = { sets: { 'crow-1': { seconds: 5 } }, variations: { crow: 'Grounded lean' } }
    expect(parseBackup(createBackup(data))).toEqual(data)
    expect(parseBackup(createBackup(initialState())).activeProgramme).toBeUndefined()
    for (const date of ['2026-11-10', '9999-12-27', 'invalid']) expect(stateSchema.safeParse({ ...data, calisthenics: { ...data.calisthenics, startDate: date } }).success).toBe(false)
    expect(stateSchema.safeParse({ ...data, calisthenics: { ...data.calisthenics, sessions: { '2026-11-09/61': { sets: {} } } } }).success).toBe(false)
  })
  it('requires comparable actual exposures and blocks symptoms, missing data and future observations', () => {
    const data = state()
    const days = calisthenicsCalendar(data.calisthenics!.startDate)
    const target = calisthenicsCard(days[17]).find((exercise) => exercise.id === 'rdl')!
    const day = days[17]
    const exercise = { ...target, sets: 3 }
    for (const number of [4, 11]) {
      data.calisthenics!.sessions[`2026-11-09/${number}`] = {
        status: 'complete', technique: true, variations: { rdl: exercise.name },
        sets: Object.fromEntries([1, 2, 3].map((set) => [`rdl-${set}`, { kg: 8, reps: 12, rpe: 7, rir: 3 }])),
      }
    }
    expect(calisthenicsAdvice(data, day, exercise, '2026-12-01')).toContain('smallest safe load')
    data.daily[day.date] = { pain: 1 }
    expect(calisthenicsAdvice(data, day, exercise, '2026-12-01')).toContain('hold')
    data.daily = {}
    expect(calisthenicsAdvice(data, day, exercise, '2026-11-10')).toContain('needed')
    delete data.calisthenics!.sessions['2026-11-09/11'].sets['rdl-3'].rir
    expect(calisthenicsAdvice(data, day, exercise, '2026-12-01')).toContain('needed')
  })
  it('labels tutorials honestly, retains consent guidance, and safely exports actual-only records', () => {
    const data = state()
    const day = calisthenicsCalendar('2026-11-09')[1]
    const profiles = calisthenicsVideos(day)
    expect(profiles.some((profile) => profile.format === 'follow-along')).toBe(true)
    const lesson = profiles.find((profile) => profile.video.video_id === '0GsVJsS6474')!
    expect(calisthenicsPlayback(day, lesson).playbackGuidance?.format).toBe('tutorial')
    expect(calisthenicsExports(data).calendar.split('\r\n')).toHaveLength(61)
    data.calisthenics!.sessions['2026-11-09/2'] = { technique: true, variations: { crow: 'Crow foundation / controlled hover' }, setups: { crow: '=formula' }, sets: { 'crow-1': { seconds: 2 }, 'crow-2': { seconds: 4 }, 'crow-3': { seconds: 12 } } }
    expect(calisthenicsExports(data).sets).toContain("'=formula")
    expect(calisthenicsObservations(data, 'crow', '2026-11-10')[0].value).toBe(4)
    expect(calisthenicsObservations(data, 'crow', '2026-11-09')).toEqual([])
    data.calisthenics!.sessions['2026-11-09/2'].variations!.crow = 'Grounded lean'
    expect(calisthenicsObservations(data, 'crow', '2026-11-10')).toEqual([])
  })
  it('reminds for the active programme but suppresses duplicate training across recorded programmes', () => {
    const data = state()
    data.notifications = { ...defaultNotifications, workout: true, time: '10:00', inbox: [], lastSchedule: scheduleSignature(data) }
    const monday = new Date(2026, 10, 9, 12)
    expect(notificationUpdate(data, monday)?.inbox[0].id).toContain('workout/calisthenics/2026-11-09')
    data.calisthenics!.sessions['2026-11-09/1'] = { status: 'complete', sets: {} }
    expect(notificationUpdate(data, monday)).toBeNull()
    expect(notificationUpdate(data, new Date(2026, 10, 15, 12))).toBeNull()
    data.activeProgramme = '84'
    data.notifications.lastSchedule = scheduleSignature(data)
    expect(notificationUpdate(data, monday)).toBeNull()
  })
  it('orders only needed videos and covers each prescribed exercise exactly once in all 60 routes', () => {
    for (const day of calisthenicsCalendar('2026-11-09')) {
      const steps = calisthenicsSequence(day)
      expect(steps.flatMap((step) => step.exerciseIds)).toEqual(calisthenicsCard(day).map((exercise) => exercise.id))
      const ids = calisthenicsVideos(day).map((profile) => profile.video.video_id)
      expect(new Set(ids).size).toBe(ids.length)
      if (!['rest', 'recovery', 'assessment'].includes(day.kind)) expect(ids[0]).toBe('c0VxUFHdYzs')
      expect(ids).not.toContain('tczVC2rRO7U')
      if (day.kind === 'conditioning') expect(ids).toEqual(['c0VxUFHdYzs', 'yV4jyj8Hr1g', 'G1_EoDs-G7E'])
    }
    const day = calisthenicsCalendar('2026-11-09')[1]
    const steps = calisthenicsSequence(day)
    expect(calisthenicsVideos(day).map((profile) => profile.video.video_id)).toEqual(['c0VxUFHdYzs', '0GsVJsS6474', 'DgvjvwPGLPY', 'fO3dKSQayfg', 'z4RJcgEKRSQ'])
    const push = steps.find((step) => step.id === 'push')!
    expect(calisthenicsPlayback(day, push.video!, push).playbackGuidance?.prescription).toHaveLength(1)
    expect(calisthenicsPlayback(day, push.video!, push).playbackGuidance?.prescription[0]).toContain('Up to 10 clean comparison')
    expect(calisthenicsExports(state()).sequence).toContain('"1","Warm up and prepare"')
    expect(calisthenicsVideos(calisthenicsCalendar('2026-11-09')[6])).toEqual([])
    expect(calisthenicsVideos(calisthenicsCalendar('2026-11-09')[59])).toEqual([])
  })
  it('collects exactly the unique assigned resources and retains every session association', () => {
    const library = calisthenicsLibrary('2026-11-09')
    const assigned = calisthenicsCalendar('2026-11-09').flatMap(calisthenicsVideos)
    expect(new Set(library.map((profile) => profile.video.video_id))).toEqual(new Set(assigned.map((profile) => profile.video.video_id)))
    expect(library).toHaveLength(new Set(assigned.map((profile) => profile.video.video_id)).size)
    expect(library.find((profile) => profile.video.video_id === '0GsVJsS6474')?.sessions).toEqual(['Upper A - Pulling + Push-ups + Crow', 'Upper B - Back + Shoulders + Arms + Skills'])
    expect(library.some((profile) => profile.sessions.includes('Optional gentle recovery'))).toBe(true)
  })
})
