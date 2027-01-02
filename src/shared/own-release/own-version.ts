declare const ORCA_BUILD_COMMIT: string
declare const UNFOLD_DESKTOP_VERSION: string

export const OWN_VERSION = UNFOLD_DESKTOP_VERSION

declare const UNFOLD_RELEASE_BUILD: boolean

const channel = UNFOLD_RELEASE_BUILD
  ? (OWN_VERSION.split('-')[1]?.split('.')[0] ?? 'stable')
  : 'local'
export const OWN_BUILD_LABEL = `${OWN_VERSION} · ${channel} · ${ORCA_BUILD_COMMIT.slice(0, 10)}`
