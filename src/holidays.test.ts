import { describe, expect, it } from 'vitest'
import { applySwap, previewSwap, restoreCalendar } from './calendar'
import { applyHolidays, calendarWeek, holidayRange, holidayRanges, previewHolidays } from './holidays'
import { addDays, dayDifference, hardGroup, isRequired, plannedSchedule, schedule, sessionKey, strengthCard } from './program'
import type { Workout } from './program'
import { createBackup, hasRecordedWorkout, initialState, parseBackup, stateSchema } from './storage'
import type { AppState } from './storage'

function before(date: string): AppState {
  const state = initialState()
  for (const day of schedule(state.startDate).filter((day) => isRequired(day) && day.date < date)) {
    state.sessions[sessionKey(state.startDate, day.day)] = { status: 'complete', sets: {} }
  }
  return state
}
function checkRules(days: Workout[], state: AppState, unavailable: string[]) {
  const required = days.filter(isRequired)
  expect(required).toHaveLength(60)
  expect(new Set(days.map((day) => day.date)).size).toBe(days.length)
  const counts = new Map<string, number>()
  for (const day of required) {
    counts.set(calendarWeek(day.date), (counts.get(calendarWeek(day.date)) ?? 0) + 1)
    if (!hasRecordedWorkout(state.sessions[sessionKey(state.startDate, day.day)])) {
      expect(unavailable).not.toContain(day.date)
      expect(new Date(`${day.date}T12:00:00Z`).getUTCDay()).not.toBe(0)
    }
    if (hardGroup(day)) {
      for (const other of required.filter((other) => other.day !== day.day && hardGroup(other) === hardGroup(day))) {
        expect(Math.abs(dayDifference(day.date, other.date))).toBeGreaterThanOrEqual(2)
      }
    }
  }
  expect([...counts.values()].every((count) => count <= 5)).toBe(true)
}

