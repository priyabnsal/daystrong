import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import type { AppState } from '../src/storage'

async function navigate(page: Page, name: string) {
  await page.locator('nav:visible').getByRole('button', { name, exact: true }).click()
}
async function readTracker(page: Page): Promise<AppState> {
  const raw = await page.evaluate(() => localStorage.getItem('daystrong.state.v1'))
  return JSON.parse(raw ?? '{}')
}

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-05T12:00:00+05:30') })
})

test('today is correct; all three outcomes persist and rest is not completed', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.hero-body h2')).toHaveText('Mobility & core')
  await expect(page.locator('.hero-day')).toContainText('DAY 01 / 84')
  await page.getByRole('button', { name: 'Complete', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Complete', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Rest day', exact: true }).click()
  await navigate(page, 'Progress')
  await expect(page.locator('.tracker-summary')).toContainText('0 required complete')
  await expect(page.locator('.tracker-summary')).toContainText('1 rest recorded')
  await navigate(page, 'Today')
  await page.getByRole('button', { name: 'Not done', exact: true }).click()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Not done', exact: true })).toHaveAttribute('aria-pressed', 'true')
  expect((await readTracker(page)).sessions['2026-11-05/1'].status).toBe('not-done')
  expect((await readTracker(page)).sessions['2026-11-05/1'].completedAt).toBeUndefined()
  await navigate(page, 'Plan')
  await expect(page.locator('.plan-day').first()).toContainText('Not done')
})

test('calendar, strength logging, check-ins and backup import work', async ({ page }) => {
  await page.goto('/')
  await navigate(page, 'Plan')
  await page.getByRole('button', { name: /DAY 5.*Full body strength/ }).click()
  await expect(page.locator('.hero-body h2')).toHaveText('Full body strength')
  await page.locator('.exercise').first().locator('summary').click()
  await page.getByRole('spinbutton', { name: 'Goblet / suitcase squat set 1 total kg', exact: true }).fill('5')
  await page.getByRole('spinbutton', { name: 'Goblet / suitcase squat set 1 reps', exact: true }).fill('10')
  await page.getByRole('spinbutton', { name: 'Goblet / suitcase squat set 1 RPE', exact: true }).fill('7')
  await page.getByRole('button', { name: 'Save goblet / suitcase squat sets' }).click()
  await expect(page.getByText('Sets saved on this device.')).toBeVisible()
  await page.getByRole('spinbutton', { name: 'Protein (g)' }).fill('108')
  await page.getByRole('spinbutton', { name: 'Weight (kg)' }).fill('64')
  await page.getByRole('button', { name: 'Save private check-in' }).click()
  await expect(page.getByText('Check-in saved on this device.')).toBeVisible()
  const saved = await readTracker(page)
  expect(saved.sessions['2026-11-05/5'].sets['squat-1']).toEqual({ kg: 5, reps: 10, rpe: 7 })
  expect(saved.daily['2026-11-09'].protein).toBe(108)
  await page.getByRole('button', { name: 'Settings and backup' }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export backup', exact: true }).click()
  const exported = await download
  expect(exported.suggestedFilename()).toMatch(/^daystrong-backup-/)
  await page.locator('input[type=file]').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"wrong":true}') })
  await expect(page.getByText(/Not a valid DayStrong v1 backup/)).toBeVisible()
  expect((await readTracker(page)).daily['2026-11-09'].protein).toBe(108)
  page.once('dialog', (dialog) => dialog.accept())
  await page.locator('input[type=file]').setInputFiles({
    name: 'valid.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ app: 'DayStrong', exportedAt: '2026-11-05T12:00:00Z', state: { schemaVersion: 1, startDate: '2026-11-05', sessions: { '2026-11-05/1': { status: 'rest', sets: {} } }, daily: {} } })),
  })
  await expect(page.getByText('Backup imported. Data is saved on this device.')).toBeVisible()
  await page.getByRole('button', { name: 'Close dialog' }).click()
  await navigate(page, 'Today')
  await expect(page.getByRole('button', { name: 'Rest day', exact: true })).toHaveAttribute('aria-pressed', 'true')
})

