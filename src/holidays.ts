import { addDays, dayDifference, hardGroup, isISODate, isRequired, plannedSchedule, schedule, sessionKey, shortSession } from './program'
import type { Workout } from './program'
import { hasRecordedWorkout, unavailableSchema } from './storage'
import type { AppState } from './storage'

export function calendarWeek(date: string): string {
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay()
  return addDays(date, -((weekday + 6) % 7))
}

export function holidayRange(from: string, to: string): string[] {
  if (!isISODate(from) || !isISODate(to)) throw new Error('Choose valid unavailable dates.')
  const length = dayDifference(from, to) + 1
  if (length < 1 || length > 365) throw new Error('Choose an end date on or after the start, covering no more than 365 days at a time.')
  return Array.from({ length }, (_, index) => addDays(from, index))
}

export function holidayRanges(dates: string[]): { from: string; to: string }[] {
  const ranges: { from: string; to: string }[] = []
  for (const date of [...dates].sort()) {
    const last = ranges[ranges.length - 1]
    if (last && addDays(last.to, 1) === date) last.to = date
    else ranges.push({ from: date, to: date })
  }
  return ranges
}

export function previewHolidays(state: AppState, input: unknown, today: string) {
  if (!isISODate(today)) throw new Error('Choose a valid planning date.')
  const parsed = unavailableSchema.safeParse(input)
  if (!parsed.success) throw new Error(parsed.error.issues[0].message)
  const unavailable = [...parsed.data].sort()
  if (unavailable.some((date) => date < state.startDate)) throw new Error('Unavailable dates must be on or after this programme start date.')
  const current = plannedSchedule(state)
  const baseline = schedule(state.startDate, state.calendar?.[state.startDate])
  const blocked = new Set(unavailable)
  const recorded = (day: Workout) => hasRecordedWorkout(state.sessions[sessionKey(state.startDate, day.day)])
  const locked = current.filter(recorded)
  const fixed = current.filter((day) => recorded(day) || (!isRequired(day) && day.date < today && !blocked.has(day.date)))
  const assigned = new Map(fixed.map((day) => [day.day, day.date]))
  const occupied = new Set(fixed.map((day) => day.date))
  const counts = new Map<string, number>()
  const strength = fixed.filter((day) => hardGroup(day))
  for (const day of fixed.filter(isRequired)) counts.set(calendarWeek(day.date), (counts.get(calendarWeek(day.date)) ?? 0) + 1)
  const pending = current.filter((day) => isRequired(day) && !recorded(day))
  const earliest = new Map(baseline.map((day) => [day.day, day.date]))
  let cursor = today > state.startDate ? today : state.startDate
  let scanned = 0
  for (const day of pending) {
    const originalDate = earliest.get(day.day)
    if (!originalDate) throw new Error('A pending workout has no original programme date.')
    if (cursor < originalDate) cursor = originalDate
    const group = hardGroup(day)
    while (true) {
      if (++scanned > 10000 || !isISODate(cursor)) throw new Error('A suitable plan could not be found within 10,000 planning days. Shorten the holiday range and review again.')
      const sunday = new Date(`${cursor}T12:00:00Z`).getUTCDay() === 0
      const recoveryConflict = group && strength.some((other) => hardGroup(other) === group && Math.abs(dayDifference(other.date, cursor)) < 2)
      if (!sunday && !blocked.has(cursor) && !occupied.has(cursor) && (counts.get(calendarWeek(cursor)) ?? 0) < 5 && !recoveryConflict) break
      cursor = addDays(cursor, 1)
    }
    assigned.set(day.day, cursor); occupied.add(cursor)
    const week = calendarWeek(cursor)
    counts.set(week, (counts.get(week) ?? 0) + 1)
    if (group) strength.push({ ...day, date: cursor })
    cursor = addDays(cursor, 1)
  }
  for (const day of baseline.filter((day) => !isRequired(day) && !assigned.has(day.day))) {
    if (!blocked.has(day.date) && !occupied.has(day.date)) {
      assigned.set(day.day, day.date); occupied.add(day.date)
    }
  }
  const dates = Array.from({ length: 84 }, (_, index) => assigned.get(index + 1) ?? null)
  const proposed = schedule(state.startDate, state.calendar?.[state.startDate], dates)
  const oldDates = new Map(current.map((day) => [day.day, day.date]))
  const changes = baseline.flatMap((day) => {
    const from = oldDates.get(day.day) ?? null
    const to = dates[day.day - 1]
    return from === to ? [] : [{ session: day.day, name: shortSession(day), required: isRequired(day), from, to }]
  })
  return {
    dates, unavailable, changes, recorded: locked.length,
    recordedUnavailable: locked.filter((day) => blocked.has(day.date)).length,
    overdue: pending.filter((day) => day.date < today).length,
    originalEnd: baseline[baseline.length - 1].date,
    previousEnd: current[current.length - 1].date,
    end: proposed[proposed.length - 1].date,
    firstPending: pending.length ? assigned.get(pending[0].day) : undefined,
  }
}

export type HolidayPreview = ReturnType<typeof previewHolidays>

export function applyHolidays(state: AppState, preview: HolidayPreview, today: string): AppState {
  const latest = previewHolidays(state, preview.unavailable, today)
  if (JSON.stringify(latest) !== JSON.stringify(preview)) throw new Error('The calendar or workout history changed. Review the updated plan before confirming.')
  return { ...state, flexible: { ...state.flexible, [state.startDate]: { dates: latest.dates, unavailable: latest.unavailable } } }
}
