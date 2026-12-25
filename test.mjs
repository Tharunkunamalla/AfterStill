import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { move, plan, wallWindow, rowAt, roomAt, clear } from './src/layout.js'
import { PerspectiveCamera } from 'three'
import { createRig, barriers, follow, scrollZoom } from './src/camera.js'
import { samples } from './src/data.js'
import { Atrium } from './presence.js'

// Exercise a reconnect that arrives before the original socket has closed.
{
  const sockets = []
  const hall = new Atrium({
    getWebSockets: (tag) => (tag === 'visitor' ? sockets : []),
  })
  function join(browserId) {
    const socket = {
      readyState: 1,
      state: { id: crypto.randomUUID(), start: Date.now(), messages: 0 },
      messages: [],
      deserializeAttachment() {
        return structuredClone(this.state)
      },
      serializeAttachment(state) {
        this.state = structuredClone(state)
      },
      close(code) {
        this.code = code
        this.readyState = 3
      },
      send(raw) {
        this.messages.push(JSON.parse(raw))
      },
    }
    sockets.push(socket)
    hall.webSocketMessage(
      socket,
      JSON.stringify({
        type: 'profile',
        name: 'Guest 7893',
        browserId,
        x: 0,
        z: 10,
        yaw: 0,
      }),
    )
    return socket
  }
  const browserId = crypto.randomUUID()
  const old = join(browserId)
  const observer = join(crypto.randomUUID())
  const replacement = join(browserId)
  assert.equal(old.code, 4001)
  assert.equal(hall.active().length, 2)
  assert.ok(!JSON.stringify(observer.messages).includes(browserId))
  hall.webSocketClose(old)
  assert.equal(observer.messages.filter((m) => m.type === 'left').length, 1)
  replacement.state.lastSeen -= 76000
  hall.webSocketMessage(observer, JSON.stringify({ type: 'ping' }))
  assert.deepEqual(hall.active(), [observer])
  assert.equal(
    observer.messages.findLast((m) => m.type === 'left').id,
    replacement.state.id,
  )
  console.log(
    'Duplicate sessions, identical guest names and stale connection cleanup passed',
  )
}

const large = plan(
  Array.from({ length: 10001 }, (_, i) => ({ id: i.toString(16) })),
)
for (const r of large) {
  const visible = wallWindow(large, rowAt(r.z))
  assert.ok(visible.length <= 18 && visible.includes(r))
  assert.equal(roomAt(r.side * 8, r.z + 2, large), r.index)
  assert.ok(!clear(r.side * 8, r.z, large))
  assert.ok(barriers(large, rowAt(r.z)).length <= 18)
}
assert.ok(!wallWindow(large, 100).includes(large[0]))
console.log('10,001 exhibits passed bounded wall and collision checks')
const rooms = plan(samples)
const submissions = Array.from({ length: 8 }, (_, i) => ({
  id: (i + 4).toString(16).padStart(8, '0') + '-photo',
  preview: 'tiny',
}))
const mixed = [...samples, { id: 'text' }, ...submissions]
const placed = plan(mixed)
assert.deepEqual(placed, plan(mixed))
assert.deepEqual(
  new Set(placed.slice(0, 2).flatMap((r) => r.works)),
  new Set(submissions.slice(0, 6)),
)
assert.equal(new Set(placed.flatMap((r) => r.works)).size, mixed.length)
for (let slot = 0; slot < 6; slot++) {
  const photo = { id: String(slot).padStart(8, '0'), preview: 'tiny' }
  assert.equal(plan([photo, ...samples]).flatMap((r) => r.works)[slot], photo)
}
assert.equal(rooms.length, 4)
const rig = createRig([0, 1.65, 10.4])
const camera = new PerspectiveCamera()
const obstacles = barriers(rooms)
function settle() {
  for (let n = 0; n < 70; n++) follow(camera, rig, obstacles, 1 / 60)
}
settle()
assert.ok(rig.showAvatar && camera.position.z > 14)
scrollZoom(rig, 10)
settle()
assert.ok(!rig.showAvatar && camera.position.equals(rig.position))
scrollZoom(rig, -0.8)
settle()
assert.ok(rig.showAvatar)
scrollZoom(rig, -10)
rig.position.set(-8, 1.65, -1)
follow(camera, rig, obstacles, 1 / 60)
assert.ok(camera.position.z < -0.33 && !rig.showAvatar)
rig.position.x = 0
settle()
assert.ok(rig.showAvatar && camera.position.z > 5)
assert.deepEqual(rig.position.toArray(), [0, 1.65, -1])
console.log('Zoom and wall obstruction tests passed')
const base = 'http://127.0.0.1:' + (process.env.TEST_PORT || 8791)
assert.equal(rooms.flatMap((r) => r.frames).length, 12)
for (const r of rooms)
  for (const f of r.frames) assert.ok(clear(f.x, f.z + 2.25, rooms))
