import type { UnfoldProject } from './project-rows'

const STORAGE_KEY = 'unfold-projects-seen'

/** The list as Unfold last gave it, so it stands there before Unfold answers, or while it cannot. */
export type RememberedProjects = {
  projects: readonly UnfoldProject[]
  /** The project of Unfold that each project of the app was, by its key. */
  idByKey: Readonly<Record<string, string>>
}

const NOTHING: RememberedProjects = { projects: [], idByKey: {} }

export function rememberedProjects(): RememberedProjects {
  try {
    const value: Partial<RememberedProjects> | null = JSON.parse(
      localStorage.getItem(STORAGE_KEY) ?? 'null'
    )
    return Array.isArray(value?.projects) ? { ...NOTHING, ...value } : NOTHING
  } catch {
    return NOTHING
  }
}

export function rememberProjects(seen: RememberedProjects): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(seen))
}
