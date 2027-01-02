import { chmod, copyFile, link, lstat, mkdtemp, rename, rm } from 'node:fs/promises'
import { constants } from 'node:fs'
import { dirname, join } from 'node:path'

export function isQuiet(
  agents: readonly { state: string; connectionId?: string | null }[],
  idleSeconds: number,
  modal: boolean
) {
  return (
    !modal &&
    idleSeconds >= 300 &&
    agents.every((agent) => Boolean(agent.connectionId) || agent.state === 'done')
  )
}

export async function prepareAppImage(image: string, archive: string) {
  const original = await lstat(image)
  if (!original.isFile() || original.uid !== process.getuid?.()) {
    throw new Error('Not a user-owned AppImage')
  }
  const folder = await mkdtemp(join(dirname(image), '.unfold-'))
  const replacement = join(folder, 'Unfold.AppImage')
  try {
    await copyFile(archive, replacement, constants.COPYFILE_EXCL)
    await chmod(replacement, 0o755)
  } catch (error) {
    await rm(folder, { recursive: true, force: true })
    throw error
  }
  return {
    cancel: () => void rm(folder, { recursive: true, force: true }).catch(() => undefined),
    install: async () => {
      try {
        if ((await lstat(image)).ino !== original.ino) {
          throw new Error('AppImage changed during update')
        }
        const backup = join(folder, 'backup')
        await link(image, backup)
        await rename(backup, `${image}.unfold-previous`)
        await rename(replacement, image)
      } finally {
        await rm(folder, { recursive: true, force: true })
      }
    }
  }
}
