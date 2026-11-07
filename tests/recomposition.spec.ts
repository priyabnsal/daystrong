import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import type { AppState } from '../src/storage'

function initialState(): AppState {
  return { schemaVersion: 1, startDate: '2026-11-05', sessions: {}, daily: {} }
}
function initialBlock(): NonNullable<AppState['recomposition']> {
  return { startDate: '2026-11-06', medicalReady: false, symptomFree: false, sessions: {} }
}

async function navigate(page: Page, name: string) {
  await page.locator('nav:visible').getByRole('button', { name, exact: true }).click()
}
async function stored(page: Page): Promise<AppState> {
  return JSON.parse(await page.evaluate(() => localStorage.getItem('daystrong.state.v1')) ?? '{}')
}
async function seed(page: Page, state: AppState) {
  await page.addInitScript((data) => { if (!localStorage.getItem('daystrong.state.v1')) localStorage.setItem('daystrong.state.v1', JSON.stringify(data)) }, state)
}
test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-06T12:00:00+05:30') })
})

test('programme tabs preserve original swaps/history and isolate actual 30-day sets and notes', async ({ page }) => {
  const original = { ...initialState(), calendar: { '2026-11-05': [5, 2, 3, 4, 1, ...Array.from({ length: 79 }, (_, index) => index + 6)] } }
  original.sessions['2026-11-05/5'] = { status: 'complete', notes: 'Synthetic original note', sets: { 'squat-1': { kg: 4, reps: 8 } } }
  await seed(page, original)
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Workout 84 days', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: '30-day block', exact: true }).click()
  await expect(page.locator('h1')).toContainText('Upper Body B')
  await page.locator('.exercise summary').filter({ hasText: 'Dumbbell floor chest press' }).click()
  const kg = page.getByRole('spinbutton', { name: 'Dumbbell floor chest press set 1 kg / hand', exact: true })
  await expect(kg).toHaveValue('')
  await kg.fill('3')
  await page.getByRole('spinbutton', { name: 'Dumbbell floor chest press set 1 reps', exact: true }).fill('10')
  await page.getByRole('spinbutton', { name: 'Dumbbell floor chest press set 1 RPE', exact: true }).fill('6')
  await page.getByRole('spinbutton', { name: 'Dumbbell floor chest press set 1 RIR', exact: true }).fill('4')
  await page.getByRole('button', { name: 'Save dumbbell floor chest press sets', exact: true }).click()
  await expect(page.getByText('30-day sets saved separately. No 84-day logs changed.')).toBeVisible()
  await page.getByRole('textbox', { name: '30-day session notes', exact: true }).fill('Synthetic new-block note')
  await page.getByRole('button', { name: 'Save 30-day session notes', exact: true }).click()
  await page.getByRole('button', { name: 'Next 30-day session', exact: true }).click()
  await expect(page.getByRole('textbox', { name: '30-day session notes', exact: true })).toHaveValue('')
  await page.getByRole('button', { name: 'Previous 30-day session', exact: true }).click()
  await page.getByRole('button', { name: 'Workout 84 days', exact: true }).click()
  let state = await stored(page)
  expect(state.sessions).toEqual(original.sessions)
  expect(state.calendar).toEqual(original.calendar)
  expect(state.recomposition!.sessions['2026-11-06/1'].sets['press-1']).toEqual({ kg: 3, reps: 10, rpe: 6, rir: 4 })
  await page.reload()
  await page.getByRole('button', { name: '30-day block', exact: true }).click()
  await expect(page.getByRole('textbox', { name: '30-day session notes', exact: true })).toHaveValue('Synthetic new-block note')
  state = await stored(page)
  expect(state.startDate).toBe(original.startDate)
})

