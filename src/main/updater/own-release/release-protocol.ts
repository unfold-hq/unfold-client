import { readManifestDaemonProtocolVersion } from '#shared/updater/daemon-protocol-downgrade'

export class ReleaseProtocolError extends Error {}

export function verifyReleaseProtocol(metadata: unknown, runningProtocol: number) {
  const target = readManifestDaemonProtocolVersion({ vendor: metadata })
  if (target === null || target < runningProtocol) {
    throw new ReleaseProtocolError('Missing, invalid or older terminal protocol')
  }
}
