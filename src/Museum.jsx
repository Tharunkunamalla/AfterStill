import {
  Component,
  Suspense,
  useState,
  useCallback,
  useMemo,
  useEffect,
  useRef,
} from 'react'
import { Canvas, useThree, useFrame } from '@react-three/fiber'
import * as T from 'three'
import {
  plan,
  rowAt,
  wallWindow,
  roomAt,
  move,
  nearby,
  benchSpot,
} from './layout'
import {
  createRig,
  localBarriers,
  follow,
  defaultZoom,
  scrollZoom,
} from './camera'
import { Architecture } from './Architecture'
import { myUploads } from './data'
import ColorStudy from './ColorStudy'

import { Visitors, useVisitors } from './Visitors'
import { Crowd, PublishPose } from './Avatar'
import Voice from './Voice'
import HallButton from './HallButton'
class Boundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

function Controller({
  selectView,
  slot,
  rig,
  pose,
  rooms,
  seat,
  onSeat,
  onNearby,
  paused,
  stick,
  open,
  onRoom,
  onAim,
  onFirstMove,
  onLock,
}) {
  const { camera, gl, size, invalidate } = useThree()
  useEffect(() => {
    camera.fov = T.MathUtils.clamp((74 * size.height) / size.width, 74, 87)
    camera.updateProjectionMatrix()
  }, [camera, size])
  const boxes = useMemo(() => localBarriers(rooms), [rooms])
  const keys = useRef(new Set())
  const ray = useMemo(() => new T.Raycaster(), [])
  const target = useRef(null)
  const cursor = useRef(null)
  const current = useRef(-1)
  const velocity = useRef(new T.Vector2())
  const closest = useRef(null)
  useEffect(() => {
    if (!seat) follow(camera, rig, boxes(rig.position.z), 0)
    velocity.current.set(0, 0)
  }, [seat, camera, rig, boxes])
  function sit(b) {
    if (!b) return
    document.exitPointerLock?.()
    onSeat(b)
  }
  const motion = useRef(0)
  const screen = gl.domElement
  function look(dx, dy) {
    rig.yaw -= dx * 0.0027
    rig.pitch = T.MathUtils.clamp(rig.pitch - dy * 0.0027, -1.28, 1.34)
  }
  function pick(point) {
    const pos = new T.Vector2()
    if (point && document.pointerLockElement !== screen) {
      const r = screen.getBoundingClientRect()
      pos.set(
        ((point.clientX - r.left) * 2) / r.width - 1,
        1 - ((point.clientY - r.top) * 2) / r.height,
      )
    }
    ray.setFromCamera(pos, camera)
    const { x, z } = rig.position
    const bench = nearby(rig.position)
    if (
      bench &&
      ray.ray.intersectsBox(
        new T.Box3(
          new T.Vector3(bench.x - 0.39, 0, bench.z - 1.88),
          new T.Vector3(bench.x + 0.39, 0.6, bench.z + 1.88),
        ),
      )
    )
      return { item: bench, seat: true, near: true }
    for (const r of wallWindow(rooms, rowAt(z), 1)) {
      if (z <= r.z + 0.33 || z > r.z + 12) continue
      const hit = ray.ray.intersectPlane(
        new T.Plane(new T.Vector3(0, 0, 1), -r.z - 0.33),
        new T.Vector3(),
      )
      if (!hit || Math.abs(hit.y - 1.78) > 1.05) continue
      const f = r.frames.find((f) => Math.abs(hit.x - f.x) <= 1.05)
      if (f) return { item: f.item, near: Math.hypot(x - f.x, z - f.z) < 3.45 }
    }
    return null
  }
  function inspect(hit) {
    if (!hit?.near) return false
    if (document.pointerLockElement) document.exitPointerLock()
    if (hit.seat) sit(hit.item)
    else open(hit.item)
    return true
  }
  useEffect(() => {
    function sync() {
      cursor.current = null
      keys.current.clear()
      onLock(document.pointerLockElement === screen)
    }
    document.addEventListener('pointerlockchange', sync)
    return () => document.removeEventListener('pointerlockchange', sync)
  }, [screen, onLock])
  useEffect(() => {
    if (paused) return
    function toggle(e) {
      if (
        e.code === 'KeyV' &&
        !e.repeat &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey
      )
        selectView(rig.zoom === 0 ? 'third' : 'first')
    }
    window.addEventListener('keydown', toggle)
    return () => window.removeEventListener('keydown', toggle)
  }, [paused, rig, selectView])
  useEffect(() => {
    if (paused || seat) {
      velocity.current.set(0, 0)
      keys.current.clear()
      stick.current = [0, 0]
      return
    }
    let start = null,
      pinch = 0
    const fingers = new Map()
    const span = () => {
      const [a, b] = fingers.values()
      return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
    }
    function wheel(e) {
      e.preventDefault()
      const units = e.deltaMode === 1 ? 30 : e.deltaMode === 2 ? 600 : 1
      scrollZoom(rig, -e.deltaY * units * 0.008)
      selectView(rig.zoom === 0 ? 'first' : 'third')
    }
    const reset = () => {
      keys.current.clear()
      stick.current = [0, 0]
      start = null
      fingers.clear()
    }
    function down(e) {
      if (e.repeat) return
      if (e.code === 'KeyF') {
        sit(nearby(rig.position))
        return
      }
      if (e.code === 'KeyE') {
        inspect(pick(null))
        return
      }
      keys.current.add(e.code)
    }
    const up = (e) => keys.current.delete(e.code)
    function press(e) {
      if (e.button !== 0) return
      if (e.pointerType === 'touch') {
        fingers.set(e.pointerId, e)
        if (fingers.size >= 2) {
          start = null
          pinch = span()
          screen.setPointerCapture(e.pointerId)
          return
        }
      }
      start = { x: e.clientX, y: e.clientY, id: e.pointerId, drag: false }
      if (document.pointerLockElement !== screen)
        screen.setPointerCapture(e.pointerId)
    }
    function drag(e) {
      if (document.pointerLockElement === screen) {
        look(e.movementX, e.movementY)
        return
      }
      if (fingers.has(e.pointerId)) {
        fingers.set(e.pointerId, e)
        if (fingers.size >= 2) {
          const next = span()
          scrollZoom(rig, (next - pinch) * 0.024)
          selectView(rig.zoom === 0 ? 'first' : 'third')
          pinch = next
          return
        }
      }
      if (e.pointerType === 'mouse') cursor.current = e
      if (!start || start.id !== e.pointerId) return
      const x = e.clientX - start.x,
        y = e.clientY - start.y
      if (!start.drag && Math.hypot(x, y) < 4) return
      start.drag = true
      start.x = e.clientX
      start.y = e.clientY
      look(x * 1.65, y * 1.65)
      cursor.current = null
    }
    function release(e) {
      fingers.delete(e.pointerId)
      if (!start || start.id !== e.pointerId) return
      const dragged = start.drag
      start = null
      if (dragged) return
      const hit = pick(e)
      if (inspect(hit)) return
      if (hit) {
        cursor.current = e
        return
      }
      if (e.pointerType === 'mouse' && !document.pointerLockElement) {
        screen.requestPointerLock?.()?.catch(() => {})
      }
    }
    function blur() {
      cursor.current = null
    }
    const handlers = [
      [screen, 'wheel', wheel],
      [window, 'keydown', down],
      [window, 'keyup', up],
      [window, 'blur', reset],
      [screen, 'pointerdown', press],
      [screen, 'pointermove', drag],
      [screen, 'pointerup', release],
      [screen, 'pointercancel', reset],
      [screen, 'pointerleave', blur],
    ]
    handlers.forEach(([node, event, fn]) => node.addEventListener(event, fn))
    screen.dataset.ready = 'true'
    return () => {
      delete screen.dataset.ready
      reset()
      handlers.forEach(([node, event, fn]) =>
        node.removeEventListener(event, fn),
      )
    }
  }, [rooms, paused, screen, seat, selectView, rig])
  useFrame((_, delta) => {
    if (paused) return
    const dt = Math.min(0.08, delta)
    if (seat) {
      const first = rig.zoom === 0
      const spot = benchSpot(seat, slot)
      screen.dataset.view = first ? 'first' : 'third'
      camera.rotation.set(
        first ? 0 : -0.19,
        first ? spot.yaw : -spot.yaw,
        0,
        'YXZ',
      )
      const goal = first
        ? new T.Vector3(spot.x, 1.48, spot.z)
        : new T.Vector3(
            seat.x - Math.sign(seat.x) * (size.width < size.height ? 5.6 : 3.8),
            1.66,
            seat.z,
          )
      if (first) camera.position.copy(goal)
      else camera.position.lerp(goal, 1 - Math.exp(-10 * dt))
      if (camera.position.distanceTo(goal) > 0.01) invalidate()
      return
    }
    if (rig.destination) {
      const { x, z } = rig.destination
      rig.position.set(x, 1.65, z + 2.25)
      rig.yaw = rig.pitch = rig.facing = 0
      rig.distance = rig.smoothZoom = rig.zoom
      cursor.current = null
      velocity.current.set(0, 0)
      delete pose.current.spawn
      delete rig.destination
    }
    if (pose.current.spawn) {
      rig.position.set(pose.current.spawn, 1.65, 7.9)
      delete pose.current.spawn
    }
    const key = (code) => Number(keys.current.has(code))
    look((key('ArrowRight') - key('ArrowLeft')) * dt * 640, 0)
    const forward =
      key('KeyW') +
      key('ArrowUp') -
      key('KeyS') -
      key('ArrowDown') -
      stick.current[1]
    const sideways = key('KeyD') - key('KeyA') + stick.current[0]
    const length = Math.hypot(forward, sideways)
    if (length > 0) onFirstMove?.()
    const speed = (key('ShiftLeft') ? 6.2 : 3.9) / Math.max(1, length)
    const s = Math.sin(rig.yaw),
      c = Math.cos(rig.yaw)
    const v = velocity.current
    v.x = T.MathUtils.damp(
      v.x,
      speed * (sideways * c - forward * s),
      length ? 10 : 15,
      dt,
    )
    v.y = T.MathUtils.damp(
      v.y,
      speed * (-sideways * s - forward * c),
      length ? 10 : 15,
      dt,
    )
    move(rig.position, v.x * dt, v.y * dt, rooms)
    if (rig.zoom === 0) rig.facing = rig.yaw
    else if (length > 0.08)
      rig.facing = rig.yaw + Math.atan2(-sideways, forward)
    const b = nearby(rig.position)
    if (b !== closest.current) {
      closest.current = b
      onNearby(b)
    }
    motion.current += dt * v.length() * 2.3
    rig.position.y = T.MathUtils.damp(
      rig.position.y,
      1.65 + (length ? 0.011 * Math.sin(motion.current) : 0),
      12,
      dt,
    )
    const index = roomAt(rig.position.x, rig.position.z, rooms)
    if (index !== current.current) {
      current.current = index
      onRoom(index)
    }
    follow(camera, rig, boxes(rig.position.z), dt)
    const mode = rig.showAvatar ? 'third' : 'first'
    if (screen.dataset.view !== mode) screen.dataset.view = mode
    const hit = pick(cursor.current)
    if (
      hit?.item.id !== target.current?.item.id ||
      hit?.near !== target.current?.near
    ) {
      target.current = hit
      onAim(hit)
      screen.style.cursor = hit?.near ? 'pointer' : 'grab'
    }
  }, -2)
  return null
}
function Stick({ stick }) {
  function drag(e) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    const r = e.currentTarget.getBoundingClientRect()
    const dx = e.clientX - r.left - r.width / 2,
      dy = e.clientY - r.top - r.height / 2
    const size = Math.max(33, Math.hypot(dx, dy))
    stick.current = [dx / size, dy / size]
    e.currentTarget.firstChild.style.transform =
      'translate(' + (dx / size) * 32 + 'px,' + (dy / size) * 32 + 'px)'
  }
  return (
    <div
      id="stick"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        drag(e)
      }}
      onPointerMove={drag}
      onLostPointerCapture={(e) => {
        stick.current = [0, 0]
        e.currentTarget.firstChild.style.transform = ''
      }}
    >
      <span />
    </div>
  )
}
export default function Museum({ items, open, leave, paused, focus }) {
  const rooms = useMemo(() => plan(items), [items])
  const [editing, edit] = useState(false)
  const [bench, setBench] = useState(null)
  const [index, setIndex] = useState(-1)
  const [aim, setAim] = useState(null)
  const [showTips, setShowTips] = useState(true)
  const [locked, setLocked] = useState(false)
  const [list, setList] = useState(false)
  const stick = useRef([0, 0])
  const room = rooms[index]
  const camera = useMemo(() => {
    const focusFrame =
      focus && rooms.flatMap((r) => r.frames).find((f) => f.item.id === focus)
    return {
      position: focusFrame
        ? [focusFrame.x, 1.65, focusFrame.z + 2.25]
        : [0, 1.65, 10.4],
      rotation: [0, 0, 0],
      fov: 67,
      near: 0.035,
      far: 45,
    }
  }, [])
  const rig = useMemo(() => createRig(camera.position), [camera])
  const [view, setView] = useState(() => {
    try {
      return localStorage.getItem('afterstill.view') === 'first'
        ? 'first'
        : 'third'
    } catch {
      return 'third'
    }
  })
  const selectView = useCallback(
    (mode) => {
      rig.zoom = mode === 'first' ? 0 : rig.zoom || defaultZoom
      setView(mode)
    },
    [rig],
  )
  useEffect(() => {
    selectView(view)
    try {
      localStorage.setItem('afterstill.view', view)
    } catch {}
  }, [selectView, view])
  const session = useVisitors(camera.position, () => leave('replaced'))
  const { seat } = session
  useEffect(() => {
    if (paused && seat) session.stand()
  }, [paused, seat, session.stand])
  function visitFrame(frame) {
    rig.destination = frame
    setShowTips(false)
    setList(false)
  }
  const archive = <Archive rooms={rooms} open={open} />
  return (
    <section id="gallery">
      <Visitors
        session={session}
        editing={editing}
        edit={edit}
        locked={locked}
      />
      <Boundary fallback={archive}>
        <Canvas
          camera={camera}
          shadows="percentage"
          dpr={[1, 1.5]}
          gl={{ antialias: true, toneMapping: T.NoToneMapping }}
          frameloop={paused || list || editing ? 'demand' : 'always'}
          fallback={archive}
        >
          <Suspense fallback={null}>
            <Architecture rooms={rooms} rig={rig} />
            <Controller
              selectView={selectView}
              slot={session.me?.slot}
              rig={rig}
              pose={session.pose}
              rooms={rooms}
              seat={seat}
              onSeat={session.sit}
              onNearby={setBench}
              paused={paused || list || editing}
              stick={stick}
              open={open}
              onRoom={setIndex}
              onAim={setAim}
              onFirstMove={showTips ? () => setShowTips(false) : undefined}
              onLock={setLocked}
            />
            <PublishPose rig={rig} session={session} />
            <Crowd rig={rig} session={session} />
          </Suspense>
        </Canvas>
        {!list && (
          <div
            className="glass viewSelector"
            role="group"
            aria-label="Camera view"
          >
            {['first', 'third'].map((mode) => (
              <HallButton
                key={mode}
                type="button"
                aria-pressed={view === mode}
                onClick={() => selectView(mode)}
              >
                {mode === 'first' ? 'First person' : 'Third person'}
              </HallButton>
            ))}
            {locked && <kbd>V</kbd>}
          </div>
        )}
        {seat ? (
          <Voice seat={seat} stand={session.stand} onVoice={session.voice} />
        ) : list ? (
          <Archive rooms={rooms} open={open} visit={visitFrame} />
        ) : (
          <>
            {!room && (
              <div className="roomName">
                <small>AFTERSTILL / ATRIUM</small>
                The Grand Hall
              </div>
            )}
            <div id="reticle" className={aim?.near ? 'ready' : ''} />
            {bench && (
              <button
                id="sit"
                aria-keyshortcuts="F"
                className="glass"
                onClick={() => session.sit(bench)}
              >
                <span className="sitKey">
                  <kbd>F</kbd> to sit
                </span>
                <span className="sitTap">Tap to sit</span> · {bench.title}
              </button>
            )}
            <div id="instructions" hidden={!aim?.near && !showTips}>
              {aim?.near ? (
                <span>
                  {aim.seat
                    ? 'Click to sit · ' + aim.item.title
                    : 'Click to read'}
                </span>
              ) : (
                <>
                  <span className="desktop">
                    <b>W A S D</b> to walk　{' '}
                    {locked
                      ? 'Mouse to look　 Esc to release'
                      : 'Click to look around'}
                    {'　'}Scroll to zoom
                  </span>
                  <span className="touch">
                    Joystick to walk · Drag to look · Pinch to zoom
                  </span>
                </>
              )}
            </div>
            <Stick stick={stick} />
          </>
        )}
        {!locked && !seat && (
          <HallButton
            className="glass"
            id="index"
            onClick={() => setList(!list)}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path d="M4 4v16M9 4v16M14 4l6 16" />
            </svg>
            {list ? 'Back to gallery' : 'Story index'}
          </HallButton>
        )}
      </Boundary>
      {!locked && (
        <button id="exit" className="glass" onClick={leave}>
          ← Exit museum
        </button>
      )}
    </section>
  )
}

