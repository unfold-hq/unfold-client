// Walks through the projects of the app as somebody who opens it for the first time.

import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  expect,
  type ElectronApplication,
  type Locator,
  type Page
} from '@stablyai/playwright-test'
import { test as base } from '../desktop/electron-fixtures/orca-app'
import { project, standInForUnfold, ticket, work } from './unfold-stand-in'

const WEBSHOP = project('webshop', 'Webshop', {
  lists: {
    Backlog: [
      ticket('WEB-1', 'Totals are a cent off'),
      ticket('WEB-2', 'Search misses words with an accent', {
        ready: 'missing',
        missing: ['when it is done']
      })
    ],
    Support: [ticket('SUP-1', 'Reset a password by mail')]
  },
  working: [work('w-1', 'Filter on several values')],
  brief: 'A shop that sells to businesses.',
  repositories: ['example/webshop']
})
const PRICE_LIST = project('price-list', 'Price list', {
  lists: { Prices: [ticket('PRI-1', 'Round prices up')] }
})
const PROJECTS = [WEBSHOP, PRICE_LIST]

const test = base.extend<{ folders: { code: (name: string) => string; plain: string } }>({
  seedTestRepo: false,
  // Playwright reads the fixtures a callback needs from its first argument.
  folders: async ({ registerPostElectronShutdownCleanup }, provideFixture) => {
    const root = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'unfold-walk-')))
    registerPostElectronShutdownCleanup(async () => rmSync(root, { recursive: true, force: true }))
    const plain = path.join(root, 'holiday-photos')
    mkdirSync(plain)
    writeFileSync(path.join(plain, 'beach.txt'), 'a beach')
    await provideFixture({
      plain,
      code: (name) => {
        const folder = path.join(root, name)
        mkdirSync(folder)
        writeFileSync(path.join(folder, 'README.md'), `# ${name}\n`)
        const git = (...args: string[]) => execFileSync('git', args, { cwd: folder, stdio: 'pipe' })
        git('init', '--initial-branch=main')
        git('add', 'README.md')
        git('-c', 'user.name=Walk', '-c', 'user.email=walk@example.com', 'commit', '-m', 'start')
        return folder
      }
    })
  }
})

const projectSwitcher = (page: Page): Locator => page.locator('[data-project-switcher]')

async function openProjects(page: Page): Promise<void> {
  const switcher = projectSwitcher(page)
  if ((await switcher.getAttribute('aria-expanded')) === 'false') {
    await switcher.click()
  }
  await expect(page.locator('[data-project-list]')).toBeVisible()
}

const row = (page: Page, name: string): Locator =>
  page.locator('[data-project-row]').filter({ hasText: name })

async function picksInFolderWindow(app: ElectronApplication, folder: string): Promise<void> {
  await app.evaluate(({ dialog }, picked) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [picked] })
  }, folder)
}

const inProject = (page: Page, name: string): Locator =>
  page.getByRole('button', { name: `In ${name}`, pressed: true })

// A shell names its own tab, so the name of a terminal differs per computer.
const closeTerminal = (page: Page): Locator => page.getByRole('button', { name: /^Close tab ./ })

const terminalsOnLeft = (page: Page): Locator =>
  page.locator('[data-project-sessions]').getByRole('button', { name: /, Terminal, / })

async function choosesFolderOf(
  app: ElectronApplication,
  page: Page,
  name: string,
  folder: string
): Promise<void> {
  await picksInFolderWindow(app, folder)
  await openProjects(page)
  await row(page, name).click()
  await page.getByRole('button', { name: 'Choose its folder' }).first().click()
  await expect(inProject(page, name)).toBeVisible()
}

async function openRight(page: Page, tab: 'Work' | 'Tickets' | 'Context'): Promise<void> {
  await page.getByRole('button', { name: tab, exact: true }).click()
}

test('a first start says what to do, and signing in puts the projects on the left', async ({
  electronApp,
  orcaPage: page
}) => {
  const unfold = await standInForUnfold(electronApp, page, PROJECTS, { signedIn: false })
  await expect(page.getByText('Sign in to Unfold and your projects stand here.')).toBeVisible()
  await openRight(page, 'Tickets')
  await page.getByRole('button', { name: 'Sign in to Unfold' }).first().click()
  await unfold.signsIn()
  await openProjects(page)
  await expect(row(page, 'Webshop')).toBeVisible()
  await expect(row(page, 'Price list')).toBeVisible()
})

