import type { MobileHomeData } from './use-mobile-home-data'
import { ComputerProjects } from './ComputerProjects'
import { ChevronRight, ChevronDown, FolderGit2 } from 'lucide-react-native'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import * as SecureStore from 'expo-secure-store'
import { getLocales } from 'expo-localization'
import { useEffect, useRef, useState } from 'react'
import { AppState, Linking, Platform, Pressable, Text, TextInput, View } from 'react-native'
import { TextInputModal } from '../components/sheets/TextInputModal'
import { SheetSecondaryButton } from '../components/sheets/SheetSecondaryButton'
import { type, spacing } from '../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import {
  AccessLost,
  approved,
  begin,
  credential,
  forget,
  listProjects,
  projectsOrigin,
  type Credential
} from './unfold-projects'

import {
  readSession,
  inspectProject,
  instruction,
  sendInstruction,
  ProjectUnavailable
} from './project-session'
import { ProjectSessions } from './ProjectSessions'

const key = 'unfold.personal.android.v1'
type Ticket = Awaited<ReturnType<typeof begin>>

export function UnfoldProjects(props: { data?: MobileHomeData; active?: boolean }) {
  return Platform.OS === 'android' ? <ProjectList {...props} /> : null
}

function hostSummary(
  hosts: Awaited<ReturnType<typeof listProjects>>[number]['hosts'],
  label: (id: string, en: string, nl: string) => string
) {
  return hosts
    .map((host) => {
      const name =
        host.kind === 'local'
          ? label('local', 'Local computer', 'Lokale computer')
          : label('cluster', 'Kubernetes', 'Kubernetes')
      return [
        name,
        label('last', 'Last registered', 'Laatst aangemeld'),
        new Date(host.seen).toLocaleString()
      ].join(' · ')
    })
    .join('\n')
}

