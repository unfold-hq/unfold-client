import { BookOpen, CircleDot, FileDiff, Send } from 'lucide-react'
import type { Translate } from '@/i18n/use-translate'
import type { ActivityBarItem } from '../../right-sidebar/activity-bar/activity-bar-buttons'

/** Leads the bar while the projects lead the sidebar. */
export function unfoldActivityItems(
  t: Translate,
  shown: boolean,
  unseenWords: number,
  pointed: number
): ActivityBarItem[] {
  if (!shown) {
    return []
  }
  const tab = { shortcut: '', labeledTab: true, leadsBar: true } as const
  const changes: ActivityBarItem = {
    id: 'unfold-changes',
    icon: FileDiff,
    title: t('unfold.tabs.changes', 'Changes'),
    count: pointed,
    ...tab
  }
  return [
    ...(pointed > 0 ? [changes] : []),
    { id: 'unfold-work', icon: Send, title: t('unfold.tabs.work', 'Work'), ...tab },
    { id: 'unfold-tickets', icon: CircleDot, title: t('unfold.tabs.tickets', 'Tickets'), ...tab },
    {
      id: 'unfold-context',
      icon: BookOpen,
      title: t('unfold.tabs.context', 'Context'),
      count: unseenWords,
      ...tab
    }
  ]
}