test('a project can be read before its code is on this computer', async ({
  electronApp,
  orcaPage: page
}) => {
  await standInForUnfold(electronApp, page, PROJECTS)
  await openProjects(page)
  await row(page, 'Webshop').click()
  await expect(page.locator('[data-project-sessions]').getByText('example/webshop')).toBeVisible()
  await openRight(page, 'Work')
  await expect(page.getByText('Filter on several values')).toBeVisible()
  await openRight(page, 'Tickets')
  await expect(page.getByText('Totals are a cent off')).toBeVisible()
  await expect(page.getByText('Reset a password by mail')).toBeVisible()
  await openRight(page, 'Context')
  await expect(page.getByText('A shop that sells to businesses.')).toBeVisible()
  await openProjects(page)
  await row(page, 'Price list').click()
  await openRight(page, 'Tickets')
  await expect(page.getByText('Round prices up')).toBeVisible()
  await expect(page.getByText('Totals are a cent off')).toBeHidden()
})

test('choosing a folder makes it the code of that project, without another question', async ({
  electronApp,
  orcaPage: page,
  folders
}) => {
  await standInForUnfold(electronApp, page, PROJECTS)
  await choosesFolderOf(electronApp, page, 'Webshop', folders.code('shop-code'))
  await expect(page.getByRole('button', { name: 'Choose its folder' })).toHaveCount(0)
  await expect(projectSwitcher(page)).toContainText('Webshop')
  await openProjects(page)
  await expect(page.locator('[data-project-row]')).toHaveCount(2)
  await openRight(page, 'Tickets')
  await expect(page.getByText('Totals are a cent off')).toBeVisible()
})

test('a folder that is in no project says so and asks nothing', async ({
  electronApp,
  orcaPage: page,
  folders
}) => {
  await standInForUnfold(electronApp, page, PROJECTS)
  await picksInFolderWindow(electronApp, folders.plain)
  await page.getByRole('button', { name: 'Add project', exact: true }).first().click()
  await page
    .getByRole('menuitem', { name: /folder/i })
    .first()
    .click()
  await page.getByRole('button', { name: 'Open as Folder' }).click()
  await expect(projectSwitcher(page)).toContainText('holiday-photos')
  await openRight(page, 'Tickets')
  await expect(page.getByText('holiday-photos is not in Unfold')).toBeVisible()
})

test('the cross takes a terminal away on the left too', async ({
  electronApp,
  orcaPage: page,
  folders
}) => {
  await standInForUnfold(electronApp, page, PROJECTS)
  await choosesFolderOf(electronApp, page, 'Webshop', folders.code('shop-code'))
  await page.locator('[data-start-page-open="terminal"]').click()
  await expect(terminalsOnLeft(page)).toHaveCount(1)
  await expect(projectSwitcher(page)).toContainText('Webshop')
  await closeTerminal(page).click()
  await expect(terminalsOnLeft(page)).toHaveCount(0)
  await expect(page.getByText('No sessions in this project yet.')).toBeVisible()
  await expect(projectSwitcher(page)).toContainText('Webshop')
})

test('every project keeps what was open in it', async ({
  electronApp,
  orcaPage: page,
  folders
}) => {
  await standInForUnfold(electronApp, page, PROJECTS)
  await choosesFolderOf(electronApp, page, 'Price list', folders.code('prices-code'))
  await choosesFolderOf(electronApp, page, 'Webshop', folders.code('shop-code'))
  await page.locator('[data-start-page-open="terminal"]').click()
  const terminal = closeTerminal(page)
  await expect(terminal).toBeVisible()
  const sessions = page.locator('[data-project-sessions]')
  const search = sessions.getByRole('button', { name: 'Search chats' })
  await search.click()
  const field = sessions.getByRole('searchbox')
  await field.fill('no-matching-session')
  await expect(sessions.getByText('No matching chats')).toBeVisible()
  await field.press('Escape')
  await expect(search).toBeFocused()
  await sessions.getByRole('button', { name: 'Activity' }).click()
  const activity = page.getByRole('dialog').filter({ hasText: 'Activity' })
  await expect(activity).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(activity).toBeHidden()
  await expect(terminal).toBeVisible()
  await openProjects(page)
  await row(page, 'Price list').click()
  await expect(terminal).toBeHidden()
  await expect(inProject(page, 'Price list')).toBeVisible()
  await openProjects(page)
  await row(page, 'Webshop').click()
  await expect(terminal).toBeVisible()
  await expect(inProject(page, 'Webshop')).toBeHidden()
})

