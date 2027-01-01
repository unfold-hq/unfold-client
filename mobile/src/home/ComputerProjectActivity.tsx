import { ChevronRight } from 'lucide-react-native'
import { Pressable, Text, View } from 'react-native'
import {
  AGENT_LIST_STATUS_RANK,
  agentListStatusNeedsYou
} from '../../../src/shared/agent-status/presentation/agent-list-status'
import { formatAgentTypeLabel } from '../../../src/shared/agent-status/presentation/agent-type-label'
import { agentToolDisplayName } from '../../../src/shared/agent-status/presentation/agent-tool-preview'
import {
  projectAgentActivityGroup,
  projectAgentMessagePreview
} from '../../../src/shared/agent-status/presentation/project-agent-activity'
import { agentListTitle, distinctLabels, sessionSubject } from '../agents/agent-list-row-text'
import { AgentStateDot } from '../agents/presentation/AgentStateDot'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { radii, spacing, type } from '../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import {
  agentDotState,
  agentStateLabel,
  formatTimeAgo
} from '../worktree/agent-lineage/agent-row-display'
import type { Section, Worktree } from '../worktree/workspace-list/workspace-list-types'

export function ComputerProjectActivity({
  section,
  computerOf,
  hostNames,
  now,
  label,
  open
}: {
  section: Section
  computerOf: WeakMap<Worktree, string>
  hostNames: ReadonlyMap<string, string>
  now: number
  label: (id: string, en: string, nl: string) => string
  open: (row: Worktree, hostId: string, paneKey: string) => void
}) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(sheet)
  const sessions = section.data
    .flatMap(({ row, view }) => {
      const hostId = computerOf.get(row)
      if (!hostId) {
        return []
      }
      return (row.agents ?? []).map((agent) => {
        const status = agentDotState(agent, now)
        const title = sessionSubject(agent, row.displayName, section.title) || agentListTitle(agent)
        const place = distinctLabels(
          formatAgentTypeLabel(agent.agentType),
          row.displayName !== section.title ? row.displayName : undefined,
          view.hostContextLabel || hostNames.get(hostId)
        ).join(' · ')
        return { row, hostId, agent, status, title, place }
      })
    })
    .filter(({ status }) => projectAgentActivityGroup(status) !== null)
    .sort(
      (a, b) =>
        AGENT_LIST_STATUS_RANK[a.status] - AGENT_LIST_STATUS_RANK[b.status] ||
        a.title.localeCompare(b.title) ||
        a.agent.paneKey.localeCompare(b.agent.paneKey)
    )

  if (!sessions.length) {
    return (
      <Text style={styles.empty}>
        {label(
          'activityEmpty',
          'No active sessions in this project.',
          'Geen actieve sessies in dit project.'
        )}
      </Text>
    )
  }

  return (
    <View style={styles.list}>
      {sessions.map(({ row, hostId, agent, status, title, place }) => {
        const tool = status === 'working' ? agentToolDisplayName(agent.toolName) : ''
        const message = projectAgentMessagePreview(agent.lastAssistantMessage)
        const attention = agentListStatusNeedsYou(status)
        const updated = agent.updatedAt > 0 ? formatTimeAgo(agent.updatedAt, now, t) : ''
        return (
          <Pressable
            key={JSON.stringify([hostId, row.hostId, row.worktreeId, agent.paneKey])}
            accessibilityRole="button"
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            onPress={() => open(row, hostId, agent.paneKey)}
          >
            <View style={styles.heading}>
              <View style={[styles.state, attention && styles.attentionFill]}>
                <AgentStateDot state={status} decorative />
                <Text style={attention ? styles.attention : styles.meta}>
                  {agentStateLabel(status, t)}
                </Text>
              </View>
              <ChevronRight size={16} color={colors.textMuted} />
            </View>
            <Text style={styles.title}>{title}</Text>
            {tool || (message && message !== title) ? (
              <View style={styles.preview}>
                {tool ? (
                  <Text style={styles.meta}>
                    {label('activityTool', 'Using {{tool}}', 'Gebruikt {{tool}}').replace(
                      '{{tool}}',
                      () => tool
                    )}
                  </Text>
                ) : null}
                {message && message !== title ? (
                  <Text style={styles.message} numberOfLines={3}>
                    {message}
                  </Text>
                ) : null}
              </View>
            ) : null}
            {place || updated ? (
              <View style={styles.heading}>
                {place ? <Text style={styles.place}>{place}</Text> : null}
                {updated ? <Text style={styles.meta}>{updated}</Text> : null}
              </View>
            ) : null}
          </Pressable>
        )
      })}
    </View>
  )
}

const sheet = themedStyleSheet((colors) => ({
  list: { gap: spacing.sm, paddingVertical: spacing.sm },
  row: {
    minHeight: 44,
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.surface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.bgRaised
  },
  pressed: { borderColor: colors.floatingCardBorder },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm
  },
  state: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flexShrink: 1,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
    backgroundColor: colors.bgPanel
  },
  attentionFill: { backgroundColor: colors.agentQuestionTint },
  title: { ...type.rowTitle, color: colors.textPrimary },
  attention: { ...type.rowSubtitle, fontWeight: '600', color: colors.agentQuestionText },
  preview: {
    gap: spacing.xs,
    padding: spacing.sm,
    borderRadius: radii.control,
    backgroundColor: colors.bgPanel
  },
  message: { ...type.rowSubtitle, color: colors.textSecondary },
  meta: { ...type.rowSubtitle, color: colors.textMuted },
  place: { ...type.rowSubtitle, color: colors.textMuted, flexShrink: 1 },
  empty: { ...type.rowSubtitle, color: colors.textMuted, paddingVertical: spacing.md }
}))
