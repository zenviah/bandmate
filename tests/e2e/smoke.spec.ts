import {
  _electron as electron,
  expect,
  test,
  type ElectronApplication,
  type Page
} from '@playwright/test'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

// Drives the real app: create a project, add a member with two roles, a song with a file and a
// weekly event, roster the member on two roles for a date, add the song and notes, then close and
// reopen the project to prove everything was saved to the .bandmate file.
//
// By default this runs the built app (`npm run test:e2e` builds first). Set
// BANDMATE_E2E_EXECUTABLE to a packaged binary (e.g. dist/linux-unpacked/bandmate) to test that.

const root = resolve(__dirname, '../..')
const screenshotDir = join(root, 'test-results', 'screens')
const workDir = mkdtempSync(join(tmpdir(), 'bandmate-e2e-'))
const projectFile = join(workDir, 'Grace Church.bandmate')
const chartFile = join(workDir, 'grace-chart.txt')
const savedCopy = join(workDir, 'saved-copy.txt')
const CHART_TEXT = 'G  C  G  D\nAmazing grace, how sweet the sound'

let app: ElectronApplication
let page: Page

async function shot(name: string): Promise<void> {
  await page.screenshot({ path: join(screenshotDir, `${name}.png`), fullPage: true })
}

test.beforeAll(async () => {
  mkdirSync(screenshotDir, { recursive: true })
  writeFileSync(chartFile, CHART_TEXT)

  // A throwaway settings folder, and never the dev server: always the built renderer.
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      (entry): entry is [string, string] =>
        entry[1] !== undefined && entry[0] !== 'ELECTRON_RENDERER_URL'
    )
  )
  env.BANDMATE_USER_DATA_DIR = join(workDir, 'user-data')
  const executablePath = process.env.BANDMATE_E2E_EXECUTABLE
  app = executablePath
    ? await electron.launch({ executablePath: resolve(executablePath), env })
    : await electron.launch({ args: [root], cwd: root, env })
  page = await app.firstWindow()
  await page.setViewportSize({ width: 1280, height: 840 })

  // Native dialogs and the OS "open file" can't be clicked through, so stub them in the main process.
  await app.evaluate(
    ({ dialog, shell }, paths) => {
      dialog.showSaveDialog = (async (...args: unknown[]) => {
        const options = args[args.length - 1] as { title?: string }
        const filePath = options.title?.includes('attachment') ? paths.savedCopy : paths.projectFile
        return { canceled: false, filePath }
      }) as typeof dialog.showSaveDialog
      shell.openPath = (async (opened: string) => {
        ;(globalThis as Record<string, unknown>).__openedPath = opened
        return ''
      }) as typeof shell.openPath
    },
    { projectFile, savedCopy }
  )
})

test.afterAll(async () => {
  await app?.close()
  rmSync(workDir, { recursive: true, force: true })
})

