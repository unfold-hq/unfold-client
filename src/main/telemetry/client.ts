import type * as events from '../../shared/telemetry/telemetry-event-classification'
import type { OptInVia } from '../../shared/telemetry/schemas/telemetry-property-schemas'
import type { Store } from '../persistence/loading-store/store'
import type { GlobalSettings } from '../../shared/settings/global-settings-types'

let storeRef: Store | null = null

export function initTelemetry(
  store: Store,
  _schedule?: (start: () => void) => void,
  _options?: unknown
): void {
  storeRef = store
}

export const isTelemetryInitialized = (): boolean => storeRef !== null

export const telemetrySettings = (): GlobalSettings['telemetry'] | undefined =>
  storeRef?.getSettings().telemetry

export function isTelemetryEnabled(): boolean {
  return false
}

export function onTelemetryAvailable(_listener: () => void): () => void {
  return () => {}
}

export function track<N extends events.EventName>(_name: N, _props: events.EventProps<N>): boolean {
  return false
}

export async function setOptIn(_via: OptInVia, _optedIn: boolean): Promise<void> {}

export async function persistBannerAcknowledgeWithoutEmitting(): Promise<void> {}

export function trackAppOpenedOnce(): void {}

export async function shutdownTelemetry(): Promise<void> {}

export function _setStoreForTests(store: Store | null): void {
  storeRef = store
}

export function setMainTelemetryForwarder(
  _forwarder:
    | ((name: events.EventName, props: Readonly<Record<string, unknown>>) => Promise<boolean>)
    | null
): void {}
export function startOwnedSidebarChoices(): void {}
export function recordDailyFeatureInteraction(_id: string): void {}
export function trackAgentStarted(
  _props: events.EventProps<'agent_started'>,
  _observe = false
): 'tracked' | 'daily_suppressed' | 'dropped' {
  return 'dropped'
}
export function trackAndConfirm<N extends events.EventName>(
  _name: N,
  _props: events.EventProps<N>
): boolean | Promise<boolean> {
  return false
}
