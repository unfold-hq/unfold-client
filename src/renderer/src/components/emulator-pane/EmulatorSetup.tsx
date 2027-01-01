import { useEffect, useState } from 'react'
import { ExternalLink, RefreshCw, Smartphone } from 'lucide-react'
import type { RpcResultByMethod } from '#shared/rpc-contract/rpc-result-by-method'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { emulatorRuntimeTarget } from '@/lib/simulator/runtime/emulator-runtime-target'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type { SimulatorDeviceRow } from '@/lib/simulator/runtime/emulator-pane-types'

type Platform = 'android' | 'ios'

export function EmulatorSetup({
  openingMessage,
  isLive,
  worktreeId,
  devices,
  onSelect,
  onRefresh,
  onPlatform,
  platform
}: {
  openingMessage: string | null
  isLive: boolean
  worktreeId: string
  devices: SimulatorDeviceRow[]
  onSelect: (id: string) => void
  onRefresh: () => void
  onPlatform: (platform: Platform) => void
  platform: Platform
}) {
  const t = useTranslate()
  const [revision, setRevision] = useState(0)
  const [status, setStatus] = useState<RpcResultByMethod['emulator.availability'] | null>()
  useEffect(() => {
    let current = true
    async function check() {
      const result = await callRuntimeRpc(
        emulatorRuntimeTarget(worktreeId),
        'emulator.availability',
        {}
      )
      if (current) {
        setStatus(result)
      }
    }
    void check().catch(() => {
      if (current) {
        setStatus(null)
      }
    })
    return () => {
      current = false
    }
  }, [worktreeId, revision])
  const android = platform === 'android'
  const supported = android || !status || status.platform === 'darwin'
  const sdk = status && 'android' in status && status.android.sdkFound
  const choices = devices.filter(
    (row) => (row.backend ?? 'ios') === platform && row.isAvailable !== false
  )
  const download = android && !sdk
  const url = android
    ? download
      ? 'https://developer.android.com/studio'
      : 'https://developer.android.com/studio/run/managing-avds'
    : 'https://apps.apple.com/app/xcode/id497799835'
  return (
    <div className="absolute inset-0 z-20 flex flex-col overflow-auto scrollbar-sleek bg-muted p-3">
      {!isLive && !devices.length && (
        <span className="sr-only">
          {t('auto.components.emulator.pane.EmulatorPane.59b08fa031', 'No emulator connected')}
        </span>
      )}
      {openingMessage && (
        <p role="status" className="mb-3 text-center text-xs text-muted-foreground">
          {openingMessage}
        </p>
      )}
      <section className="m-auto w-full max-w-sm space-y-4 rounded-xl border bg-background p-4">
        <h2 className="flex items-center gap-2 font-medium">
          <Smartphone className="size-4" />
          {t('emulator.setup.title', 'Choose a phone')}
        </h2>
        <div className="flex gap-2">
          {(['android', 'ios'] as const).map((key) => (
            <Button
              key={key}
              variant={platform === key ? 'secondary' : 'outline'}
              size="sm"
              className="flex-1"
              aria-pressed={platform === key}
              onClick={() => {
                onPlatform(key)
              }}
            >
              {key === 'ios'
                ? t('emulator.setup.iphone', 'iPhone')
                : t('emulator.setup.platformAndroid', 'Android')}
            </Button>
          ))}
        </div>
        <div className="space-y-2 text-xs leading-relaxed text-muted-foreground" role="status">
          {choices.length ? (
            choices.map((row) => (
              <Button
                key={row.udid}
                variant="outline"
                className="h-auto w-full justify-start whitespace-normal break-all"
                onClick={() => onSelect(row.udid)}
              >
                {row.name}{' '}
                {row.osVersion ?? row.runtime?.replace('com.apple.CoreSimulator.SimRuntime.', '')}
              </Button>
            ))
          ) : status === undefined ? (
            t('emulator.setup.check', 'Checking this workspace for devices…')
          ) : !supported ? (
            t(
              'emulator.setup.mac',
              'To simulate an iPhone, open this workspace on a Mac with Xcode.'
            )
          ) : (
            <>
              {!status && (
                <p>{t('emulator.setup.failed', 'Could not check the tools on this computer.')}</p>
              )}
              <h3 className="font-medium text-foreground">
                {android
                  ? sdk
                    ? t('emulator.setup.sdk', 'Android SDK detected')
                    : t('emulator.setup.android', 'Set up Android Studio')
                  : t('emulator.setup.ios', 'Set up iPhone Simulator')}
              </h3>
              <p>
                {android
                  ? t(
                      'emulator.setup.avd',
                      'In Android Studio, open Device Manager, create a virtual phone and download its system image. Then check again here.'
                    )
                  : t(
                      'emulator.setup.xcode',
                      'Open Xcode, install an iOS runtime in Settings → Components and add an iPhone in Devices and Simulators. Then check again here.'
                    )}
              </p>
              <Button
                variant="outline"
                className="h-auto whitespace-normal"
                size="sm"
                onClick={(event) => openAppHttpLink(url, { event })}
              >
                {android
                  ? download
                    ? t('emulator.setup.studio', 'Download Android Studio')
                    : t('emulator.setup.guide', 'Open device setup guide')
                  : t('emulator.setup.store', 'Get Xcode in the App Store')}
                <ExternalLink className="size-3" />
              </Button>
            </>
          )}
        </div>
        <Button
          size="sm"
          className="w-full"
          variant={choices.length ? 'outline' : 'default'}
          onClick={() => {
            setStatus(undefined)
            setRevision((value) => value + 1)
            onRefresh()
          }}
        >
          <RefreshCw className="size-3" />
          {t('emulator.setup.refresh', 'Check again')}
        </Button>
      </section>
    </div>
  )
}
