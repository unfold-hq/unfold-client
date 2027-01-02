import { EmulatorProjectRun } from './EmulatorProjectRun'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { ConfirmationDialogProvider } from '../dismiss/confirmation/confirmation-dialog'
import EmulatorPane from './EmulatorPane'

// Same shape the AVD launcher and scrcpy download surface: a raw path with no break points.
const LONG_ERROR =
  "Could not list emulator devices: ENOENT: no such file or directory, open '/home/user/.android/avd/Pixel_7_API_34.avd/config_with_a_very_long_directory_name.ini'"

export const longError = defineFixture({
  width: 360,
  setup: () => {
    window.api.runtime.call = async () => {
      throw new Error(LONG_ERROR)
    }
  },
  interact: (frame) => {
    const banner = frame.querySelector<HTMLElement>('[data-emulator-error]')
    if (!banner) {
      throw new Error('Expected the emulator error banner to render')
    }
    // A block's scrollWidth grows when an unbreakable line overflows it.
    if (banner.scrollWidth > banner.clientWidth + 1) {
      throw new Error('The emulator error must wrap inside the pane')
    }
  },
  render: () => (
    <ConfirmationDialogProvider>
      <EmulatorPane worktreeId="fixture-worktree" isActive={false} />
    </ConfirmationDialogProvider>
  )
})

export const firstRun = defineFixture({
  width: 380,
  setup: () => {
    window.api.runtime.call = async ({ method }) => ({
      ok: true,
      id: 'fixture',
      _meta: { runtimeId: 'fixture' },
      result:
        method === 'emulator.availability'
          ? {
              devices: [],
              android: { sdkFound: false },
              platform: 'darwin',
              simctl: { ok: false }
            }
          : []
    })
  },
  render: () => (
    <ConfirmationDialogProvider>
      <div className="h-[620px]">
        <EmulatorPane worktreeId="fixture-worktree" isActive={false} />
      </div>
    </ConfirmationDialogProvider>
  )
})

export const iphone = defineFixture({
  ...firstRun,
  interact: (frame) => {
    frame.querySelectorAll<HTMLButtonElement>('button[aria-pressed]')[1]?.click()
  }
})

export const buildPreview = defineFixture({
  width: 540,
  setup: () => {
    window.api.runtime.call = async () => ({
      ok: true,
      id: 'fixture',
      _meta: { runtimeId: 'fixture' },
      result: { content: '{"dependencies":{"expo":"*"}}', truncated: false }
    })
  },
  render: () => (
    <div className="flex h-[360px] items-center justify-center">
      <EmulatorProjectRun worktreeId="fixture-worktree" platform="android" device="emulator-5554" />
    </div>
  ),
  interact: (frame) => {
    frame.querySelector('button')?.click()
  }
})