test('a project goes off the list and comes back', async ({
  electronApp,
  orcaPage: page,
  folders
}) => {
  await standInForUnfold(electronApp, page, PROJECTS)
  await openProjects(page)
  await row(page, 'Price list').click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Take off this list' }).click()
  await expect(row(page, 'Price list')).toHaveCount(0)
  await page.getByRole('button', { name: 'Put it back' }).click()
  await expect(row(page, 'Price list')).toBeVisible()

  await choosesFolderOf(electronApp, page, 'Webshop', folders.code('shop-code'))
  await openProjects(page)
  await row(page, 'Webshop').click({ button: 'right' })
  await page.getByRole('menuitem', { name: /Remove/ }).click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Remove/ })
    .click()
  await expect(row(page, 'Webshop')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Without a project', pressed: true })).toBeVisible()
  await page.getByRole('button', { name: '1 more in Unfold' }).click()
  await page.locator('[data-more-in-unfold]').getByRole('button', { name: 'Webshop' }).click()
  await openProjects(page)
  await expect(row(page, 'Webshop')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Choose its folder' }).first()).toBeVisible()
})

test('Tasks has the tickets of every project, and opens the project of a ticket', async ({
  electronApp,
  orcaPage: page
}) => {
  await standInForUnfold(electronApp, page, PROJECTS)
  await page.getByRole('button', { name: 'Tasks' }).first().click()
  const tasks = page.locator('[data-unfold-tasks]')
  await expect(tasks.getByText('Totals are a cent off')).toBeVisible()
  await expect(tasks.getByText('Reset a password by mail')).toBeVisible()
  await expect(tasks.getByText('Round prices up')).toBeVisible()
  await tasks.getByRole('textbox').fill('password')
  await expect(tasks.getByText('Totals are a cent off')).toBeHidden()
  await expect(tasks.getByText('Reset a password by mail')).toBeVisible()
  await tasks.getByRole('textbox').fill('')
  await tasks.getByRole('button', { name: 'Open project' }).last().click()
  await expect(projectSwitcher(page)).toContainText('Price list')
  await openRight(page, 'Tickets')
  await expect(page.getByText('Round prices up')).toBeVisible()
})

test('Tasks asks to sign in, and is there again after it', async ({
  electronApp,
  orcaPage: page
}) => {
  const unfold = await standInForUnfold(electronApp, page, PROJECTS, { signedIn: false })
  await page.getByRole('button', { name: 'Tasks' }).first().click()
  const tasks = page.locator('[data-unfold-tasks]')
  await tasks.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByText('Connect to Unfold')).toBeVisible()
  await unfold.signsIn()
  await expect(tasks.getByText('Totals are a cent off')).toBeVisible()
})

test('talking about a project works from its start page', async ({
  electronApp,
  orcaPage: page
}) => {
  await standInForUnfold(electronApp, page, PROJECTS)
  await openProjects(page)
  await row(page, 'Webshop').click()
  await openRight(page, 'Tickets')
  await page.getByRole('button', { name: 'Talk it out' }).click()
  await expect(page.getByPlaceholder('Say everything you want done, in any order.')).toBeVisible()
  await expect(page.getByText('What should we work on?')).toBeHidden()
})

test('switching servers keeps each project with its own tickets', async ({
  electronApp,
  orcaPage: page
}) => {
  const other = project('@0123456789abcdef01234567/webshop', 'Other shop', {
    lists: { Support: [ticket('WEB-1', 'A different request')] }
  })
  await standInForUnfold(electronApp, page, [WEBSHOP, other], {
    secondServer: 'https://other.example.com'
  })
  await openProjects(page)
  const list = page.locator('[data-project-list]')
  await expect(list.getByText('unfold.example.com', { exact: true })).toBeVisible()
  await expect(list.getByText('other.example.com', { exact: true })).toBeVisible()
  await row(page, 'Other shop').click()
  await openRight(page, 'Tickets')
  await expect(page.getByText('A different request')).toBeVisible()
  await openProjects(page)
  await row(page, 'Webshop').click()
  await openRight(page, 'Tickets')
  await expect(page.getByText('Totals are a cent off')).toBeVisible()
  await expect(page.getByText('A different request')).toBeHidden()
})

