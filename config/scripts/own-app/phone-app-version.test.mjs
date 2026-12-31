import { afterEach, describe, expect, it } from 'vitest'
import appJson from '../../../mobile/app.json'
import appConfig from '../../../mobile/app.config.js'
import { phoneAppVersion } from './phone-app-version.cjs'

const HIGHEST_CODE_GOOGLE_PLAY_TAKES = 2_100_000_000

describe('phoneAppVersion', () => {
  it('gives every later release a higher Android build number', () => {
    const inOrder = [
      '0.1.0-alpha.1',
      '0.1.0-alpha.499',
      '0.1.0-rc.1',
      '0.1.0-rc.2',
      '0.1.0-rc.499',
      '0.1.0',
      '0.1.1-rc.1',
      '0.1.1',
      '0.2.0-rc.1',
      '0.2.0',
      '0.10.0',
      '1.0.0-rc.1',
      '1.0.0',
      '20.999.99'
    ].map((version) => phoneAppVersion(version).androidVersionCode)
    expect(inOrder).toEqual(inOrder.toSorted((a, b) => a - b))
    expect(new Set(inOrder).size).toBe(inOrder.length)
    expect(inOrder.at(-1)).toBeLessThan(HIGHEST_CODE_GOOGLE_PLAY_TAKES)
  })

  it('installs over the first test build, which had build number 1', () => {
    expect(phoneAppVersion('0.1.0').androidVersionCode).toBeGreaterThan(1)
  })

  it.each(['', 'v0.1.0', '0.1', '0.1.0-beta.1', '0.1.0-rc', '0.1.0 '])(
    'refuses "%s"',
    (version) => {
      expect(() => phoneAppVersion(version)).toThrow('must look like')
    }
  )

  it.each(['21.0.0', '0.1000.0', '0.1.100', '0.1.0-alpha.500', '0.1.0-rc.500'])(
    'refuses %s, whose number would collide with another release',
    (version) => {
      expect(() => phoneAppVersion(version)).toThrow('too high for Android')
    }
  )
})

describe('the phone app', () => {
  afterEach(() => {
    delete process.env.PHONE_APP_VERSION
  })

  const configured = () => appConfig({ config: appJson.expo })

  it('takes its version from app.json when a build names none', () => {
    const { version, android } = configured()
    expect(version).toBe(appJson.expo.version)
    expect(android.versionCode).toBe(phoneAppVersion(version).androidVersionCode)
    expect(android.package).toBe('dev.unfoldhq.remote')
  })

  it('takes the version of the release that builds it', () => {
    process.env.PHONE_APP_VERSION = '0.3.0-rc.2'
    expect(configured()).toMatchObject({
      version: '0.3.0-rc.2',
      android: { versionCode: phoneAppVersion('0.3.0-rc.2').androidVersionCode }
    })
  })

  it('has one place for its version', () => {
    expect(appJson.expo.android).not.toHaveProperty('versionCode')
  })
})
