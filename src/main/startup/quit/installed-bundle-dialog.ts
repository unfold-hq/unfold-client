import type { MessageBoxOptions } from 'electron'
import { translateMain } from '../../i18n/main-i18n'

export function installedBundleDialog(detail: string): MessageBoxOptions {
  return {
    type: 'info',
    buttons: [
      translateMain('installedBundleReplaced.restart', 'Restart Unfold'),
      translateMain('installedBundleReplaced.later', 'Later')
    ],
    defaultId: 0,
    cancelId: 1,
    title: translateMain('installedBundleReplaced.title', 'Unfold was updated on disk'),
    message: translateMain(
      'installedBundleReplaced.message',
      'Unfold was updated on this computer while it was running.'
    ),
    detail
  }
}
