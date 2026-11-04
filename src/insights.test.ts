import { describe, expect, it } from 'vitest'
import { exerciseHistory, recordedBest, weeklyInsights } from './insights'
import { schedule } from './program'
import { initialState } from './storage'

const days = schedule('2026-11-05')

describe('recorded performance insights', () => {
  it('keeps sides and load units separate and does not invent missing loads', () => {
    const state = initialState()
    state.sessions['2026-11-05/5'] = { sets: {
      'row-1L': { kg: 5, reps: 10 }, 'row-1R': { kg: 2.5, reps: 12 },
      'squat-1': { kg: 5, reps: 12 }, 'squat-2': { reps: 20 },
      'rdl-1': { kg: 20 }, 'press-1': { kg: 5, reps: 10 },
    } }
    state.sessions['2026-11-05/12'] = { sets: { 'squat-1': { kg: 7.5, reps: 8 }, 'squat-2': { kg: 7.5, reps: 10 } } }
    state.sessions['2026-12-01/5'] = { sets: { 'squat-1': { kg: 100, reps: 10 } } }
    const history = exerciseHistory(state, days)
    const row = history.find((entry) => entry.exercise.id === 'row')!.exercise
    const squat = history.find((entry) => entry.exercise.id === 'squat')!.exercise
    expect(recordedBest(history, row, 'L')?.kg).toBe(5)
    expect(recordedBest(history, row, 'R')?.kg).toBe(2.5)
    expect(recordedBest(history, squat)).toMatchObject({ kg: 7.5, reps: 10 })
    expect(recordedBest(history.filter((entry) => entry.kg === undefined), squat)).toBeUndefined()
    expect(history.find((entry) => entry.exercise.id === 'press')?.exercise.unit).toBe('kg / hand')
    expect(history.some((entry) => entry.exercise.id === 'rdl')).toBe(false)
    expect(history.some((entry) => entry.kg === 100)).toBe(false)
  })

  it('ranks timed bodyweight holds by seconds, independently for each side', () => {
    const state = initialState()
    state.sessions['2026-11-05/5'] = { sets: {
      'sideplank-1L': { seconds: 25 }, 'sideplank-2L': { seconds: 30 },
      'sideplank-1R': { seconds: 20 }, 'sideplank-2R': { seconds: 0 },
      'abduct-1L': { reps: 999 },
    } }
    const history = exerciseHistory(state, days)
    const plank = history[0].exercise
    expect(recordedBest(history, plank, 'L')?.seconds).toBe(30)
    expect(recordedBest(history, plank, 'R')?.seconds).toBe(20)
    expect(history).toHaveLength(3)
  })

  it('summarises only recorded values and explicit outcomes in the selected week', () => {
    const state = initialState()
    state.sessions['2026-11-05/5'] = { status: 'complete', sets: { 'squat-1': { kg: 5, reps: 10, rpe: 7 }, 'squat-2': { kg: 5, reps: 0, rpe: 10 } } }
    state.sessions['2026-11-05/3'] = { status: 'complete', sets: {} }
    state.sessions['2026-11-05/4'] = { status: 'rest', sets: {} }
    state.sessions['2026-11-05/6'] = { status: 'not-done', sets: {} }
    state.daily['2026-11-05'] = { protein: 108, sleep: 8 }
    state.daily['2026-11-06'] = { sleep: 0 }
    state.daily['2026-11-12'] = { protein: 200 }
    expect(weeklyInsights(state, days, exerciseHistory(state, days), 1)).toMatchObject({
      required: 5, completed: 1, optionalCompleted: 1, rest: 1, notDone: 1,
      entries: 1, rpe: { value: 7, count: 1 },
      protein: { value: 108, count: 1 }, sleep: { value: 4, count: 2 },
    })
    expect(weeklyInsights(state, days, [], 3).protein).toEqual({ value: null, count: 0 })
  })
})
