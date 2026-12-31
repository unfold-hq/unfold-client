import { useTranslate } from '@/i18n/use-translate'

export function PhoneReachNote(): React.JSX.Element {
  const t = useTranslate()
  return (
    <p className="text-xs text-muted-foreground">
      {t(
        'auto.components.settings.MobilePairingConnectionOptions.localDescription',
        'Phone must be on this Wi‑Fi or connected through Tailscale. No account needed.'
      )}
    </p>
  )
}
