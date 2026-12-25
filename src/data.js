export const samples = [
  [
    'The last day of August',
    'Memory',
    'My sister took this on the day we packed up the house. I kept telling her to hurry. She kept saying the light was about to get good.\n\nShe was right.',
  ],
  [
    'In the middle of a laugh',
    'Confession',
    'I still have the voice note you sent the night we missed the last train. Neither of us says a single word in it. When I forget what it felt like to be twenty, I press play.',
  ],
  [
    'One more wave',
    'Photograph',
    'Every evening Dad would say “one more wave” until the lifeguard went home. This was the summer I finally learned to stand up on the board. He missed it because he was taking this picture.',
  ],
  [
    'The shop on the corner',
    'Memory',
    'For the first six months in a new city I ate here every Friday. The first time the owner asked “the usual?” I walked home smiling.',
  ],
  [
    'A garden of my own',
    'Unfinished dream',
    'I have carried the same packet of poppy seeds through five rented apartments. Someday I’ll have a patch of earth outside my kitchen window. I hope they still grow.',
  ],
  [
    'The long way home',
    'Photograph',
    'We knew the shortcut. We always took the long road anyway. For another twelve minutes we could ride side by side and talk about who we were going to be.',
  ],
  [
    'The borrowed car',
    'Memory',
    'The first time my brother trusted me with his car I drove all the way to the sea. I brought him back a bag of lemons and an empty tank.',
  ],
  [
    'Last ride',
    'Confession',
    'I told you the wheel had stopped at the top. Really I had asked the operator for one more turn.',
  ],
  [
    'A quieter audience',
    'Photograph',
    'Every afternoon at four she stretched across the strings. I learned to play with the soft pedal down.',
  ],
  [
    'The blue umbrella',
    'Confession',
    'I still take the long route past the café. Only once have I seen you there. I walked right by.',
  ],
  [
    'Before the sun',
    'Unfinished dream',
    'One day I want to cross the dunes on foot and sleep under a sky without streetlights.',
  ],
  [
    'A balcony in July',
    'Unfinished dream',
    'In the house we drew on napkins there was always a balcony wide enough for two chairs and a washing line.',
  ],
].map(([title, kind, story], i) => ({
  id: 'sample' + i,
  title,
  kind,
  story,
  author: 'Anonymous',
  sample: true,
  study: i,
}))

export const original = (item) => item.url || '/api/photo/' + item.id
export async function api(path, data) {
  const res = await fetch(
    '/api/' + path,
    data ? { method: 'POST', body: data } : {},
  )
  const value = await res.json()
  if (!res.ok) throw new Error(value.error)
  return value
}

export function checkPhotos(files) {
  if (
    files.length > 6 ||
    files.reduce((n, f) => n + f.size, 0) > 24 * 1024 * 1024
  )
    throw Error('Select up to six photos, 24 MB total.')
  for (const file of files) {
    if (
      !file.size ||
      !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)
    )
      throw Error('Choose a JPEG, PNG or WebP image.')
    if (file.size > 8388608) throw Error('Choose a photo under 8 MB.')
  }
}

export async function publish(data) {
  const files = data.getAll('photo').filter((f) => f.size)
  checkPhotos(files)
  for (const file of files) {
    if (file.size) {
      const bitmap = await createImageBitmap(file)
      const canvas = document.createElement('canvas')
      const scale = 24 / Math.max(bitmap.width, bitmap.height)
      canvas.width = Math.max(1, Math.round(bitmap.width * scale))
      canvas.height = Math.max(1, Math.round(bitmap.height * scale))
      canvas
        .getContext('2d')
        .drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      bitmap.close()
      data.append('preview', canvas.toDataURL('image/jpeg', 0.55))
    }
  }
  return api('stories', data)
}

export function myUploads() {
  try {
    return new Set(
      JSON.parse(localStorage.getItem('afterstill.uploads') || '[]'),
    )
  } catch {
    return new Set()
  }
}
export function rememberUpload(id) {
  try {
    localStorage.setItem(
      'afterstill.uploads',
      JSON.stringify([...myUploads().add(id)]),
    )
  } catch {}
}
