import { joinPath } from '@/lib/path'
import { useWorktreeById } from '@/store/workspaces/selection/use-selected-worktree'
import { useState } from 'react'
import { Play } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogFooter
} from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'
import { emulatorRuntimeTarget } from '@/lib/simulator/runtime/emulator-runtime-target'
import { createNewTerminalTab } from '@/lib/workspace/tabs/terminal-tab-create'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { toRuntimeWorktreeSelector } from '@/runtime/rpc/targets/runtime-worktree-selector'

async function projectCommand(worktreeId: string, platform: 'ios' | 'android', device: string) {
  const target = emulatorRuntimeTarget(worktreeId)
  const worktree = toRuntimeWorktreeSelector(worktreeId)
  const read = async (relativePath: string) => {
    const data = await callRuntimeRpc(target, 'files.read', { worktree, relativePath })
    return data.truncated ? '' : data.content
  }
  for (const directory of ['.', 'mobile']) {
    const prefix = directory === '.' ? '' : 'mobile/'
    const manifest = await read(`${prefix}package.json`)
      .then((text) => JSON.parse(text))
      .catch(() => null)
    if (manifest?.dependencies?.expo || manifest?.devDependencies?.expo) {
      return {
        directory,
        command: `node node_modules/expo/bin/cli run:${platform} --device ${device}`
      }
    }
    const pubspec = await read(`${prefix}pubspec.yaml`).catch(() => '')
    if (/^\s*flutter:\s*$/m.test(pubspec)) {
      return { directory, command: `flutter run -d ${device}` }
    }
  }
  return null
}

export function EmulatorProjectRun({
  worktreeId,
  platform,
  device
}: {
  worktreeId: string
  platform: 'ios' | 'android'
  device: string
}) {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const worktree = useWorktreeById(worktreeId)
  const [project, setProject] = useState<Awaited<ReturnType<typeof projectCommand>>>()
  const [failed, setFailed] = useState(false)
  const safeDevice =
    platform === 'android'
      ? /^emulator-[0-9]+$/.test(device)
      : /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(device)
  if (!safeDevice) {
    return null
  }
  const label = t('emulator.run.title', 'Build and run')
  return (
    <>
      <Button
        size="xs"
        onClick={() => {
          setFailed(false)
          setOpen(true)
          setProject(undefined)
          void projectCommand(worktreeId, platform, device).then(setProject, () => setFailed(true))
        }}
      >
        <Play className="size-3" />
        {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogTitle>{label}</DialogTitle>
          <DialogDescription>
            {failed
              ? t(
                  'emulator.run.failed',
                  'Could not open this workspace. Check the connection and try again.'
                )
              : project === undefined
                ? t('emulator.run.check', 'Checking the project…')
                : project
                  ? t(
                      'emulator.run.confirm',
                      'This runs project code in a new terminal and installs the app on the selected emulator. Only continue if you trust this project.'
                    )
                  : t(
                      'emulator.run.manual',
                      'No Expo or Flutter app was found in the project root or mobile folder. Use your project’s build command in a terminal, or drop a built app on the emulator.'
                    )}
          </DialogDescription>
          {project && !failed && (
            <>
              <code className="wrap-anywhere rounded-md bg-muted p-3 text-xs">
                {project.directory === 'mobile' && project.directory}
                {project.directory === 'mobile' && <br />}
                {project.command}
              </code>
              <DialogFooter>
                <Button
                  disabled={!worktree && project.directory === 'mobile'}
                  onClick={() =>
                    createNewTerminalTab(worktreeId, undefined, {
                      command: project.command,
                      startupCwd:
                        project.directory === 'mobile' && worktree
                          ? joinPath(worktree.path, 'mobile')
                          : worktree?.path,
                      onSettled: (started) => (started ? setOpen(false) : setFailed(true))
                    })
                  }
                >
                  {label}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