function ProjectList(props: { data?: MobileHomeData; active?: boolean }) {
  const styles = useThemedStyles(sheet)
  const translate = useMobileTranslation()
  const dutch = getLocales()[0]?.languageCode === 'nl'
  const label = (id: string, en: string, nl: string) =>
    dutch ? nl : translate('home.unfold.' + id, en)
  const [dialog, show] = useState(false)
  const [busy, wait] = useState(true)
  const [failed, fail] = useState(false)
  const [ticket, setTicket] = useState<Ticket>()
  const [account, setAccount] = useState<Credential>()
  const [items, setItems] = useState<Awaited<ReturnType<typeof listProjects>>>()
  const [notice, setNotice] = useState<string>()
  const active = useRef<AbortController | null>(null)

  async function run(work: (signal: AbortSignal) => Promise<void>) {
    active.current?.abort()
    const controller = new AbortController()
    active.current = controller
    setNotice(undefined)
    wait(true)
    fail(false)
    try {
      await work(controller.signal)
    } catch (error) {
      if (controller.signal.aborted) {
        return
      }
      setTicket(undefined)
      fail(true)
      if (error instanceof ProjectUnavailable) {
        setItems(undefined)
      }
      if (error instanceof AccessLost) {
        setAccount(undefined)
        setItems(undefined)
        await SecureStore.deleteItemAsync(key).catch(() => undefined)
      }
    } finally {
      if (!controller.signal.aborted) {
        wait(false)
      }
    }
  }

  async function refresh(saved: Credential, signal: AbortSignal) {
    setItems(undefined)
    const projects = await listProjects(saved, signal)
    if (!signal.aborted) {
      setItems(projects)
    }
  }

  useEffect(() => {
    void run(async (signal) => {
      const raw = await SecureStore.getItemAsync(key)
      if (!raw || signal.aborted) {
        return
      }
      const saved = credential.parse(JSON.parse(raw))
      setAccount(saved)
      await refresh(saved, signal)
    })
    return () => active.current?.abort()
  }, [])

  useEffect(() => {
    if (!account) {
      return
    }
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void run((signal) => refresh(account, signal))
      } else {
        active.current?.abort()
        wait(false)
        setItems(undefined)
        setNotice(undefined)
      }
    })
    return () => subscription.remove()
  }, [account])

  const signIn = (input: string) => {
    show(false)
    void run(async (signal) => {
      const request = await begin(input, signal).catch((error) => {
        if (!signal.aborted) {
          setNotice(
            label(
              'serverUnavailable',
              'Could not reach Android sign-in. Check the server address and whether it allows app access.',
              'Inloggen op Android is niet bereikbaar. Controleer het serveradres en of de server toegang via de app toestaat.'
            )
          )
        }
        throw error
      })
      if (!signal.aborted) {
        setTicket(request)
      }
    })
  }
  const confirm = (request: Ticket) =>
    void run(async (signal) => {
      await Linking.openURL(request.url)
      const saved = await approved(request, signal)
      if (signal.aborted) {
        return
      }
      await SecureStore.setItemAsync(key, JSON.stringify(saved))
      if (signal.aborted) {
        return
      }
      setTicket(undefined)
      setAccount(saved)
      await refresh(saved, signal)
    })

  return (
    <View style={styles.group}>
      {!account && props.data && (
        <ComputerProjects data={props.data} active={!!props.active} label={label} />
      )}
      {notice && (
        <Text accessibilityRole="alert" style={styles.detail}>
          {notice}
        </Text>
      )}
      {failed && !notice && (
        <Text accessibilityRole="alert" style={styles.detail}>
          {label(
            'retry',
            'Check your Unfold address and access, then try again.',
            'Controleer je Unfold-adres en toegang en probeer opnieuw.'
          )}
        </Text>
      )}
      {account ? (
        <>
          <Text style={styles.title}>
            {label('projects', 'Unfold projects', 'Unfold-projecten')}
          </Text>
          <Text style={styles.detail}>{account.origin}</Text>
          {items?.length === 0 && (
            <Text style={styles.detail}>
              {label('empty', 'No projects available.', 'Geen projecten beschikbaar.')}
            </Text>
          )}
          {items && !failed && (
            <ProjectRows
              items={items}
              account={account}
              label={label}
              busy={busy}
              run={run}
              setNotice={setNotice}
            />
          )}
          <SheetSecondaryButton
            label={label('refresh', 'Refresh projects', 'Projecten vernieuwen')}
            busy={busy}
            onPress={() => void run((signal) => refresh(account, signal))}
          />
          <SheetSecondaryButton
            label={label('out', 'Sign out of Unfold', 'Uitloggen bij Unfold')}
            disabled={busy}
            onPress={() =>
              void run(async () => {
                setItems(undefined)
                await SecureStore.deleteItemAsync(key)
                setAccount(undefined)
                await forget(account)
              })
            }
          />
        </>
      ) : ticket ? (
        <>
          <Text style={styles.title}>{ticket.userCode}</Text>
          <Text style={styles.detail}>{ticket.origin}</Text>
          <Text style={styles.detail}>
            {label(
              'compare',
              'Approve in the browser only if the codes match.',
              'Keur alleen goed als de code in je browser overeenkomt.'
            )}
          </Text>
          <SheetSecondaryButton
            label={label('browser', 'Open browser', 'Browser openen')}
            busy={busy}
            onPress={() => confirm(ticket)}
          />
          <SheetSecondaryButton
            label={label('cancel', 'Cancel', 'Annuleren')}
            onPress={() => {
              active.current?.abort()
              wait(false)
              setTicket(undefined)
            }}
          />
        </>
      ) : (
        <>
          <SheetSecondaryButton
            label={label('signIn', 'Sign in to Unfold projects', 'Inloggen bij Unfold-projecten')}
            busy={busy}
            onPress={() => (projectsOrigin ? signIn(projectsOrigin) : show(true))}
          />
          {projectsOrigin && (
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => show(true)}>
              <Text style={styles.link}>
                {label('changeServer', 'Use another server', 'Andere server gebruiken')}
              </Text>
            </Pressable>
          )}
        </>
      )}
      {account && props.data && (
        <ComputerProjects data={props.data} active={!!props.active} label={label} />
      )}
      <TextInputModal
        visible={dialog}
        defaultValue={projectsOrigin}
        title={label('server', 'Your Unfold server', 'Je Unfold-server')}
        placeholder={label('address', 'HTTPS server address', 'HTTPS-serveradres')}
        keyboardType="url"
        submitLabel={label('continue', 'Continue', 'Doorgaan')}
        onCancel={() => show(false)}
        onSubmit={signIn}
      />
    </View>
  )
}

