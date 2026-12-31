export type ConnectionDiagnosticsReport = {
  report: string
  appVersion: string
  platform: string
}

export interface DiagnosticsDeviceOperations {
  report(): Promise<ConnectionDiagnosticsReport>
}
