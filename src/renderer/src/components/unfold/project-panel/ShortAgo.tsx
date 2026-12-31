import { formatUiShortTimeAgo } from '@/i18n/short-time-ago'
import { useIntlLocale } from '@/i18n/use-translate'
import { useNowSnapshot } from '@/lib/window-activity/use-now'

export function ShortAgo({ at }: { at: number }): React.JSX.Element {
  const locale = useIntlLocale()
  return <>{useNowSnapshot(60_000, () => formatUiShortTimeAgo(at, locale))}</>
}
