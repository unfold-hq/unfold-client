import { useCallback } from 'react'
import { PHONE_APP_PAGE_URL } from '../../../../shared/app-lifecycle/identity/phone-app'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'

export function useMobileInstallActions(): { openInstallUrl: () => void } {
  const openInstallUrl = useCallback((): void => {
    openAppHttpLink(PHONE_APP_PAGE_URL)
  }, [])

  return { openInstallUrl }
}
