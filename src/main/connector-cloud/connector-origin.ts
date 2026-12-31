export const DEFAULT_CONNECTOR_ORIGIN = 'https://connector.invalid'

export function resolveConnectorOrigin(_env: NodeJS.ProcessEnv, _packaged: boolean): string {
  return DEFAULT_CONNECTOR_ORIGIN
}
