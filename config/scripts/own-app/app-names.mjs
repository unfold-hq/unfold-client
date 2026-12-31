export const APP_DISPLAY_NAME = 'Unfold Desktop'
export const APP_FILE_NAME = 'Unfold'
export const BUNDLE_ID = 'dev.unfoldhq.desk'
export const UPSTREAM_BUNDLE_ID = 'com.stablyai.orca'
export const DATA_FOLDER = 'unfold-desktop'
export const PHONE_APP_NAME = 'Unfold Remote'

const UPSTREAM_DATA_FOLDER =
  /((?:Application Support|APPDATA|appData|Roaming|\.config)['")\w. |?()[\]]{0,60},\s{0,20}['"`])[oO]rca(?=['"`])/g

const UPSTREAM_NAMES = [
  [UPSTREAM_DATA_FOLDER, `$1${DATA_FOLDER}`],
  [/com\.stablyai\.orca/g, BUNDLE_ID],
  [
    /stablyai(?<slash>\\?\/)orca(?!\\?\/(?:pull|issues)\\?\/(?:\\?\d|\$\{)|#(?:\d|\$\{))/gi,
    'unfold-hq$<slash>unfold-client'
  ],
  [/\bOrca Mobile\b/g, PHONE_APP_NAME],
  [/\bOrcas\b/g, `${APP_FILE_NAME}s`],
  [/(?<!\bX-)\bOrca\b(?!-Checkpoint-)/g, APP_FILE_NAME]
]

export function replaceUpstreamNames(text) {
  return UPSTREAM_NAMES.reduce((renamed, [name, ours]) => renamed.replace(name, ours), text)
}

export function replaceBundleIdInBinary(bytes) {
  const theirs = Buffer.from(UPSTREAM_BUNDLE_ID)
  const ours = Buffer.from(BUNDLE_ID)
  if (theirs.length !== ours.length) {
    throw new Error(`${BUNDLE_ID} must be as long as ${UPSTREAM_BUNDLE_ID}`)
  }
  const renamed = Buffer.from(bytes)
  for (let at = renamed.indexOf(theirs); at !== -1; at = renamed.indexOf(theirs, at)) {
    ours.copy(renamed, at)
  }
  return renamed
}
