// Answers the app in place of Unfold's plugin, so a walk needs no Unfold, no sign-in and no network.

import type { ElectronApplication, Page } from '@stablyai/playwright-test'
import type { UnfoldRequestName } from '../../../src/shared/unfold/unfold-bridge'
import type {
  PanelState,
  ProjectRow,
  ProjectView,
  ProjectWorkRow,
  TicketList,
  TicketRow,
  TicketView
} from '../../../src/shared/unfold/unfold-contract'

const SERVER = 'https://unfold.example.com'

export type StandInProject = {
  row: ProjectRow
  view: ProjectView
  lists: TicketList[]
}

type Installed = {
  state: PanelState
  projects: StandInProject[]
  tickets: TicketView[]
}

export type UnfoldStandIn = {
  /** The user finished signing in, wherever they did that. */
  signsIn: () => Promise<void>
  signsOut: () => Promise<void>
  /** What the app asked by that name, oldest first. */
  asked: (name: UnfoldRequestName) => Promise<unknown[]>
}

type Glue = Installed & { asked: { name: string; input: unknown }[] }

declare global {
  // A global of the app's main process, which only `var` declares.
  var unfoldStandIn: Glue | undefined
}

export function ticket(identifier: string, title: string, more: Partial<TicketRow> = {}) {
  return {
    source: 'clickup',
    id: identifier.toLowerCase(),
    identifier,
    title,
    url: `https://tracker.example.com/${identifier}`,
    ready: 'ready',
    missing: [],
    due: 0,
    at: 0,
    taken: null,
    ...more
  } satisfies TicketRow
}

export function work(id: string, title: string, more: Partial<ProjectWorkRow> = {}) {
  return {
    id,
    title,
    holder: { by: 'agents', name: '', chip: 'Building', tone: 'accent' },
    waitsFor: '',
    where: 'example/webshop',
    at: 0,
    ...more
  } satisfies ProjectWorkRow
}

export function project(
  id: string,
  name: string,
  {
    lists = {},
    working = [],
    brief = '',
    repositories = []
  }: {
    lists?: Record<string, TicketRow[]>
    working?: ProjectWorkRow[]
    brief?: string
    repositories?: string[]
  } = {}
): StandInProject {
  return {
    row: { id, name, waiting: 0 },
    lists: Object.entries(lists).map(([listName, tickets]) => ({
      id: `${id}-${listName}`,
      name: listName,
      tracker: 'ClickUp',
      tickets,
      more: false,
      problem: ''
    })),
    view: {
      id,
      name,
      page: `${SERVER}/projects/${id}`,
      goal: '',
      notes: [],
      problem: '',
      about: { brief, repositories, files: [], team: 'delivery' },
      groups:
        working.length > 0
          ? [{ key: 'working', title: 'Working', tone: 'accent', rows: working }]
          : [],
      turns: [],
      older: false,
      answering: false,
      mayTalk: true
    }
  }
}

function stateOf(projects: readonly StandInProject[], signedIn: boolean): PanelState {
  return {
    connection: signedIn
      ? { phase: 'ready', server: SERVER, user: 'You', demo: false }
      : { phase: 'signed-out', server: SERVER, error: '' },
    suggestedServer: SERVER,
    board: signedIn ? { groups: [], needs: 0, review: 0, running: 0, here: null } : null,
    projects: signedIn ? projects.map(({ row }) => row) : [],
    problem: '',
    asked: null
  }
}

