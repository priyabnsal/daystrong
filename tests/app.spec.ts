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
