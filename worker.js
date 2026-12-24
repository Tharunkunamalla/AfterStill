const json = Response.json
const bad = message => { throw json({error:message}, {status:400}) }
const uuid = /^[0-9a-f-]{36}$/

function field(data, key, limit, required=false) {
  const value = data.get(key) || ''
  if(typeof value !== 'string' || value.length > limit || (required && !value.trim())) bad('Check your '+key+'.')
  return value.trim()
}

async function handle(request, {DB, PHOTOS, WRITES}) {
  const url = new URL(request.url)
  const [, , action, id] = url.pathname.split('/')
  const write = request.method === 'POST'
  if(write) {
    if(request.headers.get('Origin') !== url.origin) bad('Please submit from Afterstill.')
    if(Number(request.headers.get('Content-Length')) > 8500000) bad('Choose a photo under 8 MB.')
    const result = await WRITES.limit({key: request.headers.get('cf-connecting-ip') || 'local'})
    if(!result.success) return json({error:'Please wait a minute before posting again.'},{status:429})
  } else if(request.method !== 'GET') return new Response(null,{status:405})

  if(action === 'photo' && !write && uuid.test(id)) {
    const image = await PHOTOS.getWithMetadata(id,'stream')
    if(image.value) return new Response(image.value,{headers:{
      'Content-Type':image.metadata.contentType,
      'Cache-Control':'public,max-age=31536000,immutable',
      'X-Content-Type-Options':'nosniff',
      'Content-Security-Policy':"default-src 'none'; sandbox"
    }})
  }

  if(action === 'comments' && (/^sample[0-5]$/.test(id) ||
    (uuid.test(id) && await DB.prepare('SELECT id FROM exhibits WHERE id=?').bind(id).first()))) {
    if(!write) {
      const before = Number(url.searchParams.get('before')) || Number.MAX_SAFE_INTEGER
      return json((await DB.prepare('SELECT * FROM comments WHERE exhibit=? AND id<? ORDER BY id DESC LIMIT 30').bind(id,before).all()).results)
    }
    const data = await request.formData()
    const author = field(data,'author',32) || 'Anonymous'
    const body = field(data,'body',500,true)
    return json(await DB.prepare('INSERT INTO comments(exhibit,author,body,created) VALUES(?,?,?,?) RETURNING *').bind(id,author,body,Date.now()).first())
  }

  if(action === 'stories') {
    if(!write) {
      const offset = Math.max(0,parseInt(url.searchParams.get('offset')) || 0)
      return json((await DB.prepare('SELECT * FROM exhibits ORDER BY created DESC,id LIMIT 24 OFFSET ?').bind(offset).all()).results)
    }
    const data = await request.formData()
    const title = field(data,'title',70,true)
    const story = field(data,'story',3000,true)
    const author = field(data,'author',32) || 'Anonymous'
    const kind = field(data,'kind',24,true)
    if(!['Memory','Confession','Photograph','Unfinished dream'].includes(kind)) bad('Select a room.')
    const socials = {}
    for(const key of ['X','Instagram','Discord']) {
      const handle = field(data,key,32).replace(/^@/,'')
      if(handle && !/^[a-zA-Z0-9_.]+$/.test(handle)) bad('Enter a '+key+' username, without the URL.')
      if(handle && author !== 'Anonymous') socials[key] = handle
    }
    const photo = data.get('photo')
    const key = crypto.randomUUID()
    let preview = null
    if(photo?.size) {
      if(photo.size>8388608) bad('Choose a photo under 8 MB.')
      const bytes = new Uint8Array(await photo.slice(0,12).arrayBuffer())
      const tag = String.fromCharCode(...bytes)
      const type = tag.startsWith('\xff\xd8\xff')?'image/jpeg':tag.startsWith('\x89PNG\r\n\x1a\n')?'image/png':tag.startsWith('RIFF') && tag.endsWith('WEBP')?'image/webp':null
      preview = field(data,'preview',4096,true)
      if(!type || !/^data:image\/(jpeg|webp);base64,[a-zA-Z0-9+/=]+$/.test(preview)) bad('Choose a JPEG, PNG or WebP file.')
      await PHOTOS.put(key,await photo.arrayBuffer(),{metadata:{contentType:type}})
    } else if(kind==='Photograph') bad('Add a photograph.')
    try {
      return json(await DB.prepare('INSERT INTO exhibits VALUES(?,?,?,?,?,?,?,?) RETURNING *')
        .bind(key,title,story,kind,author,JSON.stringify(socials),preview,Date.now()).first())
    } catch(error) {
      if(preview) await PHOTOS.delete(key)
      throw error
    }
  }
  return json({error:'Exhibit unavailable.'},{status:404})
}

export default {
  async fetch(request,env) {
    try { return await handle(request,env) }
    catch(error) {
      if(error instanceof Response) return error
      console.error(error.message)
      return json({error:'The gallery is temporarily unavailable. Please try again.'},{status:503})
    }
  }
}
