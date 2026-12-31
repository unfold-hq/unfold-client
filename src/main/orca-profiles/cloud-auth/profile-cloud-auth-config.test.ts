import { describe, expect, it } from 'vitest'
import { getOrcaCloudAuthConfig, getOrcaPushGatewayUrl } from './profile-cloud-auth-config'

const OVERRIDES = {
  ORCA_CLOUD_API_URL: 'http://127.0.0.1:8787',
  ORCA_CLOUD_CLIENT_ID: 'local-client'
}

describe('the account of the makers', () => {
  it.each([
    ['packaged', true],
    ['unpackaged', false]
  ])('is never available when %s', (_name, packaged) => {
    expect(getOrcaCloudAuthConfig(OVERRIDES, packaged).configured).toBe(false)
    expect(getOrcaCloudAuthConfig({}, packaged).configured).toBe(false)
  })

  it('has no gateway for phone notifications', () => {
    expect(getOrcaPushGatewayUrl()).toBeNull()
  })
})
