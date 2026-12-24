import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { move, plan, roomAt, clear } from './src/layout.js'
import { samples } from './src/data.js'

const rooms = plan(samples)
assert.equal(rooms.length, 4)
assert.equal(rooms.flatMap((r) => r.frames).length, 12)
for (const r of rooms)
  for (const f of r.frames) assert.ok(clear(f.x, f.z + 2.25, rooms))
const p = { x: 0, z: 10 }
for (let i = 0; i < 100; i++) move(p, 0, -0.2, rooms)
assert.equal(roomAt(p.x, p.z, rooms), -1)
assert.ok(p.z < -9)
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
  const page = await browser.newPage({ viewport: { width: 1200, height: 760 } })
  page.setDefaultTimeout(22000)
  const errors = [],
    photos = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (r) => {
    if (/-504.webp|api\/photo/.test(r.url())) photos.push(r.url())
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
  await page.goto('http://127.0.0.1:8791', { waitUntil: 'networkidle' })
  const snap = async (name) => {
    await page.waitForTimeout(1200)
    if (process.env.SNAP)
      await page.screenshot({ path: process.env.SNAP + '/' + name + '.jpg' })
  }
  await snap('desktop')
  assert.equal(photos.length, 0)
  await page.click('#enter')
  await page.waitForSelector('canvas')
  await snap('gallery')
  assert.equal(photos.length, 0)
  await page.mouse.click(600, 380)
  await page.waitForFunction(() => !!document.pointerLockElement)
  await page.mouse.move(335, 380, { steps: 6 })
  await page.waitForSelector('#instructions:has-text("Move closer")')
  await page.keyboard.down('w')
  await page.waitForSelector('#reticle.ready')
  await page.keyboard.up('w')
  await snap('near')
  assert.ok(photos.length >= 1 && photos.length <= 3)
  await page.mouse.down()
  await page.mouse.up()
  await page.waitForSelector('dialog h2')
  assert.equal(await page.evaluate(() => !!document.pointerLockElement), false)
  await page.click('#close')
  await page.click('#exit')
  await page.click('#enter')
  await page.waitForSelector('canvas')
  await page.waitForSelector('canvas[data-ready]')
  await page.keyboard.down('w')
  await page.keyboard.down('a')
  await page.waitForSelector('#sit')
  await page.keyboard.up('a')
  await page.keyboard.up('w')
  await page.keyboard.press('f')
  await page.click('.voice .primary')
  await page.waitForSelector('.voice:has-text("Waiting for visitors")')
  const guest = await browser.newPage({ viewport: { width: 700, height: 460 } })
  guest.setDefaultTimeout(22000)
  await guest.goto('http://127.0.0.1:8791', { waitUntil: 'networkidle' })
  await guest.click('#enter')
  await guest.waitForSelector('canvas[data-ready]')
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
  await page.waitForFunction(async () => {
    const stats = await window.connections[0].getStats()
    return Array.from(stats.values()).some(
      (r) =>
        r.type === 'inbound-rtp' && r.kind === 'audio' && r.packetsReceived > 3,
    )
  })
  await guest.click('.voice .primary')
  await guest.waitForSelector('.voice:has-text("Turn mic on")')
  await guest.getByText('Stand up').click()
  await page.waitForSelector('.voice:has-text("Waiting for visitors")')
  await guest.close()
  await page.getByText('Stand up').click()
  await page.click('#exit')
  console.log('Bench conversation, mute controls and disconnect passed')
  console.log('Pointer lock, deferred photos, frame clicks and walking passed')
  await page.setViewportSize({ width: 390, height: 844 })
  await snap('phone')
  await page.click('#enter')
  await page.waitForSelector('#stick')
  await snap('mobileRoom')
  await page.click('#exit')
  const title = 'Photo ' + Date.now()
  await page.click('#share')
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
  await page.setInputFiles('[name=photo]', [
    'public/0-504.webp',
    'public/1-504.webp',
  ])
  await page.click('form button')
  await page.waitForSelector('#reticle.ready')
  await page.mouse.click(195, 422)
  await page.waitForSelector('dialog img')
  const src = await page.getAttribute('dialog .full', 'src')
  assert.deepEqual(
    await (await page.request.get(new URL(src, page.url()).href)).body(),
    await readFile('public/0-504.webp'),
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
  await page.fill('[name=body]', 'Test reply')
  await page.fill('[name=author]', 'Visitor')
  await page.click('#discussion button')
  await page.waitForSelector('article')
  await page.reload({ waitUntil: 'networkidle' })
  await page.click('#enter')
  await page.click('#index')
  await page.getByRole('button', { name: title }).click()
  await page.waitForSelector('article')
  assert.match(await page.innerText('article'), /Visitor.*Test reply/s)
  assert.deepEqual(errors, [])
  console.log(
    'Story index, upload, original bytes and persistent comments passed',
  )
} finally {
  await browser.close()
}
