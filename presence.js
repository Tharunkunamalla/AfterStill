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
    return this.ctx.getWebSockets('visitor').filter((ws) => ws.readyState === 1)
  }
  counts() {
    return { online: this.active().filter((ws) => current(ws)).length }
  }
  updateLanding(message = this.counts()) {
    for (const observer of this.ctx.getWebSockets('stats'))
      send(observer, message)
  }
  retire(ws, code, reason) {
    const state = ws.deserializeAttachment()
    if (state.retired) return
    ws.serializeAttachment({ id: state.id, player: null, retired: true })
    if (ws.readyState === 1) ws.close(code, reason)
    if (state.player) {
      this.broadcast({ type: 'left', id: state.id }, ws)
      this.updateLanding()
    }
  }
  prune() {
    const now = Date.now()
    for (const ws of this.active()) {
      const state = ws.deserializeAttachment()
      // Clients ping every 22s, including while seated or standing still.
      if (now - (state.lastSeen ?? state.start) > 75000)
        this.retire(ws, 4000, 'Session expired')
    }
  }
  broadcast(message, except) {
    const encoded = JSON.stringify(message)
    for (const ws of this.active()) if (ws !== except) ws.send(encoded)
  }
  fetch(request) {
    const path = new URL(request.url).pathname
    if (path === '/published') {
      this.updateLanding({ refresh: true })
      return new Response(null, { status: 204 })
    }
    this.prune()
    if (path === '/api/stats') {
      const pair = new WebSocketPair()
      this.ctx.acceptWebSocket(pair[1], ['stats'])
      pair[1].serializeAttachment({ observer: true })
      send(pair[1], this.counts())
      return new Response(null, { status: 101, webSocket: pair[0] })
    }
    if (this.active().length >= 40)
      return new Response('Hall full', { status: 503 })
    const [client, socket] = Object.values(new WebSocketPair())
    this.ctx.acceptWebSocket(socket, ['visitor'])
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
    if (state.retired) return
    if (state.observer) {
      if (raw !== 'ping') return ws.close(1008, 'Read only')
      this.prune()
      send(ws, this.counts())
      return
    }
    state.lastSeen = Date.now()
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
      this.prune()
      send(ws, { type: 'pong' })
      return
    }
    if (m.type === 'profile') {
      const name =
        typeof m.name === 'string' ? m.name.trim().replace(/\s+/gu, ' ') : ''
      if (!/^[\p{L}\p{N}\p{M} _.\-]{1,20}$/u.test(name)) return
      if (!p) {
        if (!validPose(m)) return
        // Keep the browser key private to the attachment, never in player data.
        if (
          typeof m.browserId === 'string' &&
          /^[0-9a-f-]{36}$/.test(m.browserId)
        ) {
          state.browserId = m.browserId
          for (const other of this.active()) {
            if (
              other !== ws &&
              other.deserializeAttachment().browserId === state.browserId
            )
              this.retire(other, 4001, 'Hall opened in another tab')
          }
        }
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
    if (!state.joined) {
      state.joined = true
      ws.serializeAttachment(state)
      this.updateLanding()
    }
  }
  webSocketClose(ws) {
    this.retire(ws, 1000, 'Left the hall')
  }
  webSocketError(ws) {
    this.webSocketClose(ws)
  }
}
