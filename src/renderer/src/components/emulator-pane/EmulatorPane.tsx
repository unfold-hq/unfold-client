import { EmulatorSetup } from './EmulatorSetup'
import { EmulatorProjectRun } from './EmulatorProjectRun'
import { Button } from '@/components/ui/button'
import { emulatorOpeningMessage } from './session/emulator-opening-message'
import type { Tab } from '../../../../shared/workspace-layout/tab-groups/tab-types'
import { EmulatorPaneToolbar } from './devices/emulator-pane-toolbar'
import { EmulatorDeviceFrame } from './frame/emulator-device-frame'
import { useEmulatorFrameChoice } from './frame/emulator-frame-choice'
import { MobileEmulatorAgentSetupGuideLayer } from './agent-setup/MobileEmulatorAgentSetupGuideLayer'
import { useEmulatorFileDrop } from './drop/use-emulator-file-drop'
import { useEmulatorDeviceActions } from './session/use-emulator-device-actions'
import { useEmulatorPaneSession } from './session/use-emulator-pane-session'
import { scrcpyDeviceIdFromStreamUrl } from '@/lib/simulator/runtime/emulator-scrcpy-stream-url'
import { useEmulatorInputCheck } from './input/use-emulator-input-check'
import { useSimulatorInputRepair } from './input/use-simulator-input-repair'
import { EmulatorPaneNotice } from './emulator-pane-notice'
import type { EmulatorKeyboardCapture } from './input/emulator-keyboard-submenu'
import { useTranslate } from '@/i18n/use-translate'
import { useUiLanguageRevision } from '@/i18n/use-ui-language-revision'
import type { EmulatorStreamOrientation, StreamSize } from './frame/emulator-device-frame-layout'
import { useEffect, useMemo, useRef, useState } from 'react'
import { emulatorServerLabel } from '@/lib/simulator/runtime/emulator-runtime-target'
import { EMULATOR_STREAM_LOST_EVENT } from '@/lib/simulator/runtime/emulator-runtime-attach'

type EmulatorPaneProps = {
  tab?: Tab
  worktreeId: string
  /** When false, pane was pre-mounted for split safety and should not auto-attach until active. */
  isActive?: boolean
}

