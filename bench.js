// One Durable Object per bench. Only signaling travels through this object.
export class Bench {
  constructor(ctx) {
    this.ctx = ctx
  }
  fetch() {
    const peers = this.ctx.getWebSockets().filter((ws) => ws.readyState === 1)
    if (peers.length >= 6) return new Response('Bench full', { status: 429 })
    const pair = new WebSocketPair()
    const id = crypto.randomUUID()
    this.ctx.acceptWebSocket(pair[1], [id])
    pair[1].serializeAttachment({ id, window: Date.now(), count: 0 })
    pair[1].send(
      JSON.stringify({
        type: 'welcome',
        peers: peers.map((p) => p.deserializeAttachment().id),
      }),
    )
    return new Response(null, { status: 101, webSocket: pair[0] })
  }
  webSocketMessage(socket, message) {
    const state = socket.deserializeAttachment()
    if (Date.now() - state.window > 10000) {
      state.count = 0
      state.window = Date.now()
    }
    if (
      typeof message !== 'string' ||
      message.length > 16384 ||
      ++state.count > 200
    )
      return socket.close(1008, 'Invalid signal')
    socket.serializeAttachment(state)
    let signal
    try {
      signal = JSON.parse(message)
    } catch {
      return
    }
    if (
      !signal ||
      !['offer', 'answer', 'candidate'].includes(signal.type) ||
      typeof signal.to !== 'string' ||
      signal.to.length !== 36 ||
      signal.to === state.id
    )
      return
    const peer = this.ctx.getWebSockets(signal.to)[0]
    if (peer?.readyState === 1)
      peer.send(
        JSON.stringify({
          from: state.id,
          type: signal.type,
          data: signal.data,
        }),
      )
  }
  webSocketClose(ws) {
    const from = ws.deserializeAttachment().id
    for (const peer of this.ctx.getWebSockets())
      if (peer !== ws && peer.readyState === 1)
        peer.send(JSON.stringify({ type: 'leave', from }))
    if (ws.readyState < 2) ws.close(1000)
  }
  webSocketError(ws) {
    this.webSocketClose(ws)
  }
}
