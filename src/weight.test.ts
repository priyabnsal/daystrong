import { describe, expect, it } from 'vitest'
import { initialState } from './storage'
import { updateWeight, weightReadings } from './weight'

describe('dated weight tracking', () => {
  it('uses seven calendar days, includes available pre-range data, and excludes future measurements', () => {
    const daily = {
      '2026-10-28': { weight: 66 }, '2026-11-03': { weight: 64 },
      '2026-11-05': { weight: 63 }, '2026-11-06': { weight: 60 },
      '2026-11-04': { protein: 100 },
    }
    expect(weightReadings(daily, '2026-11-05', 7)).toEqual([
      { date: '2026-11-03', weight: 64, average: 65 },
      { date: '2026-11-05', weight: 63, average: 63.5 },
    ])
    expect(weightReadings(daily, '2026-11-05', 'all')).toHaveLength(3)
    expect(weightReadings({}, '2026-11-05', 30)).toEqual([])
  })

  it('updates and deletes only weight, preserving other daily details and session logs', () => {
    const state = initialState()
    state.daily['2026-11-05'] = { protein: 108, sleep: 8, notes: 'Good energy', photoTaken: true }
    state.sessions['2026-11-05/1'] = { status: 'complete', sets: {} }
    const updated = updateWeight(state, '2026-11-05', 64)
    expect(updated.daily['2026-11-05']).toEqual({ ...state.daily['2026-11-05'], weight: 64 })
    expect(updateWeight(updated, '2026-11-05', undefined).daily['2026-11-05']).toEqual(state.daily['2026-11-05'])
    expect(updated.sessions).toBe(state.sessions)
    expect(state.daily['2026-11-05'].weight).toBeUndefined()
    expect(() => updateWeight(state, '2026-02-30', 64)).toThrow('valid measurement date')
    expect(() => updateWeight(state, '2026-11-05', 0)).toThrow('1 to 500')
    expect(() => updateWeight(state, '2026-11-05', NaN)).toThrow('1 to 500')
  })
})
