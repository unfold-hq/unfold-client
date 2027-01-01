import { openVoiceSettings } from '../../dictation/dictation-toasts'
import { LeadDialogue } from './LeadDialogue'
import { useLeadDialogue } from './use-lead-dialogue'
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
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { threadRowTitle } from '../../sidebar/threads/unified/thread-list-title'
import type { UnifiedThreadActions } from '../../sidebar/threads/unified/unified-threads-store'
import { projectNameOf, type SidebarProject } from './project-rows'
import { chatPaneKeySessionId } from '#shared/agent-session/view/chat-pane-address'
import { sendMessageToAgent } from '@/lib/agent-session/messaging/agent-message-send'
import { ProjectLeadConversation, useLeadConnection } from './ProjectLeadConversation'

import type { ChatSeed } from './ChatFrom'
type Props = {
  from: (seed: ChatSeed) => void
  project: SidebarProject
  actions: UnifiedThreadActions
}

export function ProjectLead(props: Props): React.JSX.Element {
  const connection = useLeadConnection(props.project.unfold?.id)
  return (
    <LeadPanel
      key={JSON.stringify([
        props.project.key,
        props.project.unfold?.id,
        connection?.server,
        connection?.phase === 'ready' ? connection.user : null
      ])}
      {...props}
    />
  )
}
function useLead(project: SidebarProject) {
  const t = useTranslate()
  const [open, changeOpen] = useState(false)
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
  const chat = useLeadDialogue(project.key, chats, route.agent)
  function setOpen(next: boolean) {
    if (!next && chat.saving) {
      return
    }
    if (!next && chat.pending) {
      chat.stop()
    }
    if (!next) {
      setPage('home')
    }
    if (!next && route.busy) {
      route.stop()
    }
    changeOpen(next)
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
        let result = t(
          'unfold.lead.unknown',
          'Delivery uncertain. Check the original chat before trying again.'
        )
        try {
          const answer = await sendMessageToAgent({
            target: { kind: 'structured-session', sessionId },
            worktreeId,
            prompt: question.trim()
          })
          if (answer.status === 'sent') {
            result = t(
              'unfold.lead.accepted',
              'Accepted by chat. Open the chat to verify the answer.'
            )
          } else if (answer.status !== 'unconfirmed') {
            result = t('unfold.lead.refused', 'Chat unavailable. Open it to continue.')
          }
        } catch {
          result = t(
            'unfold.lead.unknown',
            'Delivery uncertain. Check the original chat before trying again.'
          )
        }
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
function LeadPanel({ project, actions, from }: Props): React.JSX.Element {
  const lead = useLead(project)
  const { t, route, open, setOpen, draft, setDraft, page, setPage, chat, sending, title, waiting } =
    lead
  const advanced = page === 'advanced'
  const home = page === 'home'
  const server = page === 'work'
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <div className="px-2 pb-2">
        <Button
          variant="ghost"
          size="sm"
          className="w-full justify-start"
          onClick={() => setOpen(true)}
        >
          <Compass className="size-4" />
          {title}
          {waiting.length > 0 && (
            <span className="ml-auto text-agent-question-text">{waiting.length}</span>
          )}
        </Button>
      </div>
      <DialogContent
        onOpenAutoFocus={(event) => {
          if (home) {
            event.preventDefault()
          }
        }}
        size="flush"
        showCloseButton
        className={
          advanced
            ? 'flex h-[min(740px,90dvh)] flex-col overflow-hidden sm:max-w-[min(980px,94vw)]'
            : 'flex h-[min(620px,90dvh)] flex-col overflow-hidden sm:max-w-2xl'
        }
      >
        <div className="flex items-center gap-3 border-b px-6 py-4 pr-12">
          {home ? (
            <Compass className="size-5 shrink-0" />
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
          <DialogTitle className="shrink-0">
            {home
              ? title
              : advanced
                ? t('unfold.lead.consult', 'Ask chats')
                : t('unfold.lead.project', 'Project conversation')}
          </DialogTitle>
          <DialogDescription className="min-w-0 break-words">
            <span>{projectNameOf(project)}</span>
            {project.unfold?.server && (
              <>
                {' '}
                · <span>{new URL(project.unfold.server).host}</span>
              </>
            )}
          </DialogDescription>
          {home && <LeadMenu lead={lead} />}
        </div>
        {server ? (
          <ProjectLeadConversation project={project} draft={draft} setDraft={setDraft} />
        ) : home ? (
          <LeadDialogue
            chat={chat}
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
            visit={(key) => {
              const line = lead.chats.find((row) => row.key === key)
              if (line) {
                setOpen(false)
                actions.open(line.thread)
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
      </DialogContent>
    </Dialog>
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
