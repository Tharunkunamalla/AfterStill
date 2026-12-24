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
import { plan, roomAt, move } from './layout'
import { Architecture, offset } from './Architecture'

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
  spawn,
  paused,
  stick,
  open,
  onRoom,
  onAim,
  onLock,
}) {
  const { camera, gl, size } = useThree()
  useEffect(() => {
    camera.fov = T.MathUtils.clamp((67 * size.height) / size.width, 67, 87)
    camera.updateProjectionMatrix()
  }, [camera, size])
  const keys = useRef(new Set())
  const ray = useMemo(() => new T.Raycaster(), [])
  const target = useRef(null)
  const cursor = useRef(null)
  const current = useRef(spawn.index)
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
    const room = rooms[roomAt(camera.position.z, rooms.length)]
    if (!room || camera.position.z < room.z - 3.71) return null
    // Intersection with the face of this room's wall-mounted frames, in world space.
    const hit = ray.ray.intersectPlane(
      new T.Plane(new T.Vector3(0, 0, 1), 3.71 - room.z),
      new T.Vector3(),
    )
    if (
      !hit ||
      Math.abs(hit.y - 1.76) > 1.05 ||
      Math.abs(Math.abs(hit.x) - offset) > 1.05
    )
      return null
    const item = room.works[hit.x < 0 ? 0 : 1]
    if (!item) return null
    const distance = Math.hypot(
      camera.position.x - Math.sign(hit.x) * offset,
      camera.position.z - room.z + 3.71,
    )
    return { item, near: distance < 3.25 }
  }
  function inspect(hit) {
    if (!hit?.near) return false
    if (document.pointerLockElement) document.exitPointerLock()
    open(hit.item)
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
    if (paused) {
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
    return () => {
      reset()
      handlers.forEach(([node, event, fn]) =>
        node.removeEventListener(event, fn),
      )
    }
  }, [rooms, paused, screen])
  useFrame((_, delta) => {
    if (paused) return
    const dt = Math.min(0.08, delta)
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
    const step = (dt * (key('ShiftLeft') ? 5 : 3.15)) / Math.max(1, length)
    const yaw = camera.rotation.y
    const s = Math.sin(yaw),
      c = Math.cos(yaw)
    move(
      camera.position,
      step * (sideways * c - forward * s),
      step * (-sideways * s - forward * c),
      rooms.length,
    )
    motion.current += dt * 8
    camera.position.y = T.MathUtils.damp(
      camera.position.y,
      1.65 + (length ? 0.019 * Math.sin(motion.current) : 0),
      12,
      dt,
    )
    const index = roomAt(camera.position.z, rooms.length)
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
  const spawn =
    rooms.find((r) => r.works.some((i) => i.id === focus)) || rooms[0]
  const [index, setIndex] = useState(spawn.index)
  const [aim, setAim] = useState(null)
  const [locked, setLocked] = useState(false)
  const [list, setList] = useState(false)
  const stick = useRef([0, 0])
  const room = rooms[index] || rooms[0]
  const camera = useMemo(
    () => ({
      position: [focus ? -offset : 0, 1.65, focus ? spawn.z - 1.72 : 2.25],
      rotation: [0, !focus && innerWidth < innerHeight ? 0.45 : 0, 0],
      fov: 67,
      near: 0.035,
      far: 45,
    }),
    [],
  )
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
      <Boundary fallback={archive}>
        <Canvas
          camera={camera}
          dpr={[1, 1.5]}
          gl={{ antialias: true, toneMapping: T.NoToneMapping }}
          frameloop={paused || list ? 'demand' : 'always'}
          fallback={archive}
        >
          <Suspense fallback={null}>
            <Architecture rooms={rooms} index={index} />
            <Controller
              rooms={rooms}
              spawn={spawn}
              paused={paused || list}
              stick={stick}
              open={open}
              onRoom={setIndex}
              onAim={setAim}
              onLock={setLocked}
            />
          </Suspense>
        </Canvas>
        {list ? (
          archive
        ) : (
          <>
            <div className="roomName">
              <small>
                GALLERY {String(index + 1).padStart(2, '0')} /{' '}
                {String(rooms.length).padStart(2, '0')}
              </small>
              {room.name}
            </div>
            <div id="reticle" className={aim?.near ? 'ready' : ''} />
            <div id="instructions">
              {aim ? (
                <span>
                  {aim.near ? 'Click to read' : 'Move closer'} ·{' '}
                  {aim.item.title}
                </span>
              ) : (
                <>
                  <span className="desktop">
                    <b>W A S D</b> Walk　{' '}
                    {locked
                      ? 'Mouse to look　 Esc to release'
                      : 'Click to look around'}
                    {'　'}Click a frame to read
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
        {!locked && (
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
