import { randomUUID } from 'expo-crypto'
import { useState } from 'react'
import { Text, View } from 'react-native'
import { SheetSecondaryButton } from '../components/sheets/SheetSecondaryButton'
import { TextInputModal } from '../components/sheets/TextInputModal'
import { type, spacing } from '../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import type { PersonalSession, inspectProject, readSession } from './project-session'

type Detail = Awaited<ReturnType<typeof inspectProject>>
type Label = (id: string, en: string, nl: string) => string

function status(row: PersonalSession, label: Label) {
  if (row.phase === 'stopping') {
    return label('stopping', 'Stopping for transfer', 'Stopt voor overdracht')
  }
  if (row.phase === 'restoring') {
    return label('restoring', 'Restoring session', 'Sessie wordt hersteld')
  }
  if (row.delivery === 'blocked') {
    return label(
      'blocked',
      'Check this instruction on Desktop.',
      'Controleer deze opdracht op Desktop.'
    )
  }
  if (row.delivery === 'waiting') {
    return label('waiting', 'Waiting for pickup', 'Wacht op ophalen')
  }
  if (row.delivery === 'claimed') {
    return label('claimed', 'Instruction picked up', 'Opdracht opgehaald')
  }
  return label('idle', 'No pending instruction', 'Geen openstaande opdracht')
}

export function ProjectSessions({
  detail,
  history,
  onRead,
  label,
  busy,
  onSend
}: {
  history?: { chat: string; data: Awaited<ReturnType<typeof readSession>> }
  onRead: (row: PersonalSession) => void
  detail: Detail
  label: Label
  busy: boolean
  onSend: (row: PersonalSession, operation: string, text: string) => void
}) {
  const styles = useThemedStyles(sheet)
  const [dialog, setDialog] = useState<{ row: PersonalSession; operation: string }>()
  const { project, sessions } = detail
  return (
    <View style={styles.group}>
      {Array.from(new Set([project.goal, project.brief, project.team, ...project.targets]))
        .filter(Boolean)
        .map((value) => (
          <Text selectable key={value} style={styles.detail}>
            {value}
          </Text>
        ))}
      <Text style={styles.title}>
        {label('sessions', 'Personal sessions', 'Persoonlijke sessies')}
      </Text>
      {!sessions ? (
        <Text style={styles.detail}>
          {label(
            'unavailable',
            'Session controls are unavailable on this server.',
            'Sessiebediening is op deze server niet beschikbaar.'
          )}
        </Text>
      ) : sessions.length === 0 ? (
        <Text style={styles.detail}>
          {label(
            'noSessions',
            'Share a personal chat from Desktop to see it here.',
            'Deel een persoonlijke chat vanuit Desktop om die hier te zien.'
          )}
        </Text>
      ) : (
        <Text style={styles.detail}>
          {label(
            'availability',
            'Last sync does not confirm the host is online. Unclaimed instructions expire after one minute.',
            'De laatste synchronisatie zegt niet of de werkplek online is. Niet opgehaalde opdrachten vervallen na één minuut.'
          )}
        </Text>
      )}
      {sessions?.map((row) => (
        <View key={row.chat} style={styles.group}>
          <Text style={styles.title}>
            {row.agent} ·{' '}
            {row.kind === 'local'
              ? label('local', 'Local computer', 'Lokale computer')
              : label('cluster', 'Kubernetes', 'Kubernetes')}{' '}
            · {row.chat.slice(0, 8)}
          </Text>
          <Text style={styles.detail}>
            {label('syncTime', 'Last sync', 'Laatste synchronisatie')} ·{' '}
            {new Date(row.synced).toLocaleString()}
          </Text>
          <Text style={styles.detail}>{status(row, label)}</Text>
          {row.access && (
            <SheetSecondaryButton
              disabled={busy}
              onPress={() => onRead(row)}
              label={
                history?.chat === row.chat
                  ? label('hideChat', 'Hide chat', 'Chat verbergen')
                  : label('readChat', 'Read recent chat', 'Recente chat lezen')
              }
            />
          )}
          {row.access && history?.chat === row.chat && (
            <View style={styles.group}>
              {history.data.truncated && (
                <Text style={styles.detail}>
                  {label(
                    'limited',
                    'Showing recent entries only.',
                    'Alleen de laatste berichten worden getoond.'
                  )}
                </Text>
              )}
              {history.data.entries.map((entry) => (
                <View key={entry.id}>
                  <Text style={styles.title}>
                    {entry.kind === 'prompt' ? label('you', 'You', 'Jij') : row.agent}
                  </Text>
                  <Text selectable style={styles.detail}>
                    {entry.text}
                  </Text>
                </View>
              ))}
              {history.data.messages
                .filter((message) => message.state !== 'complete')
                .map((message) => (
                  <Text key={message.id} style={styles.detail}>
                    {message.state} · {message.text}
                  </Text>
                ))}
            </View>
          )}
          {row.phase === 'active' && row.delivery === 'idle' && (
            <SheetSecondaryButton
              disabled={busy}
              label={label('instruct', 'Send instruction', 'Opdracht sturen')}
              onPress={() => setDialog({ row, operation: randomUUID() })}
            />
          )}
        </View>
      ))}
      <Text style={styles.title}>
        {label('work', 'Work items', 'Werkitems')} · {detail.started}
      </Text>
      {detail.workError ? (
        <Text style={styles.detail}>
          {label('workError', 'Work items unavailable.', 'Werkitems niet beschikbaar.')}
        </Text>
      ) : null}
      {detail.work.map((item) => (
        <View key={item.id} style={styles.group}>
          <Text style={styles.title}>{item.title}</Text>
          <Text style={styles.detail}>
            {[item.repository, item.state].filter(Boolean).join(' · ')}
          </Text>
        </View>
      ))}
      <TextInputModal
        visible={!!dialog}
        title={
          label('instruct', 'Send instruction', 'Opdracht sturen') +
          ' · ' +
          (dialog?.row.chat.slice(0, 8) ?? '')
        }
        placeholder={label('prompt', 'What should the agent do?', 'Wat moet de agent doen?')}
        submitLabel={label('send', 'Send', 'Versturen')}
        onCancel={() => setDialog(undefined)}
        onSubmit={(text) => {
          if (!dialog || busy) {
            return
          }
          setDialog(undefined)
          onSend(dialog.row, dialog.operation, text)
        }}
      />
    </View>
  )
}

const sheet = themedStyleSheet((colors) => ({
  group: { gap: spacing.sm },
  title: { ...type.rowTitle, color: colors.textSecondary },
  detail: { ...type.rowSubtitle, color: colors.textMuted }
}))
