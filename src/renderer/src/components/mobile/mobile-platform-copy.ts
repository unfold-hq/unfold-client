import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import { PHONE_APP_PAGE_URL } from '../../../../shared/app-lifecycle/identity/phone-app'

export type InstallCopy = { ctaLabel: string; url: string }

export function getInstallCopy(t: Translate = translate): InstallCopy {
  return {
    ctaLabel: t(
      'auto.components.mobile.mobile.platform.copy.openDownloadPage',
      'Open the download page'
    ),
    url: PHONE_APP_PAGE_URL
  }
}
