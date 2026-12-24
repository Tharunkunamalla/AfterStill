import { useEffect, useRef } from 'react'

const palettes = [
  ['#120c42', '#6d43db', '#ff77b3', '#ffe1a6'],
  ['#082046', '#1353cf', '#44dedb', '#ffefc6'],
  ['#380c40', '#b32b65', '#ff7441', '#fff091'],
  ['#141039', '#463bae', '#999aff', '#ffddff'],
  ['#260930', '#7f1685', '#ee59ef', '#fff0a5'],
  ['#121135', '#234c93', '#ff937a', '#ffebc1'],
]

const designs = [
  'sky',
  'rings',
  'ribbon',
  'rings',
  'sky',
  'sky',
  'ribbon',
  'sky',
  'rings',
  'ribbon',
  'ribbon',
  'rings',
]

// Share the same square coordinates across the gallery, story and index.
export function drawStudy(ctx, index, seconds = 0) {
  const [night, mid, light, sun] = palettes[index % palettes.length]
  const t = seconds * 0.46 + index * 2.3
  const { width } = ctx.canvas
  ctx.save()
  ctx.scale(width / 400, width / 400)
  const sky = ctx.createLinearGradient(60, 0, 300, 400)
  sky.addColorStop(0, night)
  sky.addColorStop(0.53, mid)
  sky.addColorStop(1, light)
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, 400, 400)
  if (designs[index] === 'rings') {
    ctx.translate(200, 200)
    ctx.rotate(t * 0.3)
    const band = ctx.createLinearGradient(-160, -110, 160, 110)
    band.addColorStop(0, sun)
    band.addColorStop(0.4, light)
    band.addColorStop(0.78, night)
    band.addColorStop(1, sun)
    ctx.strokeStyle = band
    ctx.lineWidth = 3
    for (let i = 0; i < 32; i++) {
      ctx.beginPath()
      ctx.ellipse(
        0,
        0,
        165 + 12 * Math.sin(i * 0.59 + t),
        70 + 28 * Math.sin(i * 0.19 + t),
        (i * Math.PI) / 32,
        0,
        Math.PI * 2,
      )
      ctx.stroke()
    }
    ctx.restore()
    return
  }
  if (designs[index] === 'ribbon') {
    ctx.translate(200, 200)
    ctx.rotate(0.65 * Math.sin(t * 0.38))
    for (let i = 0; i < 5; i++) {
      const offset = 120 * i - 245
      const curve = 165 * Math.cos(t + i * 0.9)
      const silk = ctx.createLinearGradient(-190, offset - 60, 190, offset + 70)
      silk.addColorStop(0, mid)
      silk.addColorStop(0.35 + 0.2 * Math.sin(t + i), i % 2 ? sun : light)
      silk.addColorStop(1, night)
      ctx.beginPath()
      ctx.moveTo(-300, offset + curve * 0.45)
      ctx.bezierCurveTo(
        -110,
        offset - curve,
        110,
        offset + curve,
        300,
        offset - curve * 0.45,
      )
      ctx.lineTo(300, 400)
      ctx.lineTo(-300, 400)
      ctx.fillStyle = silk
      ctx.fill()
      ctx.strokeStyle = sun + 'aa'
      ctx.lineWidth = 2
      ctx.stroke()
    }
    ctx.restore()
    return
  }
  const x = 200 + Math.sin(t * 0.62) * 65
  const y = 148 + Math.cos(t) * 31
  const glow = ctx.createRadialGradient(x, y, 10, x, y, 230)
  glow.addColorStop(0, light)
  glow.addColorStop(1, light + '00')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, 400, 400)
  ctx.fillStyle = sun
  ctx.beginPath()
  ctx.arc(x, y, 52 + 9 * Math.sin(t), 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = sun + 'aa'
  for (let j = 0; j < 4; j++) {
    ctx.beginPath()
    ctx.ellipse(
      x,
      y,
      85 + j * 20,
      85 - j * 11,
      t * 0.3 + j * 0.24,
      0,
      Math.PI * 2,
    )
    ctx.stroke()
  }
  for (let j = 0; j < 36; j++) {
    const a = (j * 137.51 + index * 73) % 400
    const b = ((j * j * 19.17) % 286) + 9 * Math.sin(t + j)
    ctx.beginPath()
    ctx.arc(a, b, 1.45 + Math.sin(t * 2 + j), 0, Math.PI * 2)
    ctx.fill()
  }
  for (let j = 0; j < 6; j++) {
    const base = 209 + j * 34
    const wave = ctx.createLinearGradient(0, base - 42, 0, base + 76)
    wave.addColorStop(0, j % 2 ? mid : light)
    wave.addColorStop(1, night)
    ctx.fillStyle = wave
    ctx.beginPath()
    ctx.moveTo(0, 410)
    for (let u = 0; u <= 400; u += 5) {
      ctx.lineTo(
        u,
        base +
          36 * Math.sin(u * 0.014 + t + j * 1.32) +
          16 * Math.sin(u * 0.027 - t * 0.7 + index),
      )
    }
    ctx.lineTo(400, 410)
    ctx.fill()
    ctx.strokeStyle = sun + '77'
    ctx.stroke()
  }
  ctx.restore()
}

export default function ColorStudy({ index, small = false }) {
  const ref = useRef()
  const size = small ? 40 : 640
  useEffect(() => {
    const ctx = ref.current.getContext('2d')
    drawStudy(ctx, index)
    if (small || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let frame,
      last = 0
    function tick(now) {
      if (now - last > 40) {
        drawStudy(ctx, index, now / 1000)
        last = now
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [index, small])
  return (
    <canvas
      ref={ref}
      className={small ? 'studyThumb' : 'study'}
      width={size}
      height={size}
      aria-hidden="true"
    />
  )
}