describe('holiday-aware pending workout queue', () => {
  it('moves a missed upper day safely and uses Saturday instead of dropping lower-body training', () => {
    const state = before('2026-11-10')
    const preview = previewHolidays(state, ['2026-11-10'], '2026-11-10')
    const moved = applyHolidays(state, preview, '2026-11-10')
    const days = plannedSchedule(moved)
    expect(days.find((day) => day.day === 6)?.date).toBe('2026-11-11')
    expect(days.find((day) => day.day === 7)?.date).toBe('2026-11-12')
    expect(days.find((day) => day.day === 9)?.date).toBe('2026-11-14')
    expect(days.some((day) => day.day === 10)).toBe(false)
    expect(preview.changes.find((change) => change.session === 10)).toMatchObject({ required: false, to: null })
    expect(moved.sessions).toBe(state.sessions)
    checkRules(days, state, preview.unavailable)
  })

  it('extends the programme across a long holiday while preserving every prescription and deload', () => {
    const state = before('2026-11-09')
    const original = schedule(state.startDate)
    const preview = previewHolidays(state, holidayRange('2026-11-09', '2026-11-21'), '2026-11-09')
    const moved = applyHolidays(state, preview, '2026-11-09')
    const days = plannedSchedule(moved)
    expect(preview.end > original[83].date).toBe(true)
    for (const day of days.filter(isRequired)) expect(strengthCard(day)).toEqual(strengthCard(original[day.day - 1]))
    expect(days.filter(isRequired).map((day) => day.day)).toEqual(original.filter(isRequired).map((day) => day.day))
    checkRules(days, state, preview.unavailable)
    expect(parseBackup(createBackup(moved))).toEqual(moved)
  })

  it('pins recorded misses, rest outcomes, notes and partial sets even on unavailable dates', () => {
    const state = before('2026-11-10')
    state.sessions[sessionKey(state.startDate, 6)] = { status: 'not-done', sets: {} }
    state.sessions[sessionKey(state.startDate, 7)] = { sets: { 'squat-1': { kg: 5 } } }
    state.sessions[sessionKey(state.startDate, 8)] = { notes: 'Recorded session note', sets: {} }
    state.sessions[sessionKey(state.startDate, 9)] = { status: 'rest', sets: {} }
    state.daily['2026-11-10'] = { weight: 64, protein: 108, sleep: 8 }
    const preview = previewHolidays(state, holidayRange('2026-11-10', '2026-11-13'), '2026-11-10')
    expect(preview.recordedUnavailable).toBe(4)
    const moved = applyHolidays(state, preview, '2026-11-10')
    for (const id of [5, 6, 7, 8, 9]) expect(plannedSchedule(moved).find((day) => day.day === id)?.date).toBe(addDays(state.startDate, id - 1))
    expect(moved.sessions).toBe(state.sessions)
    expect(moved.daily).toBe(state.daily)
    expect(preview.changes.some((change) => [5, 6, 7, 8, 9].includes(change.session))).toBe(false)
  })

  it('keeps unrecorded overdue workouts pending and can clear future holidays without erasing history', () => {
    const state = initialState()
    const overdue = previewHolidays(state, [], '2026-12-01')
    expect(overdue.overdue).toBeGreaterThan(0)
    expect(plannedSchedule(applyHolidays(state, overdue, '2026-12-01')).filter(isRequired).every((day) => day.date >= '2026-12-01')).toBe(true)
    const holiday = previewHolidays(state, holidayRange('2026-11-09', '2026-11-13'), '2026-11-05')
    const active = applyHolidays(state, holiday, '2026-11-05')
    const cleared = applyHolidays(active, previewHolidays(active, [], '2026-11-05'), '2026-11-05')
    expect(plannedSchedule(cleared)).toEqual(schedule(state.startDate))
  })

  it('protects flexible rules and recorded dates during manual swaps', () => {
    const state = before('2026-11-05')
    const active = applyHolidays(state, previewHolidays(state, ['2026-11-10'], '2026-11-05'), '2026-11-05')
    const swap = previewSwap(active, 1, '2026-11-06')
    const moved = applySwap(active, swap.order, swap.dates)
    expect(plannedSchedule(moved).find((day) => day.day === 1)?.date).toBe('2026-11-06')
    expect(() => previewSwap(active, 5, '2026-11-08')).toThrow('Sunday')
    expect(() => previewSwap(active, 5, '2026-11-10')).toThrow('another scheduled session')
    active.sessions[sessionKey(active.startDate, 1)] = { status: 'not-done', sets: {} }
    expect(() => previewSwap(active, 1, '2026-11-06')).toThrow('Recorded')
    expect(() => restoreCalendar(active)).toThrow('Holiday Mode')
  })

  it('rejects stale proposals and corrupt flexible backups but accepts older state', () => {
    const state = initialState()
    const preview = previewHolidays(state, ['2026-11-10'], '2026-11-05')
    const active = applyHolidays(state, preview, '2026-11-05')
    state.sessions[sessionKey(state.startDate, 1)] = { status: 'complete', sets: {} }
    expect(() => applyHolidays(state, preview, '2026-11-05')).toThrow('changed')
    const invalid = [...preview.dates]
    invalid[4] = null
    expect(stateSchema.safeParse({ ...active, flexible: { [active.startDate]: { dates: invalid, unavailable: [] } } }).success).toBe(false)
    invalid[4] = invalid[5]
    expect(stateSchema.safeParse({ ...active, flexible: { [active.startDate]: { dates: invalid, unavailable: [] } } }).success).toBe(false)
    expect(parseBackup(createBackup(initialState()))).toEqual(initialState())
    expect(() => previewHolidays(initialState(), ['not a date'], '2026-11-05')).toThrow()
    expect(() => previewHolidays(initialState(), ['2026-11-04'], '2026-11-05')).toThrow('programme start')
  })

  it('does not warn about adjacent list entries separated by a calendar recovery day', () => {
    const state = initialState()
    const dates: (string | null)[] = schedule(state.startDate).map((day) => day.date)
    dates[5] = '2026-11-12'
    dates[7] = '2026-11-14'
    dates[9] = null
    state.flexible = { [state.startDate]: { dates, unavailable: ['2026-11-10'] } }
    const swap = previewSwap(state, 5, '2026-11-11')
    expect(swap.warnings).toEqual([])
    expect(plannedSchedule(applySwap(state, swap.order, swap.dates)).find((day) => day.day === 5)?.date).toBe('2026-11-11')
  })

  it('merges date ranges across year boundaries and uses Monday-based calendar weeks', () => {
    const dates = holidayRange('2026-12-30', '2027-01-03')
    expect(holidayRanges(dates)).toEqual([{ from: '2026-12-30', to: '2027-01-03' }])
    expect(calendarWeek('2027-01-03')).toBe('2026-12-28')
    expect(calendarWeek('2027-01-04')).toBe('2027-01-04')
    expect(() => holidayRange('2026-11-10', '2026-11-09')).toThrow('end date')
    expect(() => holidayRange('2026-02-30', '2026-03-01')).toThrow('valid')
  })
})
