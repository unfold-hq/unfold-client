import { createNonSecureContextUuid } from '#shared/identifiers/non-secure-context-uuid'
import {
  getWorktreeExecutionHostId,
  LOCAL_EXECUTION_HOST_ID
} from '#shared/execution-host/execution-host'
import { useEffect, useState, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { selectWorktreesByRepo } from '@/store/workspaces/catalog/workspace-record-fields'
import { useAppStoreFields, useAppStoreKey } from '@/store/use-app-store-keys'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import {
  analytics,
  bindings,
  conversation,
  keep,
  matches,
  opaque,
  request,
  status,
  type Binding,
  type Conversation,
  type Status
} from './connection'
import { IncomingTransfers } from './IncomingTransfers'
import { ShareChat } from './ShareChat'
import { mask } from './sync'

export function DesktopChats({ id, repo }: { id: string; repo: string | null }) {
  const profile = useAppStoreKey('activeOrcaProfileId') ?? ''
  const folder = useAppStoreFields(['activeWorktreeId', 'worktreesByRepo'], (s) =>
    repo ? selectWorktreesByRepo(s)[repo]?.find((w) => w.id === s.activeWorktreeId) : undefined
  )
  const project = useAppStoreFields(['repos'], (s) => s.repos.find((r) => r.id === repo))
  if (!project || !folder) {
    return null
  }
  const host = getWorktreeExecutionHostId(folder, project)
  const instance = folder.instanceId ?? ''
  return (
    <WorkspaceChats
      key={JSON.stringify([profile, id, folder.id, host, instance])}
      instance={instance}
      host={host}
      id={id}
      profile={profile}
      worktree={folder.id}
      repo={project.id}
      name={folder.path}
    />
  )
}

function watchPanel(load: () => Promise<void>, repeat: boolean) {
  let stopped = false
  let timer: ReturnType<typeof setTimeout>
  const tick = async () => {
    await load()
    if (!stopped && repeat) {
      timer = setTimeout(() => void tick(), 4000)
    }
  }
  void tick()
  return () => {
    stopped = true
    clearTimeout(timer)
  }
}

function useWorkspaceChats({
  id,
  profile,
  worktree,
  instance,
  host
}: {
  id: string
  profile: string
  worktree: string
  instance: string
  host: string
  repo: string
  name: string
}) {
  const [link, setLink] = useState<Binding | null>(
    () =>
      bindings().find(
        (b) =>
          b.profile === profile &&
          b.worktree === worktree &&
          b.id === id &&
          b.instance === instance &&
          b.host === host
      ) ?? null
  )
  const [info, setInfo] = useState<Status | null>(null)
  const [session, select] = useState('')
  const [chat, show] = useState<Conversation | null>(null)
  const [busy, setBusy] = useState(false)
  const [failed, problem] = useState(false)
  const [open, setOpen] = useState(false)
  const [epoch, refresh] = useState(0)
  useEffect(() => {
    if (!open) {
      return
    }
    let cancelled = false
    const load = async () => {
      try {
        const workspace = await opaque(JSON.stringify([profile, worktree, host, instance]))
        const result = status.parse(await request({ id, workspace }, 'status'))
        if (cancelled) {
          return
        }
        if (link && !matches(link, result)) {
          show(null)
          setInfo(null)
          problem(true)
          return
        }
        setInfo(result)
        if (link && session) {
          const value = conversation.parse(await request(link, 'pending', { session }))
          if (!cancelled) {
            show(value)
          }
        }
        if (!cancelled) {
          problem(false)
        }
      } catch {
        if (!cancelled) {
          problem(true)
          show(null)
          setInfo(null)
        }
      }
    }
    const stop = watchPanel(load, Boolean(link))
    return () => {
      cancelled = true
      stop()
    }
  }, [id, link, open, profile, worktree, host, instance, session, epoch])
  async function perform(action: () => Promise<void>) {
    setBusy(true)
    try {
      await action()
      refresh((n) => n + 1)
    } catch {
      problem(true)
    }
    setBusy(false)
  }
  async function connect() {
    const workspace = await opaque(JSON.stringify([profile, worktree, host, instance]))
    const value = status.parse(
      await request({ id, workspace, server: info?.page }, 'link', { confirmed: true })
    )
    if (!value.generation || value.page !== info?.page) {
      return
    }
    const saved = {
      workspace,
      profile,
      id,
      worktree,
      host,
      instance,
      generation: value.generation,
      server: value.page
    }
    keep(saved, true)
    setLink(saved)
  }
  function forget() {
    if (link) {
      keep(link, false)
    }
    setLink(null)
    select('')
    show(null)
    setInfo(null)
  }
  function choose(value: string) {
    show(null)
    select(value)
  }
  return {
    busy,
    open,
    setOpen,
    failed,
    link,
    info,
    chat,
    perform,
    forget,
    connect,
    choose,
    session,
    show
  }
}

function WorkspaceChats(props: Parameters<typeof useWorkspaceChats>[0]) {
  const { name } = props
  const t = useTranslate()
  const {
    busy,
    open,
    setOpen,
    failed,
    link,
    info,
    chat,
    perform,
    forget,
    connect,
    choose,
    session,
    show
  } = useWorkspaceChats(props)
  return (
    <section className="flex flex-col gap-2 p-2 text-sm">
      <Button size="sm" variant="outline" aria-expanded={open} onClick={() => setOpen(!open)}>
        {t('unfold.chat.title', 'Desktop chats and LiteLLM')}
      </Button>
      {open && (
        <>
          {failed && (
            <p role="alert">
              {t(
                'unfold.chat.error',
                'Could not update chats. Check your Unfold connection and server support.'
              )}
            </p>
          )}
          {failed && link && !info && (
            <Button variant="outline" onClick={forget}>
              {t('unfold.chat.forget', 'Stop syncing on this computer')}
            </Button>
          )}
          {info && !link && (
            <>
              <p>
                {t(
                  'unfold.chat.consent',
                  'Sync all existing and new chats in {{name}} to {{server}}? Only you can read and continue them in Unfold. The server can decrypt 30 days of history. Messages wait up to 24 hours for this computer. Unlinking erases the synced copies and waiting messages. Local chats stay here.',
                  { name, server: new URL(info.page).host }
                )}
              </p>
              <Button disabled={busy} onClick={() => void perform(connect)}>
                {t('unfold.chat.link', 'Link this workspace')}
              </Button>
            </>
          )}
          {link && info && (
            <>
              <Button
                variant="link"
                onClick={(e) =>
                  openAppHttpLink(
                    chat
                      ? info.page.replace('#settings/agent-sessions', `#desktop-chat/${chat.chat}`)
                      : info.page,
                    { event: e }
                  )
                }
              >
                {t('unfold.chat.web', 'Open my chats in Unfold')}
              </Button>
              {info.personal && (
                <PersonalHosts
                  info={info.personal}
                  busy={busy}
                  local={props.host === LOCAL_EXECUTION_HOST_ID}
                  register={() =>
                    void perform(async () => {
                      await request(link, 'portable', {
                        protocol: 1,
                        action: 'register',
                        kind: 'local',
                        confirmed: true
                      })
                    })
                  }
                />
              )}
              {info.personal?.registered && props.host === LOCAL_EXECUTION_HOST_ID && (
                <IncomingTransfers key={link.generation} link={link} repo={props.repo} />
              )}
              <p>{t('unfold.chat.choose', 'Start a new chat through LiteLLM')}</p>
              {!info.offers.length && (
                <p>{t('unfold.chat.none', 'No Team models are available.')}</p>
              )}
              {info.offers.map(({ team, model }) => (
                <Button
                  key={JSON.stringify([team, model])}
                  className="h-auto whitespace-normal break-all"
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    void perform(async () => {
                      const local = createNonSecureContextUuid()
                      await request(link, 'managed', {
                        team,
                        model,
                        session: local,
                        analytics: await analytics()
                      })
                      choose(local)
                    })
                  }
                >
                  {team} · {model}
                </Button>
              ))}
              {info.chats.map((row) => (
                <Button
                  key={row.chat}
                  variant={session === row.session ? 'secondary' : 'ghost'}
                  className="h-auto whitespace-normal break-all"
                  disabled={busy}
                  onClick={() => choose(row.session)}
                >
                  {row.model || row.agent} · {row.chat.slice(0, 8)}
                </Button>
              ))}
              {chat && (
                <ChatBody
                  key={chat.chat}
                  mobileSharing={Boolean(
                    info.personal?.registered && info.personal.mobileSharing === 1
                  )}
                  chat={chat}
                  link={link}
                  perform={perform}
                  busy={busy}
                  show={show}
                />
              )}
              <Button
                disabled={busy}
                variant="outline"
                className="h-auto whitespace-normal"
                onClick={() =>
                  void perform(async () => {
                    await request(link, 'unlink')
                    forget()
                  })
                }
              >
                {t('unfold.chat.unlink', 'Unlink and erase synced copies')}
              </Button>
            </>
          )}
        </>
      )}
    </section>
  )
}

