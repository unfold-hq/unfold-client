import { useEffect, useMemo, useState } from 'react'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import type { UnfoldInput } from '#shared/unfold/unfold-bridge'
import { useUnfoldFollowed, useUnfoldNow, useProjectRevision } from '../connection/use-unfold'
import { readAnswer, useKeptAnswers } from '../connection/use-unfold-answer'
import { STANDS_ALONE } from '../project-panel/unfold-project-of'
import { withoutFolder, type SidebarProject, type UnfoldProject } from './project-rows'
import { rememberedProjects, rememberProjects } from './remembered-projects'

/** As many as a person oversees; the others wait behind one line. */
const LISTED_BY_ITSELF = 8

export type ListedProjects = {
  projects: readonly SidebarProject[]
  /** The projects of Unfold that are not on the list. */
  more: readonly SidebarProject[]
}

type Asked = { key: string; input: UnfoldInput<'project-here'> }

/**
 * The projects of the app under their names in Unfold, followed by the projects of Unfold whose code
 * is not on this computer yet. Those wait until every folder is known, or one would stand twice.
 */
export function useProjectsOfUnfold(projects: readonly SidebarProject[]): ListedProjects {
  useUnfoldFollowed()
  const revision = useProjectRevision()
  const [seen] = useState(rememberedProjects)
  const signedIn = useUnfoldNow(({ state }) => state?.connection.phase === 'ready')
  const answered = useUnfoldNow(({ state }) =>
    state?.connection.phase === 'ready' && (state.projects.length || state.spaces?.length)
      ? state.projects
      : undefined
  )
  const signedOut = useUnfoldNow(
    ({ state }) => state !== null && state.connection.phase !== 'ready'
  )
  const inUnfold: readonly UnfoldProject[] | undefined = signedOut
    ? undefined
    : (answered ?? seen.projects)
  const chosen = useAppStoreKey('settings', (settings) => settings?.unfoldProjects)
  const listed = useAppStoreKey('settings', (settings) => settings?.unfoldListed)
  const question = JSON.stringify(
    signedIn
      ? projects.flatMap(({ key, heading }): Asked[] =>
          heading?.repo?.path && chosen?.[key] !== STANDS_ALONE
            ? [
                {
                  key,
                  input: {
                    path: heading.repo.path,
                    name: heading.label,
                    chosen: chosen?.[key] ?? ''
                  }
                }
              ]
            : []
        )
      : []
  )
  const asked = useMemo<readonly Asked[]>(() => JSON.parse(question), [question])
  const answers = useKeptAnswers(
    'project-here',
    asked.map(({ input }) => input)
  )
  const [asksDone, setAsksDone] = useState(false)
  const known = asksDone || seen.projects.length > 0
  useEffect(() => {
    if (!signedIn) {
      return
    }
    let left = false
    void Promise.allSettled(asked.map(({ input }) => readAnswer('project-here', input))).then(
      () => {
        if (!left) {
          setAsksDone(true)
        }
      }
    )
    return () => {
      left = true
    }
  }, [asked, signedIn, revision])
  const idByKey = useMemo(
    () => ({
      ...seen.idByKey,
      ...Object.fromEntries(
        asked.flatMap(({ key }, index) => {
          const answer = answers[index]
          return answer ? [[key, answer.id]] : []
        })
      )
    }),
    [seen, asked, answers]
  )
  useEffect(() => {
    if (asksDone && answered) {
      rememberProjects({
        projects: answered.map(({ id, name, server }) => ({ id, name, server })),
        idByKey
      })
    }
  }, [asksDone, answered, idByKey])
  return useMemo(() => {
    if (!inUnfold) {
      return { projects, more: [] }
    }
    const servers = [...new Set(inUnfold.map((row) => row.server))]
    const grouped = servers.some(Boolean)
    const named = projects.map((project) => {
      const selection = chosen?.[project.key]
      const id =
        selection === STANDS_ALONE
          ? undefined
          : selection || (grouped ? undefined : idByKey[project.key])
      const unfold = id ? inUnfold.find((one) => one.id === id) : undefined
      return unfold ? { ...project, unfold } : project
    })
    if (!known) {
      return { projects: named, more: [] }
    }
    const here = new Set(named.map(({ unfold }) => unfold?.id))
    const away = inUnfold.filter(({ id }) => !here.has(id)).map((row) => withoutFolder(row))
    const byItself = new Set(
      servers.flatMap((server) =>
        away
          .filter(({ unfold }) => unfold.server === server && listed?.[unfold.id] === undefined)
          .slice(0, LISTED_BY_ITSELF)
      )
    )
    const onList = (project: (typeof away)[number]): boolean =>
      listed?.[project.unfold.id] ?? byItself.has(project)
    const byServer = (rows: SidebarProject[]) => {
      if (!grouped) {
        return rows
      }
      return [...new Set([...servers, undefined])].flatMap((server) =>
        rows.filter((row) => row.unfold?.server === server)
      )
    }
    return {
      projects: byServer([...named, ...away.filter(onList)]),
      more: byServer(away.filter((project) => !onList(project)))
    }
  }, [projects, inUnfold, idByKey, chosen, known, listed])
}
