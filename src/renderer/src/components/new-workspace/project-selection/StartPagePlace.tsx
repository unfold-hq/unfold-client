import { useEffect, useLayoutEffect, useMemo, useRef, type ComponentProps } from 'react'
import { FolderOpen, MessageCircle } from 'lucide-react'
import ProjectCombobox from './ProjectCombobox'
import { ProjectOptionMark } from './ProjectComboboxRow'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { useLatestHandler } from '@/lib/use-latest-handler'
import type { NewWorkspaceProjectOption } from '@/lib/workspace/creation/new-workspace-project-options'
import {
  registerStartPageProjectPicker,
  type StartPageProjectShortcut
} from '@/lib/workspace/creation/start-page-project-shortcut'
import { addFolder } from '@/components/unfold/project-sidebar/find-folder'
import { UnfoldProjectMark } from '@/components/unfold/project-sidebar/ProjectMark'
import {
  selectProject,
  useProjectSelection,
  type ListedProject
} from '@/components/unfold/project-sidebar/project-selection'

function projectOf(
  option: NewWorkspaceProjectOption | undefined,
  listed: readonly ListedProject[]
): ListedProject | undefined {
  const repoId = option?.kind === 'project' ? option.repo?.id : undefined
  return repoId === undefined ? undefined : listed.find(({ repoIds }) => repoIds.has(repoId))
}

/**
 * Where the session that is about to start belongs: the project selected on the left, or none.
 * Two choices of which one is on, so nothing here looks like it closes or removes a project.
 */
export function StartPagePlace({
  scope,
  disabled,
  chatSelected,
  onChat,
  ...picker
}: ComponentProps<typeof ProjectCombobox> & {
  scope: string
  disabled: boolean
  chatSelected: boolean
  onChat?: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const openSearchRef = useRef<(() => void) | null>(null)
  const { shown, listed } = useProjectSelection()
  const options = useMemo(
    () =>
      picker.options.map((option) => {
        const onLeft = projectOf(option, listed)
        return onLeft ? { ...option, displayName: onLeft.title } : option
      }),
    [picker.options, listed]
  )
  const ofShown = options.find(
    (option) => option.kind === 'project' && option.repo && option.repo.id === shown?.repoId
  )
  const chosen = options.find(({ id }) => id === picker.value)
  const project = chosen ?? ofShown
  const inUnfold = projectOf(project, listed)?.unfold
  const folderless = !chosen && !shown?.path ? shown?.unfold : undefined
  const chat = (): void => {
    onChat?.()
    picker.onValueSelected?.()
  }
  const choose = (id: string): void => {
    if (picker.value !== id) {
      picker.onValueChange(id)
    }
    const onLeft = projectOf(
      options.find((option) => option.id === id),
      listed
    )
    if (onLeft) {
      selectProject(onLeft.key)
    }
    picker.onValueSelected?.()
  }
  const lastChosenRef = useRef<string | null>(null)
  useEffect(() => {
    if (chatSelected) {
      lastChosenRef.current = null
    } else if (lastChosenRef.current && !options.some(({ id }) => id === lastChosenRef.current)) {
      // Its folder was just taken away: another project must not quietly take its place.
      lastChosenRef.current = null
      onChat?.()
    } else {
      lastChosenRef.current = chosen?.id ?? null
    }
  }, [chatSelected, chosen, options, onChat])
  const handleShortcut = useLatestHandler((action: StartPageProjectShortcut) => {
    // The number keys open the projects on the left, here as everywhere.
    if (disabled || typeof action === 'number') {
      return false
    }
    if (action !== 'search') {
      if (!onChat) {
        return false
      }
      chat()
    }
    if (action !== 'chat') {
      openSearchRef.current?.()
    }
    return true
  })
  useLayoutEffect(
    () => registerStartPageProjectPicker(scope, handleShortcut),
    [scope, handleShortcut]
  )
  return (
    <fieldset
      disabled={disabled}
      data-contextual-tour-target="workspace-creation-project"
      data-start-page-place=""
      className="mb-2 flex min-w-0 flex-wrap items-center justify-center gap-1.5"
    >
      {folderless ? (
        <Button
          type="button"
          variant="choice-toggle"
          size="choice"
          onClick={() => addFolder(folderless)}
        >
          <FolderOpen className="size-3.5" />
          {t('unfold.start.chooseFolder', 'Choose the folder of {{name}}', {
            name: folderless.name
          })}
        </Button>
      ) : project ? (
        <Button
          type="button"
          variant="choice-toggle"
          size="choice"
          aria-pressed={!chatSelected}
          onClick={() => choose(project.id)}
          className="max-w-72"
        >
          {inUnfold ? (
            <UnfoldProjectMark unfold={inUnfold} badgeColor={project.badgeColor} />
          ) : (
            <ProjectOptionMark option={project} />
          )}
          <span className="truncate">
            {t('unfold.start.inProject', 'In {{name}}', { name: project.displayName })}
          </span>
        </Button>
      ) : null}
      {onChat ? (
        <Button
          type="button"
          variant="choice-toggle"
          size="choice"
          aria-pressed={chatSelected}
          onClick={chat}
        >
          <MessageCircle className="size-3.5" />
          {t('unfold.start.withoutProject', 'Without a project')}
        </Button>
      ) : null}
      <ProjectCombobox
        {...picker}
        options={options}
        onValueChange={choose}
        openSearchRef={openSearchRef}
        menuTrigger={{
          chatSelected,
          label: project
            ? t('unfold.start.another', 'Another project')
            : t('unfold.start.choose', 'Choose a project'),
          shortcut: () => null,
          searchHint: null
        }}
      />
    </fieldset>
  )
}
