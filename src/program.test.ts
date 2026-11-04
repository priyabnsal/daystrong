import { describe, expect, it } from 'vitest'
import { addDays, dayDifference, localDate, schedule, strengthCard, todayIndex, videoById } from './program'

describe('device-local dates and weekday-preserving programme', () => {
  it('uses the device calendar day, including just after local midnight', () => {
    const localMidnight = new Date(2026, 10, 5, 0, 5)
    expect(localDate(localMidnight)).toBe('2026-11-05')
    expect(todayIndex('2026-11-05', '2026-11-04')).toBe(0)
    expect(todayIndex('2026-11-05', '2027-01-27')).toBe(83)
    expect(todayIndex('2026-11-05', '2027-02-01')).toBe(83)
  })

  it('preserves weekdays after changing the start date and supplies every scheduled video', () => {
    for (const start of ['2026-11-05', '2026-11-09', '2027-03-14']) {
      const days = schedule(start)
      expect(days).toHaveLength(84)
      for (let week = 1; week <= 12; week++) {
        const block = days.filter((day) => day.training_week === week)
        expect(block.filter((day) => day.ids.length && !day.optional)).toHaveLength(5)
        expect(block.filter((day) => day.weekday === 'Sunday' && !day.ids.length)).toHaveLength(1)
        expect(block.filter((day) => day.weekday === 'Saturday' && day.optional)).toHaveLength(1)
      }
      for (const day of days) {
        expect(day.date).toBe(addDays(start, day.day - 1))
        for (const id of day.ids) expect(videoById.has(id)).toBe(true)
        if (day.weekday === 'Monday') expect(day.session).toBe('Full body: lower emphasis')
      }
    }
  })

  it('handles month/leap-year boundaries without timestamp/DST drift', () => {
    expect(addDays('2028-02-28', 2)).toBe('2028-03-01')
    expect(dayDifference('2026-03-07', '2026-03-10')).toBe(3)
    expect(() => schedule('2026-02-30')).toThrow('valid start date')
  })
})

describe('adapted strength prescriptions', () => {
  it('keeps Monday upper sets light and halves planned deload volume', () => {
    const days = schedule('2026-11-05')
    for (const day of days.filter((entry) => entry.weekday === 'Monday')) {
      const upper = strengthCard(day).filter((exercise) => ['row', 'press'].includes(exercise.id))
      expect(upper).toHaveLength(2)
      expect(upper.every((exercise) => exercise.sets === 1 && exercise.rpe.includes('At most 5'))).toBe(true)
    }
    const normal = strengthCard(days.find((day) => day.weekday === 'Wednesday' && day.training_week === 7)!)
    const deload = strengthCard(days.find((day) => day.weekday === 'Wednesday' && day.training_week === 8)!)
    for (const exercise of deload) {
      expect(exercise.sets).toBe(Math.max(1, Math.floor(normal.find((item) => item.id === exercise.id)!.sets / 2)))
    }
  })

  it('keeps distinct raise variations in separate log entries', () => {
    const days = schedule('2026-11-05')
    const first = strengthCard(days.find((day) => day.weekday === 'Tuesday' && day.training_week === 1)!)
    const second = strengthCard(days.find((day) => day.weekday === 'Tuesday' && day.training_week === 2)!)
    expect(first.some((exercise) => exercise.id === 'reardelt')).toBe(true)
    expect(second.some((exercise) => exercise.id === 'lateral')).toBe(true)
  })
})
