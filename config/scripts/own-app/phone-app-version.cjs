const VERSION = /^(\d+)\.(\d+)\.(\d+)(?:-(alpha|rc)\.([1-9]\d*))?$/
const LIMITS = { major: 20, minor: 999, patch: 99, candidate: 499 }
const FINAL_RELEASE = 999

function phoneAppVersion(version) {
  const parts = VERSION.exec(version)
  if (!parts) {
    throw new Error(
      `The phone app's version must look like 0.1.0, 0.1.0-alpha.1 or 0.1.0-rc.1, not ${version}`
    )
  }
  const [major, minor, patch] = parts.slice(1, 4).map(Number)
  const channel = parts[4]
  const candidate = Number(parts[5] ?? 0)
  for (const [name, value] of Object.entries({ major, minor, patch, candidate })) {
    if (value > LIMITS[name]) {
      throw new Error(`${version} has a ${name} above ${LIMITS[name]}, too high for Android`)
    }
  }
  // Reserve 1..499 for alpha, 500..998 for RC, and 999 for stable.
  const build = channel ? candidate + (channel === 'rc' ? 499 : 0) : FINAL_RELEASE
  const androidVersionCode = major * 100_000_000 + minor * 100_000 + patch * 1_000 + build
  return { version, androidVersionCode }
}

module.exports = { phoneAppVersion }
