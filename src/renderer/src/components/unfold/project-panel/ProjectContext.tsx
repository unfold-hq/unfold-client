import { AddSource, validLink } from './AddSource'
import { AGENT_CHAT_PERMISSION_MODE_OPTION_ID } from '#shared/agent-launch/permissions/agent-chat-permission-mode-option-id'
import { useNativeChatSkills } from '../../native-chat/composer/pickers/use-native-chat-skills'
import { useState, type ReactNode } from 'react'
import { Plus, ShieldCheck, FileText, Link2, NotebookPen, Trash2, ArrowUpLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { structuredAgentLabel } from '@/lib/agent-session/launch/structured-agent-session-launch-label'
import { structuredAgentSessionDraftScopeKey } from '@/store/native-chat/drafts/native-chat-draft-scope'
import { appendQuoteToChatDraft } from '../../native-chat/drafts/native-chat-selection-quote-draft'
import { ProjectAccessSettings } from '../../project-context/ProjectAccessSettings'
import { BotPanelSection } from '../../bots/panel/BotPanelSection'
import { useChatInFront, type OpenChat } from '../ticket-sheet/open-chats'
import { useOnStartPage } from '../agents/front-tab'
import { useProjectSelection } from '../project-sidebar/project-selection'
import {
  useLocalSources,
  updateSource,
  type LocalSource
} from '@/lib/project-context/local-context'
import { useKeptAnswer } from '../connection/use-unfold-answer'
import { getRepoExecutionHostId } from '#shared/execution-host/execution-host'

export function ProjectContext({
  children,
  projectId
}: {
  children: ReactNode
  projectId?: string
}): React.JSX.Element {
  const shown = useProjectSelection((state) => state.shown)
  const repoId = shown?.repoId ?? ''
  const repo = useAppStoreKey('repos', (repos) => repos.find((row) => row.id === repoId))
  const local = repo && getRepoExecutionHostId(repo) === 'local' && !repo.connectionId ? repoId : ''
  const project = useKeptAnswer('project', projectId ? { id: projectId } : null)
  const chat = useChatInFront(repoId)
  const starting = useOnStartPage()
  const t = useTranslate()
  const [adding, setAdding] = useState(false)
  const [access, setAccess] = useState(false)
  const [status, setStatus] = useState('')
  const active = starting ? null : chat
  const sources = useLocalSources(local)
  return (
    <div className="min-h-0 flex-1 overflow-y-auto scrollbar-sleek">
      <div className="flex flex-col gap-3 px-2 py-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <h2 className="min-w-0 break-words font-semibold">{shown?.name}</h2>
          <Button
            size="xs"
            variant={adding ? 'outline' : 'default'}
            aria-expanded={adding}
            onClick={() => {
              setStatus('')
              setAdding(!adding)
            }}
          >
            {adding ? (
              t('unfold.context.cancel', 'Cancel')
            ) : (
              <>
                <Plus />
                {t('unfold.context.add', 'Add context')}
              </>
            )}
          </Button>
        </div>
        {adding && (
          <AddSource
            key={JSON.stringify([local, project?.page])}
            local={local}
            shared={project}
            done={(message) => {
              setStatus(message)
              setAdding(false)
            }}
          />
        )}
        {status && (
          <p role="status" className="px-2 text-muted-foreground">
            {status}
          </p>
        )}
        <Button
          size="xs"
          variant="outline"
          className="h-auto justify-start whitespace-normal text-left"
          aria-expanded={access}
          onClick={() => setAccess(!access)}
        >
          <ShieldCheck />
          {t('unfold.context.access', 'What can this agent access?')}
        </Button>
        {access && (
          <div className="flex flex-col gap-3">
            <ChatAccess chat={active} />
            <ProjectAccessSettings repo={repo} />
          </div>
        )}
        {local && (
          <BotPanelSection
            title={t('unfold.context.local', 'On this computer')}
            summary={sources?.length}
          >
            {!sources ? (
              <p role="alert">
                {t('unfold.context.readError', 'Local context could not be read.')}
              </p>
            ) : sources.length === 0 ? (
              <p className="px-2 text-muted-foreground">
                {t('unfold.context.empty', 'Add instructions, links or documents for this folder.')}
              </p>
            ) : (
              sources.map((source) => (
                <SourceRow
                  key={JSON.stringify(source)}
                  source={source}
                  repo={local}
                  chat={active?.here ? active : null}
                  report={setStatus}
                />
              ))
            )}
          </BotPanelSection>
        )}
      </div>
      {children}
    </div>
  )
}

function ChatAccess({ chat }: { chat: OpenChat | null }): React.JSX.Element {
  const t = useTranslate()
  const panel = chat?.access?.mcpPanel
  const modes =
    chat?.access?.optionSnapshot.filter(
      (option) =>
        option.id === AGENT_CHAT_PERMISSION_MODE_OPTION_ID ||
        option.category === 'mode' ||
        option.category === 'model'
    ) ?? []
  return (
    <div className="space-y-2 px-2">
      <p className="font-medium">
        {chat
          ? structuredAgentLabel(chat.agent)
          : t('unfold.context.preflight', 'Before a chat starts')}
      </p>
      {modes.map(({ label, id, kind }) =>
        kind.type === 'select' && kind.currentValue ? (
          <p key={id}>
            {label} ·{' '}
            {kind.choices.find((choice) => choice.value === kind.currentValue)?.label ??
              kind.currentValue}
          </p>
        ) : null
      )}
      <p className="text-muted-foreground">
        {chat
          ? t(
              'unfold.context.skills',
              'Type / in the chat to see its skills. Tool access also depends on sign-in and approval settings.'
            )
          : t(
              'unfold.context.before',
              'Project settings show configured servers. Open a chat in this folder to check its tools and permission mode.'
            )}
      </p>
      {chat && <ChatSkills key={chat.sessionId} chat={chat} />}
      {panel ? (
        <Button variant="outline" size="xs" onClick={panel.open}>
          {t('unfold.context.tools', 'Show chat servers and tools')}
        </Button>
      ) : chat ? (
        <p>{t('unfold.context.unknown', 'This chat does not report its MCP servers.')}</p>
      ) : null}
    </div>
  )
}

function SourceRow({
  source,
  repo,
  chat,
  report
}: {
  source: LocalSource
  repo: string
  chat: OpenChat | null
  report: (message: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [confirm, setConfirm] = useState(false)
  const Icon =
    source.kind === 'link' ? Link2 : source.kind === 'instruction' ? NotebookPen : FileText
  return (
    <div className="flex items-start gap-2 border-b border-border px-2 py-2">
      <Icon className="mt-1 size-3.5 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1 space-y-1">
        {source.kind === 'link' && validLink(source.value) ? (
          <button
            className="break-all text-left underline"
            onClick={(event) => openAppHttpLink(source.value, { event })}
          >
            {source.value}
          </button>
        ) : (
          <p className="whitespace-pre-wrap break-all">{source.value}</p>
        )}
        <div className="flex flex-wrap items-center gap-1 text-muted-foreground">
          {source.kind === 'instruction' ? (
            t('unfold.context.auto', 'Automatic · local chats')
          ) : (
            <Button
              size="xs"
              disabled={!chat}
              variant="ghost"
              onClick={() => {
                if (chat) {
                  appendQuoteToChatDraft(
                    structuredAgentSessionDraftScopeKey(chat.sessionId),
                    source.value
                  )
                  report(
                    t(
                      'unfold.context.drafted',
                      'Reference added to the draft. Review it before sending.'
                    )
                  )
                }
              }}
            >
              <ArrowUpLeft />
              {t('unfold.context.use', 'Add to draft')}
            </Button>
          )}
        </div>
      </div>
      {confirm ? (
        <div className="flex flex-col gap-1">
          <Button
            variant="destructive"
            size="xs"
            onClick={() => {
              if (!updateSource(repo, source, true)) {
                report(t('unfold.context.failed', 'Could not update local context.'))
              }
            }}
          >
            {t('unfold.context.remove', 'Remove')}
          </Button>
          <Button size="xs" variant="ghost" onClick={() => setConfirm(false)}>
            {t('unfold.context.cancel', 'Cancel')}
          </Button>
        </div>
      ) : (
        <Button
          aria-label={t('unfold.context.remove', 'Remove')}
          variant="ghost"
          size="icon-xs"
          onClick={() => setConfirm(true)}
        >
          <Trash2 />
        </Button>
      )}
    </div>
  )
}

function ChatSkills({ chat }: { chat: OpenChat }): React.JSX.Element {
  const t = useTranslate()
  const [expanded, setExpanded] = useState(false)
  const [filter, setFilter] = useState('')
  const { status, skills, retry } = useNativeChatSkills(
    chat.agent,
    chat.tabId,
    expanded,
    chat.worktreeId
  )
  const query = filter.trim().toLowerCase()
  const found = skills.filter((skill) =>
    [skill.invocationName, skill.name, skill.sourceLabel, skill.description].some((value) =>
      value?.toLowerCase().includes(query)
    )
  )
  const label = t('unfold.context.skillSearch', 'Find a skill')
  return (
    <details onToggle={(event) => setExpanded(event.currentTarget.open)}>
      <summary className="cursor-pointer py-1 font-medium">
        {t('unfold.context.skillList', 'Chat skills')}
        {status === 'ready' ? ` · ${skills.length}` : ''}
      </summary>
      {expanded &&
        (status === 'error' ? (
          <Button variant="outline" size="xs" onClick={() => retry()}>
            {t('unfold.context.retrySkills', 'Retry skill discovery')}
          </Button>
        ) : status !== 'ready' ? (
          <p role="status">{t('unfold.context.scanning', 'Reading skills…')}</p>
        ) : (
          <>
            <Input
              type="search"
              density="compact"
              placeholder={label}
              aria-label={label}
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
            />
            <ul className="max-h-52 overflow-y-auto scrollbar-sleek">
              {found.map((skill) => (
                <li className="break-words border-b border-border py-2" key={skill.id}>
                  <span className="font-medium">{skill.invocationName ?? skill.name}</span> ·{' '}
                  {skill.sourceLabel}
                  <p className="text-muted-foreground">{skill.description}</p>
                </li>
              ))}
            </ul>
            {!found.length && (
              <p role="status">{t('unfold.context.noSkills', 'No skills found.')}</p>
            )}
          </>
        ))}
    </details>
  )
}
