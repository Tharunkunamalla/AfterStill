import { useState, useEffect, useRef, useCallback } from 'react'
import { benches } from './layout'
import HallButton from './HallButton'

export const coats = [
  '#ea654c',
  '#4c99de',
  '#9270df',
  '#df9b28',
  '#31ad9c',
  '#e667aa',
]
export const tones = ['#ffd1aa', '#e5a272', '#b37249', '#78432e']
function defaults() {
  const n = crypto.getRandomValues(new Uint32Array(1))[0]
  const fallback = {
    name: 'Guest ' + (1000 + (n % 9000)),
    coat: n % 6,
    body: 'man',
    skin: (n >> 4) & 3,
    style: Math.floor(n / 13) % 3,
  }
  try {
    const saved = JSON.parse(localStorage.getItem('afterstill.avatar'))
    if (
      saved &&
      typeof saved.name === 'string' &&
      coats[saved.coat] &&
      tones[saved.skin]
    )
      return { ...saved, body: saved.body === 'woman' ? 'woman' : 'man' }
  } catch {}
  return fallback
}

export function useVisitors(start, onReplaced) {
  const replaced = useRef(onReplaced)
  replaced.current = onReplaced
  const [profile, setProfile] = useState(defaults)
  const identity = useRef(profile)
  const [players, setPlayers] = useState([])
  const [me, setMe] = useState(null)
  const [status, setStatus] = useState('Connecting')
  const [alert, notify] = useState('')
  const pose = useRef({ x: start[0], z: start[2], yaw: 0 })
  const ws = useRef(null)
  const send = useCallback((type, payload = {}) => {
    if (ws.current?.readyState !== 1) return false
    ws.current.send(JSON.stringify({ ...payload, type }))
    return true
  }, [])
  const stand = useCallback(() => send('stand'), [send])
  const sit = useCallback(
    (b) => {
      if (!send('sit', { seat: b.id, ...pose.current }))
        notify('Waiting for the live hall to reconnect.')
    },
    [send],
  )
  const voice = useCallback((voice) => send('voice', { voice }), [send])
  function save(p) {
    identity.current = p
    setProfile(p)
    try {
      localStorage.setItem('afterstill.avatar', JSON.stringify(p))
    } catch {}
    send('profile', { ...pose.current, ...p })
  }
  useEffect(() => {
    if (!alert) return
    const timer = setTimeout(() => notify(''), 3500)
    return () => clearTimeout(timer)
  }, [alert])
  useEffect(() => {
    let closed = false,
      timer,
      heartbeat,
      retries = 0
    const others = new Map()
    const tab = crypto.randomUUID()
    let browserId = crypto.randomUUID()
    try {
      browserId = localStorage.getItem('afterstill.browser') || browserId
      localStorage.setItem('afterstill.browser', browserId)
      localStorage.setItem('afterstill.hallTab', tab)
    } catch {}
    function superseded() {
      try {
        const owner = localStorage.getItem('afterstill.hallTab')
        return owner && owner !== tab
      } catch {
        return false
      }
    }
    function checkOwner(event) {
      if (event.key === 'afterstill.hallTab' && superseded()) replaced.current()
    }
    function connect() {
      if (superseded()) return replaced.current()
      const socket = new WebSocket(
        (location.protocol === 'https:' ? 'wss://' : 'ws://') +
          location.host +
          '/api/presence',
      )
      ws.current = socket
      let id,
        last = Date.now()
      socket.onmessage = (e) => {
        if (closed || socket !== ws.current) return
        const msg = JSON.parse(e.data)
        last = Date.now()
        if (msg.type === 'welcome') {
          id = msg.id
          retries = 0
          for (const p of msg.players) others.set(p.id, p)
          if (
            pose.current.x === 0 &&
            pose.current.z === 10.4 &&
            msg.players.some((p) => Math.hypot(p.x, p.z - 10.4) < 0.75)
          ) {
            const spot = [-1.45, 1.45, -2.9, 2.9].find((x) =>
              msg.players.every((p) => Math.hypot(p.x - x, p.z - 7.9) > 0.8),
            )
            if (spot) pose.current.spawn = spot
          }
          send('profile', { ...pose.current, ...identity.current, browserId })
          heartbeat = setInterval(() => {
            if (Date.now() - last > 65000) socket.close()
            else send('ping')
          }, 22000)
          // Wait for our profile acknowledgement before showing the roster.
          return
        } else if (msg.type === 'move') {
          const p = others.get(msg.id)
          if (p) Object.assign(p, { x: msg.x, z: msg.z, yaw: msg.yaw })
          return
        } else if (msg.type === 'player') {
          if (msg.player.id === id) {
            setMe(msg.player)
            setStatus('Live')
            setPlayers([...others.values()])
            return
          }
          others.set(msg.player.id, msg.player)
        } else if (msg.type === 'left') others.delete(msg.id)
        else if (msg.type === 'rejected') {
          notify('This bench is unavailable. Try another seat.')
          return
        } else return
        setPlayers([...others.values()])
      }
      socket.onclose = (event) => {
        clearInterval(heartbeat)
        if (closed) return
        if (event.code === 4001 || superseded()) return replaced.current()
        setMe(null)
        setPlayers([])
        others.clear()
        setStatus('Reconnecting')
        timer = setTimeout(connect, Math.min(15000, 1000 * 2 ** retries++))
      }
    }
    connect()
    const hide = () => ws.current?.close()
    window.addEventListener('pagehide', hide)
    window.addEventListener('storage', checkOwner)
    return () => {
      closed = true
      clearTimeout(timer)
      clearInterval(heartbeat)
      hide()
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('storage', checkOwner)
    }
  }, [send])
  return {
    players,
    me,
    profile,
    save,
    status,
    pose,
    send,
    sit,
    stand,
    voice,
    alert,
    seat: benches.find((b) => b.id === me?.seat),
  }
}