test('library embeds the selected video only after consent and has no horizontal overflow', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route('https://www.youtube-nocookie.com/**', (route) => route.fulfill({ contentType: 'text/html', body: '<html><body>Embedded video test</body></html>' }))
  await page.goto('/')
  await navigate(page, 'Library')
  await page.getByRole('searchbox', { name: 'Search workouts' }).fill('Glute Workout - Dumbbell Lower Body')
  await expect(page.locator('.library-grid .video-card')).toHaveCount(1)
  await page.locator('.library-grid .video-card').click()
  await expect(page.locator('iframe')).toHaveCount(0)
  await page.getByRole('button', { name: 'Load video', exact: true }).click()
  await expect(page.locator('iframe')).toHaveAttribute('src', /youtube-nocookie\.com\/embed\/2Qd-LJNJYWA/)
  await expect(page.getByRole('link', { name: 'Open in YouTube', exact: true })).toHaveAttribute('href', 'https://www.youtube.com/watch?v=2Qd-LJNJYWA')
  await page.getByRole('button', { name: 'Close dialog' }).click()
  for (const tab of ['Today', 'Plan', 'Library', 'Progress']) {
    await navigate(page, tab)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  }
  expect(errors).toEqual([])
})

test('offline reload retains the plan and all tracker choices', async ({ page, context }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Rest day', exact: true }).click()
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload()
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Make time for you.' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Rest day', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('Offline: plan and logs available. YouTube playback needs internet.')).toBeVisible()
  await page.getByRole('button', { name: 'Not done', exact: true }).click()
  expect((await readTracker(page)).sessions['2026-11-05/1'].status).toBe('not-done')
  await context.setOffline(false)
})

test('workout guide, notes and timer preserve logs without completing a session', async ({ page }) => {
  await page.goto('/')
  await navigate(page, 'Plan')
  await page.getByRole('button', { name: /DAY 5.*Full body strength/ }).click()
  const mode = page.getByRole('region', { name: 'Workout mode' })
  await expect(mode.getByRole('heading', { name: 'Goblet / suitcase squat', exact: true })).toBeVisible()
  await expect(mode.getByRole('button', { name: 'Previous exercise' })).toBeDisabled()
  await mode.getByRole('button', { name: 'Next exercise' }).click()
  await expect(mode.getByRole('heading', { name: 'Romanian deadlift', exact: true })).toBeVisible()
  await page.getByRole('textbox', { name: 'Notes for this workout' }).fill('Controlled reps.\nUsed the lighter plates.')
  await page.getByRole('button', { name: 'Save session notes', exact: true }).click()
  await expect(page.getByText('Session notes saved on this device.')).toBeVisible()
  await page.locator('.exercise').first().locator('summary').click()
  await page.getByRole('spinbutton', { name: 'Goblet / suitcase squat set 1 reps', exact: true }).fill('10')
  await page.getByRole('button', { name: 'Save goblet / suitcase squat sets' }).click()
  const timer = mode.getByRole('group', { name: 'Rest timer', exact: true })
  const remaining = timer.getByRole('timer', { name: 'Rest remaining' })
  await timer.getByRole('button', { name: 'Start rest', exact: true }).click()
  await page.clock.fastForward(20_000)
  await expect(remaining).toHaveText('00:40')
  await timer.getByRole('button', { name: 'Pause rest', exact: true }).click()
  await page.clock.fastForward(60_000)
  await expect(remaining).toHaveText('00:40')
  await timer.getByRole('button', { name: 'Resume rest', exact: true }).click()
  await timer.getByRole('button', { name: '+30 sec', exact: true }).click()
  await navigate(page, 'Library')
  await expect(page.getByText(/Rest timer: 01:10/)).toBeVisible()
  await page.clock.fastForward(90_000)
  await expect(page.getByText('Rest complete. Continue only when ready.', { exact: true })).toBeVisible()
  await navigate(page, 'Plan')
  await page.getByRole('button', { name: /DAY 5.*Full body strength/ }).click()
  await expect(mode.getByRole('heading', { name: 'Romanian deadlift', exact: true })).toBeVisible()
  await expect(timer.getByText('Rest complete. Continue only when you feel ready.')).toBeVisible()
  expect((await readTracker(page)).sessions['2026-11-05/5']).toMatchObject({
    notes: 'Controlled reps.\nUsed the lighter plates.', focusIndex: 1, sets: { 'squat-1': { reps: 10 } },
  })
  expect((await readTracker(page)).sessions['2026-11-05/5'].status).toBeUndefined()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await navigate(page, 'Progress')
  await page.locator('.journal-list summary').click()
  await expect(page.locator('.journal-note')).toHaveText('Controlled reps.\nUsed the lighter plates.')
  await navigate(page, 'Plan')
  await page.getByRole('button', { name: /DAY 5.*Full body strength/ }).click()
  await page.reload()
  await navigate(page, 'Plan')
  await page.getByRole('button', { name: /DAY 5.*Full body strength/ }).click()
  await expect(mode.getByRole('heading', { name: 'Romanian deadlift', exact: true })).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Notes for this workout' })).toHaveValue('Controlled reps.\nUsed the lighter plates.')
  await expect(remaining).toHaveText('01:00')
})

