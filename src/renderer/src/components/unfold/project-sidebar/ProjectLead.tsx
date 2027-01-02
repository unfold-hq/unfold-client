import type { Transfer } from './LeadLibrary'
import { openVoiceSettings } from '../../dictation/dictation-toasts'
import { LeadDialogue } from './LeadDialogue'
import { sendToChat, useLeadDialogue } from './use-lead-dialogue'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator
} from '@/components/ui/dropdown-menu'
import { LeadChatOptions } from './LeadChatOptions'
import { useConsultation } from './use-consultation'
import { useState, useRef } from 'react'
import { Compass, ArrowLeft, Ellipsis, Check } from 'lucide-react'
import { createPortal } from 'react-dom'
import { PaneHeader } from '../agents/PaneHeader'
import { leadPaneOf, useStage, putAway } from '../agents/stage'
import { showInProject } from './show-in-project'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useLeadSession } from './lead-session'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { threadRowTitle } from '../../sidebar/threads/unified/thread-list-title'
import type { UnifiedThreadActions } from '../../sidebar/threads/unified/unified-threads-store'
import { projectNameOf, type SidebarProject } from './project-rows'
import { chatPaneKeySessionId } from '#shared/agent-session/view/chat-pane-address'
import { ProjectLeadConversation, useLeadConnection } from './ProjectLeadConversation'

import type { ChatSeed } from './ChatFrom'
type Props = {
  peers: readonly SidebarProject[]
  offer?: Transfer
  setOffer: (value?: Transfer) => void
  from: (seed: ChatSeed) => void
  project: SidebarProject
  actions: UnifiedThreadActions
}

