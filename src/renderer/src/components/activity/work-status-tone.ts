import type { AgentListStatus } from '#shared/agent-status/presentation/agent-list-status'

export const workStatusTone = {
  progress: 'text-[color-mix(in_srgb,var(--text-link,var(--callout-note))_64%,var(--foreground))]',
  attention: 'text-[color-mix(in_srgb,var(--agent-question-text)_86%,var(--foreground))]',
  failure: 'text-[color-mix(in_srgb,var(--destructive)_72%,var(--foreground))]',
  success: 'text-[color-mix(in_srgb,var(--status-success)_82%,var(--foreground))]',
  quiet: 'text-muted-foreground'
}

export function agentStatusTone(status: AgentListStatus): string {
  switch (status) {
    case 'working':
      return workStatusTone.progress
    case 'waiting':
    case 'blocked':
    case 'permission':
    case 'unconfirmed':
      return workStatusTone.attention
    case 'failed':
      return workStatusTone.failure
    case 'done':
    case 'idle':
    case 'interrupted':
    case 'monitoring':
    case 'unverifiable':
      return workStatusTone.quiet
  }
}
