import { describe, expect, it } from 'vitest'
import { applyHolidays, previewHolidays } from './holidays'
import { defaultNotifications, notificationUpdate, scheduleSignature } from './notifications'
import { createBackup, initialState, parseBackup, stateSchema } from './storage'
import type { AppState } from './storage'
import { initialBlock } from './recomposition'

function enabled() {
  const state = initialState()
  state.notifications = { ...defaultNotifications, workout: true, schedule: true, time: '10:00', inbox: [], lastSchedule: scheduleSignature(state) }
  return state
}
const now = new Date(2026, 10, 5, 12, 0)

describe('opt-in local workout and schedule alerts', () => {
  it('follows the active 30-day dates and suppresses extra-workout invitations across programmes', () => {
    const state = enabled()
    state.activeProgramme = '30'
    state.recomposition = initialBlock()
    state.notifications!.lastSchedule = scheduleSignature(state)
    const friday = new Date(2026, 10, 6, 12)
    expect(notificationUpdate(state, now)).toBeNull()
    expect(notificationUpdate(state, friday)?.inbox[0].id).toBe('workout/30/2026-11-06/2026-11-06')
    expect(notificationUpdate(state, new Date(2026, 10, 7, 12))).toBeNull()
    state.recomposition.sessions['2026-11-06/1'] = { sets: { 'press-1': { reps: 8 } } }
    expect(notificationUpdate(state, friday)).toBeNull()
    state.recomposition.sessions = {}
    state.sessions['2026-11-05/2'] = { status: 'complete', sets: {} }
    expect(notificationUpdate(state, friday)).toBeNull()
  })
  it('does not write or alert until configured, and respects local reminder time', () => {
    expect(notificationUpdate(initialState(), now)).toBeNull()
    const state = enabled()
    expect(notificationUpdate(state, new Date(2026, 10, 5, 9, 59))).toBeNull()
    const next = notificationUpdate(state, new Date(2026, 10, 5, 10, 0))
    expect(next?.inbox).toMatchObject([{ type: 'workout', date: '2026-11-05', message: defaultNotifications.workoutMessage, browserSent: true }])
    state.notifications = next ?? state.notifications
    expect(notificationUpdate(state, now)).toBeNull()
    expect(parseBackup(createBackup(state))).toEqual(state)
  })

  it('skips optional/rest days, recorded outcomes, partial sets and holiday gaps', () => {
    for (const date of [new Date(2026, 10, 7, 12), new Date(2026, 10, 8, 12), new Date(2026, 10, 4, 12), new Date(2027, 0, 28, 12)]) {
      expect(notificationUpdate(enabled(), date)).toBeNull()
    }
    const sessions: AppState['sessions'][string][] = [{ status: 'complete', sets: {} }, { status: 'rest', sets: {} }, { status: 'not-done', sets: {} }, { sets: { 'squat-1': { kg: 5 } } }]
    for (const session of sessions) {
      const state = enabled()
      state.sessions['2026-11-05/1'] = session
      expect(notificationUpdate(state, now)).toBeNull()
    }
    const state = enabled()
    const holiday = applyHolidays(state, previewHolidays(state, ['2026-11-05'], '2026-11-05'), '2026-11-05')
    const next = notificationUpdate(holiday, now)
    expect(next?.inbox.map((item) => item.type)).toEqual(['schedule'])
  })

  it('alerts only after saved schedule changes and does not alert merely for a workout outcome', () => {
    const state = enabled()
    state.notifications = { ...state.notifications!, workout: false }
    previewHolidays(state, ['2026-11-10'], '2026-11-05')
    expect(notificationUpdate(state, now)).toBeNull()
    state.sessions['2026-11-05/1'] = { status: 'rest', sets: {} }
    expect(notificationUpdate(state, now)).toBeNull()
    const active = applyHolidays(state, previewHolidays(state, ['2026-11-10'], '2026-11-05'), '2026-11-05')
    const next = notificationUpdate(active, now)
    expect(next?.inbox).toMatchObject([{ type: 'schedule', message: defaultNotifications.scheduleMessage }])
    expect(notificationUpdate(active, now)).toEqual(next)
    expect(notificationUpdate({ ...active, notifications: next! }, now)).toBeNull()
  })

  it('retains the latest 30 alerts and never resends today merely after a settings change', () => {
    const state = enabled()
    state.notifications = notificationUpdate(state, now)!
    for (let index = 0; index < 35; index++) {
      state.startDate = index % 2 ? '2026-11-05' : '2026-11-06'
      state.notifications = notificationUpdate(state, now)!
    }
    expect(state.notifications.inbox).toHaveLength(30)
    expect(new Set(state.notifications.inbox.map((item) => item.id)).size).toBe(30)
    expect(stateSchema.safeParse(state).success).toBe(true)
    state.notifications.time = '09:00'
    expect(notificationUpdate(state, now)).toBeNull()
  })

  it('validates message/time limits and duplicates without rejecting older backups', () => {
    const state = enabled()
    expect(stateSchema.safeParse({ ...state, notifications: { ...state.notifications, time: '24:00' } }).success).toBe(false)
    expect(stateSchema.safeParse({ ...state, notifications: { ...state.notifications, workoutMessage: ' ' } }).success).toBe(false)
    expect(stateSchema.safeParse({ ...state, notifications: { ...state.notifications, scheduleMessage: 'x'.repeat(161) } }).success).toBe(false)
    const next = notificationUpdate(state, now)!
    expect(stateSchema.safeParse({ ...state, notifications: { ...next, inbox: [next.inbox[0], next.inbox[0]] } }).success).toBe(false)
    expect(parseBackup(createBackup(initialState()))).toEqual(initialState())
  })
})
