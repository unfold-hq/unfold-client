import { markdownPlainText } from '../../markdown/markdown-plain-text'
import { withoutNativeChatVisualDirectiveLines } from '../../native-chat/visuals/native-chat-visual-directive'
import { agentListStatusNeedsYou, type AgentListStatus } from './agent-list-status'
import { agentShownMessage } from './agent-shown-message'

export function projectAgentActivityGroup(status: AgentListStatus) {
  if (agentListStatusNeedsYou(status)) {
    return 'attention'
  }
  if (status === 'working' || status === 'monitoring') {
    return 'working'
  }
  return status === 'unverifiable' ? 'unknown' : null
}

export function projectAgentMessagePreview(message: string | null | undefined): string {
  return markdownPlainText(withoutNativeChatVisualDirectiveLines(agentShownMessage(message)))
}
