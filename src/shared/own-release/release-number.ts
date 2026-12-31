export function releaseNumber(version: string): number {
  const [major = 0, minor = 0, patch = 0] = version.split('-')[0]!.split('.').map(Number)
  // The stable feed must offer the final release to testers on the same core version.
  return major * 1_000_000 + minor * 1000 + patch - (version.includes('-') ? 1 : 0)
}
