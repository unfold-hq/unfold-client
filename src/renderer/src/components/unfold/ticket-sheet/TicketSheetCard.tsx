import { useId, useRef, useState } from 'react'
import { ChevronUp, Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useTranslate } from '@/i18n/use-translate'
import type { SessionTicket } from '#shared/unfold/project-view-settings'
import { SHEET_PARTS, type TicketSheet } from '#shared/unfold/ticket-sheet'
import type { TicketList } from '#shared/unfold/unfold-contract'
import { keepList, useKeptList } from '../aside/list-choice'
import { useUnfoldAnswer } from '../connection/use-unfold-answer'
import { PanelProblem } from '../project-panel/PanelNotice'
import { EditableText } from './EditableText'
import { GoesAlongFiles } from './GoesAlongFiles'
import { useGoesAlong } from './goes-along'
import { KnownRing } from './KnownRing'
import type { OpenChat } from './open-chats'
import { makeTicketOnly, sendOff } from './send-off'
import { headingsOf, missingOf, withLine, withoutLine } from './sheet'
import { SheetPartLines } from './SheetPartLines'
import { keepSheet, readSheet } from './sheets'
import { useTicketWriting, writeTicket, type Writing } from './use-ticket-writing'
import { whyNot } from './why-not'

const THINGS_KNOWN = 3