test('video guide respects its last step and notes can be cleared or saved on rest days', async ({ page }) => {
  await page.goto('/')
  const mode = page.getByRole('region', { name: 'Workout mode' })
  await mode.getByRole('button', { name: 'Next video', exact: true }).click()
  await expect(mode.getByRole('button', { name: 'Next video', exact: true })).toBeDisabled()
  await expect(mode.getByRole('button', { name: 'Previous video', exact: true })).toBeEnabled()
  await mode.getByRole('button', { name: 'Play this video', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.locator('iframe')).toHaveCount(0)
  await page.getByRole('button', { name: 'Close dialog' }).click()
  await navigate(page, 'Plan')
  await page.getByRole('button', { name: /DAY 4.*Rest & recharge/ }).click()
  await expect(page.getByRole('region', { name: 'Workout mode' })).toHaveCount(0)
  const notes = page.getByRole('textbox', { name: 'Notes for this workout' })
  await notes.fill('Prioritised sleep.')
  await page.getByRole('button', { name: 'Save session notes', exact: true }).click()
  await navigate(page, 'Progress')
  await page.locator('.journal-list summary').click()
  await expect(page.locator('.journal-note')).toHaveText('Prioritised sleep.')
  await navigate(page, 'Plan')
  await page.getByRole('button', { name: /DAY 4.*Rest & recharge/ }).click()
  await notes.fill('')
  await page.getByRole('button', { name: 'Save session notes', exact: true }).click()
  expect((await readTracker(page)).sessions['2026-11-05/4'].notes).toBeUndefined()
})

test('session notes report failed writes rather than claiming success', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('Storage quota reached') } })
  await page.getByRole('textbox', { name: 'Notes for this workout' }).fill('Keep this draft.')
  await page.getByRole('button', { name: 'Save session notes', exact: true }).click()
  await expect(page.getByText('Notes not saved. See the storage message at the top.')).toBeVisible()
  await expect(page.getByRole('alert')).toContainText('Storage quota reached')
  await expect(page.getByRole('textbox', { name: 'Notes for this workout' })).toHaveValue('Keep this draft.')
})

test('progress shows separate side bests and recorded-only weekly averages', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('daystrong.state.v1', JSON.stringify({
    schemaVersion: 1, startDate: '2026-11-05',
    sessions: {
      '2026-11-05/5': { status: 'complete', sets: {
        'squat-1': { kg: 5, reps: 10, rpe: 7 },
        'row-1L': { kg: 5, reps: 10 }, 'row-1R': { kg: 2.5, reps: 12 },
        'sideplank-1L': { seconds: 30 },
      } },
      '2026-11-05/6': { status: 'rest', sets: {} },
    },
    daily: { '2026-11-09': { protein: 100, sleep: 8 }, '2026-11-10': { protein: 110, sleep: 6 } },
  })))
  await page.goto('/')
  await navigate(page, 'Progress')
  const weekly = page.getByRole('region', { name: 'Weekly insights', exact: true })
  await expect(weekly.locator('.insight-metrics > div').filter({ hasText: 'Required complete' })).toContainText('1 / 5')
  await expect(weekly.locator('.insight-metrics > div').filter({ hasText: 'Average protein' })).toContainText('105 g')
  await expect(weekly.locator('.insight-metrics > div').filter({ hasText: 'Average sleep' })).toContainText('7.0 h')
  await expect(weekly.locator('.insight-metrics > div').filter({ hasText: 'Average logged RPE' })).toContainText('7.0')
  const history = page.getByRole('region', { name: 'Exercise history', exact: true })
  await history.getByRole('combobox', { name: 'Exercise history selection' }).selectOption('row')
  await expect(history.locator('.recorded-bests > div').nth(0)).toContainText('5 kg / hand / 10 reps')
  await expect(history.locator('.recorded-bests > div').nth(1)).toContainText('2.5 kg / hand / 12 reps')
  await expect(history.locator('tbody tr')).toHaveCount(2)
  await history.getByRole('combobox', { name: 'Exercise history selection' }).selectOption('sideplank')
  await expect(history.locator('.recorded-bests > div').first()).toContainText('Bodyweight / 30 sec')
  await expect(history.locator('.recorded-bests > div').last()).toContainText('No comparable entry yet')
  await weekly.getByRole('combobox', { name: 'Summary week' }).selectOption('2')
  await expect(weekly.locator('.insight-metrics > div').filter({ hasText: 'Average protein' })).toContainText('-- g')
  await expect(weekly.locator('.insight-metrics > div').filter({ hasText: 'Logged set/side entries' })).toContainText('0')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
