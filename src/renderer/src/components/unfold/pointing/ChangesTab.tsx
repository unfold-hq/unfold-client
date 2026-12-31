import { Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { useTranslate } from '@/i18n/use-translate'
import { useShallow } from '@/store/shallow'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { PanelNotice } from '../project-panel/PanelNotice'
import { askToUndo, openChangedFile, pointOut, tryChanges, undoChange } from './change-it'
import { LineCounts } from './FileChange'
import { openHelper } from './open-helper'
import {
  dropPointed,
  isUnderWay,
  keepAllOf,
  usePointed,
  type PointedChange,
  type Trial
} from './pointed-changes'
import { changesIt, StepLine, triesIt } from './StepLine'

/** What changed in this workspace by pointing: each with its words and files, and each to undo by itself. */
export function ChangesTab(): React.JSX.Element {
  const t = useTranslate()
  const worktreeId = useAppStoreKey('activeWorktreeId') ?? ''
  const changes = usePointed(
    useShallow((now) => now.changes.filter((one) => one.worktreeId === worktreeId).toReversed())
  )
  const trial = usePointed(({ trials }) => trials[worktreeId])
  if (changes.length === 0) {
    return (
      <PanelNotice title={t('unfold.pointing.none', 'Nothing changed yet')}>
        {t(
          'unfold.pointing.noneHint',
          'Open your app in a browser tab, press Point, and press what should be different.'
        )}
      </PanelNotice>
    )
  }
  const made = changes.filter(({ step }) => step === 'done')
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ul className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-1 py-2 scrollbar-sleek">
        {changes.map((change) => (
          <ChangeItem key={change.id} change={change} />
        ))}
      </ul>
      <div className="flex flex-col gap-2 border-t border-border p-2">
        {trial ? <TrialLine trial={trial} worktreeId={worktreeId} /> : null}
        <div className="flex gap-2">
          <Button size="sm" disabled={made.length === 0} onClick={() => keepAllOf(worktreeId)}>
            {made.length > 1
              ? t('unfold.pointing.keepAll', 'Keep all {{count}}', { count: made.length })
              : t('unfold.pointing.keepIt', 'Keep it')}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={made.length === 0 || (trial !== undefined && isUnderWay(trial))}
            onClick={() => tryChanges(worktreeId)}
          >
            {t('unfold.pointing.try', 'Let an agent test it')}
          </Button>
        </div>
      </div>
    </div>
  )
}

function TrialLine({ trial, worktreeId }: { trial: Trial; worktreeId: string }): React.JSX.Element {
  const t = useTranslate()
  const { step, helper, said } = trial
  const paneKey = helper?.paneKey
  return (
    <div
      role="status"
      className="flex min-w-0 items-start gap-1 rounded-lg bg-muted/60 py-1 pr-1 pl-2.5 text-xs"
    >
      <span className="flex min-h-6 min-w-0 flex-1 items-center">
        {isUnderWay(trial) ? (
          <StepLine step={step} helper={helper} doing={triesIt(helper, t)} />
        ) : (
          <span className="line-clamp-10 py-1 leading-relaxed wrap-anywhere whitespace-pre-line">
            {said || t('unfold.pointing.tested', 'Tested. Its chat says how it went.')}
          </span>
        )}
      </span>
      {paneKey ? (
        <Button variant="ghost" size="xs" onClick={() => openHelper(worktreeId, paneKey)}>
          {step === 'asks'
            ? t('unfold.pointing.answer', 'Answer')
            : t('unfold.pointing.openChat', 'Open')}
        </Button>
      ) : null}
    </div>
  )
}

function ChangeItem({ change }: { change: PointedChange }): React.JSX.Element {
  const t = useTranslate()
  const { id, words, step, helper, changes, said, problem, undoing, tangled, worktreeId } = change
  const files = changes?.files ?? []
  const paneKey = helper?.paneKey
  const undoes = step === 'done' && files.length > 0
  return (
    <li className="flex min-w-0 flex-col gap-0.5 rounded-lg px-2 py-1.5 text-xs motion-safe:animate-in motion-safe:duration-200 motion-safe:fade-in-0 motion-safe:slide-in-from-right-2 hover:bg-accent/60">
      <button
        type="button"
        onClick={() => pointOut(change)}
        title={t('unfold.pointing.where', 'Show it on the page')}
        className="cursor-pointer rounded-sm text-left text-[13px] leading-4.5 wrap-anywhere text-foreground outline-none focus-visible:ring-1 focus-visible:ring-ring"
      >
        {words}
      </button>
      <div className="flex min-h-6 min-w-0 items-start gap-1.5">
        <div className="flex min-w-0 flex-1 flex-col pt-1 leading-4 text-muted-foreground">
          <StepLine step={step} helper={helper} doing={changesIt(helper, t)} />
          {files.map((file) => (
            <span key={file.path} className="flex min-w-0 items-baseline gap-1.5">
              <button
                type="button"
                title={file.path}
                onClick={() => openChangedFile(worktreeId, file.path)}
                className="min-w-0 cursor-pointer truncate rounded-sm font-mono text-2xs outline-none hover:text-foreground hover:underline focus-visible:ring-1 focus-visible:ring-ring"
              >
                {file.path}
              </button>
              <LineCounts files={[file]} />
            </span>
          ))}
          {files.length === 0 && said ? (
            <span className="line-clamp-6 wrap-anywhere">{said}</span>
          ) : null}
          {problem ? <span className="wrap-anywhere text-destructive">{problem}</span> : null}
          {tangled ? (
            <span>{t('unfold.pointing.tangled', 'Later changes touch the same lines.')}</span>
          ) : null}
        </div>
        {undoes ? (
          <Button
            variant="ghost"
            size="xs"
            disabled={undoing}
            onClick={() => (tangled ? askToUndo(change) : undoChange(id))}
          >
            {undoing ? <LoadingSpinner className="size-3" /> : <Undo2 />}
            {tangled
              ? t('unfold.pointing.askUndo', 'Let the agent undo it')
              : t('unfold.pointing.undo', 'Undo')}
          </Button>
        ) : null}
        {paneKey && step !== 'done' ? (
          <Button variant="ghost" size="xs" onClick={() => openHelper(worktreeId, paneKey)}>
            {step === 'asks'
              ? t('unfold.pointing.answer', 'Answer')
              : t('unfold.pointing.openChat', 'Open')}
          </Button>
        ) : null}
        {step === 'failed' || step === 'nothing' ? (
          <Button variant="ghost" size="xs" onClick={() => dropPointed(id)}>
            {t('unfold.pointing.away', 'Remove')}
          </Button>
        ) : null}
      </div>
    </li>
  )
}
