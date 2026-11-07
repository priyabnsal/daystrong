import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { assessmentWeights, blockCalendar, blockCard, blockExports, blockPerformance, blockReport, blockStage, csv, followAlongFor, followAlongRules, initialBlock, loadProgression, recordedReference, sourceReferences, weeklyVolume } from './recomposition'
import { setRows, videoById } from './program'
import { createBackup, initialState, parseBackup, stateSchema } from './storage'
import type { AppState } from './storage'

function ready(): AppState {
  return { ...initialState(), activeProgramme: '30', recomposition: { ...initialBlock(), medicalReady: true, symptomFree: true } }
}
function logPress(state: AppState, day: number, kg = 5) {
  const block = state.recomposition!
  const entry = blockCalendar(block.startDate)[day - 1]
  const exercise = blockCard(entry, 'controlled').find((item) => item.id === 'press')!
  block.sessions[`${block.startDate}/${day}`] = { status: 'complete', technique: true, stage: 'controlled', variations: { press: exercise.name }, sets: Object.fromEntries(setRows(exercise).map((row) => [row.key, { kg, reps: 12, rpe: 7, rir: 3 }])) }
}

describe('isolated, readiness-gated 30-day block', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 10, 20, 12)) })
  afterEach(() => vi.useRealTimers())
  it('honours the Friday start, exact dates and five-session seven-day blocks', () => {
    const days = blockCalendar('2026-11-06')
    expect(days[0]).toMatchObject({ day: 1, date: '2026-11-06', kind: 'upper-b' })
    expect(days[28]).toMatchObject({ date: '2026-12-04', kind: 'performance' })
    expect(days[29]).toMatchObject({ date: '2026-12-05', kind: 'assessment' })
    for (const week of [1, 2, 3, 4]) {
      const entries = days.filter((day) => day.week === week && day.day <= 28)
      expect(entries.filter((day) => !['rest', 'recovery'].includes(day.kind))).toHaveLength(5)
      expect(entries.filter((day) => day.kind === 'rest')).toHaveLength(1)
      expect(entries.filter((day) => day.kind === 'recovery')).toHaveLength(1)
    }
    expect(days.filter((day) => day.kind.startsWith('lower')).map((day) => day.day)).toEqual([4, 7, 11, 14, 18, 21, 25, 28])
    expect(blockCard(blockCalendar('2026-11-07')[28], 'controlled')).toEqual([])
    expect(sourceReferences(blockCalendar('2026-11-09')[28])[1].video_id).toBe('SCxNnWW2zB8')
  })

  it('holds intensity for missing assessment, unlogged technique, symptoms and recovery concerns', () => {
    const state = ready()
    const day = blockCalendar(state.recomposition!.startDate)[7]
    expect(blockStage(state, day)).toBe('controlled')
    state.recomposition!.sessions['2026-11-06/1'] = { technique: true, status: 'complete', sets: {} }
    expect(blockStage(state, day)).toBe('controlled')
    logPress(state, 1)
    expect(blockStage(state, day)).toBe('progressive')
    for (const fields of [{ pain: 1 }, { unusualSymptoms: true }, { soreness: 7 }, { energy: 2 }]) {
      state.daily[day.date] = fields
      expect(blockStage(state, day)).toBe('controlled')
    }
    state.daily = {}
    state.recomposition!.medicalReady = false
    expect(blockStage(state, day)).toBe('controlled')
    state.recomposition!.medicalReady = true
    state.recomposition!.symptomFree = false
    expect(blockStage(state, day)).toBe('controlled')
  })

  it('requires complete equal-load, same-variation exposures before load advice, even with a saved stage', () => {
    const state = ready()
    logPress(state, 1); logPress(state, 5)
    const day = blockCalendar(state.recomposition!.startDate)[7]
    const exercise = blockCard(day, 'progressive').find((item) => item.id === 'press')!
    expect(loadProgression(state, day, exercise)).toContain('Two comparable clean exposures at 5')
    state.recomposition!.sessions['2026-11-06/5'].variations!.press = 'Wall push-up'
    expect(loadProgression(state, day, exercise)).not.toContain('Two comparable clean exposures')
    logPress(state, 5, 6)
    expect(loadProgression(state, day, exercise)).not.toContain('Two comparable clean exposures')
    logPress(state, 5)
    delete state.recomposition!.sessions['2026-11-06/5'].sets['press-2'].rir
    expect(loadProgression(state, day, exercise)).not.toContain('Two comparable clean exposures')
    logPress(state, 5)
    state.recomposition!.sessions['2026-11-06/8'] = { stage: 'progressive', sets: {} }
    state.daily[day.date] = { pain: 1 }
    expect(blockStage(state, day)).toBe('progressive')
    expect(loadProgression(state, day, exercise)).not.toContain('Two comparable clean exposures')
  })

  it('counts unilateral pairs once and applies only the intended conditional set additions', () => {
    const baseline = weeklyVolume(1, '2026-11-06', 'controlled')
    expect(baseline).toMatchObject({ 'Glute max': 14, Quadriceps: 6, Hamstrings: 6, Back: 4, Chest: 4, Shoulders: 8, Core: 10 })
    expect(weeklyVolume(2, '2026-11-06', 'controlled')).toEqual(baseline)
    expect(weeklyVolume(2, '2026-11-06', 'progressive')).toMatchObject({ 'Glute max': 16, Back: 6, Quadriceps: 6, Hamstrings: 6 })
    expect(weeklyVolume(4, '2026-11-06', 'progressive')).toMatchObject({ 'Glute max': 18, Quadriceps: 7, Hamstrings: 7 })
  })

  it('ignores future history and never compares different sides or raises load with a new set', () => {
    const state = ready()
    logPress(state, 1); logPress(state, 5)
    const day = blockCalendar('2026-11-06')[7]
    const exercise = blockCard(day, 'progressive').find((item) => item.id === 'press')!
    vi.setSystemTime(new Date(2026, 10, 6, 12))
    expect(loadProgression(state, day, exercise)).not.toContain('Two comparable clean exposures')
    expect(blockPerformance(state, '2026-11-06').find((row) => row.id === 'press')?.last).toBeUndefined()
    vi.setSystemTime(new Date(2026, 10, 20, 12))
    expect(loadProgression(state, day, { ...exercise, sets: 3 })).not.toContain('Two comparable clean exposures')
    for (const [number, side] of [[1, 'L'], [5, 'R']] as const) {
      const log = state.recomposition!.sessions[`2026-11-06/${number}`]
      log.variations!.row = 'One-arm dumbbell row'
      log.sets[`row-1${side}`] = { kg: 5, reps: 10 }
    }
    expect(blockPerformance(state, '2026-11-20').find((row) => row.id === 'row')?.last).toBeUndefined()
  })

  it('round-trips both namespaces, real-date recovery and old backups without copying weights', () => {
    const old = initialState()
    old.startDate = '2026-11-06'
    old.sessions['2026-11-06/1'] = { status: 'rest', notes: 'Original history', sets: { 'press-1': { kg: 5, reps: 10 } } }
    expect(parseBackup(createBackup(old))).toEqual(old)
    const state = { ...old, activeProgramme: '30' as const, recomposition: initialBlock(), daily: { '2026-11-06': { soreness: 3, pain: 0, unusualSymptoms: false } } }
    logPress(state, 1, 2)
    const restored = parseBackup(createBackup(state))
    expect(restored.sessions).toEqual(old.sessions)
    expect(restored.recomposition!.sessions['2026-11-06/1'].sets['press-1'].kg).toBe(2)
    expect(stateSchema.safeParse({ ...state, recomposition: { ...state.recomposition, startDate: '9999-12-31' } }).success).toBe(false)
    expect(stateSchema.safeParse({ ...state, daily: { '2026-11-06': { pain: 11 } } }).success).toBe(false)
    expect(stateSchema.safeParse({ ...state, recomposition: { ...state.recomposition, sessions: { '2026-11-06/31': { sets: {} } } } }).success).toBe(false)
  })

  it('uses only present original references and gives historical weights as references, not prescriptions', () => {
    const state = ready()
    logPress(state, 1)
    const day = blockCalendar('2026-11-06')[4]
    const exercise = blockCard(day, 'controlled').find((item) => item.id === 'press')!
    expect(recordedReference(state, day, exercise)?.value.kg).toBe(5)
    expect(exercise.load).toContain('No starting kg assumed')
    for (const entry of blockCalendar('2026-11-06')) {
      for (const video of sourceReferences(entry)) expect(videoById.get(video.video_id)).toBe(video)
    }
  })

  it('maps every required session and optional recovery without adding rest-day videos or changing the source', () => {
    const days = blockCalendar('2026-11-06')
    const original = JSON.stringify([...videoById.values()])
    for (const day of days) {
      const follow = followAlongFor(day)
      if (['rest', 'assessment'].includes(day.kind)) expect(follow).toBeNull()
      else {
        expect(follow).not.toBeNull()
        expect(videoById.get(follow!.id)?.url).toBe(follow!.video.url)
        expect(follow!.video.verified_date).toBe('2026-11-06')
      }
    }
    expect(followAlongFor(days[28])?.id).toBe(followAlongFor(days[0])?.id)
    expect(JSON.stringify([...videoById.values()])).toBe(original)
  })

  it('keeps strength adaptations distinct, floor-based and separate from the walking/core dose', () => {
    const days = blockCalendar('2026-11-06')
    const friday = followAlongFor(days[0])!
    const tuesday = followAlongFor(days[4])!
    expect(friday.id).toBe(tuesday.id)
    expect(friday.instructions.join(' ')).toContain('Skip shoulder presses')
    expect(tuesday.instructions.join(' ')).toContain('pain-free neutral-grip shoulder press')
    expect(followAlongFor(days[6])!.instructions.join(' ')).toContain('no sofa, bench, barbell or mini-band needed')
    const walking = followAlongFor(days[5])!
    expect(walking.id).toBe('yV4jyj8Hr1g')
    expect(walking.instructions.join(' ')).toContain('10-15 minutes')
    expect(walking.instructions.join(' ')).toContain('does not contain or replace this core card')
    expect(followAlongRules.join(' ')).toContain('No overhead triceps extensions')
    expect(followAlongRules.join(' ')).toContain('not as a second workout')
  })

  it('exports dated adapted follow-alongs and clickable report links without implying mandatory rest-day training', () => {
    const state = ready()
    const files = blockExports(state)
    expect(files.videos.split('\r\n')).toHaveLength(26)
    expect(files.videos).toContain('not a frame-by-frame audit')
    expect(files.calendar.split('\r\n')[1]).toContain('tczVC2rRO7U')
    expect(files.calendar.split('\r\n')[3]).not.toContain('youtube')
    const report = blockReport(state)
    expect(report).toContain('Adapted full-session follow-alongs')
    expect(report).toContain('href="https://www.youtube.com/watch?v=CFF4vI0oGPg"')
    expect(report).toContain('Walking portion only')
  })

  it('exports authoritative meal protein, complete days, units and spreadsheet-safe user text', () => {
    const state = ready()
    state.daily['2026-11-06'] = { weight: 64, protein: 108, notes: '=1+1' }
    state.nutrition = { '2026-11-06': [{ id: '11111111-1111-4111-8111-111111111111', meal: 'snack', name: 'Example', source: 'manual', portion: 'one', nutrients: { protein: 22 } }] }
    const files = blockExports(state)
    expect(files.calendar.split('\r\n')).toHaveLength(31)
    expect(files.daily.split('\r\n')[1]).toContain('"22"')
    expect(files.daily).not.toContain('"108"')
    expect(files.daily).toContain(`"'=1+1"`)
    expect(files.sets).toContain('"kg / hand"')
    expect(csv([[' \t@SUM(1)', 'A "quote"', 2]])).toBe(`"' \t@SUM(1)","A ""quote""","2"`)
    const meal = state.nutrition['2026-11-06'][0]
    if (meal.source === 'manual') meal.nutrients = {}
    expect(blockExports(state).daily).not.toContain('"108"')
    expect(blockReport(state)).toContain('8. Changes from the original')
    expect(blockReport(state)).toContain('Day 30:')
    expect(assessmentWeights(state, '2026-11-06')[0]).toMatchObject({ average: 64, count: 1 })
  })
})
