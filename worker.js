import { countries } from './src/countries.js'
export { Atrium } from './presence.js'
export { Bench } from './bench.js'
function expand(row) {
  if (row.preview?.startsWith('[')) {
    row.photos = JSON.parse(row.preview)
    row.country = row.photos[0].country || null
    row.preview = row.photos[0].preview
  }
  return row
}
function profile(site, value) {
  if (!value) return ''
  const raw = value.replace(/^@/, '')
  const patterns = {
    X: /^(?:(?:https?:\/\/)?(?:www\.)?(?:x|twitter)\.com\/)?([a-z0-9_]{1,15})\/?$/i,
    Instagram:
      /^(?:(?:https?:\/\/)?(?:www\.)?instagram\.com\/)?([a-z0-9_][a-z0-9_.]{0,29})\/?$/i,
    Discord:
      /^(?:(?:https?:\/\/)?(?:www\.)?discord\.com\/users\/)?([0-9]{15,22})\/?$/i,
  }
  const match = raw.split(/[?#]/)[0].match(patterns[site])
  if (!match)
    bad(
      site === 'Discord'
        ? 'Use a numeric Discord user ID or profile link.'
        : 'Check your ' + site + ' profile.',
    )
  return match[1]
}
const json = Response.json
const bad = (message) => {
  throw json({ error: message }, { status: 400 })
}
const uuid = /^[0-9a-f-]{36}$/

function field(data, key, limit, required = false) {
  const value = data.get(key) || ''
  if (
    typeof value !== 'string' ||
    value.length > limit ||
    (required && !value.trim())
  )
    bad('Check your ' + key + '.')
  return value.trim()
}

async function handle(request, { DB, PHOTOS, WRITES, BENCHES, HALL }) {
  const url = new URL(request.url)
  const [, , action, id] = url.pathname.split('/')
  if (action === 'country' && request.method === 'GET') {
    const code = request.cf?.country || request.headers.get('CF-IPCountry')
    return json(
      { country: countries.includes(code) ? code : '' },
      {
        headers: { 'Cache-Control': 'private, no-store' },
      },
    )
  }
  if (action === 'presence' || url.pathname === '/api/stats') {
    if (
      request.headers.get('Origin') !== url.origin ||
      request.headers.get('Upgrade')?.toLowerCase() !== 'websocket'
    )
      bad('Invalid visit.')
    return HALL.get(HALL.idFromName('museum')).fetch(request)
  }
  if (action === 'voice') {
    if (
      request.headers.get('Origin') !== url.origin ||
      request.headers.get('Upgrade')?.toLowerCase() !== 'websocket' ||
      !/^seat-[0-3]$/.test(id)
    )
      bad('Invalid bench.')
    return BENCHES.get(BENCHES.idFromName(id)).fetch(request)
  }
  const write = request.method === 'POST'
  if (write) {
    if (request.headers.get('Origin') !== url.origin)
      bad('Please submit from Afterstill.')
    if (Number(request.headers.get('Content-Length')) > 25300000)
      bad('Use up to 24 MB of photos.')
    const result = await WRITES.limit({
      key: request.headers.get('cf-connecting-ip') || 'local',
    })
    if (!result.success)
      return json(
        { error: 'Please wait a minute before posting again.' },
        { status: 429 },
      )
  } else if (request.method !== 'GET')
    return new Response(null, { status: 405 })

  if (action === 'photo' && !write && uuid.test(id)) {
    const image = await PHOTOS.getWithMetadata(id, 'stream')
    if (image.value)
      return new Response(image.value, {
        headers: {
          'Content-Type': image.metadata.contentType,
          'Cache-Control': 'public,max-age=31536000,immutable',
          'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy': "default-src 'none'; sandbox",
        },
      })
  }

  if (
    action === 'comments' &&
    (/^sample(?:[0-9]|1[01])$/.test(id) ||
      (uuid.test(id) &&
        (await DB.prepare('SELECT id FROM exhibits WHERE id=?')
          .bind(id)
          .first())))
  ) {
    if (!write) {
      const before =
        Number(url.searchParams.get('before')) || Number.MAX_SAFE_INTEGER
      return json(
        (
          await DB.prepare(
            'SELECT * FROM comments WHERE exhibit=? AND id<? ORDER BY id DESC LIMIT 30',
          )
            .bind(id, before)
            .all()
        ).results,
      )
    }
    const data = await request.formData()
    const author = field(data, 'author', 32) || 'Anonymous'
    const body = field(data, 'body', 500, true)
    return json(
      await DB.prepare(
        'INSERT INTO comments(exhibit,author,body,created) VALUES(?,?,?,?) RETURNING *',
      )
        .bind(id, author, body, Date.now())
        .first(),
    )
  }

  if (!write && action === 'catalog') {
    const offset = Math.max(0, parseInt(url.searchParams.get('offset')) || 0)
    const { results } = await DB.prepare(
      `SELECT id,title,author,
 CASE WHEN preview IS NULL THEN substr(story,1,105) END AS story,
 CASE WHEN preview IS NULL THEN 0 WHEN substr(preview,1,1)='[' THEN json_array_length(preview) ELSE 1 END AS photoCount
 FROM exhibits ORDER BY created DESC,id LIMIT 500 OFFSET ?`,
    )
      .bind(offset)
      .all()
    return json(results)
  }
  if (
    !write &&
    uuid.test(id) &&
    (action === 'preview' || action === 'exhibit')
  ) {
    const row = await DB.prepare('SELECT * FROM exhibits WHERE id=?')
      .bind(id)
      .first()
    if (!row) return json({ error: 'Exhibit unavailable.' }, { status: 404 })
    const item = expand(row)
    if (action === 'exhibit') return json(item)
    const match = /^data:image\/(jpeg|webp);base64,(.+)$/.exec(item.preview)
    if (!match) return new Response(null, { status: 404 })
    return new Response(
      Uint8Array.from(atob(match[2]), (c) => c.charCodeAt(0)),
      {
        headers: {
          'Content-Type': 'image/' + match[1],
          'Cache-Control': 'public, max-age=86400',
        },
      },
    )
  }
  if (action === 'stories') {
    if (!write) {
      const offset = Math.max(0, parseInt(url.searchParams.get('offset')) || 0)
      return json(
        (
          await DB.prepare(
            'SELECT * FROM exhibits ORDER BY created DESC,id LIMIT 24 OFFSET ?',
          )
            .bind(offset)
            .all()
        ).results.map(expand),
      )
    }
    const data = await request.formData()
    const title = field(data, 'title', 70, true)
    const story = field(data, 'story', 3000, true)
    const author = field(data, 'author', 32) || 'Anonymous'
    const kind = field(data, 'kind', 24, true)
    if (
      !['Memory', 'Confession', 'Photograph', 'Unfinished dream'].includes(kind)
    )
      bad('Select a room.')
    const socials = {}
    for (const key of ['X', 'Instagram', 'Discord']) {
      const handle = profile(key, field(data, key, 130))
      if (handle && author === 'Anonymous')
        bad('Add a display name to show your social profiles.')
      if (handle) socials[key] = handle
    }
    const files = data.getAll('photo').filter((file) => file.size)
    const country = files.length ? field(data, 'country', 2) : ''
    if (country && !countries.includes(country)) bad('Choose a valid country.')
    const thumbs = data.getAll('preview')
    if (files.length > 6 || files.reduce((n, f) => n + f.size, 0) > 25165824)
      bad('Use up to six photos, 24 MB total.')
    if (!files.length && kind === 'Photograph') bad('Add a photograph.')
    const key = crypto.randomUUID()
    const saved = []
    try {
      for (const [i, photo] of files.entries()) {
        if (photo.size > 8388608) bad('Choose a photo under 8 MB.')
        const tag = String.fromCharCode(
          ...new Uint8Array(await photo.slice(0, 12).arrayBuffer()),
        )
        const type = tag.startsWith('\xff\xd8\xff')
          ? 'image/jpeg'
          : tag.startsWith('\x89PNG\r\n\x1a\n')
            ? 'image/png'
            : tag.startsWith('RIFF') && tag.endsWith('WEBP')
              ? 'image/webp'
              : null
        const preview = thumbs[i]
        if (
          !type ||
          typeof preview !== 'string' ||
          preview.length > 4096 ||
          !/^data:image\/(jpeg|webp);base64,[a-zA-Z0-9+/=]+$/.test(preview)
        )
          bad('Choose a JPEG, PNG or WebP file.')
        const id = i ? crypto.randomUUID() : key
        await PHOTOS.put(id, await photo.arrayBuffer(), {
          metadata: { contentType: type },
        })
        saved.push({ id, preview })
      }
      // One public country per story, stored with its first photo in D1.
      if (country) saved[0].country = country
      const preview =
        saved.length > 1 || country
          ? JSON.stringify(saved)
          : saved[0]?.preview || null
      const created = expand(
        await DB.prepare(
          'INSERT INTO exhibits VALUES(?,?,?,?,?,?,?,?) RETURNING *',
        )
          .bind(
            key,
            title,
            story,
            kind,
            author,
            JSON.stringify(socials),
            preview,
            Date.now(),
          )
          .first(),
      )
      // Notification failure must never roll back a committed upload.
      try {
        await HALL.get(HALL.idFromName('museum')).fetch(
          'https://hall/published',
        )
      } catch (error) {
        console.warn('Landing refresh failed', error.message)
      }
      return json(created)
    } catch (error) {
      await Promise.allSettled(saved.map((photo) => PHOTOS.delete(photo.id)))
      throw error
    }
  }
  return json({ error: 'Exhibit unavailable.' }, { status: 404 })
}

export default {
  async fetch(request, env) {
    try {
      // Pages forwards its original URL through the service binding.
      const url = new URL(request.url)
      if (url.hostname.endsWith('.workers.dev')) {
        url.protocol = 'https:'
        url.host = 'afterstill.pages.dev'
        return Response.redirect(url.href, 308)
      }
      if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request)
      return await handle(request, env)
    } catch (error) {
      if (error instanceof Response) return error
      console.error(error.message)
      return json(
        { error: 'The gallery is temporarily unavailable. Please try again.' },
        { status: 503 },
      )
    }
  },
}
