import type { MessageBoxOptions, MessageBoxReturnValue } from 'electron'
import { translateMain } from '../../i18n/main-i18n'

export async function confirmQuitWithRunningAgents(
  count: number,
  show: (options: MessageBoxOptions) => Promise<MessageBoxReturnValue>
): Promise<boolean> {
  const { response } = await show({
    type: 'warning',
    buttons: [
      translateMain('quitRunningAgents.quit', 'Quit anyway'),
      translateMain('quitAndStopAllSessions.cancel', 'Cancel')
    ],
    defaultId: 1,
    cancelId: 1,
    noLink: true,
    message: translateMain('quitRunningAgents.title', 'Quit Unfold while agents are working?'),
    detail: translateMain(
      'quitRunningAgents.detail',
      '{{count}} agents are working on this computer. Quitting may interrupt their work. Choose Cancel to review running agents in Projects.',
      {
        count,
        defaultValue_one:
          '1 agent is working on this computer. Quitting may interrupt its work. Choose Cancel to review the running agent in Projects.'
      }
    )
  })
  return response === 0
}