export async function standInForUnfold(
  electronApp: ElectronApplication,
  page: Page,
  projects: readonly StandInProject[],
  { signedIn = true, secondServer }: { signedIn?: boolean; secondServer?: string } = {}
): Promise<UnfoldStandIn> {
  // The real plugin answers first, so that its own state can't arrive after the stand-in's.
  await page.evaluate(() => window.api.unfold?.request({ name: 'state', input: undefined }))
  await electronApp.evaluate(
    ({ ipcMain, BrowserWindow }, installed: Installed) => {
      const glue: Glue = { ...installed, asked: [] }
      globalThis.unfoldStandIn = glue
      const idIn = (input: unknown): string =>
        typeof input === 'object' && input && 'id' in input ? String(input.id) : ''
      const chosenIn = (input: unknown): string =>
        typeof input === 'object' && input && 'chosen' in input ? String(input.chosen) : ''
      const outputOf = (name: string, input: unknown): unknown => {
        const id = idIn(input)
        const known = glue.projects.find(({ row }) => row.id === id)
        switch (name) {
          case 'state':
          case 'refresh':
          case 'show':
            return glue.state
          case 'project':
            return known?.view
          case 'project-say': {
            if (!known || !input || typeof input !== 'object' || !('text' in input)) {
              return undefined
            }
            known.view.turns.push({
              id: String(known.view.turns.length),
              text: String(input.text),
              stopped: false,
              doing: '',
              parts: [{ kind: 'said', text: known.view.goal }]
            })
            return known.view
          }
          case 'project-tickets':
            return known && { lists: known.lists }
          case 'project-here':
            return {
              id: chosenIn(input),
              choices: glue.projects.map(({ row }) => ({ id: row.id, name: row.name })),
              repository: ''
            }
          case 'ticket':
            return glue.tickets.find((one) => one.id === id)
          case 'ticket-teams':
            return { teams: [{ id: 'delivery', spend: '$3.00' }], problem: '' }
          case 'start-form':
            return {
              problem: '',
              projects: glue.projects.map(({ row, view }) => ({
                id: row.id,
                name: row.name,
                repositories: view.about.repositories
              })),
              repositories: [],
              teams: [],
              suggested: { repository: '', project: '' },
              own: null
            }
          default:
            return undefined
        }
      }
      for (const channel of ['unfold:request', 'unfold:listen', 'unfold:silence']) {
        ipcMain.removeHandler(channel)
      }
      ipcMain.handle('unfold:listen', () => undefined)
      ipcMain.handle('unfold:silence', () => undefined)
      ipcMain.handle('unfold:request', (_event, asked: { name: string; input?: unknown }) => {
        glue.asked.push({ name: asked.name, input: asked.input })
        const output = outputOf(asked.name, asked.input)
        return output === undefined
          ? { ok: false, code: '', message: `The stand-in has no answer to ${asked.name}` }
          : { ok: true, output }
      })
      for (const { webContents } of BrowserWindow.getAllWindows()) {
        const send = webContents.send.bind(webContents)
        webContents.send = (channel, ...args) => {
          if (channel !== 'unfold:push') {
            send(channel, ...args)
          } else if (args[1] === 'stand-in') {
            send(channel, args[0])
          }
        }
      }
    },
    {
      state: stateOf(projects, signedIn),
      projects: [...projects],
      tickets: projects.flatMap(({ lists }) =>
        lists.flatMap(({ tickets }) =>
          tickets.map((row) => ({
            ...row,
            text: `${row.title}, as somebody wrote it down.`,
            facts: [],
            conditions: [],
            revision: '1'
          }))
        )
      )
    }
  )
  const currentState = (ready: boolean): PanelState => {
    const state = stateOf(projects, ready)
    if (!secondServer || !ready) {
      return state
    }
    return {
      ...state,
      projects: state.projects.slice(0, 1),
      spaces: [
        {
          connection: { phase: 'ready', server: secondServer, user: 'You', demo: false },
          projects: state.projects.slice(1),
          board: null,
          problem: ''
        }
      ]
    }
  }
  const becomes = (signedInNow: boolean): Promise<void> =>
    electronApp.evaluate(({ BrowserWindow }, state: PanelState) => {
      if (globalThis.unfoldStandIn) {
        globalThis.unfoldStandIn.state = state
      }
      for (const { webContents } of BrowserWindow.getAllWindows()) {
        webContents.send('unfold:push', { event: 'state', payload: state }, 'stand-in')
      }
    }, currentState(signedInNow))
  await becomes(signedIn)
  return {
    signsIn: () => becomes(true),
    signsOut: () => becomes(false),
    asked: (name) =>
      electronApp.evaluate(
        (_electron, wanted) =>
          (globalThis.unfoldStandIn?.asked ?? [])
            .filter((one) => one.name === wanted)
            .map(({ input }) => input),
        name
      )
  }
}