test('future previews do not invent history, complete plan downloads include every deliverable', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-05T12:00:00+05:30'))
  await page.goto('/')
  await page.getByRole('button', { name: '30-day block', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Complete', exact: true })).toBeDisabled()
  await navigate(page, 'Plan')
  await expect(page.locator('.block-calendar > div')).toHaveCount(30)
  await expect(page.locator('.block-calendar > div').first()).toContainText('Upper Body B')
  await expect(page.locator('.block-calendar > div').last()).toContainText('Dec 5')
  await expect(page.getByRole('checkbox', { name: /I have had appropriate medical review/ })).not.toBeChecked()
  const waiting = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download complete 30-day plan', exact: true }).click()
  const download = await waiting
  const path = await download.path()
  expect(path).not.toBeNull()
  if (!path) throw new Error('The complete-plan download is unavailable.')
  const report = await readFile(path, 'utf8')
  for (const title of ['1. Complete calendar', '2. Every training-day prescription', '3. Progressive overload', '4. Weekly muscle-group volume', '5. Vegetarian protein guide', '6. Daily tracker', '7. Day 1 vs Day 30 assessment', '8. Changes from the original']) expect(report).toContain(title)
  expect(report).toContain('Day 30:')
  expect((await stored(page)).recomposition!.sessions).toEqual({})
  expect((await stored(page)).daily).toEqual({})
  await navigate(page, 'Progress')
  await expect(page.getByRole('region', { name: 'Day 1 versus Day 30 assessment' })).toContainText('Not due')
  await page.setViewportSize({ width: 320, height: 800 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('recovery/symptom tracking clears readiness without rewriting recorded dose or original history', async ({ page }) => {
  const state = { ...initialState(), activeProgramme: '30' as const, recomposition: { ...initialBlock(), medicalReady: true, symptomFree: true } }
  state.recomposition.sessions['2026-11-06/1'] = { stage: 'controlled', sets: {} }
  await seed(page, state)
  await page.goto('/')
  await page.getByRole('spinbutton', { name: 'Muscle soreness (0-10)', exact: true }).fill('3')
  await page.getByRole('spinbutton', { name: 'Pain (0-10)', exact: true }).fill('1')
  await page.getByRole('checkbox', { name: /Unusual breathlessness, leg fatigue/ }).check()
  await page.getByRole('button', { name: 'Save private check-in', exact: true }).click()
  await expect(page.getByText('Check-in saved on this device.')).toBeVisible()
  const saved = await stored(page)
  expect(saved.recomposition).toMatchObject({ medicalReady: false, symptomFree: false })
  expect(saved.recomposition!.sessions['2026-11-06/1'].stage).toBe('controlled')
  expect(saved.daily['2026-11-06']).toMatchObject({ pain: 1, soreness: 3, unusualSymptoms: true })
  expect(saved.sessions).toEqual({})
  await navigate(page, 'Plan')
  await expect(page.getByRole('checkbox', { name: /I have had appropriate medical review/ })).not.toBeChecked()
  await page.getByRole('button', { name: 'Switch to dark mode', exact: true }).click()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('measurement assessment and both programmes work offline with import editor remounting', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-05T12:00:00+05:30'))
  const state: AppState = { ...initialState(), activeProgramme: '30', recomposition: initialBlock(), daily: { '2026-11-06': { weight: 65, waist: 36, hips: 39 }, '2026-12-05': { weight: 64.5, waist: 35.5, hips: 39.5 } } }
  await seed(page, state)
  await page.goto('/')
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload()
  await page.context().setOffline(true)
  await page.reload()
  await navigate(page, 'Progress')
  const assessment = page.getByRole('region', { name: 'Day 1 versus Day 30 assessment' })
  await expect(assessment).toContainText('65.0 kg')
  await expect(assessment).toContainText('64.5 kg')
  await expect(assessment).toContainText('36.0 in')
  await page.getByRole('button', { name: 'Workout 84 days', exact: true }).click()
  await expect(page.locator('h1')).toHaveText('Stronger than a number.')
  await page.getByRole('button', { name: '30-day block', exact: true }).click()
  await navigate(page, 'Today')
  await page.getByRole('button', { name: 'Settings and backup', exact: true }).click()
  const imported = { ...state, daily: { '2026-12-05': { waist: 34, hips: 40 } } }
  page.once('dialog', (dialog) => dialog.accept())
  await page.locator('input[type=file]').setInputFiles({ name: 'new-block.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ app: 'DayStrong', exportedAt: '2026-12-05T06:30:00Z', state: imported })) })
  await expect(page.getByText('Backup imported. Data is saved on this device.')).toBeVisible()
  await page.getByRole('button', { name: 'Close dialog', exact: true }).click()
  await expect(page.getByRole('spinbutton', { name: 'Waist, widest (in)', exact: true })).toHaveValue('34')
  await expect(page.getByRole('spinbutton', { name: 'Hips, widest (in)', exact: true })).toHaveValue('40')
})

test('adapted follow-alongs retain current dose in the player and never complete training', async ({ page }) => {
  await page.route('https://www.youtube-nocookie.com/**', (route) => route.fulfill({ contentType: 'text/html', body: '<html><body>Playback consent test</body></html>' }))
  await page.goto('/')
  await page.getByRole('button', { name: '30-day block', exact: true }).click()
  const before = await stored(page)
  const follow = page.getByRole('region', { name: 'Session follow-along video', exact: true })
  await expect(follow).toContainText('Skip shoulder presses')
  await expect(follow).toContainText('not an exact match')
  await follow.getByRole('button', { name: /^Play / }).click()
  const guide = page.getByRole('region', { name: 'Adapted follow-along instructions', exact: true })
  await expect(guide).toContainText('Upper Body B')
  await expect(guide).toContainText('not as a second workout')
  await expect(page.locator('iframe')).toHaveCount(0)
  await guide.locator('summary').click()
  await expect(guide).toContainText('Dumbbell floor chest press: 2 x 8-12; rest 120 sec; RPE 6-7')
  await page.getByRole('button', { name: 'Load video', exact: true }).click()
  await expect(page.locator('iframe')).toHaveAttribute('src', /\/embed\/tczVC2rRO7U\?/)
  await page.getByRole('button', { name: 'Close dialog', exact: true }).click()
  expect(await stored(page)).toEqual(before)
  await page.getByRole('button', { name: 'Next 30-day session', exact: true }).click()
  await expect(follow).toContainText('Optional gentle recovery')
  await page.getByRole('button', { name: 'Next 30-day session', exact: true }).click()
  await expect(follow).toHaveCount(0)
  for (let day = 4; day <= 6; day++) await page.getByRole('button', { name: 'Next 30-day session', exact: true }).click()
  await expect(follow).toContainText('growwithjo')
  await expect(follow).toContainText('10-15 minutes')
  await expect(follow).toContainText('does not contain or replace this core card')
  await page.setViewportSize({ width: 320, height: 800 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
