import type { Translate } from '../i18n/mobile-i18n'
import { PHONE_APP_PAGE_URL } from '../../../src/shared/app-lifecycle/identity/phone-app'

function isDownloadPage(data: string): boolean {
  try {
    const { origin, pathname } = new URL(data.trim())
    const page = new URL(PHONE_APP_PAGE_URL)
    return origin === page.origin && pathname === page.pathname
  } catch {
    return false
  }
}

export function getPairingScanErrorMessage(data: string, t: Translate): string {
  return isDownloadPage(data)
    ? t(
        'app.pairScan.downloadCodeScanned',
        'That’s the download code. Scan the pairing code in Settings → Mobile on your computer.'
      )
    : t('app.pairScan.invalidQrCode', 'Not a valid Unfold QR code')
}
