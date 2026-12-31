const VERSION = /^(\d+)\.(\d+)\.(\d+)(?:-rc\.(\d+))?$/
const LIMITS = { major: 20, minor: 999, patch: 99, candidate: 998 }
const FINAL_RELEASE = 999

function phoneAppVersion(version) {
  const parts = VERSION.exec(version)
  if (!parts) {
    throw new Error(`The phone app's version must look like 0.1.0 or 0.1.0-rc.1, not ${version}`)
  }
  const [major, minor, patch, candidate] = parts.slice(1).map((part) => part && Number(part))
  for (const [name, value] of Object.entries({ major, minor, patch, candidate })) {
    if (value > LIMITS[name]) {
      throw new Error(`${version} has a ${name} above ${LIMITS[name]}, too high for Android`)
    }
  }
  const androidVersionCode =
    major * 100_000_000 + minor * 100_000 + patch * 1_000 + (candidate ?? FINAL_RELEASE)
  return { version, androidVersionCode }
}

module.exports = { phoneAppVersion }