export function ProjectLead(props: Props): React.JSX.Element {
  const profile = useAppStoreKey('activeOrcaProfileId')
  const connection = useLeadConnection(props.project.unfold?.id)
  const identity = JSON.stringify([
    profile,
    props.project.key,
    props.project.unfold?.id,
    connection?.server,
    connection?.phase === 'ready' ? connection.user : null
  ])
  return (
    <LeadPanel
      scope={JSON.stringify([
        profile,
        connection?.server,
        connection?.phase === 'ready' ? connection.user : null
      ])}
      key={identity}
      identity={identity}
      {...props}
    />
  )
}
function useLead(project: SidebarProject, identity: string) {
  const t = useTranslate()
  const open = useStage((state) => state.order[0] === leadPaneOf(project.key))
  const [filter, setFilter] = useState('')
  const [draft, setDraft] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [page, setPage] = useState<'home' | 'work' | 'advanced'>('home')
  const [question, setQuestion] = useState('')
  const [receipts, setReceipts] = useState<Record<string, { message: string; previous: string }>>(
    {}
  )
  const [sending, setSending] = useState(false)
  const locked = useRef(false)
  const title = t('unfold.lead.title', 'Project lead')
  const chats = project.threads.filter(({ thread }) => !thread.plainTerminal)
  const [live, setLive] = useState(false)
  const route = useConsultation({ chats, question, selected, setSelected })
  const chat = useLeadDialogue(
    project.key,
    chats,
    route.agent,
    identity,
    project.unfold?.id,
    project
  )
  function setOpen(next: boolean) {
    if (next) {
      showInProject(project.key, leadPaneOf(project.key))
    } else {
      putAway(leadPaneOf(project.key))
    }
  }
  const waiting = chats.filter(
    ({ thread }) =>
      thread.currentAgentState === 'waiting' ||
      thread.currentAgentState === 'blocked' ||
      thread.waitingWorkers?.length
  )
  const sources = chats.filter((line) => selected.includes(line.key))
  const suggested = question.trim()
    ? chats.filter(({ thread, key }) => {
        if (selected.includes(key) || thread.saved || !chatPaneKeySessionId(thread.paneKey)) {
          return false
        }
        const name = threadRowTitle(thread, undefined, t).trim().toLocaleLowerCase()
        return name.length >= 3 && question.toLocaleLowerCase().includes(name)
      })
    : []
  const targets = new Map<string, string>()
  for (const { thread } of sources) {
    const session = chatPaneKeySessionId(thread.paneKey)
    if (session && !thread.saved) {
      targets.set(session, thread.worktree.id)
    }
  }
  async function sendQuestions(): Promise<void> {
    if (
      locked.current ||
      !question.trim() ||
      targets.size !== sources.length ||
      !targets.size ||
      Object.keys(receipts).length
    ) {
      return
    }
    locked.current = true
    setSending(true)
    await Promise.allSettled(
      [...targets].map(async ([sessionId, worktreeId]) => {
        const previous =
          sources.find(({ thread }) => chatPaneKeySessionId(thread.paneKey) === sessionId)?.thread
            .responsePreview ?? ''
        const result = await sendToChat(sessionId, worktreeId, question, t)
        setReceipts((current) => ({ ...current, [sessionId]: { message: result, previous } }))
      })
    )
    setSending(false)
    locked.current = false
  }
  const done = Object.keys(receipts).length > 0
  return {
    t,
    route,
    live,
    setLive,
    open,
    setOpen,
    filter,
    setFilter,
    draft,
    setDraft,
    selected,
    setSelected,
    page,
    setPage,
    chat,
    question,
    setQuestion,
    setReceipts,
    receipts,
    sending,
    title,
    chats,
    waiting,
    sources,
    suggested,
    targets,
    sendQuestions,
    done
  }
}
export type LeadState = ReturnType<typeof useLead>
export function LeadRow({ project }: { project: SidebarProject }) {
  const t = useTranslate()
  const open = useStage((state) => state.order[0] === leadPaneOf(project.key))
  const waiting = project.threads.filter(
    ({ thread }) =>
      thread.currentAgentState === 'waiting' ||
      thread.currentAgentState === 'blocked' ||
      thread.waitingWorkers?.length
  )
  return (
    <div className="px-2 pb-2">
      <Button
        variant={open ? 'secondary' : 'ghost'}
        size="sm"
        aria-pressed={open}
        className="w-full justify-start"
        onClick={() => {
          showInProject(project.key, leadPaneOf(project.key))
        }}
      >
        <Compass className="size-4" />
        {t('unfold.lead.title', 'Project lead')}
        {waiting.length > 0 && (
          <span className="ml-auto text-agent-question-text">{waiting.length}</span>
        )}
      </Button>
    </div>
  )
}
function LeadPanel({
  project,
  actions,
  from,
  identity,
  scope,
  peers,
  offer,
  setOffer
}: Props & { identity: string; scope: string }): React.JSX.Element | null {
  const lead = useLead(project, identity)
  const { t, route, open, setOpen, draft, setDraft, page, setPage, chat, sending, title } = lead
  const advanced = page === 'advanced'
  const home = page === 'home'
  const server = page === 'work'
  const host = useLeadSession((state) => (state.host?.key === project.key ? state.host.node : null))
  if (!open || !host) {
    return null
  }
  return createPortal(
    <>
      <PaneHeader
        title={
          home
            ? title
            : advanced
              ? t('unfold.lead.consult', 'Ask chats')
              : t('unfold.lead.project', 'Project conversation')
        }
        mark={<Compass className="size-3.5" />}
        state={
          <>
            <span>{projectNameOf(project)}</span>
            {project.unfold?.server && <span>{new URL(project.unfold.server).host}</span>}
          </>
        }
        putAwayLabel={t('unfold.guide.return', 'Back to workspace')}
        onPutAway={() => setOpen(false)}
      >
        {home ? (
          <LeadMenu lead={lead} />
        ) : (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t('unfold.guide.back', 'Back to project lead')}
            disabled={sending || route.busy}
            onClick={() => setPage('home')}
          >
            <ArrowLeft />
          </Button>
        )}
      </PaneHeader>
      {server ? (
        <ProjectLeadConversation project={project} draft={draft} setDraft={setDraft} />
      ) : home ? (
        <LeadDialogue
          chat={chat}
          exchange={{
            scope,
            project: project.key,
            offer,
            setOffer,
            others: peers
              .filter(
                (p) =>
                  p.key !== project.key &&
                  p.unfold?.server === project.unfold?.server &&
                  !!projectNameOf(p)
              )
              .map((p) => ({ key: p.key, name: projectNameOf(p)! }))
          }}
          draft={(text, managed) => {
            if (managed) {
              setDraft(draft.includes(text) ? draft : draft ? `${draft}\n\n${text}` : text)
              setPage('work')
            } else {
              setOpen(false)
              from({ sources: [], answer: text, assignment: true })
            }
          }}
          continueFrom={(turn) => {
            setOpen(false)
            from({
              question: turn.question,
              sources: turn.sources,
              answer: turn.answer,
              snippet: true
            })
          }}
          setupVoice={() => {
            setOpen(false)
            openVoiceSettings()
          }}
          count={lead.chats.length}
          provider={
            route.agent === 'codex'
              ? t('unfold.consult.codex', 'Codex')
              : t('unfold.consult.claude', 'Claude')
          }
          visit={(key: string, pane?: string) => {
            const line = lead.chats.find((row) => row.key === key)
            if (line) {
              setOpen(false)
              const target = pane
                ? [line.thread, ...(line.thread.waitingWorkers ?? [])].find(
                    (th) => th.paneKey === pane
                  )
                : (line.thread.waitingWorkers?.[0] ?? line.thread)
              if (target) {
                actions.open(target)
              }
            }
          }}
        />
      ) : (
        <LeadChatOptions
          lead={lead}
          actions={actions}
          from={() => {
            const sources = route.results.filter((row) => row.answer)
            setOpen(false)
            from({
              question: lead.question,
              sources,
              answer:
                route.answer || sources.map((row, i) => `[${i + 1}] ${row.answer}`).join('\n\n'),
              snippet: !route.direct && sources.some((row) => row.preview)
            })
          }}
        />
      )}
    </>,
    host
  )
}

