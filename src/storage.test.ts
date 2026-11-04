import { describe, expect, it } from 'vitest'
import { createBackup, initialState, loadState, parseBackup, stateSchema, weightAverage, workoutStatus } from './storage'

describe('private tracker persistence and backups', () => {
  it('round-trips explicit rest/not-done outcomes and preserves set logs', () => {
    const state = initialState()
    state.sessions['2026-11-05/1'] = { status: 'rest', sets: { 'squat-1': { kg: 5, reps: 10, rpe: 7 } } }
    state.sessions['2026-11-05/2'] = { status: 'not-done', sets: {} }
    expect(parseBackup(createBackup(state))).toEqual(state)
    expect(workoutStatus(state.sessions['2026-11-05/1'])).toBe('rest')
    expect(workoutStatus({ status: 'not-done', completedAt: '2026-11-05T12:00:00Z', sets: {} })).toBe('not-done')
  })

  it('recovers earlier completion-only records without marking rest as complete', () => {
    expect(workoutStatus({ completedAt: '2026-11-05T12:00:00Z', sets: {} })).toBe('complete')
    expect(workoutStatus(undefined)).toBeUndefined()
    expect(workoutStatus({ status: 'rest', sets: {} })).toBe('rest')
  })

  it('rejects malformed or unsupported imports and invalid tracker data', () => {
    expect(() => parseBackup('{')).toThrow('not valid JSON')
    expect(() => parseBackup(JSON.stringify({ app: 'Other', state: initialState() }))).toThrow('Not a valid')
    const state = initialState()
    state.sessions['2026-11-05/1'] = { sets: { 'squat-1': { rpe: 11 } } }
    expect(stateSchema.safeParse(state).success).toBe(false)
    expect(stateSchema.safeParse({ ...initialState(), daily: { '2026-02-30': { weight: 64 } } }).success).toBe(false)
  })

  it('does not silently replace unreadable stored progress', () => {
    const raw = '{"schemaVersion":99}'
    const result = loadState({ getItem: () => raw })
    expect(result.error).toContain('Nothing was overwritten')
    expect(result.raw).toBe(raw)
    expect(loadState({ getItem: () => { throw new Error('Access denied') } }).error).toContain('Access denied')
  })

  it('averages only measured days in the requested week, never blank days', () => {
    expect(weightAverage({ '2026-11-05': { weight: 64 }, '2026-11-06': { weight: 63.8 }, '2026-11-07': {}, '2026-10-01': { weight: 90 } }, ['2026-11-05', '2026-11-06', '2026-11-07'])).toBeCloseTo(63.9)
    expect(weightAverage({}, ['2026-11-05'])).toBeNull()
  })
})
