import { describe, expect, it } from 'vitest'
import { applySwap, previewSwap, restoreCalendar } from './calendar'
import { exerciseHistory } from './insights'
import { schedule, strengthCard } from './program'
import { createBackup, initialState, parseBackup, stateSchema } from './storage'

describe('explicit calendar swaps', () => {
  it('moves dates without changing workout identity, prescriptions, or daily health entries', () => {
    const state = initialState()
    state.sessions['2026-11-05/5'] = { status: 'complete', notes: 'Controlled reps', sets: { 'squat-1': { kg: 5, reps: 10 } } }
    state.daily['2026-11-09'] = { weight: 64, protein: 108 }
    const before = schedule(state.startDate)
    const preview = previewSwap(state, 5, '2026-11-05')
    expect(preview.warnings.join(' ')).toContain('Recorded history dates will change')
    const moved = applySwap(state, preview.order)
    const after = schedule(moved.startDate, moved.calendar?.[moved.startDate])
    expect(after[0]).toMatchObject({ day: 5, date: '2026-11-05', weekday: 'Monday', training_week: 1 })
    expect(after[4].day).toBe(1)
    expect(strengthCard(after[0])).toEqual(strengthCard(before[4]))
    expect(new Set(after.map((day) => day.date)).size).toBe(84)
    expect(new Set(after.map((day) => day.day)).size).toBe(84)
    expect(moved.sessions).toBe(state.sessions)
    expect(moved.daily).toBe(state.daily)
    expect(exerciseHistory(moved, after)[0].day.date).toBe('2026-11-05')
    expect(parseBackup(createBackup(moved))).toEqual(moved)
    const restored = restoreCalendar(moved)
    expect(restored.calendar).toBeUndefined()
    expect(restored.sessions).toEqual(state.sessions)
    expect(restored.daily).toEqual(state.daily)
  })

  it('warns about adjacent hard muscle groups and original deload prescriptions', () => {
    const state = initialState()
    expect(previewSwap(state, 7, '2026-11-10').warnings.join(' ')).toContain('Lower-body strength')
    expect(previewSwap(state, 1, '2026-11-06').warnings).toEqual([])
    state.sessions['2026-11-05/1'] = { notes: 'Mobility notes only', sets: {} }
    expect(previewSwap(state, 1, '2026-11-06').warnings.join(' ')).toContain('Recorded history dates will change')
    expect(previewSwap(state, 5, '2026-11-30').warnings.join(' ')).toContain('deload prescriptions')
    const preview = previewSwap(state, 5, '2026-11-30')
    const before = schedule(state.startDate)
    const after = schedule(state.startDate, preview.order)
    expect(strengthCard(after.find((day) => day.day === 26)!)).toEqual(strengthCard(before[25]))
  })

  it('rejects duplicate/missing session orders and out-of-calendar swaps', () => {
    const state = initialState()
    const duplicate = Array.from({ length: 84 }, () => 1)
    expect(stateSchema.safeParse({ ...state, calendar: { [state.startDate]: duplicate } }).success).toBe(false)
    expect(() => schedule(state.startDate, duplicate)).toThrow('exactly once')
    expect(() => previewSwap(state, 1, '2026-11-05')).toThrow('different destination')
    expect(() => previewSwap(state, 1, '2027-02-01')).toThrow('within this 84-day')
    expect(parseBackup(createBackup(state))).toEqual(state)
  })
})
