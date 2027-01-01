import { readManifestDaemonProtocolVersion } from '#shared/updater/daemon-protocol-downgrade'

export class MacReleaseProtocolError extends Error {}

export function verifyMacReleaseProtocol(metadata: unknown, runningProtocol: number) {
  const target = readManifestDaemonProtocolVersion({ vendor: metadata })
  if (target === null || target < runningProtocol) {
    throw new MacReleaseProtocolError('Missing, invalid or older terminal protocol')
  }
}
