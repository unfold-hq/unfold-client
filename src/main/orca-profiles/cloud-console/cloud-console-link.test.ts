import { describe, expect, it, vi } from 'vitest'

vi.mock('../profile-index-store', () => ({
  ensureActiveOrcaProfile: () => ({ profile: { cloud: { userId: 'usr_1' } } })
}))
vi.mock('../cloud-session/profile-cloud-session-refresh', () => ({
  runWithFreshOrcaCloudSession: async (
    _config: unknown,
    _active: unknown,
    _path: string,
    operation: (session: unknown) => Promise<unknown>
  ) => ({
    status: 'ok',
    value: await operation({ accessToken: 'access-1', capabilities: {} })
  })
}))
import { acceptedTicketUrl } from './cloud-console-link'

describe('acceptedTicketUrl', () => {
  const allowed = ['https://console.off.test', 'https://login.onoff.test']

  it('opens a ticket URL only on an allowed origin, without credentials, over http(s)', () => {
    const ticket = 'https://console.off.test/console/ticket?t=abc'
    expect(acceptedTicketUrl(ticket, allowed)).toBe(ticket)
    expect(acceptedTicketUrl('https://console.off.test.evil.test/console', allowed)).toBeNull()
    expect(acceptedTicketUrl('https://evil.test/?u=https://console.off.test', allowed)).toBeNull()
    expect(acceptedTicketUrl('https://user:pw@console.off.test/console', allowed)).toBeNull()
    expect(acceptedTicketUrl('http://console.off.test/console', allowed)).toBeNull()
    expect(acceptedTicketUrl('javascript:alert(1)', allowed)).toBeNull()
    expect(acceptedTicketUrl('file:///etc/passwd', allowed)).toBeNull()
    expect(acceptedTicketUrl({ url: ticket }, allowed)).toBeNull()
    expect(acceptedTicketUrl('not a url', allowed)).toBeNull()
  })
})