function Portrait({ p }) {
  const woman = p.body === 'woman'
  return (
    <svg className="portrait" viewBox="0 0 80 80" aria-hidden="true">
      <circle cx="40" cy="40" r="40" fill="#201a37" />
      {woman && (
        <rect x="13" y="18" rx="15" width="54" height="52" fill="#382739" />
      )}
      <path
        d={
          woman
            ? 'M16 80Q18 54 40 54Q62 54 64 80Z'
            : 'M9 80Q12 53 40 54Q68 53 71 80Z'
        }
        fill={coats[p.coat]}
      />
      <rect x="17" y="15" rx="19" width="46" height="46" fill={tones[p.skin]} />
      <path
        d="M16 40 Q6 7 39 8 Q72 5 64 39 L53 24 Q42 34 16 34Z"
        fill="#382739"
      />
      {p.style === 0 && (
        <path fill={coats[p.coat]} d="M12 30Q15 3 39 3Q67 3 68 30Z" />
      )}
      {p.style === 1 && <circle cx="51" cy="10" r="10" fill="#382739" />}
      {p.style === 2 && (
        <path
          stroke={coats[p.coat]}
          fill="none"
          strokeWidth="6"
          d="M15 47V33C15 0 65 0 65 33V47"
        />
      )}
      {[31, 49].map((x) => (
        <ellipse key={x} cx={x} cy="41" rx="2.5" ry="4" fill="#20172a" />
      ))}
      <path
        d="M35 50Q40 54 45 50"
        fill="none"
        stroke="#40202d"
        strokeWidth="2"
      />
    </svg>
  )
}

export function Visitors({ session, editing, edit, locked }) {
  const { players, me, status, profile, save } = session
  const [draft, setDraft] = useState(profile)
  const dialog = useRef()
  useEffect(() => {
    if (editing) {
      setDraft(profile)
      dialog.current.showModal()
    }
  }, [editing])
  return (
    <>
      {!locked && (
        <HallButton
          id="visitors"
          className="glass"
          aria-label="Visitors and avatar"
          title="Edit your avatar and see visitors"
          onClick={() => edit(true)}
        >
          <Portrait p={profile} />
          <span>{profile.name}</span>
          <small>{me ? players.length + 1 + ' here' : status}</small>
        </HallButton>
      )}
      {session.alert && (
        <div id="hallAlert" role="status">
          {session.alert}
        </div>
      )}
      {editing && (
        <dialog ref={dialog} className="visitors" onCancel={() => edit(false)}>
          <button id="close" aria-label="Close" onClick={() => edit(false)}>
            ×
          </button>
          <section className="panel">
            <h2>Your avatar</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                save({ ...draft, name: draft.name.trim().replace(/\s+/g, ' ') })
                edit(false)
              }}
            >
              <div className="identity">
                <Portrait p={draft} />
                <label>
                  Public username
                  <input
                    autoComplete="off"
                    required
                    maxLength="20"
                    value={draft.name}
                    name="username"
                    onChange={(e) =>
                      setDraft({ ...draft, name: e.target.value })
                    }
                    pattern={String.raw`[\p{L}\p{M}\p{N} _.\-]{1,20}`}
                    title="Use letters, numbers, spaces, dots, hyphens and underscores."
                  />
                </label>
              </div>
              <div
                className="swatches bodyChoice"
                role="group"
                aria-label="Avatar body"
              >
                <span>Body</span>
                {['man', 'woman'].map((body) => (
                  <button
                    key={body}
                    type="button"
                    aria-pressed={draft.body === body}
                    onClick={() => setDraft({ ...draft, body })}
                  >
                    {body === 'woman' ? 'Woman' : 'Man'}
                  </button>
                ))}
              </div>
              {['coat', 'skin', 'style'].map((key, i) => (
                <div className="swatches" key={key}>
                  <span>{['Jacket', 'Skin tone', 'Look'][i]}</span>
                  {[coats, tones, ['Beanie', 'Bun', 'Headset']][i].map(
                    (value, n) => (
                      <button
                        key={n}
                        type="button"
                        aria-label={i === 2 ? value : key + ' ' + (n + 1)}
                        aria-pressed={draft[key] === n}
                        onClick={() => setDraft({ ...draft, [key]: n })}
                        style={i === 2 ? {} : { background: value }}
                      >
                        {i === 2 ? value : ''}
                      </button>
                    ),
                  )}
                </div>
              ))}
              <p>
                Everyone in the hall sees your name and avatar. Your anonymous
                stories stay separate.
              </p>
              <HallButton className="primary" disabled={!draft.name.trim()}>
                Save avatar
              </HallButton>
            </form>
            <h3>{me ? players.length + 1 + ' in the hall' : status}</h3>
            {[...(me ? [me] : []), ...players].map((p) => (
              <div className="guest" key={p.id}>
                <Portrait p={p} />
                {p.name}
                {p.id === me?.id ? ' (you)' : ''}
                <small>
                  {p.voice === 'speaking'
                    ? 'Speaking'
                    : benches.find((b) => b.id === p.seat)?.title ||
                      'Exploring'}
                </small>
              </div>
            ))}
          </section>
        </dialog>
      )}
    </>
  )
}