test('the project lead keeps questions and drafts in the selected project', async ({
  electronApp,
  orcaPage: page
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const shop = project('shop', 'Webshop')
  shop.view.goal = 'Make checkout accessible'
  shop.row.waiting = 1
  const other = project('@0123456789abcdef01234567/shop', 'Price list')
  const unfold = await standInForUnfold(electronApp, page, [shop, other], {
    secondServer: 'https://other.example.com'
  })
  const lead = page.getByRole('button', { name: 'Project lead', exact: true })
  const session = page.getByRole('region', { name: 'Project lead', exact: true })
  const composer = session.getByRole('textbox', { name: 'Ask the project lead' })
  const work = async () => {
    await session.getByRole('button', { name: 'More', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Project conversation' }).click()
  }
  await openProjects(page)
  await page.getByRole('button', { name: /My attention/ }).click()
  await page.getByRole('button', { name: 'Waiting work (1)' }).click()
  await lead.click()
  await expect(session.getByText('Webshop', { exact: true })).toBeVisible()
  await expect(session.getByText('unfold.example.com', { exact: true })).toBeVisible()
  await expect(composer).toBeFocused()
  await work()
  await composer.fill('Which checkout change goes first?')
  await composer.press('Enter')
  await expect(session.getByText('Which checkout change goes first?')).toBeVisible()
  await session.getByRole('button', { name: 'Back to project lead' }).click()
  await composer.fill('Check the checkout draft. Wacht tot mijn akkoord.')
  await session.getByRole('button', { name: 'Preview routes locally' }).click()
  const draft = session.getByRole('textbox', { name: 'Proposed message' })
  await expect(draft).toHaveValue('Check the checkout draft. Wacht tot mijn akkoord.')
  await expect(session.getByRole('button', { name: 'Send to this chat' })).toHaveCount(0)
  await draft.fill('Check the checkout draft')
  const returnDraft = session.getByRole('button', { name: 'Return to Project lead draft' })
  await expect(returnDraft).toBeDisabled()
  await session.getByRole('button', { name: 'Restore original message' }).click()
  await expect(draft).toHaveValue('Check the checkout draft. Wacht tot mijn akkoord.')
  await draft.fill('Review checkout. Wacht tot mijn akkoord.')
  await returnDraft.click()
  await expect(composer).toHaveValue('Review checkout. Wacht tot mijn akkoord.')
  await session.getByRole('button', { name: 'More', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Ask chats' }).click()
  await expect(session.getByRole('textbox', { name: 'What do you need to know?' })).toHaveValue(
    'Review checkout. Wacht tot mijn akkoord.'
  )
  await expect(session.getByRole('button', { name: 'Find related chats' })).toBeDisabled()
  await session.getByRole('button', { name: 'Manual' }).click()
  await session.getByRole('button', { name: 'Send directly to agents instead' }).click()
  await expect(session.getByRole('button', { name: /Send to selected chats/ })).toBeDisabled()
  await openProjects(page)
  await row(page, 'Price list').click()
  await lead.click()
  await expect(session.getByText('Price list', { exact: true }).first()).toBeVisible()
  await expect(session.getByText('other.example.com', { exact: true })).toBeVisible()
  await expect(composer).toHaveValue('')
  await expect(session.getByText('Which checkout change goes first?')).toHaveCount(0)
  await work()
  await composer.fill('Which price changed?')
  await composer.press('Enter')
  await expect(session.getByText('Which price changed?')).toBeVisible()
  expect(await unfold.asked('project-say')).toEqual([
    { id: shop.row.id, text: 'Which checkout change goes first?' },
    { id: other.row.id, text: 'Which price changed?' }
  ])
  await openProjects(page)
  await row(page, 'Webshop').click()
  await lead.click()
  await session.getByRole('button', { name: 'Back to project lead' }).click()
  await expect(composer).toHaveValue('Review checkout. Wacht tot mijn akkoord.')
  await session.getByRole('button', { name: 'Back to workspace' }).click()
  await lead.click()
  await expect(composer).toHaveValue('Review checkout. Wacht tot mijn akkoord.')
  await work()
  await expect(session.getByText('Which checkout change goes first?')).toBeVisible()
})
