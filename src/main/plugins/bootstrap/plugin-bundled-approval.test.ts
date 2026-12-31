import { expect, it, vi } from 'vitest'
import type { ValidDiscoveredPlugin } from '../discovery/plugin-discovery'
import { approveBundledContentPlugins } from './plugin-bundled-approval'

const UNFOLD = 'unfold-hq.unfold'
const ANOTHER = 'unfold-hq.another'

function pluginThatRunsCode(pluginKey: string, isDev = false): ValidDiscoveredPlugin {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: approval reads only these fields.
  return {
    pluginKey,
    isDev,
    consentFingerprint: `${pluginKey}-fingerprint`,
    manifest: { execution: 'trusted-worker', main: 'src/worker.ts' }
  } as unknown as ValidDiscoveredPlugin
}

async function approvedOnStart(options: {
  isDev?: boolean
  disabledPlugins?: string[]
  consents?: Record<string, string>
}): Promise<string[]> {
  const approve = vi.fn(async (_pluginKey: string, _fingerprint: string) => {})
  await approveBundledContentPlugins({
    pluginKeys: [UNFOLD, ANOTHER],
    readConsentState: () => ({
      consents: options.consents ?? {},
      disabledPlugins: options.disabledPlugins ?? []
    }),
    findValidPlugin: (pluginKey) => pluginThatRunsCode(pluginKey, options.isDev),
    approve
  })
  return approve.mock.calls.map(([pluginKey]) => pluginKey)
}

it('turns on Unfold itself at the first start, and no other plugin that runs code', async () => {
  expect(await approvedOnStart({})).toEqual([UNFOLD])
})

it('leaves Unfold off for a person who turned it off', async () => {
  expect(await approvedOnStart({ disabledPlugins: [UNFOLD] })).toEqual([])
})

it('does not approve a development folder that carries the name of Unfold', async () => {
  expect(await approvedOnStart({ isDev: true })).toEqual([])
})

it('asks for nothing again once it is on', async () => {
  expect(await approvedOnStart({ consents: { [UNFOLD]: `${UNFOLD}-fingerprint` } })).toEqual([])
})