export default function EmulatorPane({ tab, worktreeId, isActive = true }: EmulatorPaneProps) {
  const t = useTranslate()
  useUiLanguageRevision()
  const {
    refreshInventory,
    devices,
    listingDevices,
    selectedUdid,
    setSelectedUdid,
    loading,
    error,
    selectionRequired,
    asksForDevice,
    attach,
    markStreamLost,
    shutdown,
    sendTap,
    sendButton,
    sendGesture,
    sendRotate,
    displayName,
    deviceId,
    previewUrl,
    wsUrl,
    streamKey,
    isLive,
    visualOrientation
  } = useEmulatorPaneSession({
    worktreeId,
    tabId: tab?.id,
    autoAttachOnMount: isActive
  })
  const { inputError, checkOnInteraction } = useEmulatorInputCheck(
    worktreeId,
    isLive ? (previewUrl ?? null) : null,
    streamKey
  )
  const [frame, setFrame] = useEmulatorFrameChoice(tab?.id)
  const streamsFromAndroid = scrcpyDeviceIdFromStreamUrl(previewUrl) !== null
  const isAndroid =
    streamsFromAndroid ||
    devices.find((device) => device.udid === (deviceId ?? selectedUdid))?.backend === 'android'
  const platform = isAndroid ? 'android' : 'ios'
  const reportedOrientationRef = useRef<EmulatorStreamOrientation | null>(null)
  const uprightStreamSizeRef = useRef<StreamSize | null>(null)
  const keyboardCaptureRef = useRef<EmulatorKeyboardCapture | null>(null)
  const { busy, pressButton, rotate, shake, takeScreenshot, openUrl } = useEmulatorDeviceActions({
    worktreeId,
    deviceId,
    deviceName: displayName,
    sendButton,
    sendRotate: (direction) =>
      sendRotate(platform, reportedOrientationRef.current, uprightStreamSizeRef.current, direction)
  })
  const dropRootProps = useEmulatorFileDrop({
    worktreeId,
    deviceId: isLive ? deviceId : null,
    deviceName: displayName
  })
  // Physical Android phones have no emulator console to fake the accelerometer with.
  const canShake = !isAndroid || Boolean(deviceId?.startsWith('emulator-'))
  const { repairing, repairError, dismissRepairError, repairInput } = useSimulatorInputRepair({
    worktreeId,
    deviceId,
    selectedUdid,
    deviceName: displayName,
    reattach: attach
  })
  const serverLabel = useMemo(() => emulatorServerLabel(worktreeId), [worktreeId])
  // A server workspace's stream forward closed (the server disconnected): offer Connect again.
  useEffect(() => {
    const onLost = (event: Event): void => {
      if (event instanceof CustomEvent && event.detail?.worktreeId === worktreeId) {
        markStreamLost()
      }
    }
    window.addEventListener(EMULATOR_STREAM_LOST_EVENT, onLost)
    return () => window.removeEventListener(EMULATOR_STREAM_LOST_EVENT, onLost)
  }, [markStreamLost, worktreeId])

  const noticeError = [repairError, error ?? inputError].filter(Boolean).join('\n') || null
  const [choosing, setChoosing] = useState(false)
  const [choice, setChoice] = useState<'android' | 'ios'>()
  const showSetup = choosing || (!isLive && !loading && !listingDevices && !repairing)
  function selectDevice(udid: string) {
    setChoosing(false)
    dismissRepairError()
    setSelectedUdid(udid)
    void attach(udid)
  }
  const openingMessage =
    selectionRequired && devices.length > 0
      ? emulatorOpeningMessage(selectionRequired, t, serverLabel)
      : null

  return (
    <div
      data-emulator-pane
      {...dropRootProps}
      className="flex h-full min-h-0 flex-col bg-background text-sm text-foreground"
    >
      {(!showSetup || devices.length > 0) && (
        <EmulatorPaneToolbar
          isLive={isLive}
          loading={loading || repairing}
          listingDevices={listingDevices}
          devices={devices}
          selectedUdid={selectedUdid}
          serverLabel={serverLabel}
          openPickerOnMount={asksForDevice}
          isActive={isActive}
          onSelectDevice={selectDevice}
          onAttach={() => {
            dismissRepairError()
            void attach(selectedUdid ?? undefined)
          }}
          onShutdown={() => {
            dismissRepairError()
            void shutdown(selectedUdid ?? undefined)
          }}
          frame={frame}
          onFrameChange={setFrame}
          platform={platform}
          actions={{
            busy,
            onButton: pressButton,
            onRotate: rotate,
            onShake: canShake ? shake : undefined,
            onScreenshot: takeScreenshot,
            onOpenUrl: openUrl,
            onRepairInput: isAndroid ? undefined : () => void repairInput()
          }}
          keyboard={{
            worktreeId,
            deviceId,
            captureRef: keyboardCaptureRef,
            onSendEscape: () => pressButton('escape')
          }}
        />
      )}

      <EmulatorPaneNotice
        error={noticeError}
        repairing={repairing}
        onRepairInput={!error && inputError && !loading ? () => void repairInput() : undefined}
      />

      {isLive && (
        <LiveActions
          worktreeId={worktreeId}
          deviceId={deviceId}
          platform={platform}
          choosing={choosing}
          loading={loading}
          onToggle={() => {
            setChoice(platform)
            setChoosing(!choosing)
          }}
        />
      )}
      <div
        className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-muted px-3 py-6"
        onPointerDownCapture={checkOnInteraction}
        onWheelCapture={checkOnInteraction}
        onKeyDownCapture={checkOnInteraction}
        onPasteCapture={checkOnInteraction}
      >
        {showSetup && (
          <div className="absolute inset-0 z-20 flex flex-col overflow-auto scrollbar-sleek bg-muted p-3">
            {!isLive && !devices.length && (
              <span className="sr-only">
                {t(
                  'auto.components.emulator.pane.EmulatorPane.59b08fa031',
                  'No emulator connected'
                )}
              </span>
            )}
            {openingMessage && (
              <p role="status" className="mb-3 text-center text-xs text-muted-foreground">
                {openingMessage}
              </p>
            )}
            <EmulatorSetup
              key={worktreeId}
              worktreeId={worktreeId}
              devices={devices}
              onSelect={selectDevice}
              platform={
                choice ??
                (devices.some((row) => row.backend === 'android') || !devices.length
                  ? 'android'
                  : 'ios')
              }
              onPlatform={setChoice}
              onRefresh={refreshInventory}
            />
          </div>
        )}
        <div inert={showSetup} className="flex min-h-0 flex-1 flex-col">
          <MobileEmulatorAgentSetupGuideLayer isActive={isActive && !showSetup}>
            <EmulatorDeviceFrame
              worktreeId={worktreeId}
              deviceId={deviceId}
              previewUrl={previewUrl}
              wsUrl={wsUrl}
              streamKey={streamKey}
              deviceName={displayName}
              loading={loading && !listingDevices}
              isLive={isLive}
              visualOrientation={visualOrientation}
              reportedOrientationRef={reportedOrientationRef}
              uprightStreamSizeRef={uprightStreamSizeRef}
              keyboardCaptureRef={keyboardCaptureRef}
              frameStyle={frame === 'match' ? platform : frame}
              isActive={isActive && !showSetup}
              onTap={(x, y) => void sendTap(x, y)}
              onGesture={(points) => void sendGesture(points)}
              onStreamLost={streamsFromAndroid ? markStreamLost : undefined}
            />
          </MobileEmulatorAgentSetupGuideLayer>
        </div>
      </div>
    </div>
  )
}

function LiveActions({
  worktreeId,
  deviceId,
  platform,
  choosing,
  loading,
  onToggle
}: {
  worktreeId: string
  deviceId?: string | null
  platform: 'ios' | 'android'
  choosing: boolean
  loading: boolean
  onToggle: () => void
}) {
  const t = useTranslate()
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-2">
      <Button size="xs" variant="outline" onClick={onToggle}>
        {choosing
          ? t('emulator.setup.back', 'Back to phone')
          : t('emulator.setup.switch', 'Change phone')}
      </Button>
      {!choosing && deviceId && !loading && (
        <EmulatorProjectRun
          key={`${worktreeId}:${deviceId}`}
          worktreeId={worktreeId}
          platform={platform}
          device={deviceId}
        />
      )}
    </div>
  )
}