test('plan a date end to end and find it again after reopening', async () => {
  // Start screen → new project
  await expect(page.getByRole('heading', { name: 'Bandmate' })).toBeVisible()
  await shot('01-start')
  await page.getByRole('button', { name: 'New project' }).click()
  await page.getByLabel('Project name').fill('Grace Church')
  await page.getByRole('button', { name: 'Choose location & create' }).click()
  await expect(page.getByRole('heading', { name: 'Upcoming' })).toBeVisible()
  await expect(page.getByText('No events yet')).toBeVisible()
  expect(existsSync(projectFile)).toBe(true)

  // Members: Alice sings (4) and plays acoustic guitar (3)
  await page.getByRole('link', { name: 'Members' }).click()
  await page.getByRole('button', { name: 'Add member' }).click()
  const memberDialog = page.getByRole('dialog')
  await memberDialog.getByLabel('Name').fill('Alice')
  await memberDialog.getByLabel('Frequency').fill('2')
  await memberDialog.getByLabel('Vocals', { exact: true }).check()
  await memberDialog.getByLabel('Vocals proficiency').fill('4')
  await memberDialog.getByLabel('Acoustic Guitar', { exact: true }).check()
  await memberDialog.getByLabel('Acoustic Guitar proficiency').fill('3')
  await shot('02-member-form')
  await memberDialog.getByRole('button', { name: 'Add member' }).click()
  await expect(memberDialog).toBeHidden()
  const aliceRow = page.getByRole('row', { name: /Alice/ })
  await expect(aliceRow).toContainText('Vocals4')
  await expect(aliceRow).toContainText('Acoustic Guitar3')
  await shot('03-members')

  // Songs: Amazing Grace with lyrics and a chord chart
  await page.getByRole('link', { name: 'Songs' }).click()
  await page.getByRole('button', { name: 'New song' }).click()
  await page.getByRole('dialog').getByLabel('Title').fill('Amazing Grace')
  await page.getByRole('dialog').getByLabel('Artist / author').fill('John Newton')
  await page.getByRole('button', { name: 'Create song' }).click()
  await expect(page.getByRole('heading', { name: 'Amazing Grace' })).toBeVisible()
  await page
    .getByLabel('Lyrics')
    .fill('Amazing grace, how sweet the sound\nThat saved a wretch like me')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('Song saved')).toBeVisible()
  await page.locator('input[type="file"]').setInputFiles(chartFile)
  await expect(page.getByText('grace-chart.txt')).toBeVisible()

  await page.getByRole('button', { name: 'Open grace-chart.txt' }).click()
  await expect
    .poll(() =>
      app.evaluate(() => (globalThis as Record<string, unknown>).__openedPath as string | undefined)
    )
    .toMatch(/grace-chart\.txt$/)
  const openedPath = await app.evaluate(
    () => (globalThis as Record<string, unknown>).__openedPath as string
  )
  expect(readFileSync(openedPath, 'utf8')).toBe(CHART_TEXT)

  await page.getByRole('button', { name: 'Save a copy of grace-chart.txt' }).click()
  await expect(page.getByText('File saved')).toBeVisible()
  expect(readFileSync(savedCopy, 'utf8')).toBe(CHART_TEXT)
  await shot('04-song')

  // Events: a weekly service starting today at 10:00
  await page.getByRole('link', { name: 'Events' }).click()
  await page.getByRole('button', { name: 'New event' }).click()
  const eventDialog = page.getByRole('dialog')
  await eventDialog.getByLabel('Name').fill('Sunday Service')
  await eventDialog.getByLabel('Start time').fill('10:00')
  await expect(eventDialog.getByText(/^Weekly on /)).toBeVisible()
  await shot('05-event-form')
  await eventDialog.getByRole('button', { name: 'Create event' }).click()
  await expect(page.getByRole('heading', { name: 'Sunday Service' })).toBeVisible()
  const dateRows = page.locator('tbody tr')
  await expect(dateRows).toHaveCount(8)
  await shot('06-event')

  // The first date: Alice on Vocals + Acoustic Guitar, one song, notes
  await dateRows.first().click()
  await expect(page.getByRole('heading', { name: 'Lineup' })).toBeVisible()
  await page.getByRole('button', { name: 'Add member' }).click()
  const lineupDialog = page.getByRole('dialog')
  await lineupDialog.getByLabel('Band member').click()
  await page.getByRole('option', { name: 'Alice' }).click()
  await lineupDialog.getByLabel('Vocals (proficiency 4)').check()
  await lineupDialog.getByLabel('Acoustic Guitar (proficiency 3)').check()
  await shot('07-lineup-modal')
  await lineupDialog.getByRole('button', { name: 'Save' }).click()
  await expect(lineupDialog).toBeHidden()

  await page.getByRole('combobox', { name: 'Add a song' }).click()
  await page.getByRole('option', { name: /Amazing Grace/ }).click()
  await expect(page.getByRole('link', { name: 'Amazing Grace' })).toBeVisible()

  await page.getByLabel('Notes for this date').fill('Bring a capo. Rehearsal 8:30.')
  await page.getByRole('button', { name: 'Save notes' }).click()
  await expect(page.getByText('Notes saved')).toBeVisible()
  await shot('08-date')

  // Close and reopen from the recent list: everything is still there
  await page.getByRole('button', { name: 'Close project' }).click()
  await expect(page.getByRole('heading', { name: 'Recent projects' })).toBeVisible()
  await page.getByRole('button', { name: /Grace Church/ }).click()
  await expect(page.getByRole('heading', { name: 'Upcoming' })).toBeVisible()
  const firstDate = page.locator('tbody tr').first()
  await expect(firstDate).toContainText('Sunday Service')
  await expect(firstDate).toContainText('Alice – Vocals, Acoustic Guitar')
  await expect(firstDate).toContainText('1 song')
  await shot('09-upcoming')

  await firstDate.click()
  await expect(page.getByLabel('Notes for this date')).toHaveValue('Bring a capo. Rehearsal 8:30.')
})
