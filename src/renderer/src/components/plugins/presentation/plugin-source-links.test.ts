import { describe, expect, it } from 'vitest'
import type { PluginHostListEntry } from '#shared/plugins/plugin-list-entry'
import { buildPluginListEntries } from '../list/plugin-list-entries'
import { pluginWebPageUrl } from './plugin-source-links'

function installed(homepage?: string): PluginHostListEntry {
  return {
    pluginKey: 'acme.demo',
    name: 'Demo',
    publisher: 'acme',
    version: '1.0.0',
    status: 'disabled',
    execution: 'data',
    consentFingerprint: 'f',
    needsReconsent: false,
    isDev: false,
    official: false,
    bundled: false,
    capabilities: [],
    panels: [],
    commands: [],
    hasWorker: false,
    restarts: 0,
    source: undefined,
    ...(homepage ? { homepage } : {})
  }
}

function webPageOf(plugin: PluginHostListEntry): string | null {
  const [entry] = buildPluginListEntries([plugin], [], { sources: [] }).installed
  return entry ? pluginWebPageUrl(entry) : null
}

describe('pluginWebPageUrl', () => {
  it('goes to the page the plugin names itself', () => {
    expect(webPageOf(installed('https://example.com/demo'))).toBe('https://example.com/demo')
  })

  it('goes nowhere for a plugin that names none', () => {
    expect(webPageOf(installed())).toBeNull()
  })
})
