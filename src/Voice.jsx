import { useState, useRef, useEffect } from 'react'

function connect(seat, status, error, ended, onVoice) {
  const peers = new Map()
  const socket = new WebSocket(
    (location.protocol === 'https:' ? 'wss://' : 'ws://') +
      location.host +
      '/api/voice/' +
      seat.id,
  )
  let stopped = false,
    track = null
  const send = (to, type, data) => {
    if (socket.readyState === 1) socket.send(JSON.stringify({ to, type, data }))
  }
  function update() {
    if (stopped) return
    const states = Array.from(peers.values(), (p) => p.pc.connectionState)
    const count = states.filter((s) => s === 'connected').length
    status(
      states.includes('failed')
        ? 'A connection failed. Rejoin to retry.'
        : count < states.length
          ? 'Connecting visitors…'
          : count
            ? count + 1 + ' seated · Live'
            : 'Just you · Waiting for visitors',
    )
  }
  function remove(id) {
    const peer = peers.get(id)
    if (!peer) return
    peers.delete(id)
    peer.pc.close()
    peer.audio.srcObject = null
    update()
  }
  function create(id) {
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }],
    })
    const audio = new Audio()
    const peer = {
      pc,
      audio,
      sender: pc.addTransceiver('audio', { direction: 'sendrecv' }).sender,
    }
    peers.set(id, peer)
    if (track) peer.sender.replaceTrack(track)
    pc.onicecandidate = ({ candidate }) => {
      if (candidate) send(id, 'candidate', candidate)
    }
    pc.onconnectionstatechange = update
    pc.ontrack = ({ track }) => {
      if (track.kind !== 'audio' || stopped) return
      audio.srcObject = new MediaStream([track])
      audio.play().catch(() => error('Tap Enable sound to hear visitors.'))
    }
    update()
    return peer
  }
  async function receive({ type, from, data, peers: ids }) {
    if (stopped) return
    if (type === 'welcome') {
      onVoice('listening')
      update()
      for (const id of ids) {
        if (stopped) return
        const { pc } = create(id)
        await pc.setLocalDescription(await pc.createOffer())
        send(id, 'offer', pc.localDescription)
      }
      return
    }
    if (type === 'leave') return remove(from)
    const peer = peers.get(from) || (type === 'offer' && create(from))
    if (!peer) return
    const { pc } = peer
    if (type === 'candidate') await pc.addIceCandidate(data)
    else {
      await pc.setRemoteDescription({ type, sdp: data.sdp })
      if (type === 'offer') {
        await pc.setLocalDescription(await pc.createAnswer())
        send(from, 'answer', pc.localDescription)
      }
    }
  }
  let queue = Promise.resolve()
  socket.onmessage = (e) => {
    queue = queue
      .then(() => receive(JSON.parse(e.data)))
      .catch(() => {
        if (!stopped) error('A visitor could not connect. Try rejoining.')
      })
  }
  let meter = null
  function stopMeter() {
    if (meter) {
      clearInterval(meter.timer)
      meter.ctx.close()
      meter = null
    }
  }
  function watch(media) {
    onVoice('mic')
    if (!window.AudioContext) return
    const ctx = new AudioContext()
    const analyser = ctx.createAnalyser()
    analyser.fftSize = 8192
    ctx.resume().catch(()=>{})
    ctx.createMediaStreamSource(media).connect(analyser)
    const samples = new Float32Array(analyser.fftSize)
    let loud = 0,
      speaking = false
    const timer = setInterval(() => {
      analyser.getFloatTimeDomainData(samples)
      let sum = 0
      for (const v of samples) sum += v * v
      if (Math.sqrt(sum / samples.length) > 0.012) loud = Date.now()
      const next = Date.now() - loud < 450
      if (next !== speaking) {
        speaking = next
        onVoice(next ? 'speaking' : 'mic')
      }
    }, 100)
    meter = { timer, ctx }
  }
  function close() {
    stopMeter()
    onVoice('off')
    stopped = true
    track?.stop()
    peers.forEach((_, id) => remove(id))
    socket.close()
  }
  socket.onclose = () => {
    if (!stopped) {
      close()
      ended()
    }
  }
  return {
    close,
    play: () => Promise.all(Array.from(peers.values(), (p) => p.audio.play())),
    async mic(enable) {
      if (!enable) {
        stopMeter()
        onVoice('listening')
        track?.stop()
        track = null
      } else {
        const media = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true },
          video: false,
        })
        if (stopped) {
          media.getTracks().forEach((t) => t.stop())
          return
        }
        track = media.getAudioTracks()[0]
        try {
          watch(media)
        } catch {
          onVoice('mic')
        }
      }
      try {
        await Promise.all(
          Array.from(peers.values(), (p) => p.sender.replaceTrack(track)),
        )
      } catch (e) {
        stopMeter()
        onVoice('listening')
        track?.stop()
        track = null
        throw e
      }
    },
  }
}

export default function Voice({ seat, stand, onVoice }) {
  const call = useRef(null)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [mic, setMic] = useState(false)
  const [busy, setBusy] = useState(false)
  function leave() {
    call.current?.close()
    call.current = null
    setMic(false)
    setStatus('')
    setError('')
  }
  useEffect(() => {
    const hide = () => {
      if (document.hidden) leave()
    }
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', leave)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', leave)
      call.current?.close()
    }
  }, [])
  function join() {
    setError('')
    setStatus('Joining…')
    call.current = connect(
      seat,
      setStatus,
      setError,
      () => {
        leave()
        setError('Bench full or disconnected. Try again.')
      },
      onVoice,
    )
  }
  async function toggle() {
    const active = call.current
    setBusy(true)
    setError('')
    try {
      await active.mic(!mic)
      if (active === call.current) setMic(!mic)
    } catch {
      setMic(false)
      setError('Microphone unavailable. Check browser permissions.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <aside className="voice" aria-label="Bench conversation">
      <strong>
        {seat.title} · {status || 'Take a seat'}
      </strong>
      {!status && (
        <p>
          Public voice chat · Up to six visitors. Join muted. Direct connections
          may reveal your IP to peers.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <div>
        {!status ? (
          <button className="primary" onClick={join}>
            Join & listen
          </button>
        ) : (
          <>
            <button
              className="primary"
              disabled={busy || status === 'Joining…'}
              onClick={toggle}
            >
              {mic ? 'Mute microphone' : 'Turn mic on'}
            </button>
            {error.includes('Enable sound') && (
              <button
                onClick={() =>
                  call.current
                    .play()
                    .then(() => setError(''))
                    .catch(() => {})
                }
              >
                Enable sound
              </button>
            )}
            <button onClick={leave}>Leave audio</button>
          </>
        )}
        <button
          onClick={() => {
            leave()
            stand()
          }}
        >
          Stand up
        </button>
      </div>
    </aside>
  )
}