function ProjectRows({
  items,
  account,
  label,
  busy,
  run,
  setNotice
}: {
  items: Awaited<ReturnType<typeof listProjects>>
  account: Credential
  label: (id: string, en: string, nl: string) => string
  busy: boolean
  run: (work: (signal: AbortSignal) => Promise<void>) => Promise<void>
  setNotice: (value: string | undefined) => void
}) {
  const styles = useThemedStyles(sheet)
  const colors = useMobileColors()
  const [query, search] = useState('')
  const term = query.trim().toLowerCase()
  const matches = items.filter((item) =>
    [item.name, item.tenant].some((value) => value.toLowerCase().includes(term))
  )
  const searchLabel = label('findAccount', 'Find an Unfold project', 'Zoek een Unfold-project')
  const multipleTenants = new Set(items.map((item) => item.tenant)).size > 1
  const [history, setHistory] = useState<{
    chat: string
    data: Awaited<ReturnType<typeof readSession>>
  }>()
  const [detail, setDetail] = useState<Awaited<ReturnType<typeof inspectProject>>>()
  return (
    <>
      {(items.length > 4 || query) && (
        <TextInput
          value={query}
          onChangeText={search}
          style={styles.input}
          placeholder={searchLabel}
          placeholderTextColor={colors.textMuted}
          accessibilityLabel={searchLabel}
          autoCorrect={false}
        />
      )}
      {term && !matches.length && (
        <Text style={styles.detail}>{label('noMatch', 'No matches', 'Geen resultaten')}</Text>
      )}
      {matches.map((project) => {
        const expanded =
          detail?.project.id === project.id && detail.project.tenant === project.tenant
        const Arrow = expanded ? ChevronDown : ChevronRight
        return (
          <View key={project.tenant + '/' + project.id} style={styles.project}>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              style={styles.row}
              accessibilityState={{ expanded }}
              onPress={() => {
                setNotice(undefined)
                setHistory(undefined)
                if (expanded) {
                  setDetail(undefined)
                  return
                }
                setDetail(undefined)
                void run(async (signal) => {
                  const value = await inspectProject(account, project, signal)
                  if (!signal.aborted) {
                    setDetail(value)
                  }
                })
              }}
            >
              <FolderGit2 size={18} color={colors.accentBlue} />
              <View style={styles.body}>
                <Text style={styles.name}>{project.name}</Text>
                {multipleTenants && <Text style={styles.detail}>{project.tenant}</Text>}
              </View>
              <Arrow size={16} color={colors.textMuted} />
            </Pressable>
            {expanded && (
              <>
                {project.hosts.length > 0 && (
                  <Text style={styles.detail}>{hostSummary(project.hosts, label)}</Text>
                )}
                <ProjectSessions
                  detail={detail}
                  history={history}
                  onRead={(row) => {
                    if (history?.chat === row.chat) {
                      setHistory(undefined)
                      return
                    }
                    void run(async (signal) => {
                      const data = await readSession(account, project.id, row, signal)
                      if (!signal.aborted) {
                        setHistory({ chat: row.chat, data })
                      }
                    })
                  }}
                  label={label}
                  busy={busy}
                  onSend={(row, operation, text) => {
                    setHistory(undefined)
                    void run(async (signal) => {
                      const result = await sendInstruction(
                        account,
                        instruction(project.id, row, operation, text),
                        signal
                      )
                      if (signal.aborted) {
                        return
                      }
                      setNotice(
                        result === 'received'
                          ? label(
                              'received',
                              'Received by Unfold. Refresh to check pickup.',
                              'Ontvangen door Unfold. Vernieuw om te zien of de opdracht is opgehaald.'
                            )
                          : result === 'conflict'
                            ? label(
                                'conflict',
                                'Session changed. Instruction refused.',
                                'Sessie gewijzigd. Opdracht geweigerd.'
                              )
                            : label(
                                'unknown',
                                'Delivery unknown. Check the session before sending again.',
                                'Ontvangst onbekend. Controleer de sessie voordat je opnieuw verstuurt.'
                              )
                      )
                      const updated = await inspectProject(account, project, signal)
                      if (!signal.aborted) {
                        setDetail(updated)
                      }
                    })
                  }}
                />
                <SheetSecondaryButton
                  disabled={busy}
                  label={label('reload', 'Refresh session status', 'Sessiestatus vernieuwen')}
                  onPress={() =>
                    void run(async (signal) => {
                      setHistory(undefined)
                      const updated = await inspectProject(account, project, signal)
                      if (!signal.aborted) {
                        setDetail(updated)
                      }
                    })
                  }
                />
              </>
            )}
          </View>
        )
      })}
    </>
  )
}

const sheet = themedStyleSheet((colors) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 44,
    paddingVertical: spacing.sm
  },
  body: { flex: 1 },
  name: { ...type.rowTitle, color: colors.textPrimary },
  input: {
    ...type.rowSubtitle,
    color: colors.textPrimary,
    backgroundColor: colors.translucentFill,
    padding: spacing.sm,
    minHeight: 44
  },
  project: { gap: spacing.sm },
  group: { gap: spacing.sm, padding: spacing.lg },
  title: { ...type.rowTitle, color: colors.textSecondary },
  detail: { ...type.rowSubtitle, color: colors.textMuted },
  link: { ...type.rowTitle, color: colors.accentBlue, paddingVertical: spacing.sm }
}))