function Archive({ rooms, open, visit }) {
  const [query, search] = useState('')
  const [mine, filterMine] = useState(false)
  const [limit, setLimit] = useState(50)
  const uploads = useMemo(myUploads, [])
  const results = useRef(null)
  const frames = useMemo(() => rooms.flatMap((room) => room.frames), [rooms])
  const matches = useMemo(() => {
    const terms = query.trim().toLowerCase().split(/\s+/)
    return frames.filter(({ item }) => {
      if (mine && !uploads.has(item.id)) return false
      const label = [item.title, item.author].join(' ').toLowerCase()
      return terms.every((term) => label.includes(term))
    })
  }, [frames, query, mine, uploads])
  function reset() {
    setLimit(50)
    results.current.scrollTop = 0
  }
  return (
    <section className="archive panel" aria-label="Story index">
      <div className="findFrame">
        <label>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="10" cy="10" r="7" />
            <path d="m15 15 6 6" />
          </svg>
          <input
            type="search"
            aria-label="Search by title or author"
            placeholder="Search title or author"
            value={query}
            onChange={(e) => {
              search(e.target.value)
              reset()
            }}
          />
        </label>
        <button
          type="button"
          aria-pressed={mine}
          title="Uploads saved in this browser"
          onClick={() => {
            filterMine(!mine)
            reset()
          }}
        >
          My uploads
        </button>
      </div>
      <div className="frameResults" ref={results}>
        {!matches.length && (
          <p role="status">
            {mine && !query
              ? 'New uploads from this browser will appear here. For older photos, search all uploads by title or author.'
              : 'No matches. Try a different title or author.'}
          </p>
        )}
        {matches.slice(0, limit).map((frame) => {
          const { item } = frame
          return (
            <div className="frameResult" key={item.id}>
              <button aria-label={item.title} onClick={() => open(item)}>
                {item.sample && <ColorStudy index={item.study} small />}
                {item.preview && (
                  <img
                    loading="lazy"
                    src={item.preview}
                    alt=""
                    width="40"
                    height="40"
                  />
                )}
                <span>
                  {item.title}
                  <small>{item.author}</small>
                </span>
              </button>
              {visit && (
                <button
                  className="jumpFrame"
                  aria-label={'Go to frame for ' + item.title}
                  onClick={() => visit(frame)}
                >
                  Go to frame <span aria-hidden="true">↗</span>
                </button>
              )}
            </div>
          )
        })}
        {matches.length > limit && (
          <button onClick={() => setLimit((n) => n + 50)}>Show more</button>
        )}
      </div>
    </section>
  )
}
