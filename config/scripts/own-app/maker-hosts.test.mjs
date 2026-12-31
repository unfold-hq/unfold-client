import { describe, expect, it } from 'vitest'
import { findAnalyticsHosts, findMakerHosts, replaceMakerHosts } from './maker-hosts.mjs'

const maker = ['orca', 'dev'].join('.')
const company = ['stably', 'ai'].join('.')

describe('replaceMakerHosts', () => {
  it.each([
    [`https://${maker}/docs`, 'https://off.test/docs'],
    [`https://login.on${maker}`, 'https://login.onoff.test'],
    [`help@${company}`, 'help@none.test'],
    [`share\\.on${maker.replace('.', '\\.')}\\/`, 'share\\.onoff\\.test\\/']
  ])('turns %s into a name that never resolves', (before, after) => {
    expect(replaceMakerHosts(before)).toBe(after)
    expect(after).toHaveLength(before.length)
    expect(findMakerHosts(after)).toEqual([])
  })

  it.each([
    `com.stablyai.${maker}`,
    `window.${maker}Server`,
    `${maker}-tools`,
    'github.com/stablyai/orca'
  ])('leaves %s alone', (text) => {
    expect(replaceMakerHosts(text)).toBe(text)
    expect(findMakerHosts(text)).toEqual([])
  })
})

describe('findMakerHosts', () => {
  it('shows where an address was found', () => {
    expect(findMakerHosts(`fetch("https://${maker}/x")`)).toEqual([`fetch("https://${maker}/x")`])
  })
})

describe('findAnalyticsHosts', () => {
  it('finds the address usage data goes to, not a product name', () => {
    expect(findAnalyticsHosts('https://us.i.posthog.com/batch, https://mcp.posthog.com')).toEqual([
      'us.i.posthog.com'
    ])
  })
})
