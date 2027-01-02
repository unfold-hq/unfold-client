import { ChevronDown, ChevronRight, FolderGit2, MessageSquare } from 'lucide-react-native'
import { useMemo, useState } from 'react'
import { Pressable, Text, TextInput, View } from 'react-native'
import { distinctLabels, sessionSubject, agentListTitle } from '../agents/agent-list-row-text'
import { MobileSegmentedControl } from '../components/controls/MobileSegmentedControl'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { agentDotState, agentStateLabel } from '../worktree/agent-lineage/agent-row-display'
import { spacing, type } from '../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import type { Section, Worktree } from '../worktree/workspace-list/workspace-list-types'
import { shortBranchName } from '../worktree/row-presentation/worktree-display-name'
import type { MobileHomeData } from './use-mobile-home-data'
import { ComputerProjectActivity } from './ComputerProjectActivity'
import { DEFAULT_HOME_WORKSPACE_VIEW } from './workspaces/home-workspace-view'
import {
  homeComputerTitle,
  useHomeWorkspaceSections
} from './workspaces/use-home-workspace-sections'
import { useOpenHomeWorkspace } from './workspaces/use-open-home-workspace'

const previewSize = 4

export function ComputerProjects({
  data,
  active,
  label
}: {
  data: MobileHomeData
  active: boolean
  label: (id: string, en: string, nl: string) => string
}) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(sheet)
  const [expanded, expand] = useState<string>()
  const [segment, setSegment] = useState<'activity' | 'workspaces'>('activity')
  const [all, showAll] = useState(false)
  const [query, search] = useState('')
  const open = useOpenHomeWorkspace(data.allClients)
  const hosts = useMemo(
    () => data.sortedHosts.filter((host) => data.hostStates[host.id] === 'connected'),
    [data.sortedHosts, data.hostStates]
  )
  const hostNames = useMemo(
    () => new Map(hosts.map((host) => [host.id, homeComputerTitle(host)])),
    [hosts]
  )
  const { rawSections, computerOf } = useHomeWorkspaceSections({
    hosts,
    clients: data.allClients,
    active: active && data.homeFocused,
    worktreeInfo: data.worktreeInfo,
    answering: data.answers.answering,
    projectDirectory: true,
    value: DEFAULT_HOME_WORKSPACE_VIEW,
    search: all ? query : ''
  })
  if (!hosts.length) {
    return null
  }
  const loadingRepos = hosts.some(
    ({ id }) => !data.answers.answering.has(id) && !data.worktreeInfo[id]?.catalogUnavailable
  )
  const heading =
    hosts.length === 1
      ? homeComputerTitle(hosts[0])
      : label('connected', 'Connected computers', 'Verbonden computers')
  const searchLabel = label('find', 'Find a project or workspace', 'Zoek een project of werkruimte')
  return (
    <View>
      <Text style={styles.heading}>
        {label('pairedProjects', 'Projects', 'Projecten')} · {heading}
      </Text>
      {all && (
        <TextInput
          style={styles.input}
          placeholderTextColor={colors.textMuted}
          accessibilityLabel={searchLabel}
          placeholder={searchLabel}
          value={query}
          onChangeText={search}
          autoCorrect={false}
          clearButtonMode="while-editing"
        />
      )}
      {!rawSections.length && (
        <Text style={styles.meta}>
          {loadingRepos
            ? label('loading', 'Loading projects…', 'Projecten laden…')
            : query && all
              ? label('noMatch', 'No matches', 'Geen resultaten')
              : label('noRows', 'No visible workspaces', 'Geen zichtbare werkruimtes')}
        </Text>
      )}
      {(all ? rawSections : rawSections.slice(0, previewSize)).map((section) => {
        const shown = expanded === section.key
        const Arrow = shown ? ChevronDown : ChevronRight
        const first = section.data[0].row
        const latest = section.data
          .flatMap(({ row }) => (row.agents ?? []).map((agent) => ({ agent, row })))
          .reduce<
            { agent: NonNullable<typeof first.agents>[number]; row: typeof first } | undefined
          >(
            (best, next) => (!best || next.agent.updatedAt > best.agent.updatedAt ? next : best),
            undefined
          )
        const summary =
          latest && sessionSubject(latest.agent, latest.row.displayName, section.title)
        const context = distinctLabels(
          section.title,
          section.data[0].view.hostContextLabel,
          summary || first.displayName,
          latest && agentStateLabel(agentDotState(latest.agent, data.agentList.now), t),
          summary ? null : shortBranchName(first.branch)
        )
          .slice(1)
          .join(' · ')
        return (
          <View key={section.key}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: shown }}
              style={styles.row}
              onPress={() => {
                expand(shown ? undefined : section.key)
                setSegment('activity')
              }}
            >
              <FolderGit2 size={18} color={colors.accentBlue} />
              <View style={styles.body}>
                <Text style={styles.title}>{section.title}</Text>
                {!!context && !shown && (
                  <Text style={styles.meta} numberOfLines={2}>
                    {context}
                  </Text>
                )}
              </View>
              {!shown && <Text style={styles.meta}>{section.data.length}</Text>}
              <Arrow size={16} color={colors.textMuted} />
            </Pressable>
            {shown && (
              <MobileSegmentedControl
                tabs
                fill
                largeTargets
                selected={segment}
                onSelect={setSegment}
                segments={[
                  {
                    value: 'activity',
                    label: label('liveActivity', 'Live activity', 'Liveactiviteit')
                  },
                  { value: 'workspaces', label: label('workspaces', 'Workspaces', 'Werkruimtes') }
                ]}
              />
            )}
            {shown && segment === 'activity' && (
              <ComputerProjectActivity
                section={section}
                computerOf={computerOf}
                hostNames={hostNames}
                now={data.agentList.now}
                label={label}
                open={open}
              />
            )}
            {shown && segment === 'workspaces' && (
              <ProjectWorkspaces
                section={section}
                computerOf={computerOf}
                open={open}
                now={data.agentList.now}
                fallbackLabel={label('openWorkspace', 'Open workspace', 'Werkruimte openen')}
              />
            )}
          </View>
        )
      })}
      {(all || rawSections.length > previewSize) && (
        <Pressable
          accessibilityRole="button"
          style={styles.row}
          onPress={() => {
            showAll(!all)
            search('')
            expand(undefined)
          }}
        >
          <Text style={styles.chat}>
            {all
              ? label('less', 'Show fewer', 'Minder tonen')
              : label('allProjects', 'All projects', 'Alle projecten') +
                ' (' +
                rawSections.length +
                ')'}
          </Text>
        </Pressable>
      )}
    </View>
  )
}

