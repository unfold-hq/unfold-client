import { afterEach, expect, it, vi } from 'vitest'
import { setMainHttpClient } from '../../network/http-client'
import { refreshModelRequirementsOnDemand } from '../../agent-cli-update/agent-cli-model-requirements'
import { withPublishedClaudeModels } from './claude-published-models'

afterEach(() => setMainHttpClient(null))

const listed = [
  { id: 'claude-opus-5-4', label: 'Opus 5.4', isDefault: true, efforts: [] },
  { id: 'claude-sonnet-5-4', label: 'Sonnet 5.4', isDefault: false, efforts: [] }
]
const rows = (version: string | null) =>
  withPublishedClaudeModels(listed, version).map(({ id }) => id)

it('offers no model the running Claude is too old for', () => {
  expect(rows('2.1.289')).not.toContain('claude-fable-5-2')
  expect(rows(null)).not.toContain('claude-fable-5-2')
  expect(rows('2.1.290')).toContain('claude-fable-5-2')
})

it('keeps to the models this build came with, whatever a server would list', async () => {
  const before = rows('2.1.300')
  const fetch = vi.fn()
  setMainHttpClient({ fetch, proxySession: () => null })
  await refreshModelRequirementsOnDemand()
  expect(fetch).not.toHaveBeenCalled()
  expect(rows('2.1.300')).toEqual(before)
})
