import { benchSpot, front, nearby } from './src/layout.js'

// The room only retains active sockets. Attachments survive Durable Object hibernation.
const send = (socket, message) => {
  if (socket.readyState === 1) socket.send(JSON.stringify(message))
}
const validPose = (p) =>
  [p.x, p.z, p.yaw].every(Number.isFinite) &&
  Math.abs(p.x) <= 15 &&
  p.z <= front &&
  p.z >= -50000
const current = (ws) => ws.deserializeAttachment().player
const color = (value, count) =>
  Number.isInteger(value) && value >= 0 && value < count ? value : 0

export class Atrium {
  constructor(ctx) {
    this.ctx = ctx
  }
  active() {
    return this.ctx.getWebSockets().filter((ws) => ws.readyState === 1)
  }
  broadcast(message, except) {
    const encoded = JSON.stringify(message)
    for (const ws of this.active()) if (ws !== except) ws.send(encoded)
  }
  fetch() {
    if (this.active().length >= 40)
      return new Response('Hall full', { status: 503 })
    const [client, socket] = Object.values(new WebSocketPair())
    this.ctx.acceptWebSocket(socket)
    const id = crypto.randomUUID()
    socket.serializeAttachment({
      id,
      player: null,
      start: Date.now(),
      messages: 0,
    })
    send(socket, {
      type: 'welcome',
      id,
      players: this.active().map(current).filter(Boolean),
    })
    return new Response(null, { status: 101, webSocket: client })
  }
  webSocketMessage(ws, raw) {
    const state = ws.deserializeAttachment()
    if (Date.now() - state.start >= 10000) {
      state.start = Date.now()
      state.messages = 0
    }
    if (typeof raw !== 'string' || raw.length > 512 || ++state.messages > 200) {
      ws.close(1008, 'Invalid presence update')
      return
    }
    ws.serializeAttachment(state)
    let m
    try {
      m = JSON.parse(raw)
    } catch {
      return
    }
    if (!m || typeof m !== 'object') return
    const { id } = state
    let p = state.player
    if (m.type === 'ping') {
      send(ws, { type: 'pong' })
      return
    }
    if (m.type === 'profile') {
      const name =
        typeof m.name === 'string' ? m.name.trim().replace(/\s+/gu, ' ') : ''
      if (!/^[\p{L}\p{N}\p{M} _.\-]{1,20}$/u.test(name)) return
      if (!p) {
        if (!validPose(m)) return
        p = { id, x: m.x, z: m.z, yaw: m.yaw, seat: null, voice: 'off' }
      }
      Object.assign(p, {
        name,
        body: m.body === 'woman' ? 'woman' : 'man',
        coat: color(m.coat, 6),
        skin: color(m.skin, 4),
        style: color(m.style, 3),
      })
    } else if (!p) return
    else if (m.type === 'move' && !p.seat && validPose(m)) {
      p.x = m.x
      p.z = m.z
      p.yaw = m.yaw
      state.player = p
      ws.serializeAttachment(state)
      this.broadcast({ type: 'move', id, x: p.x, z: p.z, yaw: p.yaw }, ws)
      return
    } else if (m.type === 'sit' && !p.seat && validPose(m)) {
      const seat = nearby(m)
      if (!seat || seat.id !== m.seat) {
        send(ws, { type: 'rejected' })
        return
      }
      const occupied = new Set(
        this.active()
          .map(current)
          .filter((other) => other?.seat === seat.id)
          .map((o) => o.slot),
      )
      const slot = [2, 3, 1, 4, 0, 5].find((i) => !occupied.has(i))
      if (slot === undefined) {
        send(ws, { type: 'rejected' })
        return
      }
      p.returnPose = { x: m.x, z: m.z, yaw: m.yaw }
      Object.assign(p, benchSpot(seat, slot), { seat: seat.id, slot })
    } else if (m.type === 'stand' && p.seat) {
      Object.assign(p, p.returnPose, { seat: null, voice: 'off' })
      delete p.slot
      delete p.returnPose
    } else if (
      m.type === 'voice' &&
      p.seat &&
      ['off', 'listening', 'mic', 'speaking'].includes(m.voice)
    ) {
      p.voice = m.voice
    } else return
    state.player = p
    ws.serializeAttachment(state)
    this.broadcast({ type: 'player', player: p })
  }
  webSocketClose(ws) {
    const { id } = ws.deserializeAttachment()
    this.broadcast({ type: 'left', id }, ws)
    if (ws.readyState < 2) ws.close(1000)
  }
  webSocketError(ws) {
    this.webSocketClose(ws)
  }
}
