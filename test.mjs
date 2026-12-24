import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { move, plan, roomAt, clear } from './src/layout.js'
import { samples } from './src/data.js'

const rooms = plan(samples)
assert.equal(rooms.length, 4)
for (const room of rooms) assert.ok(clear(-3.18, room.z - 1.72, rooms.length))
const p = { x: 0, z: 2 }
for (let i = 0; i < 150; i++) move(p, 0, -0.2, 4)
assert.equal(roomAt(p.z, 4), 3)
for (let i = 0; i < 150; i++) move(p, 0, 0.2, 4)
assert.equal(roomAt(p.z, 4), 0)
p.z = 0
for (let i = 0; i < 60; i++) move(p, -0.1, 0, 4)
assert.ok(p.x >= -3.01 && p.x <= -2.8, 'bench blocks walking')
for (let i = 0; i < 60; i++) move(p, 0, -0.1, 4)
assert.ok(p.z >= -3.47 && p.z <= -3.3, 'wall blocks walking')
console.log('Room layout and collision tests passed')

const browser = await chromium.launch({
  channel: process.env.BROWSER || 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 760 } })
  page.setDefaultTimeout(12000)
  const errors = [],
    photos = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (r) => {
    if (/-504.webp|api\/photo/.test(r.url())) photos.push(r.url())
  })
  page.on('response', (r) => {
    if (r.status() >= 400) console.error(r.status(), r.url())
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
  await page.mouse.move(420, 380, { steps: 6 })
  await page.waitForSelector('#instructions:has-text("Move closer")')
  await page.keyboard.down('w')
  await page.waitForSelector('#reticle.ready')
  await page.keyboard.up('w')
  await snap('near')
  assert.equal(photos.length, 1)
  await page.mouse.down()
  await page.mouse.up()
  await page.waitForSelector('dialog h2')
  assert.equal(await page.evaluate(() => !!document.pointerLockElement), false)
  await page.click('#close')
  await page.click('#exit')
  await page.click('#enter')
  await page.waitForSelector('canvas')
  await page.waitForTimeout(1200)
  await page.keyboard.down('w')
  await page.waitForSelector('.roomName:has-text("GALLERY 02")')
  await page.keyboard.up('w')
  await page.click('#exit')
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
  await page.setInputFiles('[name=photo]', 'public/0-504.webp')
  await page.click('form button')
  await page.waitForSelector('#reticle.ready')
  await page.mouse.click(195, 422)
  await page.waitForSelector('dialog img')
  const src = await page.getAttribute('dialog img', 'src')
  assert.deepEqual(
    await (await page.request.get(new URL(src, page.url()).href)).body(),
    await readFile('public/0-504.webp'),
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
