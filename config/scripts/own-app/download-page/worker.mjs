const ADDRESS = /^\/desktop\/(?<door>[\w-]+)\/(?<name>[\w.-]*)$/
const WITHOUT_LAST_SLASH = /^\/desktop\/[\w-]+$/
const PAGE_OF_THE_SITE = '/desktop'
const PUBLIC_DOOR = 'download'
const PAGE = 'index.html'
const NEVER_FOUND_BY_SEARCH = { 'x-robots-tag': 'noindex, nofollow' }
const ALWAYS = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' }

export async function fingerprintOf(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function notFound() {
  return new Response('Not found\n', {
    status: 404,
    headers: { ...ALWAYS, ...NEVER_FOUND_BY_SEARCH, 'cache-control': 'no-store' }
  })
}

async function isOpen(door, env) {
  return door === PUBLIC_DOOR
    ? env.OPEN_TO_EVERYONE === 'yes'
    : (await fingerprintOf(door)) === env.DOOR_FINGERPRINT
}

function describe(name) {
  if (name === PAGE) {
    return { 'content-type': 'text/html; charset=utf-8' }
  }
  if (name.endsWith('.json')) {
    return { 'content-type': 'application/json; charset=utf-8' }
  }
  return {
    'content-type': 'application/octet-stream',
    'content-disposition': `attachment; filename="${name}"`
  }
}

async function readFrom(bucket, name, request) {
  if (request.method === 'HEAD') {
    return { object: await bucket.head(name), isPart: false }
  }
  const range = request.headers.has('range') ? request.headers : undefined
  const object = await bucket.get(name, range ? { range } : {})
  return { object, isPart: Boolean(range && object && object.range.length < object.size) }
}

async function fileResponse(request, bucket, name) {
  const { object, isPart } = await readFrom(bucket, name, request)
  if (!object) {
    return notFound()
  }
  const headers = new Headers({
    ...ALWAYS,
    ...NEVER_FOUND_BY_SEARCH,
    ...describe(name),
    'cache-control': 'no-cache',
    'accept-ranges': 'bytes',
    'content-length': String(isPart ? object.range.length : object.size),
    etag: object.httpEtag
  })
  if (isPart) {
    const { offset = 0, length } = object.range
    headers.set('content-range', `bytes ${offset}-${offset + length - 1}/${object.size}`)
  }
  return new Response(object.body ?? null, { status: isPart ? 206 : 200, headers })
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (url.pathname === `${PAGE_OF_THE_SITE}/`) {
      return Response.redirect(`${url.origin}${PAGE_OF_THE_SITE}`, 302)
    }
    if (WITHOUT_LAST_SLASH.test(url.pathname)) {
      return Response.redirect(`${url.origin}${url.pathname}/`, 302)
    }
    const address = ADDRESS.exec(url.pathname)?.groups
    const reads = request.method === 'GET' || request.method === 'HEAD'
    if (!address || !reads || !(await isOpen(address.door, env))) {
      return notFound()
    }
    if (address.door === PUBLIC_DOOR && (!address.name || address.name === PAGE)) {
      return Response.redirect(`${url.origin}${PAGE_OF_THE_SITE}`, 302)
    }
    return fileResponse(request, env.INSTALLERS, address.name || PAGE)
  }
}