const p = { x: 0, z: 10 }
for (let i = 0; i < 103; i++) move(p, 0, -0.2, rooms)
assert.equal(roomAt(p.x, p.z, rooms), -1)
assert.ok(p.z < -10.3)
assert.equal(
  clear(-3.25, -10, rooms),
  false,
  'extended ends of the six-seat benches block movement',
)
for (let i = 0; i < 40; i++) move(p, -0.2, 0, rooms)
assert.equal(roomAt(p.x, p.z, rooms), 2)
for (let i = 0; i < 40; i++) move(p, 0, -0.2, rooms)
assert.ok(p.z > -11.4 && p.z < -11)
assert.ok(!clear(-3.25, 4, rooms))
console.log('Room layout and collision tests passed')

const browser = await chromium.launch({
  channel: process.env.BROWSER || 'chrome',
  args: [
    '--enable-unsafe-swiftshader',
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
  ],
})
try {
  const context = await browser.newContext({
    viewport: { width: 1200, height: 760 },
  })
  const page = await context.newPage()
  page.setDefaultTimeout(22000)
  const presence = []
  page.on('websocket', (socket) => {
    if (socket.url().endsWith('/api/presence'))
      socket.on('framereceived', (frame) =>
        presence.push(JSON.parse(frame.payload)),
      )
  })
  const errors = [],
    photos = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (r) => {
    if (/api\/photo/.test(r.url())) photos.push(r.url())
  })
  page.on('response', (r) => {
    if (r.status() >= 400) console.error(r.status(), r.url())
  })
  await page.addInitScript(() => {
    window.connections = []
    window.RTCPeerConnection = class extends RTCPeerConnection {
      constructor(...args) {
        super(...args)
        window.connections.push(this)
      }
    }
  })
  await page.goto(base, { waitUntil: 'networkidle' })
  const watcher = await context.newPage()
  await watcher.goto(base)
  const online = (n) =>
    watcher
      .waitForSelector('.liveCounts b:first-child', { state: 'attached' })
      .then(() =>
        watcher.waitForFunction(
          (n) =>
            document.querySelector('.liveCounts b')?.textContent === String(n),
          n,
        ),
      )
  await online(0)
  await page.bringToFront()
  const snap = async (name) => {
    await page.waitForTimeout(1200)
    if (process.env.SNAP)
      await page.screenshot({ path: process.env.SNAP + '/' + name + '.jpg' })
  }
  await snap('desktop')
  assert.equal(photos.length, 0)
  await page.click('#enter')
  await page.waitForSelector('canvas[data-ready]')
  const prompt = page.locator('#instructions')
  await prompt.waitFor({ state: 'visible' })
  assert.match(await prompt.innerText(), /Scroll to zoom/)
  await page.waitForTimeout(5200)
  assert.ok(await prompt.isVisible())
  async function chooseView(page, mode) {
    const button = page.getByRole('button', {
      name: mode === 'first' ? 'First person' : 'Third person',
      exact: true,
    })
    await button.click()
    await page.waitForSelector('canvas[data-view=' + mode + ']')
    assert.equal(await button.getAttribute('aria-pressed'), 'true')
  }
  await chooseView(page, 'first')
  await chooseView(page, 'third')
  await snap('gallery')
  assert.equal(photos.length, 0)
  await page.mouse.click(600, 380)
  await page.waitForFunction(() => !!document.pointerLockElement)
  await page.waitForSelector('canvas[data-view=third]')
  await page.mouse.wheel(0, -720)
  await page.waitForSelector('canvas[data-view=first]')
  assert.equal(
    await page.locator('.viewSelector [aria-pressed=true]').innerText(),
    'First person',
  )
  await snap('eyeView')
  await page.mouse.wheel(0, 500)
  await page.waitForSelector('canvas[data-view=third]')
  await page.keyboard.press('v')
  await page.waitForSelector('canvas[data-view=first]')
  await page.keyboard.press('v')
  await page.waitForSelector('canvas[data-view=third]')
  assert.equal(photos.length, 0)
  await page.mouse.move(335, 380, { steps: 6 })
  assert.match(await prompt.innerText(), /W A S D/)
  await page.keyboard.down('w')
  await prompt.waitFor({ state: 'hidden' })
  await page.waitForSelector('#reticle.ready')
  await page.keyboard.up('w')
  await prompt.waitFor({ state: 'visible' })
  assert.equal(await prompt.innerText(), 'Click to read')
  await snap('near')
  assert.ok(photos.length <= 3)
  await page.mouse.down()
  await page.mouse.up()
  await page.waitForSelector('dialog h2')
  const mockComments = '**/api/comments/**'
  await page.route(mockComments, (route) => {
    const rows = Array.from({ length: 35 }, (_, i) => ({
      id: 35 - i,
      author: ['Rin', 'Asha', 'Mateo'][i % 3],
      created: Date.now() - i * 86400000,
      body: [
        'This brought back a memory of home.',
        'Thank you for sharing this.',
        'I remember the light looking just like this in late summer.',
      ][i % 3],
    }))
    return route.fulfill({
      json: route.request().url().includes('before=')
        ? rows.slice(30)
        : rows.slice(0, 30),
    })
  })
  await snap('reader')
  await page.click('#tabComments')
  await page.waitForSelector('article')
  await page.fill('#discussion textarea', 'Keep my draft')
  await page.click('#tabStory')
  await page.click('#tabComments')
  assert.equal(await page.inputValue('#discussion textarea'), 'Keep my draft')
  await snap('thread')
  const formTop = await page.locator('#discussion').boundingBox()
  await page.click('.thread > button')
  await page.waitForSelector('article:nth-child(35)')
  assert.ok(await page.locator('.thread').evaluate((el) => el.scrollTop > 0))
  assert.equal(await page.locator('dialog').evaluate((el) => el.scrollTop), 0)
  assert.deepEqual(await page.locator('#discussion').boundingBox(), formTop)
  await page.unroute(mockComments)
  assert.equal(await page.evaluate(() => !!document.pointerLockElement), false)
  await page.click('#close')
  await page.click('#exit')
  await page.click('#enter')
  await page.waitForSelector('canvas[data-ready]')
  await prompt.waitFor({ state: 'visible' })
  await page.waitForSelector('#visitors:has-text("1 here")')
  async function customize(p, name, coat, style, body) {
    await p.click('#visitors')
    await p.getByRole('button', { name: body, exact: true }).click()
    await p.fill('input[name=username]', name)
    await p.click('[aria-label="coat ' + coat + '"]')
    await p.click('[aria-label="' + style + '"]')
    await p.click('.visitors .primary')
    await p.waitForSelector('.visitors', { state: 'hidden' })
  }
  await customize(page, 'Mika', 2, 'Headset', 'Man')
  const duplicate = await context.newPage()
  await duplicate.goto(base)
  await duplicate.click('#enter')
  await duplicate.waitForSelector('#visitors:has-text("1 here")')
  await page.waitForSelector('#gallery', { state: 'detached' })
  await page.bringToFront()
  await page.click('#enter')
  await page.waitForSelector('#visitors:has-text("1 here")')
  await duplicate.waitForSelector('#gallery', { state: 'detached' })
  await duplicate.close()
  await page.waitForSelector('canvas[data-ready]')
  console.log('Same-browser tab takeover passed')
  await page.keyboard.down('w')
  await page.keyboard.down('a')
  await page.waitForSelector('#sit')
  await page.keyboard.up('a')
  await page.keyboard.up('w')
  assert.equal(await page.innerText('#sit .sitKey'), 'F to sit')
  await page.keyboard.press('f')
  await page.waitForSelector('.voice')
  assert.doesNotMatch(await page.innerText('.voice'), /reveal your IP/i)
  await chooseView(page, 'first')
  await chooseView(page, 'third')
  await page.click('.voice .primary')
  await page.waitForSelector('.voice:has-text("Waiting for visitors")')
  const guest = await browser.newPage({ viewport: { width: 700, height: 460 } })
  guest.setDefaultTimeout(22000)
  await guest.goto(base, { waitUntil: 'networkidle' })
  await guest.click('#enter')
  await guest.waitForSelector('canvas[data-ready]')
  await guest.waitForSelector('#visitors:has-text("2 here")')
  await customize(guest, 'River', 1, 'Beanie', 'Woman')
  await page.waitForSelector('#visitors:has-text("2 here")')
  await online(2)
  await guest.keyboard.down('w')
  await guest.keyboard.down('a')
  await guest.waitForSelector('#sit').catch(async (e) => {
    console.log(await guest.innerText('body'))
    throw e
  })
  await guest.keyboard.up('a')
  await guest.keyboard.up('w')
  await guest.keyboard.press('f')
  await guest.click('.voice .primary')
  await guest
    .waitForSelector('.voice:has-text("2 seated")')
    .catch(async (e) => {
      console.log(
        await guest.innerText('.voice'),
        await page.innerText('.voice'),
      )
      throw e
    })
  await page.waitForSelector('.voice:has-text("2 seated")')
  await guest.click('.voice .primary')
  await guest.waitForSelector('.voice:has-text("Mute microphone")')
  const visitors = presence
    .filter((m) => m.type === 'player')
    .map((m) => m.player)
  const river = visitors.findLast((p) => p.name === 'River')
  const mika = visitors.findLast((p) => p.name === 'Mika')
  assert.equal(river.seat, mika.seat)
  assert.notEqual(river.slot, mika.slot)
  assert.equal(river.coat, 0)
  assert.equal(river.body, 'woman')
  assert.ok(
    presence.some((m) => m.type === 'move' && m.id === river.id && m.z < 10),
  )
  await page.waitForFunction(async () => {
    const stats = await window.connections[0].getStats()
    return Array.from(stats.values()).some(
      (r) =>
        r.type === 'inbound-rtp' && r.kind === 'audio' && r.packetsReceived > 3,
    )
  })
  for (
    let i = 0;
    i < 60 &&
    !presence.some(
      (m) => m.player?.id === river.id && m.player.voice === 'speaking',
    );
    i++
  )
    await page.waitForTimeout(150)
  if (process.env.SNAP)
    await page.screenshot({ path: process.env.SNAP + '/speaking.jpg' })
  console.log(
    'Voice transitions',
    presence
      .filter((m) => m.player?.id === river.id)
      .map((m) => m.player.voice),
  )
  assert.ok(
    presence.some(
      (m) => m.player?.id === river.id && m.player.voice === 'speaking',
    ),
  )
  await guest.click('.voice .primary')
  await guest.waitForSelector('.voice:has-text("Turn mic on")')
  await page.waitForTimeout(350)
  assert.equal(
    presence.findLast((m) => m.player?.id === river.id).player.voice,
    'listening',
  )
  await guest.getByText('Stand up').click()
  await page.waitForSelector('.voice:has-text("Waiting for visitors")')
  await guest.close()
  await online(1)
  await page.waitForSelector('#visitors:has-text("1 here")')
  assert.ok(presence.some((m) => m.type === 'left' && m.id === river.id))
  await page.getByText('Stand up').click()
  await page.click('#exit')
  console.log('Bench conversation, mute controls and disconnect passed')
  console.log('Pointer lock, deferred photos, frame clicks and walking passed')
  await page.setViewportSize({ width: 390, height: 844 })
  await snap('phone')
  await page.click('#enter')
  await page.waitForSelector('#stick')
  assert.match(await prompt.innerText(), /Joystick to walk/)
  await chooseView(page, 'first')
  await chooseView(page, 'third')
  await snap('mobileRoom')
  const stick = await page.locator('#stick').boundingBox()
  await page.mouse.move(stick.x + stick.width / 2, stick.y + 18)
  await page.mouse.down()
  await prompt.waitFor({ state: 'hidden' })
  await page.mouse.up()
  assert.ok(await prompt.isHidden())
  await page.click('#exit')
  const title = 'Photo ' + Date.now()
  await page.click('#share')
  assert.equal(await page.locator('select[name=kind]').count(), 0)
  await snap('shareMobile')
  await page.fill('[name=title]', title)
  await page.fill('[name=story]', 'Local only')
  await page.click('summary')
  await page.fill('[name=author]', 'Example')
  await page.fill(
    '[name=Discord]',
    'https://discord.com/users/123456789012345678',
  )
  await page.fill('[name=Instagram]', '@example')
  await page.fill('[name=X]', 'https://x.com/example')
  const uploads = await Promise.all(
    ['#893abc', '#38aeec'].map(async (background, i) => ({
      name: 'color' + i + '.webp',
      mimeType: 'image/webp',
      buffer: await sharp({
        create: { width: 120, height: 120, channels: 3, background },
      })
        .webp()
        .toBuffer(),
    })),
  )
  assert.equal(await page.locator('[name=country]').count(), 0)
  const { country } = await (
    await page.request.get(base + '/api/country')
  ).json()
  async function checkCountry() {
    if (country)
      assert.ok(
        (await page.innerText('.storyCountry'))
          .toLowerCase()
          .includes(
            new Intl.DisplayNames(['en'], { type: 'region' })
              .of(country)
              .toLowerCase(),
          ),
      )
    else {
      await page.waitForSelector('#paneStory')
      assert.equal(await page.locator('.storyCountry').count(), 0)
    }
  }
  await page.setInputFiles('[name=photo]', uploads)
  assert.equal(await page.locator('.countryNotice').count(), 0)
  await page.getByRole('button', { name: 'Remove color1.webp' }).click()
  assert.equal(await page.locator('.photoTile').count(), 1)
  await page.setInputFiles('[name=photo]', uploads[1])
  assert.equal(await page.locator('.photoTile').count(), 2)
  assert.equal(await page.locator('[name=country]').count(), 0)
  await page.locator('.composer').evaluate((form) => {
    const input = document.createElement('input')
    input.type = 'hidden'
    input.name = 'country'
    input.value = 'XX'
    form.append(input)
  })
  await page.getByRole('button', { name: 'Publish story' }).click()
  await watcher.waitForSelector('.liveCounts:has-text("2 photos")')
  assert.doesNotMatch(
    await watcher.locator('.liveCounts').innerText(),
    /stories/i,
  )
  await watcher.close()
  await page.waitForSelector('#reticle.ready')
  await page.mouse.click(195, 422)
  await page.waitForSelector('dialog img')
  await checkCountry()
  const src = await page.getAttribute('dialog .full', 'src')
  assert.deepEqual(
    await (await page.request.get(new URL(src, page.url()).href)).body(),
    uploads[0].buffer,
  )
  await page.click('[aria-label="View photo 2"]')
  assert.notEqual(await page.getAttribute('.full', 'src'), src)
  assert.deepEqual(
    await page
      .locator('.links a')
      .evaluateAll((nodes) => nodes.map((n) => n.href)),
    [
      'https://x.com/example',
      'https://instagram.com/example',
      'https://discord.com/users/123456789012345678',
    ],
  )
  await snap('readerMobile')
  const selectedSrc = await page.getAttribute('.full', 'src')
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (url) => {
          window.copiedLink = url
        },
      },
    }),
  )
  await page.click('.copyPhoto')
  await page.getByText('Link copied').waitFor()
  const link = await page.evaluate(() => window.copiedLink)
  assert.equal(
    new URL(link).searchParams.get('photo'),
    selectedSrc.split('/').pop(),
  )
  await page.click('#tabComments')
  await page.fill('[name=body]', 'Test reply')
  await page.fill('[name=author]', 'Visitor')
  await page.click('#discussion button')
  await page.waitForSelector('article')
  await snap('threadMobile')
  await page.reload({ waitUntil: 'networkidle' })
  await page.click('#enter')
  await page.click('#index')
  const archive = page.locator('.archive:visible')
  await archive.waitFor()
  assert.equal(await archive.getByRole('heading').count(), 0)
  await archive.locator('img').first().waitFor()
  assert.equal(await archive.locator('.studyThumb').count(), samples.length)
  await snap('index')
  const search = archive.getByRole('searchbox')
  await search.fill('EXAMPLE')
  assert.equal(await archive.locator('.frameResult').count(), 1)
  await search.fill('no such upload')
  await archive.getByRole('status').waitFor()
  await search.fill('')
  await archive.getByText('My uploads').click()
  assert.equal(await archive.locator('.frameResult').count(), 1)
  await archive.locator('.jumpFrame').click()
  await page.waitForSelector('#reticle.ready')
  await page.keyboard.press('e')
  await page.getByText(title, { exact: true }).waitFor()
  await page.click('#close')
  await page.click('#index')
  await search.fill(title.toLowerCase())
  await page.getByRole('button', { name: title, exact: true }).click()
  await checkCountry()
  await page.click('#tabComments')
  await page.waitForSelector('article')
  assert.match(await page.innerText('article'), /Visitor.*Test reply/s)
  await page.goto(link)
  await page.waitForSelector('#reticle.ready')
  await page.keyboard.press('e')
  await page.waitForSelector('dialog .full')
  assert.equal(await page.getAttribute('.full', 'src'), selectedSrc)
  await page.click('#close')
  await page.click('#exit')
  assert.equal(new URL(page.url()).search, '')
  await page.goto(base + '/?frame=missing')
  await page.waitForSelector('#enter')
  assert.equal(new URL(page.url()).search, '')
  console.log(
    'Shared album photo, direct frame arrival and missing link fallback passed',
  )
  assert.deepEqual(errors, [])
  console.log(
    'Story index, upload, original bytes and persistent comments passed',
  )
} finally {
  await browser.close()
}