function ChatBody({
  mobileSharing,
  chat,
  link,
  perform,
  busy,
  show
}: {
  mobileSharing: boolean
  chat: Conversation
  link: Binding
  perform: (action: () => Promise<void>) => Promise<void>
  busy: boolean
  show: (value: Conversation) => void
}) {
  const t = useTranslate()
  const [draft, write] = useState('')
  const message = useRef('')
  return (
    <>
      {mobileSharing && !chat.model && !chat.portable && (
        <ShareChat chat={chat} link={link} busy={busy} perform={perform} />
      )}
      {chat.entries.map((entry) => (
        <p key={entry.id} className="whitespace-pre-wrap break-words">
          <strong>
            {entry.kind === 'prompt'
              ? t('unfold.chat.you', 'You')
              : t('unfold.chat.answer', 'Reply')}
          </strong>{' '}
          {entry.text}
        </p>
      ))}
      {chat.messages
        .filter((m) => m.state !== 'complete')
        .map((m) => (
          <div key={m.id} className="break-words" role="status">
            {m.text} · {m.state} {m.error}
            {(['waiting', 'blocked'].includes(m.state) ||
              (chat.model && ['accepted', 'running'].includes(m.state))) && (
              <Button
                disabled={busy}
                variant="ghost"
                onClick={() =>
                  void perform(async () => {
                    await request(link, 'cancel', { chat: chat.chat, message: m.id })
                  })
                }
              >
                {t('unfold.chat.cancel', 'Cancel')}
              </Button>
            )}
          </div>
        ))}
      <Textarea
        value={draft}
        maxLength={12000}
        disabled={busy}
        onChange={(e) => {
          message.current = ''
          write(e.target.value)
        }}
        aria-label={t('unfold.chat.prompt', 'Message')}
      />
      <Button
        disabled={busy || !draft.trim()}
        onClick={() =>
          void perform(async () => {
            if (!message.current) {
              message.current = createNonSecureContextUuid()
            }
            const value = conversation.parse(
              await request(link, 'send', {
                chat: chat.chat,
                revision: chat.revision,
                text: mask(draft),
                message: message.current
              })
            )
            message.current = ''
            write('')
            show(value)
          })
        }
      >
        {t('unfold.chat.send', 'Send to this session')}
      </Button>
    </>
  )
}

function PersonalHosts({
  info,
  busy,
  local,
  register
}: {
  info: NonNullable<Status['personal']>
  busy: boolean
  local: boolean
  register: () => void
}) {
  const t = useTranslate()
  const locale = useIntlLocale()
  const labels = info.hosts.map((host) => {
    const name =
      host.kind === 'local'
        ? t('unfold.host.local', 'Local computer')
        : t('unfold.host.cluster', 'Kubernetes')
    return [name, new Date(host.seen).toLocaleString(locale)].join(' · ')
  })
  return (
    <>
      {labels.length > 0 && (
        <p>
          {t('unfold.host.last', 'Personal hosts by last registration. A host may be offline.')}{' '}
          {labels.join(' / ')}
        </p>
      )}
      {local && !info.registered && (
        <Button variant="outline" disabled={busy} onClick={register}>
          {t('unfold.host.show', 'Show this computer on my other devices')}
        </Button>
      )}
    </>
  )
}
