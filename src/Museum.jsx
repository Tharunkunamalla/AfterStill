import {
  Component,
  Suspense,
  useState,
  useMemo,
  useEffect,
  useRef,
} from 'react'
import { Canvas, useThree, useFrame } from '@react-three/fiber'
import * as T from 'three'
import { plan, roomAt, move, nearby, benches } from './layout'
import { Architecture } from './Architecture'

import { Visitors, useVisitors } from './Visitors'
import { Crowd, PublishPose } from './Avatar'
import Voice from './Voice'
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
  rooms,
  seat,
  onSeat,
  onNearby,
  paused,
  stick,
  open,
  onRoom,
  onAim,
  onLock,
}) {
  const { camera, gl, size, invalidate } = useThree()
  useEffect(() => {
    camera.fov = T.MathUtils.clamp((74 * size.height) / size.width, 74, 87)
    camera.updateProjectionMatrix()
  }, [camera, size])
  const keys = useRef(new Set())
  const ray = useMemo(() => new T.Raycaster(), [])
  const target = useRef(null)
  const cursor = useRef(null)
  const current = useRef(-1)
  const velocity = useRef(new T.Vector2())
  const closest = useRef(null)
  const saved = useRef(null)
  useEffect(() => {
    if (seat) {
      saved.current = {
        position: camera.position.clone(),
        rotation: camera.rotation.clone(),
      }
      camera.rotation.set(-0.19, -(Math.sign(seat.x) * Math.PI) / 2, 0, 'YXZ')
    } else if (saved.current) {
      camera.position.copy(saved.current.position)
      camera.rotation.copy(saved.current.rotation)
      saved.current = null
    }
    velocity.current.set(0, 0)
  }, [seat, camera])
  function sit(b) {
    if (!b) return
    document.exitPointerLock?.()
    onSeat(b)
  }
  const motion = useRef(0)
  const screen = gl.domElement
  function look(dx, dy) {
    camera.rotation.order = 'YXZ'
    camera.rotation.y -= dx * 0.0027
    camera.rotation.x = T.MathUtils.clamp(
      camera.rotation.x - dy * 0.0027,
      -1.42,
      1.42,
    )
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
    const { x, z } = camera.position
    const bench = nearby(camera.position)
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
    for (const r of rooms) {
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
    if (paused || seat) {
      velocity.current.set(0, 0)
      keys.current.clear()
      stick.current = [0, 0]
      return
    }
    let start = null
    const reset = () => {
      keys.current.clear()
      stick.current = [0, 0]
      start = null
    }
    function down(e) {
      if (e.repeat) return
      if (e.code === 'KeyF') {
        sit(nearby(camera.position))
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
      start = { x: e.clientX, y: e.clientY, id: e.pointerId, drag: false }
      if (document.pointerLockElement !== screen)
        screen.setPointerCapture(e.pointerId)
    }
    function drag(e) {
      if (document.pointerLockElement === screen) {
        look(e.movementX, e.movementY)
        return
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
  }, [rooms, paused, screen, seat])
  useFrame((_, delta) => {
    if (paused) return
    const dt = Math.min(0.08, delta)
    if (seat) {
      const goal = new T.Vector3(
        seat.x - Math.sign(seat.x) * (size.width < size.height ? 5.6 : 3.8),
        1.66,
        seat.z,
      )
      camera.position.lerp(goal, 1 - Math.exp(-10 * dt))
      if (camera.position.distanceTo(goal) > 0.01) invalidate()
      return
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
    const speed = (key('ShiftLeft') ? 6.2 : 3.9) / Math.max(1, length)
    const s = Math.sin(camera.rotation.y),
      c = Math.cos(camera.rotation.y)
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
    move(camera.position, v.x * dt, v.y * dt, rooms)
    const b = nearby(camera.position)
    if (b !== closest.current) {
      closest.current = b
      onNearby(b)
    }
    motion.current += dt * v.length() * 2.3
    camera.position.y = T.MathUtils.damp(
      camera.position.y,
      1.65 + (length ? 0.011 * Math.sin(motion.current) : 0),
      12,
      dt,
    )
    const index = roomAt(camera.position.x, camera.position.z, rooms)
    if (index !== current.current) {
      current.current = index
      onRoom(index)
    }
    camera.updateMatrixWorld()
    const hit = pick(cursor.current)
    if (
      hit?.item.id !== target.current?.item.id ||
      hit?.near !== target.current?.near
    ) {
      target.current = hit
      onAim(hit)
      screen.style.cursor = hit?.near ? 'pointer' : 'grab'
    }
  })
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
  const focusFrame = rooms
    .flatMap((r) => r.frames)
    .find((f) => f.item.id === focus)
  const [editing, edit] = useState(false)
  const [bench, setBench] = useState(null)
  const [index, setIndex] = useState(-1)
  const [aim, setAim] = useState(null)
  const [locked, setLocked] = useState(false)
  const [list, setList] = useState(false)
  const stick = useRef([0, 0])
  const room = rooms[index]
  const camera = useMemo(
    () => ({
      position: focusFrame
        ? [focusFrame.x, 1.65, focusFrame.z + 2.25]
        : [0, 1.65, 10.4],
      rotation: [0, 0, 0],
      fov: 67,
      near: 0.035,
      far: 45,
    }),
    [],
  )
  const session = useVisitors(camera.position)
  const { seat } = session
  useEffect(() => {
    if (paused && seat) session.stand()
  }, [paused, seat, session.stand])
  const archive = (
    <section className="archive panel">
      <h2>Story index</h2>
      {rooms.map((r) => (
        <div key={r.index}>
          <h3>{r.name}</h3>
          {r.works.map((item) => (
            <button key={item.id} onClick={() => open(item)}>
              {item.title} ↗
            </button>
          ))}
        </div>
      ))}
    </section>
  )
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
            <Architecture rooms={rooms} index={index} />
            <Controller
              rooms={rooms}
              seat={seat}
              onSeat={session.sit}
              onNearby={setBench}
              paused={paused || list || editing}
              stick={stick}
              open={open}
              onRoom={setIndex}
              onAim={setAim}
              onLock={setLocked}
            />
            <PublishPose session={session} />
            <Crowd session={session} />
          </Suspense>
        </Canvas>
        {seat ? (
          <Voice seat={seat} stand={session.stand} onVoice={session.voice} />
        ) : list ? (
          archive
        ) : (
          <>
            <div className="roomName">
              <small>
                {room
                  ? 'COLLECTION ' + String(index + 1).padStart(2, '0')
                  : 'AFTERSTILL   /   ATRIUM'}
              </small>
              {room?.name || 'The Grand Hall'}
            </div>
            <div id="reticle" className={aim?.near ? 'ready' : ''} />
            {bench && (
              <button
                id="sit"
                className="glass"
                onClick={() => session.sit(bench)}
              >
                Sit & talk · {bench.title} {locked ? '[F]' : ''}
              </button>
            )}
            <div id="instructions">
              {aim ? (
                <span>
                  {aim.seat
                    ? 'Click to sit'
                    : aim.near
                      ? 'Click to read'
                      : 'Move closer'}{' '}
                  · {aim.item.title}
                </span>
              ) : (
                <>
                  <span className="desktop">
                    <b>W A S D</b> Walk　{' '}
                    {locked
                      ? 'Mouse to look　 Esc to release'
                      : 'Click to look around'}
                    {'　'}F near a bench to sit
                  </span>
                  <span className="touch">
                    Drag to look · Tap a nearby frame
                  </span>
                </>
              )}
            </div>
            <Stick stick={stick} />
          </>
        )}
        {!locked && !seat && (
          <button className="glass" id="index" onClick={() => setList(!list)}>
            {list ? 'Back to gallery' : 'Story index'}
          </button>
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
