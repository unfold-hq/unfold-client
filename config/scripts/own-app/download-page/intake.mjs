const ADDRESS = /^\/desktop-intake\/(?<action>part|assemble)\/(?<name>[\w.-]+)$/

async function storePart(request, { INSTALLERS, PLAN }, fingerprint) {
  const isExpected = Object.values(PLAN).some((parts) => parts.includes(fingerprint))
  if (!isExpected) {
    return new Response('Unknown part\n', { status: 403 })
  }
  await INSTALLERS.put(`parts/${fingerprint}`, request.body, { sha256: fingerprint })
  return new Response('Stored\n', { status: 201 })
}

async function assemble({ INSTALLERS, PLAN }, name) {
  const fingerprints = PLAN[name]
  if (!fingerprints) {
    return new Response('Unknown file\n', { status: 403 })
  }
  const upload = await INSTALLERS.createMultipartUpload(name)
  const uploaded = []
  for (const [index, fingerprint] of fingerprints.entries()) {
    const part = await INSTALLERS.get(`parts/${fingerprint}`)
    if (!part) {
      await upload.abort()
      return new Response(`Missing part ${index}\n`, { status: 409 })
    }
    uploaded.push(await upload.uploadPart(index + 1, part.body))
  }
  const { size } = await upload.complete(uploaded)
  await INSTALLERS.delete(fingerprints.map((fingerprint) => `parts/${fingerprint}`))
  return Response.json({ name, size })
}

export default {
  async fetch(request, env) {
    const address = ADDRESS.exec(new URL(request.url).pathname)?.groups
    if (address?.action === 'part' && request.method === 'PUT') {
      return storePart(request, env, address.name)
    }
    if (address?.action === 'assemble' && request.method === 'POST') {
      return assemble(env, address.name)
    }
    return new Response('Not found\n', { status: 404 })
  }
}