function LeadMenu({ lead }: { lead: LeadState }) {
  const { t, route, chat, setPage } = lead
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          disabled={!!chat.pending || chat.saving}
          className="ml-auto shrink-0"
          variant="ghost"
          size="icon-sm"
          aria-label={t('unfold.guide.more', 'More')}
        >
          <Ellipsis />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {(['context', 'tasks', 'status'] as const).map((tab) => (
          <DropdownMenuItem
            key={tab}
            onSelect={() => {
              chat.setReview(undefined)
              chat.setViewing(false)
              chat.setTab(tab)
            }}
          >
            {tab === 'context'
              ? t('unfold.leadChats.notes', 'Notes and sources')
              : tab === 'tasks'
                ? t('unfold.leadChats.saved', 'Saved work')
                : t('unfold.leadChats.activity', 'Activity')}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() => {
            if (!lead.question && !lead.done && !route.finished) {
              lead.setQuestion(chat.draft)
            }
            setPage('advanced')
          }}
        >
          {t('unfold.lead.consult', 'Ask chats')}
        </DropdownMenuItem>

        <DropdownMenuItem onSelect={() => setPage('work')}>
          {t('unfold.lead.project', 'Project conversation')}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {(['codex', 'claude'] as const).map((agent) => (
          <DropdownMenuItem
            key={agent}
            onSelect={() => {
              if (route.stage === 'review') {
                route.reset(route.mode)
              }
              route.setAgent(agent)
            }}
          >
            {agent === 'codex'
              ? t('unfold.consult.codex', 'Codex')
              : t('unfold.consult.claude', 'Claude')}
            {agent === route.agent && <Check className="ml-auto size-4" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
