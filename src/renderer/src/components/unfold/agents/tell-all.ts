import { create } from 'zustand'
import { errorMessage } from '#shared/errors/error-message'
import { readPrefersReducedMotion } from '@/hooks/theme/usePrefersReducedMotion'
import { askUnfold } from '../connection/unfold-client'
import { readAnswer } from '../connection/use-unfold-answer'

const REACH_MS = 800
const TOLD_SHOWN_MS = 6_000
const EASING = 'cubic-bezier(0.2, 0.5, 0.4, 1)'

type TellAll = {
  draft: string
  busy: boolean
  problem: string
  /** What became of the last words. */
  told: { count: number; said: string } | null
}

const START: TellAll = { draft: '', busy: false, problem: '', told: null }

type All = {
  byProject: Readonly<Record<string, TellAll>>
  /** Work Items whose agents just got the words. */
  reached: ReadonlySet<string>
  /** How many words the projects keep that the person did not look at under Context. */
  unseen: number
}

const useAll = create<All>(() => ({ byProject: {}, reached: new Set(), unseen: 0 }))

const keep = (projectId: string, change: Partial<TellAll>): void =>
  useAll.setState(({ byProject }) => ({
    byProject: { ...byProject, [projectId]: { ...(byProject[projectId] ?? START), ...change } }
  }))

export const useTellAll = (projectId: string): TellAll =>
  useAll(({ byProject }) => byProject[projectId] ?? START)

export const useJustReached = (workItemId: string): boolean =>
  useAll(({ reached }) => reached.has(workItemId))

export const useUnseenWords = (): number => useAll(({ unseen }) => unseen)

export const seeWords = (): void => useAll.setState({ unseen: 0 })

export const writeToAll = (projectId: string, draft: string): void =>
  keep(projectId, { draft, problem: '' })

/** Says it once: every agent of the project at work gets it, and the project keeps it for the next ones. */
export async function tellEveryAgent(projectId: string, from: HTMLElement | null): Promise<void> {
  const { draft, busy } = useAll.getState().byProject[projectId] ?? START
  const text = draft.trim()
  if (!text || busy) {
    return
  }
  keep(projectId, { draft: '', busy: true, problem: '', told: null })
  try {
    const { told, said } = await askUnfold('project-tell', { id: projectId, text })
    keep(projectId, { busy: false, told: { count: told.length, said } })
    passWave(from, told)
    useAll.setState(({ unseen }) => ({ unseen: unseen + 1 }))
    await readAnswer('project', { id: projectId }).catch(() => undefined)
  } catch (error) {
    const { draft: since } = useAll.getState().byProject[projectId] ?? START
    keep(projectId, { busy: false, problem: errorMessage(error), draft: since || text })
  }
}

function reach(id: string): void {
  useAll.setState(({ reached }) => ({ reached: new Set(reached).add(id) }))
  setTimeout(
    () =>
      useAll.setState(({ reached }) => {
        const left = new Set(reached)
        left.delete(id)
        return { reached: left }
      }),
    TOLD_SHOWN_MS
  )
}

const middleOf = ({ left, top, width, height }: DOMRect): { x: number; y: number } => ({
  x: left + width / 2,
  y: top + height / 2
})

/** A ring leaves the button and passes the panel; each agent it reaches has the words. */
function passWave(from: HTMLElement | null, told: readonly string[]): void {
  const panel = from?.closest<HTMLElement>('[data-tell-all-panel]')
  if (!from || !panel || readPrefersReducedMotion()) {
    told.forEach(reach)
    return
  }
  const start = middleOf(from.getBoundingClientRect())
  const box = panel.getBoundingClientRect()
  const radius = Math.hypot(box.width, box.height)
  drawRing(box, start, radius)
  for (const id of told) {
    const row = panel.querySelector<HTMLElement>(`[data-unfold-work="${CSS.escape(id)}"]`)
    const at = row ? middleOf(row.getBoundingClientRect()) : start
    const delay = (Math.hypot(at.x - start.x, at.y - start.y) / radius) * REACH_MS
    row?.animate([{}, { transform: 'translateX(-6px)' }, {}], {
      duration: 420,
      delay,
      easing: EASING
    })
    setTimeout(() => reach(id), delay)
  }
}

function drawRing(box: DOMRect, start: { x: number; y: number }, radius: number): void {
  const window = document.createElement('div')
  window.setAttribute('aria-hidden', 'true')
  window.className = 'pointer-events-none fixed z-40 overflow-hidden'
  window.style.cssText = `left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px;`
  const ring = document.createElement('span')
  ring.className =
    'absolute rounded-full border border-foreground/50 bg-[radial-gradient(circle,transparent_60%,color-mix(in_srgb,var(--foreground)_8%,transparent))]'
  ring.style.cssText = `left:${start.x - box.left - radius}px;top:${start.y - box.top - radius}px;width:${radius * 2}px;height:${radius * 2}px;`
  window.append(ring)
  document.body.append(window)
  const flight = ring.animate(
    [
      { transform: 'scale(0.02)', opacity: 0.9 },
      { transform: 'scale(1)', opacity: 0 }
    ],
    { duration: REACH_MS, easing: 'linear' }
  )
  void flight.finished.catch(() => undefined).finally(() => window.remove())
}