function ProjectWorkspaces({
  section,
  computerOf,
  open,
  now,
  fallbackLabel
}: {
  section: Section
  computerOf: WeakMap<Worktree, string>
  open: ReturnType<typeof useOpenHomeWorkspace>
  now: number
  fallbackLabel: string
}) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(sheet)
  return section.data.map(({ row }) => {
    const hostId = computerOf.get(row)
    if (!hostId) {
      return null
    }
    const name =
      distinctLabels(section.title, row.displayName, row.repo, shortBranchName(row.branch))
        .slice(1)
        .join(' · ') || fallbackLabel
    return (
      <View key={JSON.stringify([hostId, row.hostId, row.worktreeId])} style={styles.child}>
        <Pressable accessibilityRole="button" style={styles.row} onPress={() => open(row, hostId)}>
          <Text style={[styles.title, styles.body]}>{name}</Text>
          <ChevronRight size={16} color={colors.textMuted} />
        </Pressable>
        {[...(row.agents ?? [])]
          .sort((a, b) => b.updatedAt - a.updatedAt)
          .map((agent) => (
            <Pressable
              accessibilityRole="button"
              key={agent.paneKey}
              style={styles.row}
              onPress={() => open(row, hostId, agent.paneKey)}
            >
              <MessageSquare size={15} color={colors.textMuted} />
              <Text style={[styles.body, styles.chat]} numberOfLines={2}>
                {sessionSubject(agent, row.displayName, row.repo) || agentListTitle(agent)}
              </Text>
              <Text style={styles.meta}>{agentStateLabel(agentDotState(agent, now), t)}</Text>
            </Pressable>
          ))}
      </View>
    )
  })
}

const sheet = themedStyleSheet((colors) => ({
  heading: { ...type.rowTitle, color: colors.textSecondary, paddingVertical: spacing.sm },
  title: { ...type.rowTitle, color: colors.textPrimary },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 44,
    paddingVertical: spacing.sm
  },
  body: { flex: 1, gap: spacing.xs },
  meta: { ...type.rowSubtitle, color: colors.textMuted },
  chat: { ...type.rowSubtitle, color: colors.accentBlue },
  child: {
    marginLeft: spacing.lg,
    paddingLeft: spacing.sm,
    borderLeftWidth: 2,
    borderLeftColor: colors.translucentFill
  },
  input: {
    ...type.rowSubtitle,
    color: colors.textPrimary,
    backgroundColor: colors.translucentFill,
    padding: spacing.sm,
    minHeight: 44
  }
}))
