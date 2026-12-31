import { describe, expect, it } from 'vitest'
import { downloadPage } from './page.mjs'
import worker, { fingerprintOf } from './worker.mjs'

const DOOR = 'a-made-up-door-for-this-test'
const installer = 'Unfold-Desktop-0.1.0-mac.bin'
const files = ['mac', 'windows', 'linux'].map((system) => ({
  system,
  label: system,
  name: `Unfold-Desktop-0.1.0-${system}.bin`,
  bytes: 10,
  sha256: `sum-of-${system}`
}))

function bucketWith(files) {
  const describeObject = (name) => ({ size: files[name].length, httpEtag: '"made-up"' })
  return {
    head: async (name) => (name in files ? describeObject(name) : null),
    get: async (name, { range } = {}) => {
      if (!(name in files)) {
        return null
      }
      const [, from, to] = /bytes=(\d+)-(\d*)/.exec(range?.get('range') ?? 'bytes=0-')
      const offset = Number(from)
      const end = to ? Number(to) + 1 : files[name].length
      return {
        ...describeObject(name),
        range: { offset, length: end - offset },
        body: files[name].slice(offset, end)
      }
    }
  }
}

async function visit(path, init, settings) {
  const env = {
    DOOR_FINGERPRINT: await fingerprintOf(DOOR),
    INSTALLERS: bucketWith({ 'index.html': 'the page', [installer]: '0123456789' }),
    ...settings
  }
  return worker.fetch(new Request(`https://example.test${path}`, init), env)
}

describe('the page', () => {
  it('offers every installer beside itself', () => {
    const page = downloadPage({ version: '0.1.0', files })
    for (const { name, sha256 } of files) {
      expect(page).toContain(`href="${name}"`)
      expect(page).toContain(sha256)
    }
  })

  it('opens behind the secret door, out of sight of search engines and other sites', async () => {
    const response = await visit(`/desktop/${DOOR}/`)
    expect(await response.text()).toBe('the page')
    expect(response.headers.get('content-type')).toContain('text/html')
    expect(response.headers.get('x-robots-tag')).toContain('noindex')
    expect(response.headers.get('referrer-policy')).toBe('no-referrer')
  })

  it('adds the last slash, which its links need', async () => {
    const response = await visit(`/desktop/${DOOR}`)
    expect(response.headers.get('location')).toBe(`https://example.test/desktop/${DOOR}/`)
  })

  it('leaves /desktop to the site', async () => {
    const response = await visit('/desktop/')
    expect(response.headers.get('location')).toBe('https://example.test/desktop')
  })

  it.each([
    '/desktop/another-door/',
    `/desktop/another-door/${installer}`,
    `/desktop/${DOOR}/parts/x`
  ])('shows nothing at %s', async (path) => {
    expect((await visit(path)).status).toBe(404)
  })
})

describe('the public door', () => {
  it('stays closed until the setting opens it', async () => {
    expect((await visit(`/desktop/download/${installer}`)).status).toBe(404)
    expect(
      (await visit(`/desktop/download/${installer}`, {}, { OPEN_TO_EVERYONE: 'yes' })).status
    ).toBe(200)
  })

  it.each(['', 'index.html'])(
    'sends people to the page of the site, not to the one behind the secret door (%s)',
    async (name) => {
      const response = await visit(`/desktop/download/${name}`, {}, { OPEN_TO_EVERYONE: 'yes' })
      expect(response.headers.get('location')).toBe('https://example.test/desktop')
    }
  )
})

describe('a download', () => {
  it('gives the whole installer as a file', async () => {
    const response = await visit(`/desktop/${DOOR}/${installer}`)
    expect(response.status).toBe(200)
    expect(response.headers.get('content-disposition')).toContain(installer)
    expect(await response.text()).toBe('0123456789')
  })

  it('continues where a broken download stopped', async () => {
    const response = await visit(`/desktop/${DOOR}/${installer}`, {
      headers: { range: 'bytes=4-' }
    })
    expect(response.status).toBe(206)
    expect(response.headers.get('content-range')).toBe('bytes 4-9/10')
    expect(await response.text()).toBe('456789')
  })

  it('tells the size without sending the file', async () => {
    const response = await visit(`/desktop/${DOOR}/${installer}`, { method: 'HEAD' })
    expect(response.headers.get('content-length')).toBe('10')
  })

  it('takes no uploads and knows no other files', async () => {
    expect(
      (await visit(`/desktop/${DOOR}/${installer}`, { method: 'PUT', body: 'x' })).status
    ).toBe(404)
    expect((await visit(`/desktop/${DOOR}/other.exe`)).status).toBe(404)
  })
})
