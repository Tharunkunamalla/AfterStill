import { useEffect, useRef } from 'react'

// Paint the landscape once per size. Animate only reflected scanlines and motes.
function paint(canvas) {
  const w = canvas.width,
    h = canvas.height
  const ctx = canvas.getContext('2d')
  const tall = w / h < 0.94
  const x = Math.round(w * (tall ? 0.5 : 0.731)),
    y = Math.round(h * (tall ? 0.795 : 0.688))
  const r = Math.round(
    Math.min(w * (tall ? 0.19 : 0.118), h * (tall ? 0.105 : 0.182)),
  )
  const top = y - r * 2.78
  let seed = 230
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  function colors(g, ...stops) {
    stops.forEach((v, i) => g.addColorStop(i / (stops.length - 1), v))
    return g
  }
  const rect = (c, a, b, d, e) => {
    ctx.fillStyle = c
    ctx.fillRect(a, b, d, e)
  }
  function haze(a, b, radius, ...stops) {
    rect(
      colors(ctx.createRadialGradient(a, b, 0, a, b, radius), ...stops),
      0,
      0,
      w,
      h,
    )
  }
  rect(
    colors(
      ctx.createLinearGradient(0, 0, 0, y),
      '#060b27',
      '#10215a',
      '#2946a5',
      '#8d88e2',
      '#ffb18d',
    ),
    0,
    0,
    w,
    h,
  )
  haze(x, y, r * 4.7, '#fff6d1', '#ff9c9bb0', '#a156ff44', '#6a66ff00')
  for (let i = 0; i < 850; i++) {
    const a = rand() * w,
      b = rand() * y,
      s = rand() ** 5 * r * 0.009 + 0.55
    ctx.globalAlpha = rand() * 0.75
    rect('#fff', a, b, s, s)
  }
  ctx.globalAlpha = 1
  // Fractal mountain profiles fade into haze along the horizon.
  for (let k = 0; k < 5; k++) {
    const c = ['#b680b9', '#916faa', '#6058a2', '#343d89', '#152559'][k]
    ctx.beginPath()
    let noise = 0
    const waves = Array.from({ length: 9 }, (_, j) => [
      rand() * 6,
      2 ** j * (2 + rand()),
      0.068 * 0.54 ** j,
    ])
    for (let i = 0; i <= w; i++) {
      const u = (i - x) / r
      noise = waves.reduce(
        (n, [phase, f, a]) => n + a * Math.sin(phase + u * f),
        0,
      )
      const height =
        (0.48 - k * 0.072 + noise * 1.7) * Math.min(1.6, Math.abs(u) * 0.55) +
        0.04
      ctx.lineTo(i, y - r * height)
    }
    ctx.lineTo(w, y)
    ctx.lineTo(0, y)
    ctx.closePath()
    ctx.fillStyle = colors(
      ctx.createLinearGradient(0, y - r * 0.68, 0, y),
      c,
      c + 'ab',
    )
    ctx.fill()
  }
  const arch = (radius, base) => {
    ctx.beginPath()
    ctx.moveTo(x - radius, base)
    ctx.arc(x, top + r, radius, Math.PI, 2 * Math.PI)
    ctx.lineTo(x + radius, base)
  }
  const floor = y - r * 0.145
  haze(x, y - r, r * 2.1, '#ffdfb8', '#ffb6b44d', '#ffb6b400')
  for (let i = 1; i <= 4; i++) {
    arch(r * (1 + i * 0.106), floor)
    ctx.strokeStyle = '#ffe0ce' + ['aa', '78', '56', '35'][i - 1]
    ctx.lineWidth = Math.max(1, r * 0.006)
    ctx.stroke()
  }
  arch(r, floor)
  ctx.fillStyle = colors(
    ctx.createLinearGradient(0, top, 0, floor),
    '#4943aa',
    '#dd8bba',
    '#ffb580',
    '#fff7c7',
  )
  ctx.fill()
  ctx.save()
  ctx.clip()
  haze(x, floor, r * 1.73, '#fff', '#ffffda', '#ffc28670', '#ff9ba400')
  for (let i = 0; i < 200; i++)
    rect(
      '#fff9',
      x + (rand() * 2 - 1) * r,
      top + rand() * r * 2.5,
      r * 0.006,
      r * 0.006,
    )
  ctx.restore()
  ctx.shadowColor = '#fff3bb'
  ctx.shadowBlur = r * 0.12
  for (let i = 0; i < 3; i++) {
    arch(r - i * r * 0.042, floor)
    ctx.strokeStyle = ['#fff9dc', '#fff2d4a6', '#ffd7be6a'][i]
    ctx.lineWidth = r * (i ? 0.009 : 0.025)
    ctx.stroke()
  }
  ctx.shadowBlur = 0
  for (let i = 0; i < 7; i++) {
    const width = r * (1 + i * 0.078)
    const b = floor + i * r * 0.021
    rect(
      colors(
        ctx.createLinearGradient(x - width, b, x + width, b),
        '#494071',
        '#ffb499',
        '#fff5c6',
        '#ffad88',
        '#494071',
      ),
      x - width,
      b,
      width * 2,
      r * 0.016,
    )
    rect('#392c5e', x - width, b + r * 0.014, width * 2, r * 0.009)
  }
  // Visitor silhouetted in the light
  ctx.save()
  ctx.translate(x, floor)
  ctx.scale(r / 100, r / 100)
  ctx.fillStyle = '#251b38'
  ctx.beginPath()
  ctx.arc(0, -26, 2.15, 0, Math.PI * 2)
  ctx.fill()
  ctx.fill(
    new Path2D(
      'M-4 -8 L-3 -22 Q0 -26 3 -22 L4 -8 H2 L2.5 0 H1 L0 -8 L-1 0 H-3 L-2 -8Z',
    ),
  )
  ctx.restore()
  const left = ctx.createLinearGradient(0, 0, x, 0)
  if (!tall)
    rect(colors(left, '#060d2ad9', '#0813388f', '#08093800'), 0, 0, x, h)
  else
    rect(
      colors(
        ctx.createLinearGradient(0, 0, 0, top),
        '#09113099',
        '#0e1b56b0',
        '#1b1e6911',
      ),
      0,
      0,
      w,
      top,
    )
  const data = ctx.getImageData(0, 0, w, y)
  for (let i = 0; i < data.data.length; i += 4) {
    let n = (rand() - 0.5) * 11
    for (let j = 0; j < 3; j++) data.data[i + j] += n
  }
  ctx.putImageData(data, 0, 0)
  const sky = document.createElement('canvas')
  sky.width = w
  sky.height = y
  sky.getContext('2d').drawImage(canvas, 0, 0)
  const water = colors(
    ctx.createLinearGradient(0, y, 0, h),
    '#1714404d',
    '#0e1a4c94',
    '#07102afd',
  )
  const lines = Array.from({ length: h - y }, () => rand() - 0.5)
  const sparks = Array.from({ length: 48 }, () => [
    rand() * w,
    rand() * y,
    rand() * 6,
  ])
  return (time) => {
    ctx.drawImage(sky, 0, 0)
    for (let i = 0; i < h - y; i++) {
      const d = i / (h - y),
        u = i / r
      const ripple =
        Math.sin(100 * Math.sqrt(u) - time * 1.6) +
        Math.sin(u * 53 - time) +
        lines[i] * 4
      const shift = r * (0.002 + d * 0.036) * ripple
      const sy = Math.max(
        0,
        Math.min(y - 1, Math.floor(y - 1 - i * 1.45 + shift * 0.75)),
      )
      const spread = r * (0.015 + d * 0.58)
      ctx.drawImage(
        sky,
        0,
        sy,
        w,
        1,
        shift - (spread * x) / w,
        y + i,
        w + spread,
        1,
      )
    }
    rect(water, 0, y, w, h - y)
    for (const [a, b, f] of sparks) {
      const s = (1 + Math.sin(time + f)) * r * 0.022
      const v = b + Math.sin(time * 0.45 + f) * r * 0.08
      ctx.fillStyle = '#fff5e4bb'
      ctx.beginPath()
      ctx.moveTo(a - s, v)
      ctx.quadraticCurveTo(a, v, a, v - s * 1.45)
      ctx.quadraticCurveTo(a, v, a + s, v)
      ctx.quadraticCurveTo(a, v, a, v + s * 1.45)
      ctx.quadraticCurveTo(a, v, a - s, v)
      ctx.fill()
    }
  }
}
export default function Threshold({ active }) {
  const ref = useRef()
  useEffect(() => {
    if (!active) return
    const canvas = ref.current
    let frame,
      last = 0,
      draw
    function resize() {
      const scale = Math.min(
        devicePixelRatio,
        2,
        2000 / innerWidth,
        1800 / innerHeight,
      )
      canvas.width = Math.round(innerWidth * scale)
      canvas.height = Math.round(innerHeight * scale)
      draw = paint(canvas)
      draw(0)
    }
    function tick(t) {
      if (t - last > 45) {
        draw(t / 1000)
        last = t
      }
      frame = requestAnimationFrame(tick)
    }
    resize()
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      frame = requestAnimationFrame(tick)
    window.addEventListener('resize', resize)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', resize)
    }
  }, [active])
  return <canvas ref={ref} id="threshold" aria-hidden="true" />
}