/** The chat as a ticket, which writes along while you talk and leaves for the agents when you say so. */
export function TicketSheetCard({
  chat,
  sheet,
  linked,
  projectId,
  lists
}: {
  chat: OpenChat
  sheet: TicketSheet
  linked: SessionTicket | undefined
  projectId: string
  lists: readonly TicketList[]
}): React.JSX.Element {
  const t = useTranslate()
  const titleId = useId()
  const { sessionId } = chat
  const writing = useTicketWriting(chat)
  const along = useGoesAlong(chat, sheet.cameFrom)
  const list = useKeptList(projectId, lists) ?? lists[0]
  const change = (next: (sheet: TicketSheet) => TicketSheet): void =>
    keepSheet(sessionId, next(readSheet(sessionId)))
  const headings = headingsOf(sheet)
  // A ticket that is there already says itself when it is done.
  const missing = linked ? [] : missingOf(sheet)
  const busy = writing ? writing.state === 'writing' : sheet.upTo === ''
  return (
    <section
      aria-labelledby={titleId}
      data-unfold-sheet=""
      className="relative mx-1 flex flex-col gap-2.5 rounded-lg border border-border bg-card px-3 pt-2.5 pb-3 text-card-foreground shadow-xs"
    >
      <header className="flex flex-col gap-1">
        <div className="flex h-7 items-center gap-1 text-2xs text-muted-foreground">
          {linked ? (
            <span className="min-w-0 flex-1 truncate">
              {t('unfold.sheet.along', 'What goes along with {{ticket}}', {
                ticket: linked.identifier ?? t('unfold.sheet.theTicket', 'the ticket')
              })}
            </span>
          ) : (
            <span className="flex min-w-0 flex-1 items-center gap-1">
              {t('unfold.sheet.newIn', 'New ticket in')}
              {lists.length > 1 && list ? (
                <Select value={list.id} onValueChange={(id) => keepList(projectId, id)}>
                  <SelectTrigger size="xs" aria-label={t('unfold.sheet.list', 'List')}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {lists.map(({ id, name }) => (
                      <SelectItem key={id} value={id}>
                        {name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <span className="truncate">{list?.name}</span>
              )}
            </span>
          )}
          <Button
            variant="ghost-muted"
            size="icon-xs"
            aria-label={t('unfold.sheet.fold', 'Put it away for now')}
            title={t('unfold.sheet.fold', 'Put it away for now')}
            onClick={() => change((one) => ({ ...one, folded: true }))}
          >
            <ChevronUp />
          </Button>
        </div>
        <h3 id={titleId} className="flex flex-col text-sm leading-snug font-semibold">
          {linked ? (
            linked.title
          ) : (
            <EditableText
              text={sheet.title}
              label={t('unfold.sheet.title', 'Title')}
              placeholder={
                busy
                  ? t('unfold.sheet.reading', 'Reading your chat')
                  : t('unfold.sheet.noTitle', 'Name it')
              }
              onKeep={(title) => change((one) => ({ ...one, title, ownTitle: true }))}
            />
          )}
        </h3>
      </header>
      <WritingNote writing={writing} onAgain={() => void writeTicket(chat)} />
      {SHEET_PARTS.map((part) => (
        <SheetPartLines
          key={part}
          part={part}
          heading={headings[part]}
          lines={sheet.lines[part]}
          writtenAt={sheet.at}
          sessionId={sessionId}
          onKeep={(id, text) => change((one) => withLine(one, part, id, text))}
          onTakeOut={(id) => change((one) => withoutLine(one, part, id))}
        />
      ))}
      {busy
        ? null
        : missing
            .filter((what) => what !== 'title')
            .map((part) => (
              <MissingPart
                key={part}
                part={part}
                onKeep={(text) => change((one) => withLine(one, part, null, text))}
              />
            ))}
      {along ? (
        <GoesAlongFiles
          along={along}
          heading={t('unfold.sheet.goesAlong', 'Goes along')}
          stays={sheet.leavesFiles === true}
          onStays={(stays) => change((one) => ({ ...one, leavesFiles: stays ? true : undefined }))}
        />
      ) : null}
      <SheetFooter
        chat={chat}
        linked={linked}
        projectId={projectId}
        listId={list?.id ?? ''}
        known={THINGS_KNOWN - missing.length}
        writing={busy}
      />
    </section>
  )
}

/** What an agent still has to know, as a question with room for the answer. */
function MissingPart({
  part,
  onKeep
}: {
  part: 'why' | 'done'
  onKeep: (text: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [asks, hint] =
    part === 'done'
      ? [
          t('unfold.ticket.whenDone', 'How do we know it is done?'),
          t('unfold.ticket.whenDoneHint', 'The total matches the invoice')
        ]
      : [
          t('unfold.sheet.whatFor', 'What is it for?'),
          t('unfold.sheet.whatForHint', 'What is wrong now, or what somebody wants')
        ]
  return (
    <div className="flex flex-col gap-1">
      <h4 className="text-xs font-medium">{asks}</h4>
      <EditableText
        text=""
        label={asks}
        placeholder={hint}
        className="rounded-md border border-input px-3 py-1.5 text-xs"
        onKeep={onKeep}
      />
    </div>
  )
}

function WritingNote({
  writing,
  onAgain
}: {
  writing: Writing | null
  onAgain: () => void
}): React.JSX.Element | null {
  const t = useTranslate()
  if (writing?.state === 'by-hand') {
    return (
      <p className="text-2xs text-muted-foreground">
        {t(
          'unfold.sheet.byHand',
          'This agent can’t write along, so this starts from your first message.'
        )}
      </p>
    )
  }
  return writing?.state === 'failed' ? (
    <p role="status" className="text-xs text-muted-foreground">
      {t('unfold.sheet.failed', 'Your chat could not be written down.')}
      {writing.message ? ` ${writing.message}` : ''}{' '}
      <Button variant="link" size="inlineText" onClick={onAgain}>
        {t('unfold.sheet.again', 'Try again')}
      </Button>
    </p>
  ) : null
}

function SheetFooter({
  chat,
  linked,
  projectId,
  listId,
  known,
  writing
}: {
  chat: OpenChat
  linked: SessionTicket | undefined
  projectId: string
  listId: string
  known: number
  writing: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const [chosen, setChosen] = useState('')
  const [doing, setDoing] = useState<'ticket' | 'start' | null>(null)
  const [refused, setRefused] = useState('')
  const only = useRef<HTMLButtonElement>(null)
  const { output, problem } = useUnfoldAnswer(
    'ticket-teams',
    linked
      ? { source: linked.sourceId, id: linked.taskId, project: projectId }
      : listId
        ? { source: listId, id: '', project: projectId }
        : null
  )
  const team = output?.teams.find(({ id }) => id === chosen) ?? output?.teams[0]
  const complete = known === THINGS_KNOWN
  const leaving = { chat, projectId, listId, linked, team: team?.id ?? '' }
  const act = async (what: 'ticket' | 'start', work: () => Promise<void>): Promise<void> => {
    setDoing(what)
    setRefused('')
    setRefused(await work().then(() => '', whyNot))
    setDoing(null)
  }
  const says =
    doing === 'ticket'
      ? t('unfold.sheet.stepTicket', 'Making the ticket')
      : writing
        ? t('unfold.sheet.writingAlong', 'Writing along')
        : chat.working
          ? t('unfold.sheet.waits', 'Your agent is still working')
          : complete
            ? t('unfold.sheet.complete', 'An agent has all it needs')
            : t('unfold.sheet.known', '{{known}} of {{all}} things known', {
                known,
                all: THINGS_KNOWN
              })
  return (
    <footer className="flex flex-col gap-2 pt-1">
      {refused ? (
        <div className="-mx-2">
          <PanelProblem>{refused}</PanelProblem>
        </div>
      ) : null}
      <p role="status" className="flex items-center gap-1.5 text-2xs text-muted-foreground">
        <KnownRing known={known} of={THINGS_KNOWN} reading={writing || doing !== null} />
        {says}
      </p>
      <div className="flex flex-wrap items-center gap-1.5">
        <Button
          size="xs"
          data-unfold-start=""
          disabled={doing !== null || !team || !complete || writing || chat.working}
          onClick={() => void act('start', () => sendOff(leaving))}
        >
          {doing === 'start' ? <LoadingSpinner className="size-3" /> : <Send />}
          {t('unfold.sheet.start', 'Start agents')}
        </Button>
        {output && output.teams.length > 1 && team ? (
          <Select value={team.id} onValueChange={setChosen} disabled={doing !== null}>
            <SelectTrigger size="xs" aria-label={t('unfold.ticket.team', 'Team')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {output.teams.map(({ id }) => (
                <SelectItem key={id} value={id}>
                  {id}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
        {linked ? null : (
          <Button
            ref={only}
            variant="ghost"
            size="xs"
            disabled={doing !== null || !listId || known === 0 || writing}
            onClick={() => void act('ticket', () => makeTicketOnly(leaving, only.current))}
          >
            {t('unfold.sheet.only', 'Only the ticket')}
          </Button>
        )}
      </div>
      {team?.spend || output?.problem || problem ? (
        <p className="text-2xs text-muted-foreground">
          {team?.spend ?? (output?.problem || problem)}
        </p>
      ) : null}
    </footer>
  )
}
